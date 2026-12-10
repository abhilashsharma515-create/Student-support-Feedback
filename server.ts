import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { and, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  adminActions,
  aiAnalysis,
  aiReports,
  anonymousOwnership,
  feedback,
  issueGroups,
  notifications,
  profiles,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  createAuthRateLimiter,
  createSessionToken,
  hashPassword,
  INITIAL_ADMIN_EMAIL,
  isAdminSetupClaimed,
  requireAdmin,
  requireAuth,
  serializeProfile,
  timingSafeEqualStrings,
  verifyPassword,
  type AuthRequest,
} from './src/server/auth.ts';
import {
  analyzeSingleFeedbackWithGemini,
  GeminiApiError,
  GeminiConfigError,
  generateBatchSummaryWithGemini,
  isGeminiConfigured,
} from './src/server/gemini.ts';
import {
  ACADEMIC_YEARS,
  ADMIN_STATUS_OPTIONS,
  DEPARTMENTS,
  type FeedbackItem,
  type FeedbackStatus,
  type LanguageCode,
  type Priority,
  type Sentiment,
} from './src/shared/types.ts';
import {
  canStudentModifyFeedback,
  computeAnalyticsSummary,
  generateFeedbackCode,
  serializeFeedbackToCsv,
  validateFeedbackInput,
} from './src/utils/analytics.ts';

const PORT = 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Helper to hydrate feedback rows with ai_analysis, admin_actions, and safe author projection
async function hydrateFeedbackRows(
  rows: Array<typeof feedback.$inferSelect>,
  options: { includeAuthorForNonAnonymous: boolean },
): Promise<FeedbackItem[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [analyses, actions] = await Promise.all([
    db.select().from(aiAnalysis).where(inArray(aiAnalysis.feedbackId, ids)),
    db
      .select({
        id: adminActions.id,
        feedbackId: adminActions.feedbackId,
        adminId: adminActions.adminId,
        adminName: profiles.fullName,
        action: adminActions.action,
        remarks: adminActions.remarks,
        previousStatus: adminActions.previousStatus,
        newStatus: adminActions.newStatus,
        createdAt: adminActions.createdAt,
      })
      .from(adminActions)
      .leftJoin(profiles, eq(adminActions.adminId, profiles.id))
      .where(inArray(adminActions.feedbackId, ids))
      .orderBy(desc(adminActions.createdAt)),
  ]);

  const analysisByFeedback = new Map(analyses.map((a) => [a.feedbackId, a]));
  const actionsByFeedback = new Map<number, typeof actions>();
  for (const act of actions) {
    const list = actionsByFeedback.get(act.feedbackId) ?? [];
    list.push(act);
    actionsByFeedback.set(act.feedbackId, list);
  }

  let authorById = new Map<number, { fullName: string; email: string }>();
  if (options.includeAuthorForNonAnonymous) {
    const userIds = Array.from(
      new Set(rows.filter((r) => !r.isAnonymous && r.userId !== null).map((r) => r.userId as number)),
    );
    if (userIds.length > 0) {
      const authorRows = await db
        .select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email })
        .from(profiles)
        .where(inArray(profiles.id, userIds));
      authorById = new Map(authorRows.map((u) => [u.id, { fullName: u.fullName, email: u.email }]));
    }
  }

  return rows.map((row) => {
    const analysisRow = analysisByFeedback.get(row.id);
    const rowActions = actionsByFeedback.get(row.id) ?? [];
    const author = !row.isAnonymous && row.userId ? authorById.get(row.userId) : undefined;

    return {
      id: row.id,
      feedbackCode: row.feedbackCode,
      title: row.title,
      description: row.description,
      category: row.category,
      department: row.department,
      assignedDepartment: row.assignedDepartment,
      academicYear: row.academicYear,
      priority: row.priority as Priority,
      isAnonymous: row.isAnonymous,
      status: row.status as FeedbackStatus,
      language: (row.language === 'kn' || row.language === 'hi' ? row.language : 'en') as LanguageCode,
      attachmentName: row.attachmentName,
      attachmentSize: row.attachmentSize,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      // Strictly mask student identity on anonymous feedback in ordinary admin views
      authorName: row.isAnonymous ? 'Anonymous Student' : (author?.fullName ?? null),
      authorEmail: row.isAnonymous ? null : (author?.email ?? null),
      analysis: analysisRow
        ? {
            id: analysisRow.id,
            feedbackId: analysisRow.feedbackId,
            sentiment: analysisRow.sentiment as Sentiment,
            sentimentConfidence: analysisRow.sentimentConfidence,
            detectedCategory: analysisRow.detectedCategory,
            summary: analysisRow.summary,
            urgencyLevel: analysisRow.urgencyLevel as 'Normal' | 'Elevated' | 'Critical',
            requiresHumanReview: analysisRow.requiresHumanReview,
            aiRecommendation: analysisRow.aiRecommendation,
            createdAt: analysisRow.createdAt.toISOString(),
          }
        : null,
      actions: rowActions.map((a) => ({
        id: a.id,
        feedbackId: a.feedbackId,
        adminId: a.adminId,
        adminName: a.adminName ?? 'Campus Administrator',
        action: a.action,
        remarks: a.remarks,
        previousStatus: a.previousStatus,
        newStatus: a.newStatus,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  });
}

// ============================================================================
// HEALTH CHECK & PUBLIC STATS
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    vercel: Boolean(process.env['VERCEL']),
    hasDatabaseUrl: Boolean(process.env['DATABASE_URL'] || process.env['POSTGRES_URL'] || process.env['SQL_HOST']),
    hasSessionSecret: Boolean(process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16),
    hasAdminPasscode: Boolean(process.env['ADMIN_PASSCODE']?.trim()),
    geminiConfigured: isGeminiConfigured(),
  });
});

