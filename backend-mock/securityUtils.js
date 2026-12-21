/**
 * securityUtils.js - Shared Security Utilities for Backend Services
 *
 * Centralizes path traversal protection, JWT secret resolution & verification,
 * HTTP Range validation, CORS allowlist verification, security headers, and
 * lightweight in-memory rate limiting for authentication and upload endpoints.
 */

const path = require('path');
const jwt = require('jsonwebtoken');

let warnedDefaultSecrets = false;

// Canonical session expiry window (1 hour in milliseconds)
const SESSION_TTL_MS = 60 * 60 * 1000;
// Maximum safe upper bound for server-verified session expiry (24 hours in milliseconds)
const MAX_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Parses a numeric timestamp using Number() + Number.isFinite() and clamps it
 * within [min, max]. Returns null for missing, blank, non-finite, or <= 0 values.
 */
function parseSafeTimestamp(rawValue, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
    return null;
  }
  const str = String(rawValue).trim();
  if (!str) {
    return null;
  }
  const parsed = Number(str);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.min(Math.max(parsed, min), max);
}

/**
 * Resolves and validates an authoritative token expiry timestamp in ms from a decoded JWT payload.
 * Fails closed (returns null) if exp is non-finite, <= 0, or already expired.
 */
function resolveVerifiedTokenExpiryMs(decodedPayload, now = Date.now()) {
  if (!decodedPayload || decodedPayload.exp === undefined || decodedPayload.exp === null) {
    return now + SESSION_TTL_MS;
  }
  const expNum = Number(decodedPayload.exp);
  if (!Number.isFinite(expNum) || expNum <= 0) {
    return null;
  }
  const rawExpMs = expNum > 1e11 ? expNum : expNum * 1000;
  const clamped = parseSafeTimestamp(rawExpMs, { min: 1, max: now + MAX_SESSION_TTL_MS });
  if (clamped === null || now >= clamped) {
    return null;
  }
  return clamped;
}

/**
 * Resolves JWT signing secrets from environment variables.
 * Throws in production if secrets are missing; falls back to dev-only defaults locally.
 * @returns {{ jwtSecret: string, jwtRefreshSecret: string }}
 */
function getJwtSecrets() {
  const isProd = process.env.NODE_ENV === 'production';
  const jwtSecret = process.env.JWT_SECRET;
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

  if (isProd && (!jwtSecret || !jwtRefreshSecret)) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET environment variables are required in production');
  }

  if ((!jwtSecret || !jwtRefreshSecret) && !warnedDefaultSecrets) {
    warnedDefaultSecrets = true;
    console.warn('[Security] JWT_SECRET / JWT_REFRESH_SECRET not set; using development fallback secrets.');
  }

  return {
    jwtSecret: jwtSecret || 'super-secret-video-streaming-platform-jwt-token-key-2026',
    jwtRefreshSecret: jwtRefreshSecret || 'super-secret-refresh-token-key-2026'
  };
}

/**
 * Resolves an untrusted relative path inside baseDir and rejects path traversal attempts.
 * @param {string} baseDir - Trusted root directory.
 * @param {string} untrustedPath - Untrusted user-supplied relative path.
 * @returns {string|null} Safe resolved absolute path, or null if invalid/traversal detected.
 */
function resolveSafePath(baseDir, untrustedPath) {
  if (!baseDir || typeof untrustedPath !== 'string') {
    return null;
  }
  const normalizedInput = untrustedPath.replace(/\0/g, '').trim();
  if (!normalizedInput) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalizedInput);
  if (resolvedTarget === resolvedBase || resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return resolvedTarget;
  }
  return null;
}

/**
 * Validates identifiers used in filesystem paths or storage keys.
 * @param {unknown} value - Candidate identifier.
 * @param {RegExp} [pattern=/^[a-zA-Z0-9_-]{1,80}$/] - Allowed character pattern.
 * @returns {string|null} Sanitized identifier or null if invalid.
 */
function sanitizeIdentifier(value, pattern = /^[a-zA-Z0-9_-]{1,80}$/) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  return pattern.test(str) ? str : null;
}

/**
 * Validates and parses an HTTP Range header against a known file size.
 * @param {string} rangeHeader - HTTP Range header string (e.g. "bytes=0-1023").
 * @param {number} fileSize - Total file size in bytes.
 * @returns {{ start: number, end: number, chunkSize: number } | { error: number }}
 */
