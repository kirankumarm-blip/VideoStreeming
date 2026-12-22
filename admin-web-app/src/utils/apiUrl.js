/**
 * apiUrl.js - Centralized API URL and Polling Utility
 * Reads VITE_API_BASE_URL (Vite) and REACT_APP_API_BASE_URL (Webpack / CRA)
 * with origin allowlist validation, exponential backoff, and strict security isolation (no localStorage overrides).
 */

import logger from './logger';
import { getConfiguredApiBaseUrl, isProductionEnv } from './envConfig';

export const ALLOWED_ORIGINS = Object.freeze([
  'https://uat-02-admin-api.darpanx.com',
  'https://uat-02-api.darpanx.com',
  'https://api.darpanx.com',
  'https://api.lurnax.com',
  'https://uat-api.lurnax.com',
  'http://localhost:5000',
  'http://localhost:5050',
  'http://127.0.0.1:5000',
  'http://127.0.0.1:5050'
]);

const stripTrailingSlashes = (value) => {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') {
    end -= 1;
  }
  return value.slice(0, end);
};

/**
 * Validates that a configured API URL parses cleanly and belongs to ALLOWED_ORIGINS.
 * @param {string} url - Candidate API base URL.
 * @returns {string} Sanitized base URL without trailing slashes.
 */
export const validateApiOrigin = (url) => {
  if (!url || typeof url !== 'string' || !url.trim()) {
    throw new Error('Invalid API origin');
  }

  const trimmed = url.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (e) {
    throw new Error('Invalid API origin');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Invalid API origin');
  }

  if (!ALLOWED_ORIGINS.includes(parsed.origin)) {
    throw new Error('Invalid API origin');
  }

  return stripTrailingSlashes(trimmed);
};

export const getApiBaseUrl = () => {
  const trimmed = getConfiguredApiBaseUrl();
  if (!trimmed) {
    return '';
  }

  return validateApiOrigin(trimmed);
};

/**
 * Validates whether a valid, non-empty HTTP or HTTPS API base URL is configured.
 * @returns {boolean}
 */
export const isApiBaseUrlConfigured = () => {
  try {
    const url = getApiBaseUrl();
    if (!url || typeof url !== 'string' || !url.trim()) {
      return false;
    }
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    validateApiOrigin(url);
    return true;
  } catch (error) {
    logger.warn('API base URL configuration check failed:', error?.message || error);
    return false;
  }
};

/**
 * Returns a human-readable API configuration error message when the API base URL
 * is invalid/malformed or missing (when required), or null when valid.
 * @param {object} [options]
 * @param {boolean} [options.requireConfigured=false] - Require a configured URL even outside production
 * @returns {string|null}
 */
export const getApiConfigurationError = ({ requireConfigured = false } = {}) => {
  try {
    const url = getApiBaseUrl();
    if (!url) {
      if (requireConfigured || isProductionEnv()) {
        return '[API Configuration Error] Required API base URL is missing. Please define a valid HTTP or HTTPS REACT_APP_API_BASE_URL in your environment.';
      }
      return null;
    }
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '[API Configuration Error] Invalid API base URL protocol. Only HTTP and HTTPS URLs are accepted.';
    }
    validateApiOrigin(url);
    return null;
  } catch (e) {
    return `[API Configuration Error] ${e?.message || 'API base URL is invalid or malformed.'}`;
  }
};

/**
 * Validates that required API base URL configuration is present and points to an allowlisted origin.
 * Fails with a clear configuration error if required configuration is missing in production or origin is invalid.
 * @returns {boolean}
 */
export const validateApiConfiguration = () => {
  const url = getApiBaseUrl();
  if (!url && isProductionEnv()) {
    const errorMsg = '[API Configuration Error] Required API base URL is missing. Please define REACT_APP_API_BASE_URL in your environment.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }
  if (url) {
    validateApiOrigin(url);
  }
  return true;
};

/**
 * Calculates next polling interval with exponential backoff and jitter:
 * - Normal success (0 failures): 10 seconds (10,000ms)
 * - 1st failure: 20 seconds + jitter
 * - 2nd failure: 40 seconds + jitter
 * - 3rd failure: 80 seconds + jitter
 * - 4th+ failures: max 120 seconds + jitter
 *
 * @param {number} failureCount - Consecutive failure count
 * @param {object} [options]
 * @param {boolean} [options.jitter=true] - Whether to add random jitter (0 to 1000ms)
 * @param {function} [options.randomFn=Math.random] - Random generator for deterministic testing
 * @returns {number} Delay in milliseconds
 */
export const calculateBackoffDelay = (failureCount, options = {}) => {
  const { jitter = true, randomFn = Math.random } = options;
  if (!failureCount || failureCount <= 0) {
    return 10000;
  }

  let baseDelay;
  switch (failureCount) {
    case 1:
      baseDelay = 20000;
      break;
    case 2:
      baseDelay = 40000;
      break;
    case 3:
      baseDelay = 80000;
      break;
    default:
      baseDelay = 120000;
      break;
  }

  const jitterMs = jitter ? Math.floor(randomFn() * 1000) : 0;
  return baseDelay + jitterMs;
};

export default getApiBaseUrl;