app.get('/api/public/stats', async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(feedback).where(ne(feedback.status, 'Draft'));
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    const summary = computeAnalyticsSummary(hydrated);
    const positiveRate =
      summary.kpis.total > 0 ? Math.round((summary.kpis.positive / summary.kpis.total) * 100) : 0;

    res.json({
      totalFeedback: summary.kpis.total,
      resolvedCount: summary.kpis.resolved,
      resolutionRate: summary.kpis.resolutionRate,
      positiveRate,
      departmentCount: summary.departmentBreakdown.length,
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Failed to load public stats:', error);
    res.status(500).json({ error: 'Unable to load platform statistics right now.' });
  }
});

// ============================================================================
// AUTHENTICATION ROUTES (Firebase Auth + Server-Verified Email/Password)
// ============================================================================
const loginRateLimiter = createAuthRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 20 });
const registerRateLimiter = createAuthRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 10 });

const applyLoginRateLimit = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  loginRateLimiter.middleware(req, res, next);
};

const applyRegisterRateLimit = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  registerRateLimiter.middleware(req, res, next);
};

app.get('/api/auth/admin-status', async (_req, res) => {
  try {
    await ensureSeedData();
    const hasEnvPasscode = Boolean(process.env['ADMIN_PASSCODE']?.trim());
    const admins = await db.select().from(profiles).where(eq(profiles.role, 'admin'));
    const hasClaimedAdmin = isAdminSetupClaimed(admins);
    res.json({
      needsClaim: !hasEnvPasscode && !hasClaimedAdmin,
      hasEnvPasscode,
    });
  } catch (error) {
    console.error('Failed to check admin status:', error);
    res.status(500).json({ error: 'Unable to check administrator setup status.' });
  }
});

app.post('/api/auth/register', applyRegisterRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const fullName = String(req.body?.fullName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const department = String(req.body?.department ?? 'CSE').trim();
    const academicYear = String(req.body?.academicYear ?? 'Year 3 (Junior)').trim();

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid university email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
      res.status(400).json({ error: 'Please select a valid academic department.' });
      return;
    }
    if (!ACADEMIC_YEARS.includes(academicYear as (typeof ACADEMIC_YEARS)[number])) {
      res.status(400).json({ error: 'Please select a valid academic year.' });
      return;
    }

    const existing = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const uid = `local-${crypto.randomUUID()}`;

    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        fullName,
        email,
        passwordHash,
        // Never accept role from client registration payload
        role: 'student',
        department,
        academicYear,
      })
      .returning();

    const token = createSessionToken(created);
    res.status(201).json({
      token,
      profile: serializeProfile(created),
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Student registration error:', error);
    res.status(500).json({ error: 'Could not complete registration. Please try again.' });
  }
});

app.post('/api/auth/claim-admin', applyLoginRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const hasEnvPasscode = Boolean(process.env['ADMIN_PASSCODE']?.trim());
    if (hasEnvPasscode) {
      res.status(403).json({ error: 'Admin access is managed by server environment configuration.' });
      return;
    }

    const existingAdmins = await db.select().from(profiles).where(eq(profiles.role, 'admin'));
    if (isAdminSetupClaimed(existingAdmins)) {
      res.status(403).json({ error: 'Administrator credentials have already been claimed. Please sign in.' });
      return;
    }

    const fullName = String(req.body?.fullName ?? '').trim() || 'Campus Administrator';
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Administrator name must be between 2 and 100 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid administrator email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const existingByEmail = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);

    let adminProfile: typeof profiles.$inferSelect;
    if (existingByEmail[0]) {
      if (existingByEmail[0].role !== 'admin') {
        res.status(409).json({
          error: 'An account with this email already exists as a student. Use a different administrator email.',
        });
        return;
      }
      const [updated] = await db
        .update(profiles)
        .set({
          uid: existingByEmail[0].uid.startsWith('seed-')
            ? `admin-${crypto.randomUUID()}`
            : existingByEmail[0].uid,
          fullName,
          passwordHash,
          role: 'admin',
          department: 'General Administration',
        })
        .where(eq(profiles.id, existingByEmail[0].id))
        .returning();
      adminProfile = updated;
    } else {
      const [created] = await db
        .insert(profiles)
        .values({
          uid: `admin-${crypto.randomUUID()}`,
          fullName,
          email,
          passwordHash,
          role: 'admin',
          department: 'General Administration',
          academicYear: 'Postgraduate / PhD',
        })
        .returning();
      adminProfile = created;
    }

    const token = createSessionToken(adminProfile);
    res.status(201).json({
      token,
      profile: serializeProfile(adminProfile),
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Admin claim failed:', error);
    res.status(500).json({ error: 'Failed to set up administrator account.' });
  }
});

