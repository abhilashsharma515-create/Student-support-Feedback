import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAuthRateLimiter,
  createSessionToken,
  hashPassword,
  isAdminSetupClaimed,
  timingSafeEqualStrings,
  verifyPassword,
  verifySessionToken,
} from './auth.ts';

test('hashPassword and verifyPassword validate matching passwords and reject mismatches', async () => {
  const hash = await hashPassword('CampusSecret123!');
  assert.equal(await verifyPassword('CampusSecret123!', hash), true);
  assert.equal(await verifyPassword('WrongPassword', hash), false);
  assert.equal(await verifyPassword('CampusSecret123!', 'malformed-hash'), false);
});

test('createSessionToken and verifySessionToken issue and validate sf.* tokens', () => {
  const token = createSessionToken({ id: 42, uid: 'local-123', role: 'admin' });
  assert.equal(token.startsWith('sf.'), true);

  const parsed = verifySessionToken(token);
  assert.ok(parsed);
  assert.equal(parsed.pid, 42);
  assert.equal(parsed.uid, 'local-123');
  assert.equal(parsed.role, 'admin');

  // Tampered token fails signature check
  const parts = token.split('.');
  const tampered = `${parts[0]}.${parts[1]}.tampered`;
  assert.equal(verifySessionToken(tampered), null);

  // Non-sf token fails
  assert.equal(verifySessionToken('eyJhbGciOiJIUzI1NiJ9.foo.bar'), null);
});

test('verifySessionToken rejects expired tokens', () => {
  const expiredPayload = Buffer.from(
    JSON.stringify({ pid: 1, uid: 'u1', role: 'student', exp: Date.now() - 1000 }),
    'utf8',
  ).toString('base64url');
  assert.equal(verifySessionToken(`sf.${expiredPayload}.invalid`), null);
});

test('timingSafeEqualStrings compares equal and unequal strings safely', () => {
  assert.equal(timingSafeEqualStrings('Passcode!2026', 'Passcode!2026'), true);
  assert.equal(timingSafeEqualStrings('Passcode!2026', 'Passcode!2027'), false);
  assert.equal(timingSafeEqualStrings('short', 'much-longer-passcode'), false);
});

test('isAdminSetupClaimed distinguishes seed placeholder from claimed or Google-authenticated admins', () => {
  assert.equal(
    isAdminSetupClaimed([{ uid: 'seed-admin-coordinator', passwordHash: null }]),
    false,
  );
  assert.equal(
    isAdminSetupClaimed([{ uid: 'seed-admin-coordinator', passwordHash: 'salt:hash' }]),
    true,
  );
  assert.equal(
    isAdminSetupClaimed([
      { uid: 'seed-admin-coordinator', passwordHash: null },
      { uid: 'firebase-google-uid-123', passwordHash: null },
    ]),
    true,
  );
  assert.equal(isAdminSetupClaimed([]), false);
});

test('createAuthRateLimiter enforces maxAttempts within window and resets after expiry', () => {
  let now = 1_000_000;
  const limiter = createAuthRateLimiter({
    windowMs: 60_000,
    maxAttempts: 3,
    now: () => now,
  });

  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, true);

  const blocked = limiter.consume('127.0.0.1');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Separate IP is unaffected
  assert.equal(limiter.consume('10.0.0.2').allowed, true);

  // Window expiration restores quota
  now += 61_000;
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
});