function parseByteRange(rangeHeader, fileSize) {
  if (typeof rangeHeader !== 'string' || !/^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
    return { error: 416 };
  }
  const parts = rangeHeader.trim().replace(/^bytes=/i, '').split('-');
  const start = parts[0] ? Number.parseInt(parts[0], 10) : 0;
  const end = parts[1] ? Number.parseInt(parts[1], 10) : fileSize - 1;

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    start >= fileSize
  ) {
    return { error: 416 };
  }

  const clampedEnd = Math.min(end, fileSize - 1);
  return {
    start,
    end: clampedEnd,
    chunkSize: clampedEnd - start + 1
  };
}

/**
 * Checks whether an HTTP Origin is trusted for credentialed CORS requests.
 * @param {string|undefined} origin - Request Origin header.
 * @returns {boolean}
 */
function isTrustedOrigin(origin) {
  if (!origin) return true; // Same-origin, curl, native mobile clients
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(origin)) {
    return true;
  }
  if (/^(capacitor|ionic):\/\/localhost$/i.test(origin)) {
    return true;
  }
  const extraOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const trustedOrigins = new Set([
    'https://uat-02-admin-api.darpanx.com',
    'https://uat-02-api.darpanx.com',
    'https://api.darpanx.com',
    'https://api.lurnax.com',
    'https://uat-api.lurnax.com',
    ...extraOrigins
  ]);
  return trustedOrigins.has(origin);
}

/**
 * Returns Express CORS options restricted to trusted origins.
 * @param {object} [overrides] - Optional extra CORS settings (methods, headers).
 * @returns {object}
 */
function createCorsOptions(overrides = {}) {
  return {
    origin: (origin, callback) => {
      if (isTrustedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS policy`), false);
    },
    credentials: true,
    ...overrides
  };
}

/**
 * Express middleware setting baseline HTTP security response headers.
 */
function securityHeadersMiddleware(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}

/**
 * Strips sensitive fields (such as bcrypt password hashes) from user records.
 * @param {object|null} user - Raw database user object.
 * @returns {object|null}
 */
function sanitizeUserRecord(user) {
  if (!user || typeof user !== 'object') return null;
  const { password, resetToken, reset_token, ...safeUser } = user;
  return safeUser;
}

/**
 * Extracts a JWT token from Authorization header, cookies, or legacy body.token.
 * @param {object} req - Express request object.
 * @returns {string|null}
 */
function extractTokenFromRequest(req) {
  const authHeader = req.headers && req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.trim()) {
    const parts = authHeader.trim().split(/\s+/);
    if (parts.length === 2 && /^Bearer$/i.test(parts[0]) && parts[1]) {
      return parts[1];
    }
    if (parts.length === 1 && parts[0]) {
      return parts[0];
    }
  }
  if (req.cookies) {
    const cookieToken =
      req.cookies.admin_accessToken ||
      req.cookies.accessToken ||
      req.cookies.admin_refreshToken ||
      req.cookies.refreshToken;
    if (cookieToken) return cookieToken;
  }
  if (req.body && typeof req.body.token === 'string' && req.body.token.trim()) {
    return req.body.token.trim();
  }
  return null;
}

/**
 * Verifies a JWT token against primary access secret and refresh secret.
 * @param {string} token - JWT token string.
 * @param {{ jwtSecret: string, jwtRefreshSecret: string }} secrets - JWT secrets.
 * @returns {object|null} Decoded payload or null when invalid/expired.
 */
function verifyTokenPayload(token, secrets) {
  if (!token || typeof token !== 'string') return null;
  try {
    return jwt.verify(token, secrets.jwtSecret);
  } catch (accessErr) {
    try {
      return jwt.verify(token, secrets.jwtRefreshSecret);
    } catch (refreshErr) {
      return null;
    }
  }
}

/**
 * Creates a lightweight in-memory rate limiting Express middleware.
 * @param {{ windowMs?: number, max?: number, keyPrefix?: string }} [options]
 * @returns {Function}
 */
function createRateLimiter({ windowMs = 60 * 1000, max = 60, keyPrefix = 'global' } = {}) {
  const hits = new Map();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 30 * 1000));
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    let entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        message: 'Too many requests. Please try again later.'
      });
    }

    return next();
  };
}

module.exports = {
  SESSION_TTL_MS,
  MAX_SESSION_TTL_MS,
  parseSafeTimestamp,
  resolveVerifiedTokenExpiryMs,
  getJwtSecrets,
  resolveSafePath,
  sanitizeIdentifier,
  parseByteRange,
  isTrustedOrigin,
  createCorsOptions,
  securityHeadersMiddleware,
  sanitizeUserRecord,
  extractTokenFromRequest,
  verifyTokenPayload,
  createRateLimiter
};