app.post('/api/auth/login', applyLoginRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const portal = req.body?.portal === 'admin' ? 'admin' : 'student';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const envAdminPasscode = process.env['ADMIN_PASSCODE']?.trim();
    if (portal === 'admin' && envAdminPasscode && timingSafeEqualStrings(password, envAdminPasscode)) {
      const existing = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
      let adminProfile = existing[0];
      if (!adminProfile) {
        if (email !== INITIAL_ADMIN_EMAIL.toLowerCase()) {
          res.status(403).json({
            error: 'No administrator account exists for this email. Ask an existing administrator to add your email in Settings.',
          });
          return;
        }
        const [created] = await db
          .insert(profiles)
          .values({
            uid: `admin-${crypto.randomUUID()}`,
            fullName: email.split('@')[0],
            email,
            role: 'admin',
            department: 'General Administration',
            academicYear: 'Postgraduate / PhD',
          })
          .returning();
        adminProfile = created;
      } else if (adminProfile.role !== 'admin') {
        res.status(403).json({ error: 'This email does not hold administrator privileges.' });
        return;
      }
      const token = createSessionToken(adminProfile);
      res.json({
        token,
        profile: serializeProfile(adminProfile),
        geminiConfigured: isGeminiConfigured(),
      });
      return;
    }

    const rows = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (portal === 'admin' && user.role !== 'admin') {
      res.status(403).json({ error: 'This account does not have administrator access.' });
      return;
    }

    const token = createSessionToken(user);
    res.json({
      token,
      profile: serializeProfile(user),
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Authentication failed. Please try again.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    res.json({
      profile: {
        ...req.profile!,
        createdAt: req.profile!.createdAt.toISOString(),
      },
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Auth me error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName ?? req.profile!.fullName).trim();
    const department = String(req.body?.department ?? req.profile!.department).trim();
    const academicYear = String(req.body?.academicYear ?? req.profile!.academicYear).trim();
    const preferredLanguage =
      req.body?.preferredLanguage === 'kn' || req.body?.preferredLanguage === 'hi'
        ? req.body.preferredLanguage
        : 'en';
    const emailNotifications =
      typeof req.body?.emailNotifications === 'boolean'
        ? req.body.emailNotifications
        : req.profile!.emailNotifications;

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
      res.status(400).json({ error: 'Please select a valid academic department.' });
      return;
    }
    if (!ACADEMIC_YEARS.includes(academicYear as (typeof ACADEMIC_YEARS)[number])) {
      res.status(400).json({ error: 'Please select a valid academic year.' });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        fullName,
        department,
        academicYear,
        preferredLanguage,
        emailNotifications,
      })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    res.json({ profile: serializeProfile(updated) });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Failed to update profile settings.' });
  }
});

app.patch('/api/auth/password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const rows = await db.select().from(profiles).where(eq(profiles.id, req.profile!.id)).limit(1);
    const user = rows[0];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Please enter your current password to confirm this change.' });
        return;
      }
      const matches = await verifyPassword(currentPassword, user.passwordHash);
      if (!matches) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const nextHash = await hashPassword(newPassword);
    const [updated] = await db
      .update(profiles)
      .set({ passwordHash: nextHash })
      .where(eq(profiles.id, user.id))
      .returning();

    res.json({
      profile: serializeProfile(updated),
      message: user.passwordHash
        ? 'Your password has been updated.'
        : 'Password login has been enabled for your account.',
    });
  } catch (error) {
    console.error('Password update failed:', error);
    res.status(500).json({ error: 'Unable to update password right now.' });
  }
});

function serializeAdminSummary(row: typeof profiles.$inferSelect) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    department: row.department,
    hasPassword: Boolean(row.passwordHash),
    isPrimaryOwner: row.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase(),
    createdAt: row.createdAt.toISOString(),
  };
}

app.get('/api/admin/admins', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.role, 'admin'))
      .orderBy(profiles.createdAt);

    res.json({
      admins: rows.map(serializeAdminSummary),
      envPasscodeActive: Boolean(process.env['ADMIN_PASSCODE']?.trim()),
      primaryOwnerEmail: INITIAL_ADMIN_EMAIL,
    });
  } catch (error) {
    console.error('Failed to list admins:', error);
    res.status(500).json({ error: 'Unable to load administrator accounts.' });
  }
});

app.post('/api/admin/admins', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const fullName = String(req.body?.fullName ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const department = String(req.body?.department ?? 'General Administration').trim() || 'General Administration';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    if (password && (password.length < 8 || password.length > 128)) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const existing = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    const passwordHash = password ? await hashPassword(password) : undefined;

    if (existing[0]) {
      const target = existing[0];
      const [updated] = await db
        .update(profiles)
        .set({
          fullName: fullName.length >= 2 ? fullName.slice(0, 100) : target.fullName,
          role: 'admin',
          department,
          ...(passwordHash ? { passwordHash } : {}),
        })
        .where(eq(profiles.id, target.id))
        .returning();

      res.status(200).json({
        admin: serializeAdminSummary(updated),
        message: target.role === 'admin' ? 'Administrator details updated.' : 'Existing account promoted to Administrator.',
      });
      return;
    }

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
      res.status(400).json({ error: 'Please select a valid academic department.' });
      return;
    }
    if (!passwordHash) {
      res.status(400).json({ error: 'Please set an initial password (at least 8 characters) for a new admin account.' });
      return;
    }

    const [created] = await db
      .insert(profiles)
      .values({
        uid: `admin-${crypto.randomUUID()}`,
        fullName,
        email,
        passwordHash,
        role: 'admin',
        department,
        academicYear: 'Postgraduate / PhD',
      })
      .returning();

    res.status(201).json({
      admin: serializeAdminSummary(created),
      message: 'New administrator account created.',
    });
  } catch (error) {
    console.error('Failed to add admin:', error);
    res.status(500).json({ error: 'Unable to add administrator account.' });
  }
});

