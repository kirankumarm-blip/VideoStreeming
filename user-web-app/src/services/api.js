import { isAdminRole } from '@xlurn/shared/roles';
import { ERROR_CATALOG, extractServerErrorCode } from '@xlurn/shared/errorCodes';
import { translate } from '../context/LanguageContext';
import { getAssetBaseUrl } from '../utils/assetUrl';
import { validateApiOrigin } from '../utils/apiUrl';
import { getConfiguredWebhookBaseUrl } from '../utils/envConfig';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

export { getAssetUrl, getAssetBaseUrl } from '../utils/assetUrl';
export { getApiBaseUrl, calculateBackoffDelay, ALLOWED_ORIGINS, validateApiOrigin } from '../utils/apiUrl';

// Canonical session expiry window (1 hour in milliseconds) shared across session & inactivity timers
export const SESSION_TTL_MS = 60 * 60 * 1000;
// Safe upper bound for server-issued session expiry timestamps (24 hours)
export const MAX_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
// Default timeout for waiting on backend logout before forcing local session cleanup
export const LOGOUT_TIMEOUT_MS = 5000;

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
export {
  generateCorrelationId,
  extractRequestId,
  sanitizeErrorMessage,
  formatDisplayErrorMessage,
  logFormError,
  handleFormApiError
} from '../utils/formErrorHandler';

