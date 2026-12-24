import { isLearnerRole } from '@xlurn/shared/roles';
import { ERROR_CATALOG, extractServerErrorCode } from '@xlurn/shared/errorCodes';
import { translate } from '../context/LanguageContext';
import { getAssetBaseUrl } from '../utils/assetUrl';
import { getApiBaseUrl, validateApiOrigin } from '../utils/apiUrl';
import { getConfiguredWebhookBaseUrl } from '../utils/envConfig';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

export { getAssetUrl, getAssetBaseUrl } from '../utils/assetUrl';
export { getApiBaseUrl, calculateBackoffDelay, ALLOWED_ORIGINS, validateApiOrigin } from '../utils/apiUrl';

// Canonical session expiry window (1 hour in milliseconds) shared across auth & activity timers
export const SESSION_TTL_MS = 60 * 60 * 1000;
// Safe upper bound for server-issued or stored session expiry timestamps (24 hours)
export const MAX_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Parses an expiry timestamp using Number() + Number.isFinite() and clamps it
 * to [1, now + maxFutureMs]. Returns null for missing, blank, non-finite, or <= 0 values.
 */
export const parseExpiryTimestamp = (
  rawValue,
  { now = Date.now(), maxFutureMs = MAX_SESSION_TTL_MS } = {}
) => {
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
  return Math.min(parsed, now + maxFutureMs);
};

/**
 * Parses an activity timestamp using Number() + Number.isFinite() and clamps it
 * to [1, now]. Returns null for missing, blank, non-finite, or <= 0 values.
 */
export const parseActivityTimestamp = (rawValue, { now = Date.now() } = {}) => {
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
  return Math.min(parsed, now);
};

export const getBaseUrl = () => {
  const url = getApiBaseUrl() || getConfiguredWebhookBaseUrl() || 'https://uat-02-admin-api.darpanx.com/webhook';
  return validateApiOrigin(url);
};

// Router-independent authentication expiration error & central subscriber registry
const authExpiredListeners = new Set();
let activeRefreshPromise = null;

export const createAuthExpiredError = (message = 'Session expired. Please login again.') =>
  Object.assign(new Error(message), {
    status: 401,
    statusCode: 401,
    code: 'AUTH_EXPIRED',
    redirect: '/login',
  });

export const onAuthExpired = (listener) => {
  if (typeof listener !== 'function') return () => {};
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
};

export const notifyAuthExpired = (error) => {
  const authError = error?.code === 'AUTH_EXPIRED' ? error : createAuthExpiredError(error?.message);
  authExpiredListeners.forEach((listener) => {
    try {
      listener(authError);
    } catch (listenerErr) {
      logger.error('Auth expired listener failed:', listenerErr);
    }
  });
};

const refreshAuthSession = async (baseUrl) => {
  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      const refreshResponse = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      return refreshResponse.ok;
    })().finally(() => {
      activeRefreshPromise = null;
    });
  }
  return activeRefreshPromise;
};

// Token validation helper
export const isValidToken = (token) => {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (
    !trimmed || 
    trimmed === 'undefined' || 
    trimmed === 'null' || 
    trimmed.toLowerCase() === 'undefined' || 
    trimmed.toLowerCase() === 'null'
  ) {
    return false;
  }
  return true;
};

// Parse JWT payload safely without external dependencies
export const parseJwtPayload = (token) => {
  if (!isValidToken(token)) return null;
  try {
    const parts = token.trim().split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replaceAll('-', '+').replaceAll('_', '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.codePointAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    logger.warn('Failed to parse JWT payload:', error);
    return null;
  }
};

// Validates whether a token is missing/invalid or its JWT exp claim has passed
export const isTokenExpired = (token) => {
  if (!isValidToken(token)) return true;
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload !== 'object') {
    // Non-JWT opaque token: rely on session expiry window and backend verifySession
    return false;
  }
  if (typeof payload.exp !== 'number') {
    return false;
  }
  const expSeconds = payload.exp > 1e11 ? Math.floor(payload.exp / 1000) : payload.exp;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return expSeconds <= nowSeconds;
};

let inMemoryAdminUser = null;
let inMemoryAccessToken = null;
let inMemoryRefreshToken = null;

// Session Expiration Checker: Verifies whether the session or JWT token has expired before routes render
export const isSessionExpired = () => {
  try {
    const storedToken =
      inMemoryRefreshToken ||
      inMemoryAccessToken ||
      sessionStorage.getItem('admin_session_refresh_token') ||
      sessionStorage.getItem('admin_session_access_token') ||
      localStorage.getItem('admin_refreshToken') ||
      localStorage.getItem('admin_accessToken') ||
      localStorage.getItem('refreshToken') ||
      localStorage.getItem('accessToken') ||
      localStorage.getItem('token');

    if (isValidToken(storedToken) && isTokenExpired(storedToken)) {
      return true;
    }

    const now = Date.now();
    const expStr = sessionStorage.getItem('admin_session_expires_at');
    if (expStr !== null) {
      const expiresAt = parseExpiryTimestamp(expStr, { now });
      if (expiresAt === null) {
        return true; // Fail closed on invalid or non-finite stored expiry
      }
      return now >= expiresAt;
    }
    const lastActStr = localStorage.getItem('lastUserActivity');
    if (lastActStr !== null) {
      const lastAct = parseActivityTimestamp(lastActStr, { now });
      if (lastAct === null) {
        return true; // Fail closed on invalid or non-finite activity timestamp
      }
      return now - lastAct > SESSION_TTL_MS;
    }
    // If neither expiration timestamp is present, verify whether user profile exists
    const hasUser = !!sessionStorage.getItem('admin_session_user') || !!localStorage.getItem('admin_user') || !!localStorage.getItem('user');
    return !hasUser;
  } catch (error) {
    logger.warn('Failed to evaluate session expiration:', error);
    return true;
  }
};

// Store session metadata and active session tokens.
export const setSessionData = (user, expiresAt = null, tokens = null) => {
  inMemoryAdminUser = user || null;
  const now = Date.now();
  let expiryTime;
  if (expiresAt === null || expiresAt === undefined) {
    expiryTime = now + SESSION_TTL_MS;
  } else {
    const parsedExpiry = parseExpiryTimestamp(expiresAt, { now });
    // Fail closed to 0 (immediately expired) if an explicit non-nullish expiry is invalid/non-finite
    expiryTime = parsedExpiry === null ? 0 : parsedExpiry;
  }
  try {
    sessionStorage.setItem('admin_session_expires_at', expiryTime.toString());
    if (user) {
      sessionStorage.setItem('admin_session_user', JSON.stringify(user));
      localStorage.setItem('admin_user', JSON.stringify(user));
      localStorage.setItem('user', JSON.stringify(user));
    } else {
      sessionStorage.removeItem('admin_session_user');
      localStorage.removeItem('admin_user');
      localStorage.removeItem('user');
    }
    if (tokens) {
      if (tokens.accessToken) {
        inMemoryAccessToken = tokens.accessToken;
        sessionStorage.setItem('admin_session_access_token', tokens.accessToken);
        localStorage.setItem('admin_accessToken', tokens.accessToken);
        localStorage.setItem('accessToken', tokens.accessToken);
      }
      if (tokens.refreshToken) {
        inMemoryRefreshToken = tokens.refreshToken;
        sessionStorage.setItem('admin_session_refresh_token', tokens.refreshToken);
        localStorage.setItem('admin_refreshToken', tokens.refreshToken);
        localStorage.setItem('refreshToken', tokens.refreshToken);
        localStorage.setItem('token', tokens.refreshToken);
      }
    }
    localStorage.setItem('lastUserActivity', Date.now().toString());
  } catch (error) {
    logger.error('Failed to store session data in browser storage:', error);
    toast.error('Unable to save your session. Please check browser storage settings.');
  }
};