app.patch('/api/admin/admins/:id/credentials', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid administrator ID.' });
      return;
    }

    const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
    const target = rows[0];
    if (!target || target.role !== 'admin') {
      res.status(404).json({ error: 'Administrator account not found.' });
      return;
    }

    const nextEmailRaw = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : target.email;
    const nextPassword = String(req.body?.password ?? '');
    const nextNameRaw = req.body?.fullName !== undefined ? String(req.body.fullName).trim() : target.fullName;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmailRaw)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (nextNameRaw.length < 2 || nextNameRaw.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (nextPassword && (nextPassword.length < 8 || nextPassword.length > 128)) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    if (nextEmailRaw !== target.email) {
      if (target.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
        res.status(400).json({
          error: 'The primary Google owner email cannot be renamed here. You can still set or change its password, or add a new admin email.',
        });
        return;
      }
      const conflict = await db.select().from(profiles).where(eq(profiles.email, nextEmailRaw)).limit(1);
      if (conflict[0] && conflict[0].id !== target.id) {
        res.status(409).json({ error: 'That email address is already used by another account.' });
        return;
      }
    }

    const passwordHash = nextPassword ? await hashPassword(nextPassword) : undefined;
    const [updated] = await db
      .update(profiles)
      .set({
        fullName: nextNameRaw,
        email: nextEmailRaw,
        ...(passwordHash ? { passwordHash } : {}),
      })
      .where(eq(profiles.id, target.id))
      .returning();

    res.json({
      admin: serializeAdminSummary(updated),
      updatedSelf: updated.id === req.profile!.id ? serializeProfile(updated) : undefined,
      message: 'Administrator login credentials updated.',
    });
  } catch (error) {
    console.error('Failed to update admin credentials:', error);
    res.status(500).json({ error: 'Unable to update administrator credentials.' });
  }
});

app.delete('/api/admin/admins/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid administrator ID.' });
      return;
    }

    if (id === req.profile!.id) {
      res.status(400).json({ error: 'You cannot revoke your own administrator access while signed in.' });
      return;
    }

    const allAdmins = await db.select().from(profiles).where(eq(profiles.role, 'admin'));
    const target = allAdmins.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Administrator account not found.' });
      return;
    }

    if (target.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
      res.status(403).json({ error: 'The primary owner account cannot have administrator access revoked.' });
      return;
    }

    if (allAdmins.length <= 1) {
      res.status(400).json({ error: 'At least one administrator account must remain active.' });
      return;
    }

    await db.update(profiles).set({ role: 'student' }).where(eq(profiles.id, target.id));
    res.json({ ok: true, message: `Administrator access revoked for ${target.email}.` });
  } catch (error) {
    console.error('Failed to revoke admin:', error);
    res.status(500).json({ error: 'Unable to revoke administrator access.' });
  }
});

// ============================================================================
// STUDENT PORTAL ROUTES
// ============================================================================
app.get('/api/student/campus-summary', requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const [latestReport] = await db
      .select()
      .from(aiReports)
      .orderBy(desc(aiReports.createdAt))
      .limit(1);

    const allSubmitted = await db.select().from(feedback).where(ne(feedback.status, 'Draft'));
    const hydrated = await hydrateFeedbackRows(allSubmitted, { includeAuthorForNonAnonymous: false });
    const summary = computeAnalyticsSummary(hydrated);

    res.json({
      executiveSummary:
        latestReport?.executiveSummary ??
        'No campus AI synthesis has been generated yet. Submit feedback to contribute to campus insights.',
      updatedAt: latestReport?.createdAt.toISOString() ?? null,
      totalCampusReports: summary.kpis.total,
      positivePercentage:
        summary.kpis.total > 0 ? Math.round((summary.kpis.positive / summary.kpis.total) * 100) : 0,
      resolvedCount: summary.kpis.resolved,
      resolutionRate: summary.kpis.resolutionRate,
    });
  } catch (error) {
    console.error('Failed to load campus summary:', error);
    res.status(500).json({ error: 'Failed to load campus summary.' });
  }
});

app.get('/api/student/feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const profileId = req.profile!.id;

    // Fetch student's anonymous feedback IDs via private ownership mapping
    const anonLinks = await db
      .select({ feedbackId: anonymousOwnership.feedbackId })
      .from(anonymousOwnership)
      .where(eq(anonymousOwnership.profileId, profileId));
    const anonIds = anonLinks.map((a) => a.feedbackId);

    const rows =
      anonIds.length > 0
        ? await db
            .select()
            .from(feedback)
            .where(or(eq(feedback.userId, profileId), inArray(feedback.id, anonIds)))
            .orderBy(desc(feedback.createdAt))
        : await db
            .select()
            .from(feedback)
            .where(eq(feedback.userId, profileId))
            .orderBy(desc(feedback.createdAt));

    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error('Failed to fetch student feedback:', error);
    res.status(500).json({ error: 'Unable to load your feedback history.' });
  }
});

