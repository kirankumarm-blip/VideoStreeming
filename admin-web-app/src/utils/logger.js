/**
 * Production-ready logger with automatic sensitive data redaction.
 *
 * Rules:
 * 1. In production (NODE_ENV === 'production'), debug, log, and warn are suppressed by default.
 * 2. Tokens, passwords, secrets, authorization headers, and JWTs are automatically redacted.
 * 3. Incase of troubleshooting in UAT/Staging, debug logging can be activated with localStorage.setItem('ENABLE_DEBUG_LOGGER', 'true').
 */

const SENSITIVE_KEYS = new Set([
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'auth',
  'authorization',
  'password',
  'passwd',
  'secret',
  'otp',
  'pin',
  'credential',
  'credentials',
  'creditcard',
  'credit_card',
  'cardnumber',
  'card_number',
  'cvv',
  'jwt',
  'privatekey',
  'private_key'
]);
const JWT_REGEX = /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g;
const BEARER_REGEX = /Bearer\s+[a-z0-9._~+/-]+=*/gi;

const isSensitiveKey = (key) => SENSITIVE_KEYS.has(String(key).toLowerCase());

const sanitizeStringValue = (text) =>
  text.replace(JWT_REGEX, '[REDACTED_JWT]').replace(BEARER_REGEX, 'Bearer [REDACTED]');

const isPlainObject = (val) => typeof val === 'object' && val !== null && !Array.isArray(val) && !(val instanceof Error);

/**
 * Redacts sensitive tokens, headers, and object keys recursively.
 */
export const sanitizeForLog = (item, depth = 0, seen = new WeakSet()) => {
  if (item === null || item === undefined) return item;
  if (typeof item === 'string') return sanitizeStringValue(item);
  if (typeof item !== 'object') return item;

  if (item instanceof Error) {
    const sanitizedError = new Error(sanitizeForLog(item.message, depth + 1, seen));
    sanitizedError.name = item.name;
    if (item.stack) {
      sanitizedError.stack = sanitizeForLog(item.stack, depth + 1, seen);
    }
    return sanitizedError;
  }

  if (depth > 6 || seen.has(item)) {
    return '[Circular/MaxDepth]';
  }
  seen.add(item);

  if (Array.isArray(item)) {
    return item.map((entry) => sanitizeForLog(entry, depth + 1, seen));
  }

  const sanitizedObj = {};
  for (const [key, val] of Object.entries(item)) {
    if (isSensitiveKey(key) && !isPlainObject(val)) {
      sanitizedObj[key] = '[REDACTED]';
    } else {
      sanitizedObj[key] = sanitizeForLog(val, depth + 1, seen);
    }
  }
  return sanitizedObj;
};

const isProductionEnv = () => {
  return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
};

const isDebugExplicitlyEnabled = () => {
  if (typeof window !== 'undefined') {
    if (window.__ENABLE_DEBUG_LOGGER__ === true) return true;
    try {
      if (window.localStorage?.getItem('ENABLE_DEBUG_LOGGER') === 'true') {
        return true;
      }
    } catch (err) {
      if (!isProductionEnv() && typeof console !== 'undefined' && typeof console.debug === 'function') {
        console.debug('Debug logger storage check unavailable:', sanitizeForLog(err));
      }
    }
  }
  return false;
};

export const shouldLog = (level) => {
  if (level === 'error') return true;
  if (!isProductionEnv()) return true;
  return isDebugExplicitlyEnabled();
};

export const logger = {
  debug: (...args) => {
    if (shouldLog('debug')) {
      const sanitized = args.map(arg => sanitizeForLog(arg));
      // Route debug to console.debug if available, else console.log
      const out = console.debug || console.log;
      out.apply(console, sanitized);
    }
  },

  log: (...args) => {
    if (shouldLog('log')) {
      const sanitized = args.map(arg => sanitizeForLog(arg));
      console.log(...sanitized);
    }
  },

  info: (...args) => {
    if (shouldLog('info')) {
      const sanitized = args.map(arg => sanitizeForLog(arg));
      console.info(...sanitized);
    }
  },

  warn: (...args) => {
    if (shouldLog('warn')) {
      const sanitized = args.map(arg => sanitizeForLog(arg));
      console.warn(...sanitized);
    }
  },

  error: (...args) => {
    if (shouldLog('error')) {
      const sanitized = args.map(arg => sanitizeForLog(arg));
      console.error(...sanitized);
    }
  }
};

export default logger;