export const getAccessToken = () => {
  if (isSessionExpired()) {
    return null;
  }
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    const stored = sessionStorage.getItem('admin_session_access_token');
    if (stored) {
      inMemoryAccessToken = stored;
      return stored;
    }
    const loc = localStorage.getItem('admin_accessToken') || localStorage.getItem('accessToken') || localStorage.getItem('token');
    if (isValidToken(loc)) {
      inMemoryAccessToken = loc.trim();
      return inMemoryAccessToken;
    }
  } catch (error) {
    logger.error('Failed to read access token from browser storage:', error);
  }
  return null;
};

export const getRefreshToken = () => {
  if (isSessionExpired()) {
    return null;
  }
  if (inMemoryRefreshToken) return inMemoryRefreshToken;
  try {
    const stored = sessionStorage.getItem('admin_session_refresh_token');
    if (stored) {
      inMemoryRefreshToken = stored;
      return stored;
    }
    const loc = localStorage.getItem('admin_refreshToken') || localStorage.getItem('refreshToken') || localStorage.getItem('token');
    if (isValidToken(loc)) {
      inMemoryRefreshToken = loc.trim();
      return inMemoryRefreshToken;
    }
  } catch (error) {
    logger.error('Failed to read refresh token from browser storage:', error);
  }
  return null;
};

export const setTokens = (accessToken, refreshToken) => {
  if (isSessionExpired()) return;
  if (accessToken) {
    inMemoryAccessToken = accessToken;
    try {
      sessionStorage.setItem('admin_session_access_token', accessToken);
    } catch (error) {
      logger.warn('Failed to save access token in sessionStorage:', error);
    }
    try {
      localStorage.setItem('admin_accessToken', accessToken);
      localStorage.setItem('accessToken', accessToken);
    } catch (error) {
      logger.error('Failed to save access token in localStorage:', error);
      toast.error('Unable to save session credentials. Please check browser storage settings.');
    }
  }
  if (refreshToken) {
    inMemoryRefreshToken = refreshToken;
    try {
      sessionStorage.setItem('admin_session_refresh_token', refreshToken);
    } catch (error) {
      logger.warn('Failed to save refresh token in sessionStorage:', error);
    }
    try {
      localStorage.setItem('admin_refreshToken', refreshToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('token', refreshToken);
    } catch (error) {
      logger.error('Failed to save refresh token in localStorage:', error);
    }
  }
};

// Default timeout for waiting on backend logout before forcing local session cleanup
export const LOGOUT_TIMEOUT_MS = 5000;

export const clearTokens = () => {
  inMemoryAdminUser = null;
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  try {
    sessionStorage.removeItem('admin_session_user');
    sessionStorage.removeItem('admin_session_expires_at');
    sessionStorage.removeItem('admin_session_access_token');
    sessionStorage.removeItem('admin_session_refresh_token');
    sessionStorage.removeItem('admin_user');
    sessionStorage.removeItem('user');
    sessionStorage.removeItem('accessToken');
    sessionStorage.removeItem('refreshToken');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('tempLoginData');
    sessionStorage.removeItem('rememberedPassword');

    // Wipe session keys
    localStorage.removeItem('admin_accessToken');
    localStorage.removeItem('admin_refreshToken');
    localStorage.removeItem('admin_user');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('admin_session_expires_at');
    localStorage.removeItem('token');
    localStorage.removeItem('server_url');
    localStorage.removeItem('serverUrl');
    localStorage.removeItem('rememberedPassword');
    localStorage.removeItem('lastUserActivity');
  } catch (error) {
    logger.warn('Failed to clear tokens from browser storage:', error);
  }
};

const isValidAdminProfile = (candidate) =>
  Boolean(candidate && typeof candidate === 'object' && !isLearnerRole(candidate.role ?? candidate.role_id));

export const getCurrentUser = () => {
  try {
    if (isSessionExpired()) {
      return null;
    }
    if (inMemoryAdminUser) {
      return isValidAdminProfile(inMemoryAdminUser) ? inMemoryAdminUser : null;
    }
    const storageReaders = [
      () => sessionStorage.getItem('admin_session_user'),
      () => localStorage.getItem('admin_user'),
      () => localStorage.getItem('user')
    ];
    for (const readStored of storageReaders) {
      const raw = readStored();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!isValidAdminProfile(parsed)) return null;
      inMemoryAdminUser = parsed;
      return parsed;
    }
    return null;
  } catch (e) {
    logger.warn('Failed to read cached admin user profile:', e);
    return null;
  }
};

export const setCurrentUser = (user) => {
  inMemoryAdminUser = user;
  if (user) {
    try {
      sessionStorage.setItem('admin_session_user', JSON.stringify(user));
      localStorage.setItem('admin_user', JSON.stringify(user));
      localStorage.setItem('user', JSON.stringify(user));
    } catch (error) {
      logger.error('Failed to save current user profile to storage:', error);
      toast.error('Unable to save user session locally. Please check browser storage.');
    }
  }
};

const verifyWebhookLocalSession = () => {
  const user = getCurrentUser();
  if (user && !isSessionExpired()) {
    return { valid: true, user };
  }
  clearTokens();
  return { valid: false };
};

const processVerifySessionResponse = async (response) => {
  if (!response.ok) {
    clearTokens();
    return { valid: false, message: 'Invalid session' };
  }
  const data = await response.json();
  if (!data?.valid || !data?.user) {
    clearTokens();
    return { valid: false, message: 'Invalid session' };
  }
  const now = Date.now();
  let serverExpiresAt = now + SESSION_TTL_MS;
  if (data.expiresAt !== undefined && data.expiresAt !== null) {
    serverExpiresAt = parseExpiryTimestamp(data.expiresAt, { now });
    if (serverExpiresAt === null || now >= serverExpiresAt) {
      clearTokens();
      return { valid: false, message: 'Session expired' };
    }
  }
  // Overwrite client user with authoritative server-verified session user & clamped expiry
  setSessionData(data.user, serverExpiresAt);
  return { valid: true, user: data.user, expiresAt: serverExpiresAt };
};

// Verify active session with backend before protected routes render
export const verifySession = async () => {
  if (isSessionExpired()) {
    clearTokens();
    return { valid: false, message: 'Session expired' };
  }

  const token = getRefreshToken() || getAccessToken();
  if (token && (!isValidToken(token) || isTokenExpired(token))) {
    clearTokens();
    return { valid: false, message: 'Token expired' };
  }

  const baseUrl = getBaseUrl();
  // Remote n8n webhooks on darpanx.com do not implement cookie session verification; validate local session expiry
  if (baseUrl.includes('darpanx.com')) {
    return verifyWebhookLocalSession();
  }

  try {
    const url = `${baseUrl}/auth/verify-session`;
    const headers = { 'Accept': 'application/json' };
    if (isValidToken(token)) {
      headers['Authorization'] = `Bearer ${token.trim()}`;
    }
    const response = await fetch(url, {
      method: 'GET',
      headers,
      credentials: 'include' // Sends httpOnly cookies
    });
    return await processVerifySessionResponse(response);
  } catch (err) {
    logger.error('Session verification network error:', err);
    return {
      valid: false,
      offline: true,
      message: 'Unable to reach server to verify session'
    };
  }
};

function rc4(key, str) {
  const s = [];
  let j = 0;
  let x;
  let res = '';
  for (let i = 0; i < 256; i++) {
    s[i] = i;
  }
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key.codePointAt(i % key.length)) % 256;
    x = s[i];
    s[i] = s[j];
    s[j] = x;
  }
  let i = 0;
  j = 0;
  for (let y = 0; y < str.length; y++) {
    i = (i + 1) % 256;
    j = (j + s[i]) % 256;
    x = s[i];
    s[i] = s[j];
    s[j] = x;
    res += String.fromCodePoint(str.codePointAt(y) ^ s[(s[i] + s[j]) % 256]);
  }
  return res;
}

export function encryptPayload(plaintext) {
  if (!plaintext) return '';
  try {
    if (typeof plaintext !== 'string') {
      throw new TypeError('Plaintext must be a string');
    }
    const key = 'LurnAxSecretEncryptionKey2026';
    const utf8Bytes = Array.from(new TextEncoder().encode(plaintext), (b) => String.fromCodePoint(b)).join('');
    const encryptedBytes = rc4(key, utf8Bytes);
    return btoa(encryptedBytes);
  } catch (e) {
    logger.warn('Payload encryption failed:', e);
    throw new Error('payload-encryption-failed');
  }
}