async function runSingleAiAnalysisAndNotify(
  row: typeof feedback.$inferSelect,
): Promise<{ aiStatus: 'analyzed' | 'unconfigured' | 'failed'; aiMessage?: string }> {
  if (!isGeminiConfigured()) {
    return {
      aiStatus: 'unconfigured',
      aiMessage: 'Gemini API key is not configured on the server; feedback saved without AI analysis.',
    };
  }

  try {
    const result = await analyzeSingleFeedbackWithGemini({
      title: row.title,
      description: row.description,
      category: row.category,
      department: row.department,
      priority: row.priority,
      language: (row.language === 'kn' || row.language === 'hi' ? row.language : 'en') as LanguageCode,
    });

    await db
      .insert(aiAnalysis)
      .values({
        feedbackId: row.id,
        sentiment: result.sentiment,
        sentimentConfidence: result.sentimentConfidence,
        detectedCategory: result.detectedCategory,
        summary: result.summary,
        urgencyLevel: result.urgencyLevel,
        requiresHumanReview: result.requiresHumanReview,
        aiRecommendation: result.aiRecommendation,
      })
      .onConflictDoUpdate({
        target: aiAnalysis.feedbackId,
        set: {
          sentiment: result.sentiment,
          sentimentConfidence: result.sentimentConfidence,
          detectedCategory: result.detectedCategory,
          summary: result.summary,
          urgencyLevel: result.urgencyLevel,
          requiresHumanReview: result.requiresHumanReview,
          aiRecommendation: result.aiRecommendation,
        },
      });

    // Notify admins if AI flagged critical urgency or human review
    if (result.urgencyLevel === 'Critical' || result.requiresHumanReview || row.priority === 'Urgent') {
      await db.insert(notifications).values({
        recipientRole: 'admin',
        feedbackId: row.id,
        type: 'urgent_alert',
        title: `Urgent Feedback Flagged: ${row.feedbackCode}`,
        message: `${row.department} · ${result.detectedCategory} — flagged for immediate human review.`,
      });
    }

    // Check for repeated issues in same department + category over recent submissions
    const similarRows = await db
      .select({ id: feedback.id })
      .from(feedback)
      .where(
        and(
          eq(feedback.department, row.department),
          eq(feedback.category, row.category),
          ne(feedback.status, 'Draft'),
          ne(feedback.status, 'Resolved'),
        ),
      );

    if (similarRows.length >= 3) {
      await db.insert(notifications).values({
        recipientRole: 'admin',
        feedbackId: row.id,
        type: 'repeated_issue',
        title: `Repeated Issue Alert: ${row.category} (${row.department})`,
        message: `${similarRows.length} open reports now cite ${row.category} issues in ${row.department}.`,
      });
    }

    return { aiStatus: 'analyzed' };
  } catch (error) {
    console.error('Gemini single feedback analysis failed:', error);
    const msg =
      error instanceof GeminiConfigError
        ? error.message
        : 'AI analysis temporarily failed; your feedback was safely saved and can be analyzed later.';
    return { aiStatus: error instanceof GeminiConfigError ? 'unconfigured' : 'failed', aiMessage: msg };
  }
}

app.post('/api/student/feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const isDraft = Boolean(req.body?.isDraft);
    const validation = validateFeedbackInput(req.body, isDraft);

    if (!validation.valid) {
      res.status(400).json({ error: 'Validation failed.', errors: validation.errors });
      return;
    }

    const isAnonymous = Boolean(req.body?.isAnonymous);
    const language: LanguageCode =
      req.body?.language === 'kn' || req.body?.language === 'hi' ? req.body.language : 'en';
    const attachmentName = req.body?.attachmentName ? String(req.body.attachmentName).slice(0, 160) : null;
    const attachmentSize =
      typeof req.body?.attachmentSize === 'number' && Number.isFinite(req.body.attachmentSize)
        ? Math.max(0, Math.min(25_000_000, Math.round(req.body.attachmentSize)))
        : null;

    const feedbackCode = generateFeedbackCode();
    const status: FeedbackStatus = isDraft ? 'Draft' : 'Pending';

    const [created] = await db
      .insert(feedback)
      .values({
        feedbackCode,
        // Keep feedback.user_id strictly NULL for anonymous submissions
        userId: isAnonymous ? null : req.profile!.id,
        title: String(req.body.title).trim(),
        description: String(req.body.description ?? '').trim(),
        category: String(req.body.category),
        department: String(req.body.department),
        assignedDepartment: String(req.body.department),
        academicYear: String(req.body.academicYear),
        priority: String(req.body.priority),
        isAnonymous,
        status,
        language,
        attachmentName,
        attachmentSize,
      })
      .returning();

    if (isAnonymous) {
      await db.insert(anonymousOwnership).values({
        feedbackId: created.id,
        profileId: req.profile!.id,
      });
    }

    let aiResult: { aiStatus: 'analyzed' | 'unconfigured' | 'failed' | 'skipped'; aiMessage?: string } = {
      aiStatus: 'skipped',
    };

    if (!isDraft) {
      await db.insert(notifications).values([
        {
          recipientId: req.profile!.id,
          recipientRole: 'student',
          feedbackId: created.id,
          type: 'submitted',
          title: `Feedback Submitted (${created.feedbackCode})`,
          message: `Your ${created.isAnonymous ? 'anonymous ' : ''}report "${created.title}" has been received.`,
        },
        {
          recipientRole: 'admin',
          feedbackId: created.id,
          type: created.priority === 'Urgent' ? 'urgent_alert' : 'submitted',
          title:
            created.priority === 'Urgent'
              ? `Urgent Report Received (${created.feedbackCode})`
              : `New Feedback Submitted (${created.feedbackCode})`,
          message: `${created.department} · ${created.category} — "${created.title}"`,
        },
      ]);

      aiResult = await runSingleAiAnalysisAndNotify(created);
    }

    const [hydrated] = await hydrateFeedbackRows([created], { includeAuthorForNonAnonymous: false });
    res.status(201).json({
      feedback: hydrated,
      ...aiResult,
    });
  } catch (error) {
    console.error('Failed to create feedback:', error);
    res.status(500).json({ error: 'Unable to save feedback right now.' });
  }
});