export const getBaseUrl = () => {
  const url = getConfiguredWebhookBaseUrl() || 'https://uat-02-admin-api.darpanx.com/webhook';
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

const refreshAuthSession = async (refreshToken) => {
  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      const refreshResponse = await fetch(`${getBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!refreshResponse.ok) {
        return null;
      }

      const data = await refreshResponse.json();
      setTokens(data.accessToken, data.refreshToken);
      return data;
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

// Helper to get tokens - strictly from dedicated token storage, never resurrected from user profiles
export const getAccessToken = () => {
  const t = localStorage.getItem('learner_accessToken') || 
            localStorage.getItem('accessToken') || 
            localStorage.getItem('token') || 
            sessionStorage.getItem('accessToken') || 
            sessionStorage.getItem('token');
  return isValidToken(t) ? t.trim() : null;
};
export const getRefreshToken = () => {
  const t = localStorage.getItem('learner_refreshToken') || 
            localStorage.getItem('refreshToken') || 
            localStorage.getItem('token') || 
            sessionStorage.getItem('refreshToken') || 
            sessionStorage.getItem('token');
  return isValidToken(t) ? t.trim() : null;
};
export const setTokens = (accessToken, refreshToken) => {
  if (isValidToken(accessToken)) {
    localStorage.setItem('accessToken', accessToken.trim());
    localStorage.setItem('learner_accessToken', accessToken.trim());
  }
  if (isValidToken(refreshToken)) {
    localStorage.setItem('refreshToken', refreshToken.trim());
    localStorage.setItem('learner_refreshToken', refreshToken.trim());
  }
};
export const clearTokens = () => {
  // Centralized authentication cleanup: clears all credentials and cached session identifiers
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  localStorage.removeItem('learner_user');
  localStorage.removeItem('learner_accessToken');
  localStorage.removeItem('learner_refreshToken');
  localStorage.removeItem('token');
  localStorage.removeItem('admin_user');
  localStorage.removeItem('admin_accessToken');
  localStorage.removeItem('admin_refreshToken');
  localStorage.removeItem('rememberedPassword');
  localStorage.removeItem('lastUserActivity');
  localStorage.removeItem('server_url');
  localStorage.removeItem('serverUrl');
  sessionStorage.removeItem('accessToken');
  sessionStorage.removeItem('refreshToken');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
  sessionStorage.removeItem('learner_user');
  sessionStorage.removeItem('admin_user');
  sessionStorage.removeItem('tempLoginData');
  sessionStorage.removeItem('rememberedPassword');
  sessionStorage.removeItem('lastUserActivity');
};

// Helper to safely parse JWT payload
export const parseJwtPayload = (token) => {
  if (!isValidToken(token)) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    let base64Url = parts[1];
    let base64 = base64Url.replaceAll('-', '+').replaceAll('_', '/');
    const pad = (4 - (base64.length % 4)) % 4;
    base64 += '='.repeat(pad);
    try {
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.codePointAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (e1) {
      logger.debug('JWT UTF-8 decode fallback triggered:', e1);
      return JSON.parse(atob(base64));
    }
  } catch (e) {
    logger.warn('Failed to parse JWT payload:', e);
    return null;
  }
};

// Validates whether a token exists and is not expired
export const isTokenExpired = (token) => {
  if (!isValidToken(token)) return true;
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload !== 'object') {
    // If not a parseable JWT, it may be an opaque session token - do not falsely expire
    return false;
  }
  if (typeof payload.exp !== 'number') {
    return false;
  }

  // Normalize exp and current time to seconds
  const expSeconds = payload.exp > 1e11 ? Math.floor(payload.exp / 1000) : payload.exp;
  const nowSeconds = Math.floor(Date.now() / 1000);

  // If iat (issued at) claim is present, handle client-server clock skew safely
  if (typeof payload.iat === 'number') {
    const iatSeconds = payload.iat > 1e11 ? Math.floor(payload.iat / 1000) : payload.iat;
    const tokenLifetime = expSeconds - iatSeconds;

    // Detect substantial clock skew between client and server (e.g. client clock is ahead/behind by > 1 hour)
    const clockSkew = nowSeconds - iatSeconds;
    const sessionTtlSeconds = SESSION_TTL_MS / 1000;
    if (tokenLifetime > 0 && Math.abs(clockSkew) > sessionTtlSeconds) {
      // Calculate remaining validity based on elapsed local time since login activity
      const rawLastActivity = localStorage.getItem('lastUserActivity');
      if (rawLastActivity !== null) {
        const now = Date.now();
        const lastActivity = parseActivityTimestamp(rawLastActivity, { now });
        if (lastActivity === null) {
          return true; // Fail closed on invalid or non-finite activity timestamp
        }
        const elapsedSec = Math.max(0, (now - lastActivity) / 1000);
        return elapsedSec > tokenLifetime;
      }
      return false;
    }
  }

  // Standard absolute expiration check with 60s buffer for minor clock jitter
  return expSeconds <= (nowSeconds - 60);
};

export const getCurrentUser = () => {
  try {
    // Cached user details alone are NEVER treated as proof of authentication
    const token = getRefreshToken() || getAccessToken();
    if (!isValidToken(token) || isTokenExpired(token)) {
      return null;
    }
    const rawUser = localStorage.getItem('learner_user') || localStorage.getItem('user');
    if (!rawUser) return null;
    const u = JSON.parse(rawUser);
    if (!u || typeof u !== 'object') return null;
    // If the active user in localStorage is an admin, it's not a learner session
    if (isAdminRole(u.role ?? u.role_id)) {
      return null;
    }
    return u;
  } catch (e) {
    logger.warn('Failed to read current learner user from storage:', e);
    return null;
  }
};

export const setCurrentUser = (user) => {
  localStorage.setItem('learner_user', JSON.stringify(user));
  localStorage.setItem('user', JSON.stringify(user));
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

export function decryptUrl(ciphertextBase64) {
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
  if (!val.startsWith('http://') && !val.startsWith('https://') && !val.startsWith('/') && !val.startsWith('data:') && !val.startsWith('blob:')) {
    try {
      const decrypted = decryptUrl(val);
      if (decrypted && (decrypted.startsWith('http://') || decrypted.startsWith('https://') || decrypted.startsWith('/') || decrypted.startsWith('data:') || decrypted.startsWith('blob:'))) {
        return decrypted;
      }
    } catch (error) {
      logger.error('URL decryption failed:', error);
      toast.error('Unable to process the requested URL. Please try again.');
    }
  }
  return val;
}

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

const USER_LIST_URL_SUFFIXES = [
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

const USER_LIST_URL_SUBSTRINGS = [
  '/vdadminUsers',
  '/vdadminVideos',
  '/vd_subscriptions',
  '/vdsubscriptions',
  '/history',
  '/favorites',
  '/transactions',
  '/reports',
  '/admin-logs',
  '/monitoring',
  'analytics'
];

const USER_LIST_FORM_STEPS = new Set([
  'getPlans',
  'getAllAdmins',
  'getMyUsers',
  'blockedUsers',
  'getUserLogs',
  'getAllVideos',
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
  'levels',
  'getGender',
  'getStates',
  'getCity',
  'list'
]);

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

const normalizeUserEndpoint = (endpoint) => {
  if (endpoint.startsWith('/auth/login')) return '/vdlogin';
  if (endpoint.startsWith('/vd')) return endpoint;
  if (endpoint.startsWith('vd')) return `/${endpoint}`;
  if (endpoint.startsWith('/')) return `/vd${endpoint.substring(1)}`;
  return `/vd${endpoint}`;
};

const buildUserRequestHeaders = (rawHeaders, body) => {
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

const stripTokenFromBody = (body) => {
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

const throwUserAuthExpired = (message = 'Session expired. Please login again.') => {
  clearTokens();
  const authError = createAuthExpiredError(message);
  notifyAuthExpired(authError);
  throw authError;
};

const refreshUserUnauthorizedResponse = async (url, config) => {
  try {
    const refreshData = await refreshAuthSession(getRefreshToken());
    if (!refreshData) {
      throwUserAuthExpired();
    }
    config.headers.Authorization = `Bearer ${refreshData.token || refreshData.refreshToken || getRefreshToken()}`;
    return await fetch(url, config);
  } catch (e) {
    if (e?.code === 'AUTH_EXPIRED') {
      throw e;
    }
    logger.error('Token refresh failed', e);
    throwUserAuthExpired();
  }
};

const parseResponseBodyText = (responseRawText) => {
  try {
    return JSON.parse(responseRawText);
  } catch (e) {
    logger.debug('Response body is non-JSON text:', e);
    return responseRawText;
  }
};

const isUnauthorizedPayload = (status, responseData) => {
  if (status === 401) return true;
  if (typeof responseData === 'string') {
    return responseData.toLowerCase().includes('not logged in');
  }
  if (responseData && typeof responseData === 'object') {
    return String(responseData.message || responseData.error || '').toLowerCase().includes('not logged in');
  }
  return false;
};

const buildUserHttpError = (status, responseData) => {
  const serverCode = extractServerErrorCode(responseData, status);
  const catalogKey = serverCode ? ERROR_CATALOG[serverCode] : null;
  const fallbackMsg =
    (typeof responseData === 'object' && (responseData?.message || responseData?.error)) ||
    (typeof responseData === 'string' && responseData) ||
    `Request failed with status ${status}`;
  const errMsg = (catalogKey ? translate(catalogKey) : '') || fallbackMsg;

  const error = new Error(errMsg);
  error.status = status;
  error.statusCode = status;
  error.code = serverCode;
  error.data = typeof responseData === 'object' ? responseData : null;
  return error;
};

const isUserListResponseEndpoint = (cleanEndpoint, optionsBody) => {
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
    USER_LIST_URL_SUFFIXES.some((suffix) => urlPath.endsWith(suffix)) ||
    USER_LIST_URL_SUBSTRINGS.some((sub) => urlPath.includes(sub)) ||
    USER_LIST_FORM_STEPS.has(bodyObj.formstep) ||
    USER_LIST_FORM_STEPS.has(bodyObj.formStep)
  );
};

const unwrapUserResponsePayload = (responseData, isList, expectArray) => {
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

// Custom Fetch Wrapper with Auto Token Refresh
async function request(endpoint, options = {}) {
  const cleanEndpoint = normalizeUserEndpoint(endpoint);
  const url = `${getBaseUrl()}${cleanEndpoint}`;
  const headers = buildUserRequestHeaders(options.headers, options.body);
  const sanitizedBody = stripTokenFromBody(options.body);

  const config = {
    ...options,
    method: 'POST', // Force POST for all UAT n8n Webhook APIs
    headers,
    ...(sanitizedBody !== undefined ? { body: sanitizedBody } : {})
  };

  let response = await fetch(url, config);
  const isLoginRequest =
    url.includes('/login') ||
    url.includes('/vdlogin') ||
    cleanEndpoint.includes('login') ||
    cleanEndpoint.includes('/vdlogin');

  // If unauthorized, try to refresh token (skip on login requests)
  if ((response.status === 401 || response.status === 403) && getRefreshToken() && !isLoginRequest) {
    response = await refreshUserUnauthorizedResponse(url, config);
  }

  const responseRawText = await response.text().catch(() => '');
  const responseData = parseResponseBodyText(responseRawText);

  // Global 401 handling (except login): clear tokens and throw structured AUTH_EXPIRED error for central router handling
  if (isUnauthorizedPayload(response.status, responseData) && !isLoginRequest) {
    const errMsg = responseData?.message || responseData?.error || 'Session expired. Please login again.';
    throwUserAuthExpired(errMsg);
  }

  if (!response.ok) {
    throw buildUserHttpError(response.status, responseData);
  }

  if (Array.isArray(responseData)) {
    const isList = isUserListResponseEndpoint(cleanEndpoint, options.body);
    const result = unwrapUserResponsePayload(responseData, isList, options?.expectArray);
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
    headers,
  };
  const response = await fetch(url, config);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Upload request failed with status ${response.status}`);
  }
  return response.json();
}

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

  let browserName = 'unknown';
  if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) {
    browserName = 'chrome';
  } else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) {
    browserName = 'safari';
  } else if (/firefox|fxios/i.test(ua)) {
    browserName = 'firefox';
  } else if (/edg/i.test(ua)) {
    browserName = 'edge';
  } else if (/msie|trident/i.test(ua)) {
    browserName = 'ie';
  }

  let deviceModel = nav.platform || 'Unknown';
  const match = /\(([^()]+)\)/.exec(ua);
  if (match?.[1]) {
    deviceModel = match[1];
  }

  let deviceType = 'web';
  if (/mobile|android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua)) {
    deviceType = 'mobile';
  } else if (/tablet|ipad/i.test(ua)) {
    deviceType = 'tablet';
  }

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
  const activeToken = getAccessToken() || getRefreshToken();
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
      if (isValidToken(activeToken)) {
        headers.Authorization = `Bearer ${activeToken.trim()}`;
      }
      serverRequest = fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
        ...(controller ? { signal: controller.signal } : {}),
        body: logoutPayload
      }).then((res) => {
        if (res && res.ok === false) {
          throw new Error(`Logout failed with status ${res.status}`);
        }
        return res;
      });
    } else if (activeToken && isValidToken(activeToken)) {
      serverRequest = request('/logout', {
        method: 'POST',
        body: logoutPayload
      });
    }

    if (serverRequest) {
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

// API Endpoints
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
          portal_type: 'learner',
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
          portal_type: 'learner',
          device_type: deviceDetails.device_type,
          device_model: deviceDetails.device_model,
          brand: deviceDetails.brand,
          device_info: deviceDetails.device_info
        }),
      });
    },
    signup: (data) => {
      const acceptedTerms = Boolean(data.acceptedTerms ?? data.accepted_terms);
      const acceptedPrivacy = Boolean(data.acceptedPrivacy ?? data.accepted_privacy);
      const fallbackTimestamp = acceptedTerms || acceptedPrivacy ? new Date().toISOString() : null;
      const termsAcceptedAt = data.termsAcceptedAt || data.terms_accepted_at || (acceptedTerms ? fallbackTimestamp : null);
      const privacyAcceptedAt = data.privacyAcceptedAt || data.privacy_accepted_at || (acceptedPrivacy ? fallbackTimestamp : null);
      const acceptedAt = data.acceptedAt || data.accepted_at || termsAcceptedAt || privacyAcceptedAt;

      return request('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ 
          name: `${data.firstName} ${data.lastName}`,
          first_name: data.firstName,
          last_name: data.lastName,
          gender_id: data.genderId,
          date_of_birth: data.dob,
          email: data.email,
          country_code: data.country_code || data.countryCode || '+91',
          dial_code: data.dial_code || data.dialCode || data.country_code || '+91',
          country_iso: data.country_iso || data.countryIso || 'IN',
          mobile: data.mobile || '0000000000',
          password: data.password,
          type: data.type,
          accepted_terms: acceptedTerms,
          accepted_privacy: acceptedPrivacy,
          terms_accepted_at: termsAcceptedAt,
          privacy_accepted_at: privacyAcceptedAt,
          accepted_at: acceptedAt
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
        body: JSON.stringify({ email, formstep: 'forgotPassword' }),
      });
    },
    resetPassword: async (email, newPassword) => {
      const encryptedPassword = encryptPayload(newPassword);
      return request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ 
          email, 
          password: encryptedPassword,
          newPassword: encryptedPassword,
          formstep: 'vdresetPassword'
        }),
      });
    },
    me: async () => {
      try {
        return await request('/auth/me', {
          method: 'POST',
          body: JSON.stringify({ formstep: 'me' })
        });
      } catch (err) {
        // If /auth/me is not recognized or returns 404 (e.g. on UAT n8n webhook),
        // gracefully verify session via /vdUser with getProfile (standard UAT profile webhook)
        if (err && (err.status === 404 || err.statusCode === 404 || String(err.message).includes('404') || String(err.message).includes('not registered'))) {
          const token = getAccessToken();
          return await request('/vdUser', {
            method: 'POST',
            body: JSON.stringify({
              token: token || '',
              formstep: 'getProfile',
              formStep: 'getProfile'
            })
          });
        }
        throw err;
      }
    },
    getProfile: () => request('/auth/profile'),
    updateProfile: (formData) => {
      return request('/auth/profile', {
        method: 'PUT',
        body: formData, // FormData contains name, mobile, and optional avatar file
      });
    },
    saveProfile: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'saveProfile',
          formStep: 'saveProfile',
          name: payload.name || '',
          phonenumber: payload.phonenumber || payload.mobile || '',
          mobile: payload.mobile || payload.phonenumber || '',
          bio: payload.bio !== undefined ? payload.bio : '',
          ...payload
        })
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
      const expectArray = formstep === 'GetAdmins' || formstep === 'getAdminSA' || formstep === 'GetAdminSA' || formstep === 'getAllCourses' || formstep === 'users_all' || formstep === 'users_logs' || formstep === 'users_blocked' || formstep === 'getAllVidoes' || formstep === 'getCategories' || formstep === 'analytics' || formstep === 'levels';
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
        if (formStep === 'recently_palyed' || formStep === 'getQuizDetails' || formStep === 'getQuizHistory') {
          body.formstep = formStep;
        } else {
          body.formStep = formStep;
        }
      }

      // Ensure course_id and chapter_id parameters exist for vdUser API tracking
      if (body.course_id === undefined && body.courseId === undefined) {
        body.course_id = 0;
      } else if (body.course_id === undefined && body.courseId !== undefined) {
        body.course_id = body.courseId;
      }

      if (body.chapter_id === undefined && body.chapterId === undefined) {
        body.chapter_id = 0;
      } else if (body.chapter_id === undefined && body.chapterId !== undefined) {
        body.chapter_id = body.chapterId;
      }

      return request('/User', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
  },
  categories: {
    list: () => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getCategories" }),
      });
    },
    create: (name, description) => {
      return request('/categories', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "addCategory",
          name, 
          description 
        }),
      });
    },
    update: (id, name, description) => {
      return request('/categories', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "editCategory",
          id,
          name, 
          description 
        }),
      });
    },
    delete: (id) => {
      return request(`/categories/${id}`, {
        method: 'DELETE',
      });
    }
  },
  vdcategories: {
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
    }
  },
  admins: {
    list: () => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getAllAdmins" }),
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
    toggleStatus: (userId, nextStatus) => {
      return request('/admins', {
        method: 'POST',
        body: JSON.stringify({ 
          formstep: "activeStatus",
          user_id: userId,
          status: nextStatus
        }),
      });
    }
  },
  videos: {
    list: (params = {}) => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({ formStep: "getAllVideos" }),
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
    uploadChunk: (formData) => {
      return uploadRequest('/api/upload/chunk', {
        method: 'POST',
        body: formData
      });
    },
    completeChunkUpload: (uploadId, fileName, totalChunks) => {
      return uploadRequest('/api/upload/complete', {
        method: 'POST',
        body: JSON.stringify({ uploadId, fileName, totalChunks })
      });
    },
    getSubCategories: (categoryId) => {
      return request('/adminVideos', {
        method: 'POST',
        body: JSON.stringify({
          formStep: "getSubCategory",
          category_id: categoryId
        })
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
      const user = getCurrentUser();
      const isSuperAdmin = user && user.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/SuperAdminVideos' : '/adminVideos';
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          formStep: "getAdmins"
        }),
        expectArray: true
      });
    },
    registerVideo: async (payload) => {
      const user = getCurrentUser();
      const isSuperAdmin = user && user.role === 'super_admin';
      const cleanBase = (getBaseUrl() || '').trim().replace(/\/+$/, '');
      const endpoint = isSuperAdmin ? 'vdSuperAdminVideos' : 'vdadminVideos';
      const url = `${cleanBase}/${endpoint}`;
      const token = getRefreshToken();
      const bodyObj = {
        ...payload,
        formStep: 'uploadVideo'
      };
      if (token) {
        bodyObj.token = token;
      }
      const isDarpanx = url.includes('darpanx.com');
      const isRelativeWebhook = url.startsWith('/webhook');
      const shouldUseCredentials = !isDarpanx && !isRelativeWebhook;
      const headers = {
        'Content-Type': 'application/json',
      };
      if (isValidToken(token)) {
        headers['Authorization'] = `Bearer ${token.trim()}`;
      }
      const fetchConfig = {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
        ...(shouldUseCredentials ? { credentials: 'include' } : {})
      };
      let response;
      try {
        response = await fetch(url, fetchConfig);
      } catch (fetchErr) {
        if (fetchConfig.credentials === 'include') {
          const fallbackConfig = { ...fetchConfig };
          delete fallbackConfig.credentials;
          response = await fetch(url, fallbackConfig);
        } else {
          throw fetchErr;
        }
      }
      if (!response.ok) {
        throw new Error(`Failed to register video metadata: ${response.status}`);
      }
      return response.json();
    },

    uploadCourse: (payload) => {
      const user = getCurrentUser();
      const isSuperAdmin = user && user.role === 'super_admin';
      const endpoint = isSuperAdmin ? '/SuperAdminVideos' : '/adminVideos';
      const bodyObj = { ...payload };
      const step = bodyObj.formstep || bodyObj.formStep || (isSuperAdmin ? "uploadCourse" : "UploadCouse");
      delete bodyObj.formstep;
      delete bodyObj.formStep;
      bodyObj.formstep = step;
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(bodyObj)
      });
    },

    listCourses: (adminId = null) => {
      const user = getCurrentUser();
      const isSuperAdmin = user && user.role === 'super_admin';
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
    delete: (id) => {
      return request(`/videos/${id}`, {
        method: 'DELETE',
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
    list: () => {
      const token = getAccessToken();
      return request('/vdnotifications', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: "getNotifications",
          formStep: "getNotifications"
        }),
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
    saveNotification: (notificationId, status = 'read') => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: "saveNotification",
          notification_id: notificationId,
          status: status
        })
      });
    },
    saveAllNotifications: (notificationIds, status = 'read') => {
      const token = getAccessToken();
      const idsParam = Array.isArray(notificationIds) ? notificationIds.join(',') : notificationIds;
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: "saveNotification",
          notification_id: idsParam,
          status: status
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
  user: {
    getProfile: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'getProfile',
          formStep: 'getProfile',
          ...payload
        })
      });
    },
    saveProfile: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'saveProfile',
          formStep: 'saveProfile',
          name: payload.name || '',
          phonenumber: payload.phonenumber || payload.mobile || '',
          mobile: payload.mobile || payload.phonenumber || '',
          bio: payload.bio !== undefined ? payload.bio : '',
          ...payload
        })
      });
    },
    getPlayList: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'getPlayList',
          ...payload
        })
      });
    },
    getWatchHistory: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'getWatchHistory',
          ...payload
        })
      });
    },
    addPlaylist: (data = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'addPlaylist',
          video_id: data.video_id || data.videoId || data.id,
          title: data.title || '',
          thumbnail: data.thumbnail || data.image || '',
          video_url: data.video_url || data.videoUrl || data.url || '',
          ...data
        })
      });
    },
    getAllCategories: (payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'getAllCategories',
          ...payload
        })
      });
    },
    getSubCategories: (categoryId, payload = {}) => {
      const token = getAccessToken();
      return request('/vdUser', {
        method: 'POST',
        body: JSON.stringify({
          token: token || '',
          formstep: 'getSubCategory',
          category_id: categoryId,
          categoryId: categoryId,
          ...payload
        })
      });
    }
  },
  reports: {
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
      return request(`/admin-logs${queryString ? `?${queryString}` : ''}`);
    }
  },
  subscriptions: {
    list: () => request('/subscriptions'),
    getPlans: () => {
      return request('/vd_subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'getPlans'
        }),
        expectArray: true
      });
    }
  },
  plans: {
    list: () => request('/plans'),
    getPlans: () => {
      return request('/vd_subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          formstep: 'getPlans'
        }),
        expectArray: true
      });
    },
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
  search: {
    global: (query, { limit = 5, page = 1, signal } = {}) => {
      const trimmed = String(query || '').trim();
      const params = new URLSearchParams({
        q: trimmed,
        limit: String(limit),
        page: String(page)
      });
      return request(`/search?${params.toString()}`, {
        method: 'POST',
        body: JSON.stringify({
          q: trimmed,
          query: trimmed,
          limit,
          page,
          formstep: 'globalSearch',
          formStep: 'globalSearch'
        }),
        signal
      });
    }
  }
};