function decryptUrl(ciphertextBase64) {
  if (!ciphertextBase64) return '';
  try {
    const key = 'LurnAxSecretEncryptionKey2026';
    const decodedBytes = atob(ciphertextBase64);
    const decryptedBytes = rc4(key, decodedBytes);
    const byteArray = Uint8Array.from(decryptedBytes, (ch) => ch.codePointAt(0));
    return new TextDecoder().decode(byteArray);
  } catch (e) {
    logger.debug('Value is not an encrypted payload:', e);
    return ciphertextBase64;
  }
}

export function decryptIfNeeded(val) {
  if (typeof val !== 'string' || !val) return val;
  if (!val.startsWith('http://') && !val.startsWith('https://') && !val.startsWith('/') && !val.startsWith('data:')) {
    try {
      const decrypted = decryptUrl(val);
      if (decrypted && (decrypted.startsWith('http://') || decrypted.startsWith('https://') || decrypted.startsWith('/') || decrypted.startsWith('data:'))) {
        return decrypted;
      }
    } catch (error) {
      logger.error('URL decryption failed:', error);
      toast.error('Unable to process the requested URL. Please try again.');
    }
  }
  return val;
}

// Helper to recursively decrypt response structures
const DECRYPT_FIELD_KEYS = new Set([
  'videoUrl',
  'video_url',
  'thumbnailUrl',
  'thumbnail_url',
  'thumbnail',
  'banner',
  'file_url',
  'fileUrl',
  'url',
  'download_url',
  'file'
]);

const LIST_URL_SUFFIXES = [
  '/vdUser',
  '/admins',
  '/users',
  '/adminUsers',
  '/adminVideos',
  '/categories',
  '/videos',
  '/notifications',
  '/subscriptions',
  '/plans'
];

const LIST_URL_SUBSTRINGS = [
  '/vdadminUsers',
  '/vdadminVideos',
  '/vd_drafts',
  '/vdDrafts',
  '/history',
  '/favorites',
  '/transactions',
  '/reports',
  '/admin-logs',
  '/monitoring',
  'analytics'
];

const LIST_FORM_STEPS = new Set([
  'getCourseDraft',
  'getAllAdmins',
  'getMyUsers',
  'blockedUsers',
  'getUserLogs',
  'getAllVideos',
  'getAssignedVideos',
  'getMyVideos',
  'getAssignedCourse',
  'getMyCourse',
  'getCategories',
  'getVisibilities',
  'analytics',
  'getAdmin',
  'getAdmins',
  'GetAdmins',
  'getAdminSA',
  'GetAdminSA',
  'getAllCourses',
  'users_all',
  'users_logs',
  'users_blocked',
  'getAllVidoes',
  'getSubCategory',
  'getSubCategories',
  'subcategory',
  'levels',
  'getGender',
  'getStates',
  'getCity',
  'getAthorAdmins',
  'getAuthorAdmins',
  'getAuthorAdmin',
  'GetAuthorAdmin',
  'authorAdmin',
  'getClientAdmin',
  'GetClientAdmin',
  'list'
]);

const resolveHttpErrorMessage = (errorData, status, cleanEndpoint) => {
  const serverCode = extractServerErrorCode(errorData, status);
  const catalogKey = serverCode ? ERROR_CATALOG[serverCode] : null;
  if (catalogKey) {
    return { errMsg: translate(catalogKey) || catalogKey, serverCode };
  }

  let errMsg = errorData.message || errorData.error || `Request failed with status ${status}`;
  const isClientEndpoint = cleanEndpoint.toLowerCase().includes('client');
  if (status === 410 && isClientEndpoint) {
    errMsg = 'Client already exist';
  } else if (status === 433 && isClientEndpoint) {
    errMsg = 'Phone number already exist';
  }

  return { errMsg, serverCode };
};

const stripTrailingSlashes = (value) => {
  let result = (value || '').trim();
  while (result.endsWith('/')) {
    result = result.slice(0, -1);
  }
  return result;
};

function decryptResponseData(data) {
  if (!data) return data;
  if (Array.isArray(data)) {
    return data.map((item) => decryptResponseData(item));
  }
  if (typeof data !== 'object') {
    return data;
  }
  const result = {};
  for (const key of Object.keys(data)) {
    if (Object.hasOwn(data, key)) {
      result[key] = DECRYPT_FIELD_KEYS.has(key)
        ? decryptIfNeeded(data[key])
        : decryptResponseData(data[key]);
    }
  }
  return result;
}

const normalizeEndpoint = (endpoint) => {
  if (endpoint.startsWith('/auth/login')) return '/vdlogin';
  if (endpoint.startsWith('/vd')) return endpoint;
  if (endpoint.startsWith('vd')) return `/${endpoint}`;
  if (endpoint.startsWith('/')) return `/vd${endpoint.substring(1)}`;
  return `/vd${endpoint}`;
};