async function verifyStudentOwnership(feedbackId: number, profileId: number) {
  const rows = await db.select().from(feedback).where(eq(feedback.id, feedbackId)).limit(1);
  const item = rows[0];
  if (!item) return { item: null, owned: false };

  if (item.userId === profileId) {
    return { item, owned: true };
  }

  if (item.isAnonymous) {
    const anon = await db
      .select()
      .from(anonymousOwnership)
      .where(and(eq(anonymousOwnership.feedbackId, feedbackId), eq(anonymousOwnership.profileId, profileId)))
      .limit(1);
    return { item, owned: Boolean(anon[0]) };
  }

  return { item, owned: false };
}

app.patch('/api/student/feedback/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }

    const { item, owned } = await verifyStudentOwnership(id, req.profile!.id);
    if (!item || !owned) {
      res.status(404).json({ error: 'Feedback not found.' });
      return;
    }

    if (!canStudentModifyFeedback(item.status as FeedbackStatus)) {
      res.status(403).json({ error: 'Submitted feedback can no longer be edited. Only drafts may be modified.' });
      return;
    }

    const publish = Boolean(req.body?.publish);
    const validation = validateFeedbackInput(req.body, !publish);
    if (!validation.valid) {
      res.status(400).json({ error: 'Validation failed.', errors: validation.errors });
      return;
    }

    const isAnonymous = Boolean(req.body?.isAnonymous);
    const language: LanguageCode =
      req.body?.language === 'kn' || req.body?.language === 'hi' ? req.body.language : 'en';

    const [updated] = await db
      .update(feedback)
      .set({
        userId: isAnonymous ? null : req.profile!.id,
        title: String(req.body.title).trim(),
        description: String(req.body.description ?? '').trim(),
        category: String(req.body.category),
        department: String(req.body.department),
        assignedDepartment: String(req.body.department),
        academicYear: String(req.body.academicYear),
        priority: String(req.body.priority),
        isAnonymous,
        language,
        status: publish ? 'Pending' : 'Draft',
        updatedAt: new Date(),
      })
      .where(eq(feedback.id, id))
      .returning();

    if (isAnonymous) {
      await db
        .insert(anonymousOwnership)
        .values({ feedbackId: id, profileId: req.profile!.id })
        .onConflictDoNothing();
    } else {
      await db.delete(anonymousOwnership).where(eq(anonymousOwnership.feedbackId, id));
    }

    let aiResult: { aiStatus: 'analyzed' | 'unconfigured' | 'failed' | 'skipped'; aiMessage?: string } = {
      aiStatus: 'skipped',
    };

    if (publish) {
      await db.insert(notifications).values([
        {
          recipientId: req.profile!.id,
          recipientRole: 'student',
          feedbackId: updated.id,
          type: 'submitted',
          title: `Draft Submitted (${updated.feedbackCode})`,
          message: `Your report "${updated.title}" has been submitted for review.`,
        },
        {
          recipientRole: 'admin',
          feedbackId: updated.id,
          type: updated.priority === 'Urgent' ? 'urgent_alert' : 'submitted',
          title: `New Feedback Submitted (${updated.feedbackCode})`,
          message: `${updated.department} · ${updated.category} — "${updated.title}"`,
        },
      ]);
      aiResult = await runSingleAiAnalysisAndNotify(updated);
    }

    const [hydrated] = await hydrateFeedbackRows([updated], { includeAuthorForNonAnonymous: false });
    res.json({ feedback: hydrated, ...aiResult });
  } catch (error) {
    console.error('Failed to update student draft:', error);
    res.status(500).json({ error: 'Unable to update draft.' });
  }
});

app.delete('/api/student/feedback/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }

    const { item, owned } = await verifyStudentOwnership(id, req.profile!.id);
    if (!item || !owned) {
      res.status(404).json({ error: 'Feedback not found.' });
      return;
    }

    if (!canStudentModifyFeedback(item.status as FeedbackStatus)) {
      res.status(403).json({ error: 'Only draft feedback can be deleted.' });
      return;
    }

    await db.delete(feedback).where(eq(feedback.id, id));
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('Failed to delete student draft:', error);
    res.status(500).json({ error: 'Unable to delete draft.' });
  }
});

// ============================================================================
// ADMIN DASHBOARD, FEEDBACK MANAGEMENT & AI SUMMARISER ROUTES
// ============================================================================
app.get('/api/admin/feedback', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(feedback)
      .where(ne(feedback.status, 'Draft'))
      .orderBy(desc(feedback.createdAt));

    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: true });
    const analytics = computeAnalyticsSummary(hydrated);

    res.json({
      feedback: hydrated,
      analytics,
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Failed to load admin feedback:', error);
    res.status(500).json({ error: 'Unable to load feedback records.' });
  }
});

