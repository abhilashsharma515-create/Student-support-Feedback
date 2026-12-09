import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';

export const INITIAL_ADMIN_EMAIL = 'abhilashsharma515@gmail.com';

const SESSION_SIGNING_KEY =
  process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16
    ? process.env['SESSION_SECRET']
    : crypto.randomBytes(32).toString('hex');

export interface AuthenticatedProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  role: 'student' | 'admin';
  department: string;
  academicYear: string;
  preferredLanguage: 'en' | 'kn' | 'hi';
  emailNotifications: boolean;
  hasPassword: boolean;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  profile?: AuthenticatedProfile;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface SignedSessionPayload {
  pid: number;
  uid: string;
  role: 'student' | 'admin';
  exp: number;
}

export function createSessionToken(profile: { id: number; uid: string; role: string }): string {
  const payload: SignedSessionPayload = {
    pid: profile.id,
    uid: profile.uid,
    role: profile.role === 'admin' ? 'admin' : 'student',
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `sf.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SignedSessionPayload | null {
  if (!token.startsWith('sf.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (!parsed.pid || !parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function serializeProfile(row: typeof profiles.$inferSelect) {
  return {
    id: row.id,
    uid: row.uid,
    fullName: row.fullName,
    email: row.email,
    role: row.role === 'admin' ? ('admin' as const) : ('student' as const),
    department: row.department,
    academicYear: row.academicYear,
    preferredLanguage: (row.preferredLanguage === 'kn' || row.preferredLanguage === 'hi'
      ? row.preferredLanguage
      : 'en') as 'en' | 'kn' | 'hi',
    emailNotifications: row.emailNotifications,
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function syncFirebaseUser(decoded: {
  uid: string;
  email?: string;
  name?: string;
}): Promise<AuthenticatedProfile> {
  const email = (decoded.email ?? `${decoded.uid}@campus.local`).toLowerCase();
  const fullName = decoded.name?.trim() || email.split('@')[0];
  const isInitialAdmin = email === INITIAL_ADMIN_EMAIL.toLowerCase();

  try {
    const existingByUid = await db.select().from(profiles).where(eq(profiles.uid, decoded.uid)).limit(1);
    if (existingByUid[0]) {
      const current = existingByUid[0];
      if (isInitialAdmin && current.role !== 'admin') {
        const updated = await db
          .update(profiles)
          .set({ role: 'admin', fullName })
          .where(eq(profiles.id, current.id))
          .returning();
        return toAuthenticatedProfile(updated[0]);
      }
      return toAuthenticatedProfile(current);
    }

    const existingByEmail = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    if (existingByEmail[0]) {
      const updated = await db
        .update(profiles)
        .set({
          uid: decoded.uid,
          fullName: existingByEmail[0].fullName || fullName,
          role: isInitialAdmin ? 'admin' : existingByEmail[0].role,
        })
        .where(eq(profiles.id, existingByEmail[0].id))
        .returning();
      return toAuthenticatedProfile(updated[0]);
    }

    const inserted = await db
      .insert(profiles)
      .values({
        uid: decoded.uid,
        fullName,
        email,
        role: isInitialAdmin ? 'admin' : 'student',
        department: isInitialAdmin ? 'General Administration' : 'CSE',
        academicYear: isInitialAdmin ? 'Postgraduate / PhD' : 'Year 3 (Junior)',
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: { email, fullName },
      })
      .returning();

    return toAuthenticatedProfile(inserted[0]);
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Authentication profile sync failed.', { cause: error });
  }
}

function toAuthenticatedProfile(row: typeof profiles.$inferSelect): AuthenticatedProfile {
  return {
    id: row.id,
    uid: row.uid,
    fullName: row.fullName,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'student',
    department: row.department,
    academicYear: row.academicYear,
    preferredLanguage:
      row.preferredLanguage === 'kn' || row.preferredLanguage === 'hi' ? row.preferredLanguage : 'en',
    emailNotifications: row.emailNotifications,
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  // Path 1: Server-signed local session token (issued after scrypt password verification)
  if (token.startsWith('sf.')) {
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    try {
      const rows = await db.select().from(profiles).where(eq(profiles.id, session.pid)).limit(1);
      if (!rows[0] || rows[0].uid !== session.uid) {
        res.status(401).json({ error: 'Account not found. Please sign in again.' });
        return;
      }
      req.profile = toAuthenticatedProfile(rows[0]);
      next();
      return;
    } catch (error) {
      console.error('Session lookup failed:', error);
      res.status(500).json({ error: 'Could not verify account session.' });
      return;
    }
  }

  // Path 2: Firebase Authentication ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.profile = await syncFirebaseUser(decoded);
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.profile) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.profile.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required for this action.' });
    return;
  }
  next();
};