const buildRequestHeaders = (rawHeaders, body) => {
  const headers = { ...rawHeaders };
  const token = getRefreshToken();
  if (isValidToken(token)) {
    headers.Authorization = `Bearer ${token.trim()}`;
  } else {
    delete headers.Authorization;
  }
  const authVal = String(headers.Authorization || '').trim().toLowerCase();
  if (authVal === 'bearer' || authVal === 'bearer undefined' || authVal === 'bearer null') {
    delete headers.Authorization;
  }
  if (!(body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  return headers;
};

const sanitizeRequestBody = (body) => {
  if (body instanceof FormData || !body || typeof body !== 'string') {
    return body;
  }
  try {
    const bodyObj = JSON.parse(body);
    if (bodyObj.token !== undefined) {
      delete bodyObj.token;
      return JSON.stringify(bodyObj);
    }
  } catch (error) {
    logger.warn('Failed to parse request JSON body while sanitizing payload:', error);
  }
  return body;
};

const shouldUseCredentialsForUrl = (url) => !url.includes('darpanx.com') && !url.startsWith('/webhook');

const fetchWithCredentialsFallback = async (url, config) => {
  try {
    return await fetch(url, config);
  } catch (fetchErr) {
    if (config.credentials !== 'include') {
      throw fetchErr;
    }
    try {
      const fallbackConfig = { ...config };
      delete fallbackConfig.credentials;
      return await fetch(url, fallbackConfig);
    } catch (retryErr) {
      logger.debug('Credential-less retry failed:', retryErr);
      throw fetchErr;
    }
  }
};

const throwAuthExpired = (message = 'Session expired. Please login again.') => {
  clearTokens();
  const authError = createAuthExpiredError(message);
  notifyAuthExpired(authError);
  throw authError;
};

const refreshOnUnauthorized = async (url, config) => {
  const baseUrl = getBaseUrl();
  if (baseUrl.includes('darpanx.com')) {
    throwAuthExpired();
  }

  let refreshedResponse;
  try {
    const refreshOk = await refreshAuthSession(baseUrl);
    if (!refreshOk) {
      throwAuthExpired();
    }
    refreshedResponse = await fetch(url, config);
  } catch (e) {
    if (e?.code === 'AUTH_EXPIRED') {
      throw e;
    }
    logger.error('Token refresh failed', e);
    throwAuthExpired();
  }

  if (refreshedResponse.status === 401) {
    throwAuthExpired();
  }
  return refreshedResponse;
};

const buildHttpError = async (response, cleanEndpoint) => {
  const errorData = await response.json().catch(() => ({}));
  const { errMsg, serverCode } = resolveHttpErrorMessage(errorData, response.status, cleanEndpoint);

  const error = new Error(errMsg);
  error.status = response.status;
  error.statusCode = response.status;
  error.code = serverCode;
  error.isForbidden = response.status === 403;
  error.data = errorData;
  return error;
};

const isListResponseEndpoint = (cleanEndpoint, optionsBody) => {
  const urlPath = cleanEndpoint.split('?')[0];
  let bodyObj = {};
  if (optionsBody && typeof optionsBody === 'string') {
    try {
      bodyObj = JSON.parse(optionsBody);
    } catch (error) {
      logger.warn('Failed to parse request options body as JSON:', error);
    }
  }
  return (
    LIST_URL_SUFFIXES.some((suffix) => urlPath.endsWith(suffix)) ||
    LIST_URL_SUBSTRINGS.some((sub) => urlPath.includes(sub)) ||
    LIST_FORM_STEPS.has(bodyObj.formstep) ||
    LIST_FORM_STEPS.has(bodyObj.formStep)
  );
};

const unwrapResponsePayload = (responseData, isList, expectArray) => {
  const isN8n =
    responseData.length > 0 &&
    responseData[0] &&
    typeof responseData[0] === 'object' &&
    'json' in responseData[0];

  if (isN8n) {
    if (responseData.length === 1 && Array.isArray(responseData[0].json)) {
      return responseData[0].json;
    }
    const mapped = responseData.map((item) => item.json);
    return isList || expectArray ? mapped : mapped[0] || {};
  }

  if (Array.isArray(responseData)) {
    return isList || expectArray ? responseData : responseData[0] || {};
  }

  return responseData;
};

const parseTranscriptResponse = (text, label) => {
  try {
    return text ? JSON.parse(text) : { success: true };
  } catch (parseErr) {
    logger.debug(`${label} response was non-JSON text:`, parseErr);
    return { success: true, message: text };
  }
};

const tryTranscriptCandidate = async (candidateUrls, index, requestOptions, formstep, errorMessage, lastError = null) => {
  if (index >= candidateUrls.length) {
    throw lastError || new Error(errorMessage);
  }
  const targetUrl = candidateUrls[index];
  try {
    const fetchConfig = {
      ...requestOptions,
      ...(shouldUseCredentialsForUrl(targetUrl) ? { credentials: 'include' } : {})
    };
    const response = await fetchWithCredentialsFallback(targetUrl, fetchConfig);
    if (response.ok) {
      const responseText = await response.text();
      return parseTranscriptResponse(responseText, formstep);
    }
    logger.warn(`[${formstep}] HTTP ${response.status} from ${targetUrl}, trying next candidate...`);
    return tryTranscriptCandidate(candidateUrls, index + 1, requestOptions, formstep, errorMessage, lastError);
  } catch (fetchErr) {
    logger.warn(`[${formstep}] Network error on ${targetUrl}:`, fetchErr.message);
    return tryTranscriptCandidate(candidateUrls, index + 1, requestOptions, formstep, errorMessage, fetchErr);
  }
};

const sendTranscriptCandidateRequest = async (formstep, payload, errorMessage) => {
  const user = getCurrentUser();
  const isSuperAdmin =
    payload.isSuperAdmin !== undefined
      ? Boolean(payload.isSuperAdmin)
      : Boolean(user && (user.role === 'super_admin' || user.role_id === 1));
  const token = getAccessToken();
  const bodyObj = { ...payload, formstep };
  delete bodyObj.formStep;
  delete bodyObj.isSuperAdmin;
  if (token) {
    bodyObj.token = token;
  }

  const cleanBase = stripTrailingSlashes(getBaseUrl());
  const candidateUrls = isSuperAdmin
    ? [
        `${cleanBase}/vdSuperAdminVideos`,
        `${cleanBase}/vddashboard/super-admin`,
        `${cleanBase}/dashboard/super-admin`,
        `${cleanBase}/vdadminVideos`
      ]
    : [`${cleanBase}/vdadminVideos`, `${cleanBase}/adminVideos`];

  const headers = { 'Content-Type': 'application/json' };
  if (isValidToken(token)) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return tryTranscriptCandidate(
    candidateUrls,
    0,
    { method: 'POST', headers, body: JSON.stringify(bodyObj) },
    formstep,
    errorMessage
  );
};

// Custom Fetch Wrapper with Auto Token Refresh
async function request(endpoint, options = {}) {
  const cleanEndpoint = normalizeEndpoint(endpoint);
  const url = `${getBaseUrl()}${cleanEndpoint}`;
  const headers = buildRequestHeaders(options.headers, options.body);
  const sanitizedBody = sanitizeRequestBody(options.body);
  const shouldUseCredentials = shouldUseCredentialsForUrl(url);

  const config = {
    ...options,
    method: 'POST', // Force POST for all UAT n8n Webhook APIs
    headers,
    ...(sanitizedBody !== undefined ? { body: sanitizedBody } : {}),
    ...(shouldUseCredentials ? { credentials: 'include' } : {})
  };

  let response = await fetchWithCredentialsFallback(url, config);
  const isLoginRequest = cleanEndpoint.includes('/auth/login') || cleanEndpoint.includes('/vdlogin');

  // If unauthenticated (401), try to refresh token (skip on login requests).
  if (response.status === 401 && !isLoginRequest) {
    response = await refreshOnUnauthorized(url, config);
  }

  if (!response.ok) {
    throw await buildHttpError(response, cleanEndpoint);
  }

  const responseData = await response.json().catch(() => ({}));
  if (Array.isArray(responseData)) {
    const isList = isListResponseEndpoint(cleanEndpoint, options.body);
    const result = unwrapResponsePayload(responseData, isList, options?.expectArray);
    return decryptResponseData(result);
  }
  return decryptResponseData(responseData);
}

async function uploadRequest(endpoint, options = {}) {
  const baseUrl = getAssetBaseUrl() || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5050' : '');
  const url = `${baseUrl}${endpoint}`;
  const headers = {
    ...options.headers,
  };
  const token = getRefreshToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  const config = {
    ...options,
    headers
  };
  const response = await fetch(url, config);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Upload request failed with status ${response.status}`);
  }
  return response.json();
}

const detectBrowserName = (ua) => {
  if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) return 'chrome';
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return 'safari';
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/edg/i.test(ua)) return 'edge';
  if (/msie|trident/i.test(ua)) return 'ie';
  return 'unknown';
};

const detectDeviceType = (ua) => {
  if (/mobile|android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua)) return 'mobile';
  if (/tablet|ipad/i.test(ua)) return 'tablet';
  return 'web';
};

export const getDeviceDetails = () => {
  if (typeof window === 'undefined' || !window.navigator) {
    return {
      device_type: 'web',
      device_model: 'Unknown',
      brand: null,
      device_info: {}
    };
  }

  const nav = window.navigator;
  const ua = nav.userAgent || '';
  const browserName = detectBrowserName(ua);
  const match = /\(([^()]+)\)/.exec(ua);
  const deviceModel = match?.[1] || nav.platform || 'Unknown';
  const deviceType = detectDeviceType(ua);

  const deviceInfoObj = {
    Vendor: nav.vendor || 'Google Inc.',
    appName: nav.appName || 'Netscape',
    product: nav.product || 'Gecko',
    language: nav.language || 'en-US',
    platform: nav.platform || 'Win32',
    userAgent: ua,
    appVersion: nav.appVersion || ua,
    appCodeName: nav.appCodeName || 'Mozilla',
    browserName: browserName,
    deviceMemory: nav.deviceMemory || 8,
    hardwareConcurrency: nav.hardwareConcurrency || 8
  };

  return {
    device_type: deviceType,
    device_model: deviceModel,
    brand: null,
    device_info: deviceInfoObj
  };
};

// API Endpoints
const createLogoutTimeout = (timeoutMs, controller) => {
  let timerId = null;
  const promise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      if (controller && typeof controller.abort === 'function') {
        controller.abort();
      }
      reject(new Error(`Logout request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return {
    promise,
    cancel: () => {
      if (timerId) clearTimeout(timerId);
    }
  };
};

/**
 * Awaits server-side logout/cookie revocation (bounded by timeoutMs) BEFORE clearing local tokens.
 * Logs and displays a toast error if the server logout fails or times out.
 */
export const performServerLogout = async ({
  timeoutMs = LOGOUT_TIMEOUT_MS,
  logoutType = 1,
  deviceDetails = null
} = {}) => {
  const baseUrl = getBaseUrl();
  const activeToken = getAccessToken();
  const resolvedToken = activeToken || getRefreshToken();
  const details = deviceDetails || getDeviceDetails();
  let serverLogoutSucceeded = true;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutControl = createLogoutTimeout(timeoutMs, controller);

  try {
    const logoutPayload = JSON.stringify({
      formStep: 'logout',
      logout_type: logoutType,
      device_type: details.device_type,
      device_model: details.device_model,
      brand: details.brand,
      device_info: details.device_info
    });

    let serverRequest = null;
    if (baseUrl && !baseUrl.includes('darpanx.com')) {
      const headers = { 'Content-Type': 'application/json' };
      if (isValidToken(resolvedToken)) {
        headers.Authorization = `Bearer ${resolvedToken.trim()}`;
      }
      serverRequest = fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
        ...(controller ? { signal: controller.signal } : {}),
        body: logoutPayload
      }).then((res) => {
        if (res?.ok === false) {
          throw new Error(`Logout failed with status ${res.status}`);
        }
        return res;
      });
    } else if (isValidToken(activeToken)) {
      serverRequest = request('/logout', {
        method: 'POST',
        body: logoutPayload
      });
    }

    if (serverRequest !== null) {
      await Promise.race([serverRequest, timeoutControl.promise]);
    }
  } catch (error) {
    serverLogoutSucceeded = false;
    logger.error('Server logout failed:', error);
    toast.error('Unable to complete server logout. Please check your connection.');
  } finally {
    timeoutControl.cancel();
    clearTokens();
  }

  return { success: serverLogoutSucceeded };
};