app.patch('/api/admin/feedback/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }

    const existingRows = await db.select().from(feedback).where(eq(feedback.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing || existing.status === 'Draft') {
      res.status(404).json({ error: 'Feedback record not found.' });
      return;
    }

    const newStatus = String(req.body?.status ?? existing.status);
    if (!ADMIN_STATUS_OPTIONS.includes(newStatus as (typeof ADMIN_STATUS_OPTIONS)[number])) {
      res.status(400).json({ error: 'Invalid resolution status.' });
      return;
    }

    const assignedDepartment = String(req.body?.assignedDepartment ?? existing.assignedDepartment ?? existing.department);
    const remarks = String(req.body?.remarks ?? '').trim().slice(0, 1000);
    const actionLabel =
      newStatus !== existing.status
        ? `Status changed from ${existing.status} to ${newStatus}`
        : assignedDepartment !== existing.assignedDepartment
          ? `Assigned to ${assignedDepartment}`
          : 'Administrative remark added';

    const [updated] = await db
      .update(feedback)
      .set({
        status: newStatus,
        assignedDepartment,
        updatedAt: new Date(),
      })
      .where(eq(feedback.id, id))
      .returning();

    await db.insert(adminActions).values({
      feedbackId: id,
      adminId: req.profile!.id,
      action: actionLabel,
      remarks,
      previousStatus: existing.status,
      newStatus,
    });

    // Notify student owner without exposing anonymous identity to the admin response
    let studentRecipientId = existing.userId;
    if (!studentRecipientId && existing.isAnonymous) {
      const anonRow = await db
        .select({ profileId: anonymousOwnership.profileId })
        .from(anonymousOwnership)
        .where(eq(anonymousOwnership.feedbackId, id))
        .limit(1);
      studentRecipientId = anonRow[0]?.profileId ?? null;
    }

    if (studentRecipientId) {
      const notifType =
        newStatus === 'Resolved'
          ? 'resolved'
          : remarks
            ? 'admin_response'
            : 'status_updated';
      await db.insert(notifications).values({
        recipientId: studentRecipientId,
        recipientRole: 'student',
        feedbackId: id,
        type: notifType,
        title:
          newStatus === 'Resolved'
            ? `Feedback Resolved (${existing.feedbackCode})`
            : `Status Updated: ${newStatus} (${existing.feedbackCode})`,
        message: remarks
          ? `Admin response on "${existing.title}": ${remarks}`
          : `Your report "${existing.title}" is now marked ${newStatus} (${assignedDepartment}).`,
      });
    }

    const [hydrated] = await hydrateFeedbackRows([updated], { includeAuthorForNonAnonymous: true });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error('Admin feedback update failed:', error);
    res.status(500).json({ error: 'Unable to update feedback status.' });
  }
});

app.get('/api/admin/feedback/export.csv', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(feedback)
      .where(ne(feedback.status, 'Draft'))
      .orderBy(desc(feedback.createdAt));

    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    const csv = serializeFeedbackToCsv(hydrated);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="scholarflow-feedback-export.csv"');
    res.send(csv);
  } catch (error) {
    console.error('CSV export failed:', error);
    res.status(500).json({ error: 'Unable to export feedback CSV.' });
  }
});

app.post('/api/admin/ai/analyze/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }

    const rows = await db.select().from(feedback).where(eq(feedback.id, id)).limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'Feedback not found.' });
      return;
    }

    const result = await runSingleAiAnalysisAndNotify(row);
    if (result.aiStatus !== 'analyzed') {
      res.status(result.aiStatus === 'unconfigured' ? 503 : 502).json({
        error: result.aiMessage ?? 'AI analysis failed.',
        code: result.aiStatus,
      });
      return;
    }

    const [hydrated] = await hydrateFeedbackRows([row], { includeAuthorForNonAnonymous: true });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error('Single AI analysis route failed:', error);
    res.status(500).json({ error: 'Failed to analyze feedback with Gemini AI.' });
  }
});

