import fs from 'node:fs';
import path from 'node:path';

function resolveFirebaseProjectId(): string {
  const fromEnv = process.env['FIREBASE_PROJECT_ID']?.trim();
  if (fromEnv) return fromEnv;

  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    new URL('../../firebase-applet-config.json', import.meta.url),
  ];

  for (const candidate of candidates) {
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    } catch {
      // Try next location or fallback
    }
  }

  return 'optimistic-acolyte-r6gf7';
}

export async function verifyFirebaseIdToken(token: string) {
  const [{ initializeApp, getApps, getApp }, { getAuth }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/auth'),
  ]);

  const adminApp = getApps().length
    ? getApp()
    : initializeApp({
        projectId: resolveFirebaseProjectId(),
      });

  return getAuth(adminApp).verifyIdToken(token);
}
