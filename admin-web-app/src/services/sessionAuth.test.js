import {
  isSessionExpired,
  setSessionData,
  clearTokens,
  getCurrentUser,
  getAccessToken,
  getRefreshToken,
  verifySession,
  performServerLogout,
  parseExpiryTimestamp,
  parseActivityTimestamp,
  MAX_SESSION_TTL_MS,
  SESSION_TTL_MS,
  LOGOUT_TIMEOUT_MS
} from './api';
import { toast } from '../context/ToastContext';

describe('Admin Session Security & Expiry Management', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('isSessionExpired returns true when no expiry timestamp exists', () => {
    expect(isSessionExpired()).toBe(true);
  });

  test('isSessionExpired returns true when expiry timestamp is in the past', () => {
    sessionStorage.setItem('admin_session_expires_at', (Date.now() - 5000).toString());
    expect(isSessionExpired()).toBe(true);
  });

  test('isSessionExpired returns false when expiry timestamp is in the future', () => {
    sessionStorage.setItem('admin_session_expires_at', (Date.now() + SESSION_TTL_MS).toString());
    expect(isSessionExpired()).toBe(false);
  });

  test('setSessionData stores user and expiry in session and local storage', () => {
    const adminUser = {
      id: 'a1',
      name: 'Super Admin',
      email: 'admin@example.com',
      role: 'super_admin'
    };
    const futureExpiry = Date.now() + SESSION_TTL_MS;
    setSessionData(adminUser, futureExpiry);

    // Verify session data
    expect(isSessionExpired()).toBe(false);
    expect(getCurrentUser()).toEqual(adminUser);

    // Verify user profile is saved in localStorage for persistent route guarding
    expect(localStorage.getItem('admin_user')).toEqual(JSON.stringify(adminUser));

    // Verify token getters return null when tokens were not passed
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  test('setSessionData with tokens stores tokens in memory, session storage, and local storage', () => {
    const adminUser = {
      id: 'a1',
      name: 'Super Admin',
      email: 'admin@example.com',
      role: 'super_admin'
    };
    const futureExpiry = Date.now() + SESSION_TTL_MS;
    setSessionData(adminUser, futureExpiry, {
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token'
    });

    expect(isSessionExpired()).toBe(false);
    expect(getCurrentUser()).toEqual(adminUser);
    expect(getAccessToken()).toBe('test-access-token');
    expect(getRefreshToken()).toBe('test-refresh-token');

    // Tokens are safely available for authorized API calls
    expect(localStorage.getItem('admin_accessToken')).toBe('test-access-token');
    expect(localStorage.getItem('admin_refreshToken')).toBe('test-refresh-token');
    expect(localStorage.getItem('accessToken')).toBe('test-access-token');
    expect(localStorage.getItem('refreshToken')).toBe('test-refresh-token');
    expect(localStorage.getItem('admin_user')).toEqual(JSON.stringify(adminUser));
  });

  test('getCurrentUser returns null if session is expired even if user was previously stored', () => {
    const adminUser = { id: 'a2', name: 'Admin', email: 'admin2@test.com', role: 'admin' };
    sessionStorage.setItem('admin_session_user', JSON.stringify(adminUser));
    sessionStorage.setItem('admin_session_expires_at', (Date.now() - 1000).toString());

    expect(isSessionExpired()).toBe(true);
    expect(getCurrentUser()).toBeNull();
  });

  test('clearTokens cleans up session and local keys synchronously without fire-and-forget fetch', () => {
    const adminUser = { id: 'a3', name: 'Admin', email: 'admin3@test.com', role: 'admin' };
    setSessionData(adminUser, Date.now() + SESSION_TTL_MS);

    localStorage.setItem('server_url', 'http://localhost:5000');
    localStorage.setItem('serverUrl', 'http://localhost:5000');
    localStorage.setItem('admin_accessToken', 'dummy-token');
    localStorage.setItem('admin_refreshToken', 'dummy-refresh');

    const originalFetch = global.fetch;
    const mockFetch = jest.fn();
    global.fetch = mockFetch;

    try {
      clearTokens();

      expect(isSessionExpired()).toBe(true);
      expect(getCurrentUser()).toBeNull();
      expect(localStorage.getItem('admin_accessToken')).toBeNull();
      expect(localStorage.getItem('admin_refreshToken')).toBeNull();
      expect(localStorage.getItem('server_url')).toBeNull();
      expect(localStorage.getItem('serverUrl')).toBeNull();
      expect(sessionStorage.getItem('admin_session_user')).toBeNull();
      expect(sessionStorage.getItem('admin_session_expires_at')).toBeNull();
      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });

  test('performServerLogout awaits backend logout BEFORE clearing tokens, and shows failure on error or timeout', async () => {
    expect(LOGOUT_TIMEOUT_MS).toBe(5000);
    const adminUser = { id: 'a3b', name: 'Admin', email: 'admin3b@test.com', role: 'admin' };
    setSessionData(adminUser, Date.now() + SESSION_TTL_MS, {
      accessToken: 'dummy-access',
      refreshToken: 'dummy-refresh'
    });

    const prevApiBase = process.env.REACT_APP_API_BASE_URL;
    const prevWebhook = process.env.REACT_APP_WEBHOOK_BASE_URL;
    delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    const originalFetch = global.fetch;
    const toastErrorSpy = jest.spyOn(toast, 'error').mockImplementation(() => {});

    try {
      let resolveFetch;
      global.fetch = jest.fn().mockImplementation(
        () => new Promise((resolve) => {
          resolveFetch = resolve;
        })
      );

      const logoutPromise = performServerLogout();

      // While backend logout is in-flight, local tokens must NOT yet be cleared
      expect(localStorage.getItem('admin_accessToken')).toBe('dummy-access');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/auth/logout'),
        expect.objectContaining({
          method: 'POST',
          credentials: 'include'
        })
      );

      resolveFetch({ ok: true });
      const res = await logoutPromise;
      expect(res.success).toBe(true);
      expect(localStorage.getItem('admin_accessToken')).toBeNull();
      expect(toastErrorSpy).not.toHaveBeenCalled();

      // Timeout / failure notifies the user and then clears local tokens
      setSessionData(adminUser, Date.now() + SESSION_TTL_MS, {
        accessToken: 'dummy-access-2'
      });
      global.fetch = jest.fn().mockImplementation(() => new Promise(() => {}));
      const failRes = await performServerLogout({ timeoutMs: 25 });
      expect(failRes.success).toBe(false);
      expect(toastErrorSpy).toHaveBeenCalled();
      expect(localStorage.getItem('admin_accessToken')).toBeNull();
    } finally {
      toastErrorSpy.mockRestore();
      global.fetch = originalFetch;
      if (prevApiBase !== undefined) process.env.REACT_APP_API_BASE_URL = prevApiBase;
      else delete process.env.REACT_APP_API_BASE_URL;
      if (prevWebhook !== undefined) process.env.REACT_APP_WEBHOOK_BASE_URL = prevWebhook;
      else delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    }
  });

  test('SESSION_TTL_MS is exported as 1 hour in ms and used as default expiry by setSessionData', () => {
    expect(SESSION_TTL_MS).toBe(60 * 60 * 1000);
    const before = Date.now();
    setSessionData({ id: 'a4', role: 'admin' });
    const after = Date.now();
    const storedExpiry = parseExpiryTimestamp(sessionStorage.getItem('admin_session_expires_at'));
    expect(storedExpiry).toBeGreaterThanOrEqual(before + SESSION_TTL_MS);
    expect(storedExpiry).toBeLessThanOrEqual(after + SESSION_TTL_MS);
  });

  test('isSessionExpired fails closed for non-finite, negative, blank, or tampered storage timestamps', () => {
    const adminUser = { id: 'a5', role: 'admin' };
    sessionStorage.setItem('admin_session_user', JSON.stringify(adminUser));

    ['NaN', 'Infinity', '-Infinity', '1e309', '-5000', '0', '', '   ', '12345abc'].forEach((badVal) => {
      sessionStorage.setItem('admin_session_expires_at', badVal);
      expect(isSessionExpired()).toBe(true);
    });

    sessionStorage.removeItem('admin_session_expires_at');
    ['NaN', 'Infinity', '-100', '0', '', 'tampered'].forEach((badAct) => {
      localStorage.setItem('lastUserActivity', badAct);
      expect(isSessionExpired()).toBe(true);
    });
  });

  test('parseExpiryTimestamp and parseActivityTimestamp clamp oversized future values to safe bounds', () => {
    const now = 1_750_000_000_000;
    expect(parseExpiryTimestamp(now + 10 * MAX_SESSION_TTL_MS, { now })).toBe(now + MAX_SESSION_TTL_MS);
    expect(parseExpiryTimestamp('9007199254740991', { now })).toBe(now + MAX_SESSION_TTL_MS);
    expect(parseExpiryTimestamp('Infinity', { now })).toBeNull();
    expect(parseExpiryTimestamp('-1', { now })).toBeNull();

    expect(parseActivityTimestamp(now + 999_999_999, { now })).toBe(now);
    expect(parseActivityTimestamp('Infinity', { now })).toBeNull();
    expect(parseActivityTimestamp('0', { now })).toBeNull();
  });

  test('verifySession rejects expired or non-finite server expiresAt even when client storage was valid', async () => {
    const adminUser = { id: 'a6', role: 'admin' };
    setSessionData(adminUser, Date.now() + SESSION_TTL_MS);

    const prevApiBase = process.env.REACT_APP_API_BASE_URL;
    const prevWebhook = process.env.REACT_APP_WEBHOOK_BASE_URL;
    delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    const originalFetch = global.fetch;

    try {
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ valid: true, user: adminUser, expiresAt: Date.now() - 1000 })
      });
      const expiredRes = await verifySession();
      expect(expiredRes.valid).toBe(false);

      setSessionData(adminUser, Date.now() + SESSION_TTL_MS);
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ valid: true, user: adminUser, expiresAt: 'Infinity' })
      });
      const badRes = await verifySession();
      expect(badRes.valid).toBe(false);
    } finally {
      global.fetch = originalFetch;
      if (prevApiBase !== undefined) process.env.REACT_APP_API_BASE_URL = prevApiBase;
      else delete process.env.REACT_APP_API_BASE_URL;
      if (prevWebhook !== undefined) process.env.REACT_APP_WEBHOOK_BASE_URL = prevWebhook;
      else delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    }
  });

  test('getCurrentUser filters out any learner role variants using shared @xlurn/shared/roles map', () => {
    ['user', 'USER', 'student', 'end_user', 'END USER', 'learner'].forEach((role) => {
      setSessionData({ id: 'u-x', role }, Date.now() + SESSION_TTL_MS);
      expect(getCurrentUser()).toBeNull();
    });

    setSessionData({ id: 'u-3', role_id: 3 }, Date.now() + SESSION_TTL_MS);
    expect(getCurrentUser()).toBeNull();

    const validAdmin = { id: 'a-ok', role: 'client_admin' };
    setSessionData(validAdmin, Date.now() + SESSION_TTL_MS);
    expect(getCurrentUser()).toEqual(validAdmin);
  });

  test('verifySession fails closed with { valid: false, offline: true } on fetch network error even when local session is unexpired', async () => {
    const adminUser = { id: 'a7', name: 'Admin', role: 'admin' };
    setSessionData(adminUser, Date.now() + SESSION_TTL_MS, {
      accessToken: 'opaque-offline-token'
    });

    const prevApiBase = process.env.REACT_APP_API_BASE_URL;
    const prevWebhook = process.env.REACT_APP_WEBHOOK_BASE_URL;
    delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    const originalFetch = global.fetch;

    try {
      global.fetch = jest.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const res = await verifySession();
      expect(res.valid).toBe(false);
      expect(res.offline).toBe(true);
      expect(res.user).toBeUndefined();
      // Preserve tokens temporarily so offline retry verification can re-attempt when back online
      expect(getAccessToken()).toBe('opaque-offline-token');
    } finally {
      global.fetch = originalFetch;
      if (prevApiBase !== undefined) process.env.REACT_APP_API_BASE_URL = prevApiBase;
      else delete process.env.REACT_APP_API_BASE_URL;
      if (prevWebhook !== undefined) process.env.REACT_APP_WEBHOOK_BASE_URL = prevWebhook;
      else delete process.env.REACT_APP_WEBHOOK_BASE_URL;
    }
  });
});