app.get('/api/admin/ai/reports', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const [reportRows, clusterRows] = await Promise.all([
      db.select().from(aiReports).orderBy(desc(aiReports.createdAt)).limit(12),
      db.select().from(issueGroups).orderBy(desc(issueGroups.reportCount), desc(issueGroups.updatedAt)),
    ]);

    const reports = reportRows.map((r) => ({
      id: r.id,
      reportType: r.reportType as 'executive' | 'weekly' | 'monthly',
      language: r.language as LanguageCode,
      departmentFilter: r.departmentFilter,
      executiveSummary: r.executiveSummary,
      departmentSummaries: JSON.parse(r.departmentSummariesJson),
      topIssues: JSON.parse(r.topIssuesJson),
      recommendations: JSON.parse(r.recommendationsJson),
      improvementTrends: r.improvementTrends,
      unresolvedProblems: JSON.parse(r.unresolvedProblemsJson),
      feedbackCount: r.feedbackCount,
      createdAt: r.createdAt.toISOString(),
    }));

    const clusters = clusterRows.map((c) => ({
      id: c.id,
      issueTitle: c.issueTitle,
      issueDescription: c.issueDescription,
      category: c.category,
      department: c.department,
      reportCount: c.reportCount,
      priority: c.priority as Priority,
      status: c.status,
      aiRecommendation: c.aiRecommendation,
      language: c.language as LanguageCode,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    res.json({
      reports,
      clusters,
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (error) {
    console.error('Failed to load AI reports:', error);
    res.status(500).json({ error: 'Unable to load saved AI reports.' });
  }
});

app.post('/api/admin/ai/summarize', requireAuth, requireAdmin, async (req, res) => {
  try {
    await ensureSeedData();
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live Gemini AI summarisation.',
        code: 'unconfigured',
      });
      return;
    }

    const reportType =
      req.body?.reportType === 'weekly' || req.body?.reportType === 'monthly'
        ? req.body.reportType
        : 'executive';
    const language: LanguageCode =
      req.body?.language === 'kn' || req.body?.language === 'hi' ? req.body.language : 'en';
    const departmentFilter = String(req.body?.department ?? 'All');

    let rows = await db
      .select()
      .from(feedback)
      .where(ne(feedback.status, 'Draft'))
      .orderBy(desc(feedback.createdAt));

    if (departmentFilter !== 'All') {
      rows = rows.filter((r) => r.department === departmentFilter);
    }

    if (reportType === 'weekly') {
      const cutoff = Date.now() - 7 * 86400000;
      const recent = rows.filter((r) => r.createdAt.getTime() >= cutoff);
      if (recent.length > 0) rows = recent;
    } else if (reportType === 'monthly') {
      const cutoff = Date.now() - 30 * 86400000;
      const recent = rows.filter((r) => r.createdAt.getTime() >= cutoff);
      if (recent.length > 0) rows = recent;
    }

    if (rows.length === 0) {
      res.status(400).json({ error: 'No submitted feedback matches the selected filters to summarize.' });
      return;
    }

    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });

    const synthesis = await generateBatchSummaryWithGemini({
      reportType,
      language,
      departmentFilter,
      records: hydrated.map((item) => ({
        feedbackCode: item.feedbackCode,
        title: item.title,
        description: item.description,
        category: item.category,
        department: item.department,
        priority: item.priority,
        status: item.status,
        sentiment: item.analysis?.sentiment,
        createdAt: item.createdAt,
      })),
    });

    // Save generated report
    const [savedReport] = await db
      .insert(aiReports)
      .values({
        reportType,
        language,
        departmentFilter,
        executiveSummary: synthesis.executiveSummary,
        departmentSummariesJson: JSON.stringify(synthesis.departmentSummaries),
        topIssuesJson: JSON.stringify(
          synthesis.issueClusters.map((c) => ({
            title: c.issueTitle,
            category: c.category,
            department: c.department,
            reportCount: c.reportCount,
            priority: c.priority,
            recommendation: c.aiRecommendation,
          })),
        ),
        recommendationsJson: JSON.stringify(synthesis.recommendations),
        improvementTrends: synthesis.improvementTrends,
        unresolvedProblemsJson: JSON.stringify(synthesis.unresolvedProblems),
        feedbackCount: hydrated.length,
      })
      .returning();

    // Refresh issue_groups for this language/scope when clusters were returned
    if (synthesis.issueClusters.length > 0) {
      await db.delete(issueGroups).where(eq(issueGroups.language, language));
      await db.insert(issueGroups).values(
        synthesis.issueClusters.map((c) => ({
          issueTitle: c.issueTitle,
          issueDescription: c.issueDescription,
          category: c.category,
          department: c.department,
          reportCount: c.reportCount,
          priority: c.priority,
          status: 'Open',
          aiRecommendation: c.aiRecommendation,
          language,
        })),
      );
    }

    const clusters = await db
      .select()
      .from(issueGroups)
      .orderBy(desc(issueGroups.reportCount), desc(issueGroups.updatedAt));

    res.status(201).json({
      report: {
        id: savedReport.id,
        reportType: savedReport.reportType,
        language: savedReport.language,
        departmentFilter: savedReport.departmentFilter,
        executiveSummary: savedReport.executiveSummary,
        departmentSummaries: synthesis.departmentSummaries,
        topIssues: synthesis.issueClusters.map((c) => ({
          title: c.issueTitle,
          category: c.category,
          department: c.department,
          reportCount: c.reportCount,
          priority: c.priority,
          recommendation: c.aiRecommendation,
        })),
        recommendations: synthesis.recommendations,
        improvementTrends: synthesis.improvementTrends,
        unresolvedProblems: synthesis.unresolvedProblems,
        feedbackCount: savedReport.feedbackCount,
        createdAt: savedReport.createdAt.toISOString(),
      },
      clusters: clusters.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Batch AI summarisation failed:', error);
    if (error instanceof GeminiConfigError) {
      res.status(503).json({ error: error.message, code: 'unconfigured' });
      return;
    }
    if (error instanceof GeminiApiError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to save the generated AI summary. Please try again.' });
  }
});

// ============================================================================
// NOTIFICATIONS ROUTES
// ============================================================================
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const profile = req.profile!;
    const rows =
      profile.role === 'admin'
        ? await db
            .select()
            .from(notifications)
            .where(or(eq(notifications.recipientRole, 'admin'), eq(notifications.recipientId, profile.id)))
            .orderBy(desc(notifications.createdAt))
            .limit(30)
        : await db
            .select()
            .from(notifications)
            .where(eq(notifications.recipientId, profile.id))
            .orderBy(desc(notifications.createdAt))
            .limit(30);

    res.json({
      notifications: rows.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to load notifications:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }

    const profile = req.profile!;
    const condition =
      profile.role === 'admin'
        ? and(
            eq(notifications.id, id),
            or(eq(notifications.recipientRole, 'admin'), eq(notifications.recipientId, profile.id)),
          )
        : and(eq(notifications.id, id), eq(notifications.recipientId, profile.id));

    await db.update(notifications).set({ isRead: true }).where(condition);
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const condition =
      profile.role === 'admin'
        ? or(eq(notifications.recipientRole, 'admin'), eq(notifications.recipientId, profile.id))
        : eq(notifications.recipientId, profile.id);

    await db.update(notifications).set({ isRead: true }).where(condition);
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled Express error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE & PRODUCTION STATIC SERVING
// ============================================================================
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScholarFlow AI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env['VERCEL']) {
  startServer();
}

export { app };
export default app;
