const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  SESSION_TTL_MS,
  MAX_SESSION_TTL_MS,
  parseSafeTimestamp,
  resolveVerifiedTokenExpiryMs,
  getJwtSecrets,
  resolveSafePath,
  sanitizeIdentifier,
  parseByteRange,
  isTrustedOrigin,
  sanitizeUserRecord,
  verifyTokenPayload
} = require('./securityUtils');
const jwt = require('jsonwebtoken');

test('resolveSafePath blocks path traversal and null bytes while permitting safe paths', () => {
  const base = path.resolve(__dirname, 'public', 'uploads');
  assert.equal(resolveSafePath(base, '../db.json'), null);
  assert.equal(resolveSafePath(base, '../../etc/passwd'), null);
  assert.equal(resolveSafePath(base, 'sub/../../secret.json'), null);
  assert.equal(resolveSafePath(base, 'video.mp4\0.exe'), path.join(base, 'video.mp4.exe'));
  assert.equal(resolveSafePath(base, 'subtitles/v1/en.vtt'), path.join(base, 'subtitles', 'v1', 'en.vtt'));
});

test('sanitizeIdentifier rejects traversal and shell/python metacharacters', () => {
  assert.equal(sanitizeIdentifier('../evil'), null);
  assert.equal(sanitizeIdentifier("abc'; import os"), null);
  assert.equal(sanitizeIdentifier('valid-id_123'), 'valid-id_123');
});

test('parseByteRange validates HTTP Range headers and rejects invalid ranges with 416', () => {
  assert.deepEqual(parseByteRange('bytes=0-99', 1000), { start: 0, end: 99, chunkSize: 100 });
  assert.deepEqual(parseByteRange('bytes=900-', 1000), { start: 900, end: 999, chunkSize: 100 });
  assert.deepEqual(parseByteRange('bytes=500-200', 1000), { error: 416 });
  assert.deepEqual(parseByteRange('bytes=2000-3000', 1000), { error: 416 });
  assert.deepEqual(parseByteRange('bytes=abc-def', 1000), { error: 416 });
});

test('isTrustedOrigin permits local/allowlisted origins and rejects untrusted origins', () => {
  assert.equal(isTrustedOrigin(undefined), true);
  assert.equal(isTrustedOrigin('http://localhost:4006'), true);
  assert.equal(isTrustedOrigin('http://127.0.0.1:3000'), true);
  assert.equal(isTrustedOrigin('https://api.lurnax.com'), true);
  assert.equal(isTrustedOrigin('https://evil-attacker.example.com'), false);
});

test('sanitizeUserRecord removes password and reset tokens', () => {
  const sanitized = sanitizeUserRecord({
    id: 'u1',
    name: 'Test',
    email: 'test@example.com',
    password: '$2a$10$hashedpassword',
    resetToken: 'secret',
    reset_token: 'secret2',
    role: 'user'
  });
  assert.equal(sanitized.password, undefined);
  assert.equal(sanitized.resetToken, undefined);
  assert.equal(sanitized.reset_token, undefined);
  assert.equal(sanitized.email, 'test@example.com');
});

test('getJwtSecrets fails closed in production when secrets are missing', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  const prevRefresh = process.env.JWT_REFRESH_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    assert.throws(() => getJwtSecrets(), /required in production/i);

    process.env.JWT_SECRET = 'prod-access-secret';
    process.env.JWT_REFRESH_SECRET = 'prod-refresh-secret';
    const secrets = getJwtSecrets();
    assert.equal(secrets.jwtSecret, 'prod-access-secret');
    assert.equal(secrets.jwtRefreshSecret, 'prod-refresh-secret');
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevRefresh === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = prevRefresh;
  }
});

test('verifyTokenPayload validates both access and refresh secrets and rejects tampered tokens', () => {
  const secrets = { jwtSecret: 'sec-a', jwtRefreshSecret: 'sec-r' };
  const accessTok = jwt.sign({ id: 'u1', role: 'user' }, secrets.jwtSecret);
  const refreshTok = jwt.sign({ id: 'u2', role: 'admin' }, secrets.jwtRefreshSecret);
  const badTok = jwt.sign({ id: 'u3' }, 'wrong-secret');

  assert.equal(verifyTokenPayload(accessTok, secrets).id, 'u1');
  assert.equal(verifyTokenPayload(refreshTok, secrets).id, 'u2');
  assert.equal(verifyTokenPayload(badTok, secrets), null);
});

test('SESSION_TTL_MS is exported as 1 hour in milliseconds', () => {
  assert.equal(SESSION_TTL_MS, 60 * 60 * 1000);
});

test('parseSafeTimestamp rejects non-finite, negative, or blank values and clamps oversized numbers', () => {
  assert.equal(parseSafeTimestamp('Infinity'), null);
  assert.equal(parseSafeTimestamp('-Infinity'), null);
  assert.equal(parseSafeTimestamp('NaN'), null);
  assert.equal(parseSafeTimestamp(''), null);
  assert.equal(parseSafeTimestamp('   '), null);
  assert.equal(parseSafeTimestamp('-100'), null);
  assert.equal(parseSafeTimestamp('1234abc'), null);
  assert.equal(parseSafeTimestamp(1e20, { min: 1, max: 5000 }), 5000);
});

test('resolveVerifiedTokenExpiryMs fails closed on expired or non-finite exp and clamps future values', () => {
  const now = 1_750_000_000_000;
  assert.equal(resolveVerifiedTokenExpiryMs({ exp: 'Infinity' }, now), null);
  assert.equal(resolveVerifiedTokenExpiryMs({ exp: -100 }, now), null);
  assert.equal(resolveVerifiedTokenExpiryMs({ exp: Math.floor((now - 5000) / 1000) }, now), null);
  assert.equal(
    resolveVerifiedTokenExpiryMs({ exp: Math.floor((now + 10 * MAX_SESSION_TTL_MS) / 1000) }, now),
    now + MAX_SESSION_TTL_MS
  );
  assert.equal(
    resolveVerifiedTokenExpiryMs({ exp: Math.floor((now + 60_000) / 1000) }, now),
    Math.floor((now + 60_000) / 1000) * 1000
  );
});