export const api = {
  auth: {
    login: async (email, password) => {
      const deviceDetails = getDeviceDetails();
      const encryptedEmail = encryptPayload(email);
      const encryptedPassword = encryptPayload(password);
      return request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ 
          email: encryptedEmail, 
          password: encryptedPassword,
          portal_type: 'admin',
          device_type: deviceDetails.device_type,
          device_model: deviceDetails.device_model,
          brand: deviceDetails.brand,
          device_info: deviceDetails.device_info
        }),
      });
    },
    otp: (email, formStep, otpCode = null) => {
      const deviceDetails = getDeviceDetails();
      return request('/otp', {
        method: 'POST',
        body: JSON.stringify({ 
          email, 
          formStep, 
          otp: otpCode,
          portal_type: 'admin',
          device_type: deviceDetails.device_type,
          device_model: deviceDetails.device_model,
          brand: deviceDetails.brand,
          device_info: deviceDetails.device_info
        }),
      });
    },
    signup: (data) => {
      return request('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ 
          name: `${data.firstName} ${data.lastName}`,
          first_name: data.firstName,
          last_name: data.lastName,
          gender_id: data.genderId,
          date_of_birth: data.dob,
          email: data.email,
          mobile: data.mobile || '0000000000',
          password: data.password,
          type: data.type
        }),
      });
    },
    getGenders: () => {
      return request('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ formstep: 'getGender' }),
        expectArray: true
      });
    },
    changePassword: (oldPassword, newPassword) => {
      return request('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
    },
    forgotPassword: (email) => {
      return request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          email,
          formstep: 'forgotPassword',
          portal_type: 'admin',
        }),
      });
    },
    resetPassword: async (email, resetToken, newPassword) => {
      const encryptedPassword = encryptPayload(newPassword);
      return request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email,
          resetToken,
          password: encryptedPassword,
          newPassword: encryptedPassword,
          formstep: 'vdresetPassword',
          portal_type: 'admin',
        }),
      });
    },
    getProfile: () => request('/auth/profile'),
    updateProfile: (formData) => {
      return request('/auth/profile', {
        method: 'PUT',
        body: formData, // FormData contains name, mobile, and optional avatar file
      });
    },
    logout: (logoutType = 1) =>
      performServerLogout({
        logoutType,
        deviceDetails: getDeviceDetails()
      })
  },
  dashboard: {
    getSuperAdmin: (formstep = 'overview', payload = {}) => {
      const expectArray = formstep === 'GetAdmins' || formstep === 'getAdminSA' || formstep === 'GetAdminSA' || formstep === 'getAllCourses' || formstep === 'users_all' || formstep === 'users_logs' || formstep === 'users_blocked' || formstep === 'getAllVidoes' || formstep === 'getCategories' || formstep === 'analytics' || formstep === 'levels' || formstep === 'getGender';
      return request('/dashboard/super-admin', {
        method: 'POST',
        body: JSON.stringify({ formstep, ...payload }),
        expectArray
      });
    },
    getAdmin: (formStep = 'overview') => {
      return request('/dashboard/admin', {
        method: 'POST',
        body: JSON.stringify({ formStep }),
      });
    },
    getUser: (formStep = null, payload = {}) => {
      const body = { ...payload };
      if (formStep) {
        if (formStep === 'recently_palyed') {
          body.formstep = 'recently_palyed';
        } else {
          body.formStep = formStep;
        }
      }
      return request('/User', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
  },
  categories: {
    list: (clientId = null, uploadType = null, videoSource = null) => {
      const payload = { formstep: "getCategories", formStep: "getCategories" };
      if (clientId !== null && clientId !== undefined && clientId !== '') {
        payload.client_id = clientId;
        payload.admin_id = clientId;
        payload.clientId = clientId;
        payload.adminId = clientId;
      }
      if (uploadType !== null && uploadType !== undefined) {
        payload.upload_type = uploadType;
      }
      if (videoSource !== null && videoSource !== undefined) {
        payload.video_source = videoSource;
      } else if (uploadType !== null && uploadType !== undefined) {
        payload.video_source = uploadType ? 2 : 1;
      }
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    create: (name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "addCategory",
          name, 
          category_name: name,
          description 
        }),
      });
    },
    update: (id, name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "editCategory",
          id,
          name, 
          category_name: name,
          description 
        }),
      });
    },
    delete: (id) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteCategory",
          id
        })
      });
    }
  },
  vdcategories: {
    getDropdownData: (clientId = null, type = null, uploadType = null, videoSource = null) => {
      const payload = { formstep: "dropdown_data" };
      if (type) {
        payload.type = type;
      }
      if (clientId !== null && clientId !== undefined && clientId !== '') {
        payload.client_id = clientId;
      }
      if (uploadType !== null && uploadType !== undefined) {
        payload.upload_type = uploadType;
      }
      if (videoSource !== null && videoSource !== undefined) {
        payload.video_source = videoSource;
      } else if (uploadType !== null && uploadType !== undefined) {
        payload.video_source = uploadType ? 2 : 1;
      }
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getCategories: (clientId = null, uploadType = null, videoSource = null) => {
      const payload = { formstep: "getCategories" };
      if (clientId !== null && clientId !== undefined && clientId !== '') {
        payload.client_id = clientId;
        payload.admin_id = clientId;
        payload.clientId = clientId;
        payload.adminId = clientId;
      }
      if (uploadType !== null && uploadType !== undefined) {
        payload.upload_type = uploadType;
      }
      if (videoSource !== null && videoSource !== undefined) {
        payload.video_source = videoSource;
      } else if (uploadType !== null && uploadType !== undefined) {
        payload.video_source = uploadType ? 2 : 1;
      }
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    addCategory: (name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "addCategory",
          name,
          category_name: name,
          description
        })
      });
    },
    editCategory: (id, name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "editCategory",
          id,
          name,
          category_name: name,
          description
        })
      });
    },
    getStates: () => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({ formstep: "getStates" }),
        expectArray: true
      });
    },
    getCity: (stateId) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({ formstep: "getCity", state_id: stateId }),
        expectArray: true
      });
    },
    getQuizTypes: () => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "getQuizTypes"
        }),
        expectArray: true
      });
    },
    listAllSubCategories: () => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "subcategory"
        }),
        expectArray: true
      });
    },
    getSubCategories: (categoryId = null, clientId = null, uploadType = null, videoSource = null, type = null) => {
      const payload = {
        formstep: "getSubCategory"
      };
      if (type) {
        payload.type = type;
      }
      if (categoryId) {
        payload.category_id = categoryId;
      }
      if (clientId !== null && clientId !== undefined && clientId !== '') {
        payload.client_id = clientId;
      }
      if (uploadType !== null && uploadType !== undefined) {
        payload.upload_type = uploadType;
      }
      if (videoSource !== null && videoSource !== undefined) {
        payload.video_source = videoSource;
      } else if (uploadType !== null && uploadType !== undefined) {
        payload.video_source = uploadType ? 2 : 1;
      }
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    addSubCategory: (catId, name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "addSubCategory",
          cat_id: catId,
          name,
          description
        })
      });
    },
    editSubCategory: (id, catId, name, description) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "editSubCategory",
          id,
          cat_id: catId,
          name,
          description
        })
      });
    },
    deleteSubCategory: (id) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteSubCategory",
          id
        })
      });
    },
    deleteCategory: (id) => {
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteCategory",
          id
        })
      });
    }
  },

  vdclients: {
    getClients: () => {
      return request('/vdClients', {
        method: 'POST',
        body: JSON.stringify({ formstep: "getClients" }),
        expectArray: true
      });
    },
    addClient: (clientData) => {
      return request('/vdClients', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "add client",
          ...clientData
        })
      });
    },
    editClient: (id, clientData) => {
      return request('/vdClients', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "edit client",
          id,
          ...clientData
        })
      });
    },
    deleteClient: (id) => {
      return request('/vdClients', {
        method: 'POST',
        body: JSON.stringify({
          formstep: "delete client",
          id
        })
      });
    }
  },
  vdadmins: {
    getAdmins: (params = {}) => {
      const payload = typeof params === 'object' ? params : { client_id: params, admin_id: params };
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "getClients",
          ...payload
        }),
        expectArray: true
      });
    },
    list: (params = {}) => {
      const user = getCurrentUser();
      const isSuperAdmin = user?.role === 'super_admin';
      const payload = typeof params === 'object' ? { ...params } : { client_id: params };
      delete payload.admin_id;

      if (isSuperAdmin) {
        return request('/vdadmins', {
          method: 'POST',
          body: JSON.stringify({ 
            formstep: "getAllAdmins",
            formStep: "getAllAdmins",
            ...payload 
          }),
        });
      }

      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "getAllAdmins",
          formStep: "getAllAdmins",
          ...payload
        }),
      });
    },
    getAuthorAdmin: (params = {}) => {
      const payload = typeof params === 'object' ? params : {};
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "getAuthorAdmin",
          ...payload
        })
      });
    },
    getClientAdmin: (data = {}) => {
      const payload = typeof data === 'object' ? data : {};
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "getClientAdmin",
          ...payload
        })
      });
    },
    assignVideo: (data = {}) => {
      const payload = typeof data === 'object' ? data : {};
      const vs = payload.video_source !== undefined ? payload.video_source : payload.videoSource;
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "AssignVideo",
          formStep: "AssignVideo",
          message: "video as assigned to you",
          msg: "video as assigned to you",
          notificationMessage: "video as assigned to you",
          ...payload,
          ...(vs !== undefined ? { video_source: vs } : {})
        })
      });
    },
    assignCourse: (data = {}) => {
      const payload = typeof data === 'object' ? data : {};
      const vs = payload.video_source ?? payload.videoSource ?? payload.course_source;
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "assignCourse",
          formStep: "assignCourse",
          message: "course as assigned to you",
          msg: "course as assigned to you",
          notificationMessage: "course as assigned to you",
          ...payload,
          ...(vs !== undefined ? { video_source: vs } : {})
        })
      });
    },
    addAuthorAdmin: (data = {}) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "addAuthorAdmin",
          ...data
        })
      });
    },
    editAuthorAdmin: (data = {}) => {
      const payload = typeof data === 'object' ? data : {};
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "editAuthor",
          ...payload
        })
      });
    },
    deleteAdmin: (userId, clientId = null) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "deleteAdmin",
          formStep: "deleteAdmin",
          user_id: userId,
          id: userId,
          client_id: clientId,
          admin_id: clientId
        })
      });
    },
    deleteAuthorAdmin: (userId, clientId = null) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "deleteAuthorAdmin",
          formStep: "deleteAuthorAdmin",
          user_id: userId,
          id: userId,
          client_id: clientId,
          admin_id: clientId
        })
      });
    },
    toggleAuthorAdminStatus: (userId, nextStatus, clientId = null) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "activeStatusAuthor",
          formStep: "activeStatusAuthor",
          status: nextStatus,
          user_id: userId,
          id: userId,
          client_id: clientId,
          admin_id: clientId
        })
      });
    }
  },
  users: {
    list: () => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getMyUsers" }),
      });
    },
    listBlocked: () => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "blockedUsers" }),
      });
    },
    create: (data) => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "AddUser", ...data }),
      });
    },
    bulkUpload: (formDataOrPayload) => {
      const isFormData = typeof FormData !== 'undefined' && formDataOrPayload instanceof FormData;
      if (isFormData) {
        if (!formDataOrPayload.has('formstep')) formDataOrPayload.append('formstep', 'bulk_upload');
        if (!formDataOrPayload.has('formStep')) formDataOrPayload.append('formStep', 'bulk_upload');
        return request('/vd_bulk_upload', {
          method: 'POST',
          body: formDataOrPayload
        });
      }
      const bodyObj = { ...formDataOrPayload, formstep: 'bulk_upload', formStep: 'bulk_upload' };
      return request('/vd_bulk_upload', {
        method: 'POST',
        body: JSON.stringify(bodyObj)
      });
    },
    bulkUploadUsers: (formDataOrPayload) => {
      const isFormData = typeof FormData !== 'undefined' && formDataOrPayload instanceof FormData;
      if (isFormData) {
        if (!formDataOrPayload.has('formstep')) formDataOrPayload.append('formstep', 'bulk_upload');
        if (!formDataOrPayload.has('formStep')) formDataOrPayload.append('formStep', 'bulk_upload');
        return request('/vd_bulk_upload', {
          method: 'POST',
          body: formDataOrPayload
        });
      }
      const bodyObj = { ...formDataOrPayload, formstep: 'bulk_upload', formStep: 'bulk_upload' };
      return request('/vd_bulk_upload', {
        method: 'POST',
        body: JSON.stringify(bodyObj)
      });
    },
    update: (userId, data) => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "AddUser", user_id: userId, ...data }),
      });
    },
    get: (userId) => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getUser", user_id: userId }),
      });
    },
    changeStatus: (userId, statusVal, isBlock = false) => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({
          formStep: isBlock ? "BlockUser" : "activeStatus",
          user_id: userId,
          status: statusVal
        }),
      });
    },
    unblock: (userId) => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({
          formStep: "unBlockUser",
          user_id: userId,
          status: "UnBlock"
        }),
      });
    },
    getUserLogs: () => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getUserLogs" }),
      });
    },
    getGender: () => {
      return request('/adminUsers', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getGender" }),
        expectArray: true
      });
    }
  },
  admins: {
    list: (params = {}) => {
      const payload = typeof params === 'object' ? params : { client_id: params, admin_id: params };
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "getAllAdmins",
          formStep: "getAllAdmins",
          ...payload
        }),
      });
    },
    create: (data) => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ formStep: "AddAdmin", ...data }),
      });
    },
    update: (id, data) => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ formStep: "AddAdmin", id, user_id: id, ...data }),
      });
    },
    get: (userId) => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getAdmin", user_id: userId }),
      });
    },
    toggleStatus: (userId, nextStatus, clientId = null) => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "activeStatus",
          formStep: "activeStatus",
          user_id: userId,
          id: userId,
          status: nextStatus,
          client_id: clientId,
          admin_id: clientId
        }),
      });
    },
    deleteAdmin: (userId, clientId = null) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "deleteAdmin",
          formStep: "deleteAdmin",
          user_id: userId,
          id: userId,
          client_id: clientId,
          admin_id: clientId
        }),
      });
    },
    delete: (userId, clientId = null) => {
      return request('/vdadmins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "deleteAdmin",
          formStep: "deleteAdmin",
          user_id: userId,
          id: userId,
          client_id: clientId,
          admin_id: clientId
        }),
      });
    }
  },
  videos: {
    list: (params = {}) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      if (isSuperAdmin) {
        const payload = {};
        if (params && (params.adminId !== undefined || params.client_id !== undefined)) {
          payload.client_id = params.adminId !== undefined ? params.adminId : params.client_id;
        }
        return request('/dashboard/super-admin', {
          method: 'POST',
          body: JSON.stringify({ formstep: 'getAllVidoes', ...payload }),
          expectArray: true
        });
      }
      const payload = { formstep: 'getAllVideos' };
      if (params?.adminId) {
        payload.client_id = params.adminId;
        payload.admin_id = params.adminId;
        payload.assigned_admin = params.adminId;
      }
      return request('/vdadminVideos', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },
    getAssignedVideos: (params = {}) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const payload = { formstep: 'getAssignedVideos' };
      if (params?.adminId) {
        payload.client_id = params.adminId;
        payload.admin_id = params.adminId;
        payload.assigned_admin = params.adminId;
      }
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getMyVideos: (params = {}) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const payload = { formstep: 'getMyVideos' };
      if (params?.adminId) {
        payload.client_id = params.adminId;
        payload.admin_id = params.adminId;
        payload.assigned_admin = params.adminId;
      }
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getAssignedCourse: (params = {}) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const payload = { formstep: 'getAssignedCourse' };
      if (params?.adminId) {
        payload.client_id = params.adminId;
        payload.admin_id = params.adminId;
        payload.assigned_admin = params.adminId;
      }
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getMyCourse: (params = {}) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const payload = { formstep: 'getMyCourse' };
      if (params?.adminId) {
        payload.client_id = params.adminId;
        payload.admin_id = params.adminId;
        payload.assigned_admin = params.adminId;
      }
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getAuthorAdmins: () => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'getAthorAdmins'
        }),
        expectArray: true
      });
    },
    // Backward compatibility alias for legacy typo getAthorAdmins
    getAthorAdmins: () => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'getAthorAdmins'
        }),
        expectArray: true
      });
    },
    getLevels: () => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({ formstep: "levels" }),
      });
    },
    get: (id) => request(`/videos/${id}`),
    upload: (formData) => {
      formData.append('formStep', 'uploadVideo');
      return request('/adminVideos', {
        method: 'POST',
        body: formData,
      });
    },
    initiateChunkUpload: (fileName, fileSize, fileType) => {
      return uploadRequest('/api/upload/initiate', {
        method: 'POST',
        body: JSON.stringify({ fileName, fileSize, fileType })
      });
    },
    uploadChunk: (formData, uploadId, chunkIndex) => {
      const query = (uploadId !== undefined && chunkIndex !== undefined)
        ? `?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${encodeURIComponent(chunkIndex)}`
        : '';
      return uploadRequest(`/api/upload/chunk${query}`, {
        method: 'POST',
        headers: (uploadId !== undefined && chunkIndex !== undefined) ? {
          'X-Upload-Id': String(uploadId),
          'X-Chunk-Index': String(chunkIndex)
        } : {},
        body: formData
      });
    },
    completeChunkUpload: (uploadId, fileName, totalChunks, duration) => {
      return uploadRequest('/api/upload/complete', {
        method: 'POST',
        body: JSON.stringify({ uploadId, fileName, totalChunks, duration: duration || 480 })
      });
    },
    getSubCategories: (categoryId = null, clientId = null, uploadType = null, videoSource = null, type = null) => {
      const payload = {
        formStep: "getSubCategory",
        formstep: "getSubCategory"
      };
      if (type) payload.type = type;
      if (categoryId) {
        payload.category_id = categoryId;
        payload.cat_id = categoryId;
        payload.catId = categoryId;
      }
      if (clientId !== null && clientId !== undefined && clientId !== '') {
        payload.client_id = clientId;
      }
      if (uploadType !== null && uploadType !== undefined) {
        payload.upload_type = uploadType;
      }
      if (videoSource !== null && videoSource !== undefined) {
        payload.video_source = videoSource;
      } else if (uploadType !== null && uploadType !== undefined) {
        payload.video_source = uploadType ? 2 : 1;
      }
      return request('/vdcategories', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    getPlans: () => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({
          formStep: "getPlans"
        })
      });
    },
    getLanguages: () => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({
          formStep: "getLanguage"
        })
      });
    },
    getAdmins: () => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/SuperAdminVideos' : '/adminVideos';
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formStep: 'getAdmins'
        }),
        expectArray: true
      });
    },
    registerVideo: async (payload) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const cleanBase = stripTrailingSlashes(getBaseUrl());
      const endpoint = isSuperAdmin ? 'vdSuperAdminVideos' : 'vdadminVideos';
      const url = `${cleanBase}/${endpoint}`;
      const token = getRefreshToken();
      const bodyObj = { ...payload, formstep: payload?.formstep || payload?.formStep || 'uploadVideo' };
      delete bodyObj.formStep;
      delete bodyObj.adminId;
      delete bodyObj.admin_id;
      delete bodyObj.assigned_admin;
      delete bodyObj.clientId;
      if (token) {
        bodyObj.token = token;
      }
      const headers = { 'Content-Type': 'application/json' };
      if (isValidToken(token)) {
        headers.Authorization = `Bearer ${token.trim()}`;
      }
      const fetchConfig = {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
        ...(shouldUseCredentialsForUrl(url) ? { credentials: 'include' } : {})
      };
      const response = await fetchWithCredentialsFallback(url, fetchConfig);
      if (!response.ok) {
        throw new Error(`Failed to register video metadata: ${response.status}`);
      }
      const text = await response.text();
      try {
        let parsed = text ? JSON.parse(text) : { success: true };
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed = parsed[0]?.json || parsed[0];
        } else if (parsed?.json) {
          parsed = parsed.json;
        }
        return decryptResponseData(parsed);
      } catch (parseErr) {
        logger.debug('registerVideo response was non-JSON text:', parseErr);
        return { success: true, message: text };
      }
    },

    generateSubtitles: (videoId, fileName, filePath = null) => {
      return uploadRequest('/api/upload/generate-subtitles', {
        method: 'POST',
        body: JSON.stringify({ videoId, fileName, filePath })
      });
    },

    updateTranscript: (payload) =>
      sendTranscriptCandidateRequest('transcript', payload, 'Failed to update transcript'),

    updateTranscriptCourse: (payload) =>
      sendTranscriptCandidateRequest(
        'transcriptCourse',
        payload,
        'Failed to update course transcript across all candidate endpoints'
      ),

    uploadCourse: (payload) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/SuperAdminVideos' : '/adminVideos';
      const bodyObj = { ...payload };
      const step = bodyObj.formstep || (isSuperAdmin ? 'uploadCourse' : 'UploadCouse');
      bodyObj.formstep = step;
      delete bodyObj.formStep;
      delete bodyObj.adminId;
      delete bodyObj.admin_id;
      delete bodyObj.clientId;
      delete bodyObj.subCategory;
      delete bodyObj.visibility;
      delete bodyObj.notificationMessage;
      delete bodyObj.message;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(bodyObj),
        expectArray: true
      });
    },

    listCourses: (adminId = null) => {
      const isSuperAdmin = getCurrentUser()?.role === 'super_admin';
      if (isSuperAdmin) {
        const payload = { formstep: "getAllCourses" };
        if (adminId) {
          payload.admin_id = adminId;
        }
        return request('/dashboard/super-admin', {
          method: 'POST',
          body: JSON.stringify(payload),
          expectArray: true
        });
      }
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getAllCourses" }),
      });
    },

    getCourseDrafts: (adminId = null) => {
      const payload = { formstep: "getCourseDraft" };
      if (adminId !== null && adminId !== undefined && adminId !== '') {
        payload.admin_id = adminId;
      }
      return request('/vd_drafts', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },

    deleteCourseDraft: (id) => {
      const payload = { formstep: "deleteDraft", formStep: "deleteDraft", id: String(id) };
      return request('/vd_drafts', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    listVisibilities: () => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getVisibilities" }),
      });
    },
    update: (id, data) => {
      return request(`/videos/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: (id, payload = {}) => {
      const user = getCurrentUser();
      const isSuperAdmin = (payload.isSuperAdmin !== undefined)
        ? Boolean(payload.isSuperAdmin)
        : Boolean(user && (user.role === 'super_admin' || user.role_id === 1));
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const cleanPayload = { ...payload };
      delete cleanPayload.formStep;
      delete cleanPayload.formstep;
      delete cleanPayload.isSuperAdmin;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteVideo",
          id: String(id),
          video_id: String(id),
          ...cleanPayload
        })
      });
    },
    deleteVideo: (payload = {}) => {
      const user = getCurrentUser();
      const isSuperAdmin = (payload.isSuperAdmin !== undefined)
        ? Boolean(payload.isSuperAdmin)
        : Boolean(user && (user.role === 'super_admin' || user.role_id === 1));
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const cleanPayload = { ...payload };
      delete cleanPayload.formStep;
      delete cleanPayload.formstep;
      delete cleanPayload.isSuperAdmin;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteVideo",
          ...cleanPayload
        })
      });
    },
    deleteCourse: (payload = {}) => {
      const user = getCurrentUser();
      const isSuperAdmin = (payload.isSuperAdmin !== undefined)
        ? Boolean(payload.isSuperAdmin)
        : Boolean(user && (user.role === 'super_admin' || user.role_id === 1));
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const cleanPayload = { ...payload };
      delete cleanPayload.formStep;
      delete cleanPayload.formstep;
      delete cleanPayload.isSuperAdmin;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteCourse",
          ...cleanPayload
        })
      });
    },
    assign: (videoId, assignedAdmins) => {
      return request('/videos/assign', {
        method: 'POST',
        body: JSON.stringify({ videoId, assignedAdmins }),
      });
    },
    track: (videoId, trackingData) => {
      return request('/videos/track', {
        method: 'POST',
        body: JSON.stringify({ videoId, ...trackingData }),
      });
    },
    getHistory: () => request('/videos/history'),
    getFavorites: () => request('/videos/favorites'),
    toggleFavorite: (id) => {
      return request(`/videos/${id}/favorite`, {
        method: 'POST',
      });
    }
  },
  notifications: {
    list: (params = {}) => {
      const token = getAccessToken();
      const user = getCurrentUser();
      const userIdVal = user ? (user.id || user.admin_id || user.adminId || user.user_id) : null;
      const payload = {
        token: token || '',
        formstep: "getNotifications",
        formStep: "getNotifications"
      };
      if (userIdVal) {
        payload.user_id = userIdVal;
        payload.admin_id = userIdVal;
        payload.author_id = userIdVal;
        payload.id = userIdVal;
      }
      if (user?.role) {
        payload.role = user.role;
        payload.user_role = user.role;
      }
      if (params && typeof params === 'object') {
        Object.assign(payload, params);
      }
      return request('/vdnotifications', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },
    markAsRead: (id) => {
      const token = getAccessToken();
      return request('/vdnotifications', {
        method: 'POST',
        body: JSON.stringify({
          id,
          token: token || '',
          formstep: "markAsRead",
          formStep: "markAsRead"
        })
      });
    },
    sendCampaign: (type, title, message) => {
      const token = getAccessToken();
      return request('/vdnotifications', {
        method: 'POST',
        body: JSON.stringify({
          type,
          title,
          message,
          token: token || '',
          formstep: "sendCampaign",
          formStep: "sendCampaign"
        })
      });
    }
  },
  reports: {
    getAdminReport: (formstep = 'course_analytics', payload = {}) => {
      return request('/vdadmin/report', {
        method: 'POST',
        body: JSON.stringify({ formstep, ...payload }),
        expectArray: true
      });
    },
    getSuperAdminReport: (formstep = 'user_activity', payload = {}) => {
      const cleanPayload = { ...payload };
      delete cleanPayload.admin_id;
      delete cleanPayload.formStep;
      return request('/superadmin/report', {
        method: 'POST',
        body: JSON.stringify({ formstep, ...cleanPayload }),
        expectArray: true
      });
    },
    getSuperAdmin: () => request('/reports/super-admin'),
    getAdmin: () => request('/reports/admin'),
  },
  analytics: {
    getUser: () => request('/analytics/user'),
    getContent: () => request('/analytics/content'),
    getRevenue: () => request('/analytics/revenue'),
    getEngagement: () => request('/analytics/engagement'),
    getStreaming: () => request('/analytics/streaming')
  },
  monitoring: {
    getLive: () => request('/monitoring/live'),
    getServer: () => request('/monitoring/server'),
    getSecurity: () => request('/monitoring/security'),
    getAlerts: () => request('/monitoring/alerts')
  },
  adminLogs: {
    list: (params = {}) => {
      const query = new URLSearchParams();
      if (params.date) query.append('date', params.date);
      if (params.admin) query.append('admin', params.admin);
      if (params.actionType) query.append('actionType', params.actionType);
      const queryString = query.toString();
      const querySuffix = queryString ? `?${queryString}` : '';
      return request(`/admin-logs${querySuffix}`);
    }
  },
  subscriptions: {
    list: () => request('/subscriptions')
  },
  plans: {
    list: () => request('/plans'),
    create: (name, price, durationDays, features) => {
      return request('/plans', {
        method: 'POST',
        body: JSON.stringify({ name, price, durationDays, features })
      });
    },
    update: (id, name, price, durationDays, features) => {
      return request(`/plans/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, price, durationDays, features })
      });
    },
    delete: (id) => {
      return request(`/plans/${id}`, {
        method: 'DELETE'
      });
    }
  },
  moderation: {
    getReports: () => request('/moderation/reports'),
    resolve: (reportId, action) => {
      return request('/moderation/resolve', {
        method: 'POST',
        body: JSON.stringify({ reportId, action })
      });
    }
  },
  payments: {
    getTransactions: () => request('/payments/transactions'),
    refund: (transactionId) => {
      return request('/payments/refund', {
        method: 'POST',
        body: JSON.stringify({ transactionId })
      });
    }
  },
  settings: {
    get: () => request('/settings'),
    update: (settingsData) => {
      return request('/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsData)
      });
    }
  },
  drafts: {
    getCourseDrafts: (adminId = null) => {
      const payload = { formstep: "getCourseDraft" };
      if (adminId !== null && adminId !== undefined && adminId !== '') {
        payload.admin_id = adminId;
      }
      return request('/vd_drafts', {
        method: 'POST',
        body: JSON.stringify(payload),
        expectArray: true
      });
    },

    deleteCourseDraft: (id) => {
      const payload = { formstep: "deleteDraft", formStep: "deleteDraft", id: String(id) };
      return request('/vd_drafts', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }
  },
  permissions: {
    getMatrix: () => {
      return request('/vd_permissions', {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'getPermissions',
          formStep: 'getPermissions'
        })
      });
    },
    updateMatrix: (permissionsMatrix, metadata = {}) => {
      return request('/vd_permissions', {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'updatePermissions',
          formStep: 'updatePermissions',
          permissions: permissionsMatrix,
          ...metadata
        })
      });
    }
  },
  courses: {
    deleteCourse: (payload = {}) => {
      const user = getCurrentUser();
      const isSuperAdmin = (payload.isSuperAdmin !== undefined)
        ? Boolean(payload.isSuperAdmin)
        : Boolean(user && (user.role === 'super_admin' || user.role_id === 1));
      const endpoint = isSuperAdmin ? '/dashboard/super-admin' : '/vdadminVideos';
      const cleanPayload = { ...payload };
      delete cleanPayload.formStep;
      delete cleanPayload.formstep;
      delete cleanPayload.isSuperAdmin;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formstep: "deleteCourse",
          ...cleanPayload
        })
      });
    }
  }
};
