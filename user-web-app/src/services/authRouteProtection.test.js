import {
  clearTokens,
  isTokenExpired,
  parseJwtPayload,
  getCurrentUser,
  api,
  performServerLogout,
  SESSION_TTL_MS,
  MAX_SESSION_TTL_MS,
  LOGOUT_TIMEOUT_MS,
  parseExpiryTimestamp,
  parseActivityTimestamp
} from './api';
import { toast } from '../context/ToastContext';

const createTestJwt = (payloadObj) => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify(payloadObj));
  const sig = 'mockSignature';
  return `${header}.${payload}.${sig}`;
};

describe('Auth and Route Protection Security Utilities', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('1. clearTokens functionality', () => {
    test('removes learner_user and lastUserActivity along with existing tokens and user data', () => {
      // Seed storage with all token, user, and session identifiers
      localStorage.setItem('accessToken', 'mock-access-token');
      localStorage.setItem('refreshToken', 'mock-refresh-token');
      localStorage.setItem('learner_accessToken', 'mock-learner-access');
      localStorage.setItem('learner_refreshToken', 'mock-learner-refresh');
      localStorage.setItem('user', JSON.stringify({ id: 1, role: 'user' }));
      localStorage.setItem('learner_user', JSON.stringify({ id: 1, role: 'user', name: 'Learner' }));
      localStorage.setItem('lastUserActivity', '1700000000000');
      localStorage.setItem('admin_user', JSON.stringify({ id: 99, role: 'admin' }));
      localStorage.setItem('rememberedPassword', 'secret');

      sessionStorage.setItem('accessToken', 'mock-sess-access');
      sessionStorage.setItem('refreshToken', 'mock-sess-refresh');
      sessionStorage.setItem('learner_user', JSON.stringify({ id: 1 }));
      sessionStorage.setItem('user', JSON.stringify({ id: 1 }));
      sessionStorage.setItem('lastUserActivity', '1700000000000');
      sessionStorage.setItem('tempLoginData', 'temp');

      // Execute clearTokens
      clearTokens();

      // Assert learner_user and lastUserActivity are explicitly removed from both stores
      expect(localStorage.getItem('learner_user')).toBeNull();
      expect(localStorage.getItem('lastUserActivity')).toBeNull();
      expect(sessionStorage.getItem('learner_user')).toBeNull();
      expect(sessionStorage.getItem('lastUserActivity')).toBeNull();

      // Assert all tokens and user data are removed
      expect(localStorage.getItem('accessToken')).toBeNull();
      expect(localStorage.getItem('refreshToken')).toBeNull();
      expect(localStorage.getItem('learner_accessToken')).toBeNull();
      expect(localStorage.getItem('learner_refreshToken')).toBeNull();
      expect(localStorage.getItem('user')).toBeNull();
      expect(localStorage.getItem('admin_user')).toBeNull();
      expect(sessionStorage.getItem('accessToken')).toBeNull();
      expect(sessionStorage.getItem('refreshToken')).toBeNull();
      expect(sessionStorage.getItem('tempLoginData')).toBeNull();
    });
  });

  describe('2. JWT Expiry and Token Validation', () => {
    test('isTokenExpired returns true for null, empty or undefined tokens', () => {
      expect(isTokenExpired(null)).toBe(true);
      expect(isTokenExpired(undefined)).toBe(true);
      expect(isTokenExpired('')).toBe(true);
      expect(isTokenExpired('   ')).toBe(true);
      expect(isTokenExpired('null')).toBe(true);
      expect(isTokenExpired('undefined')).toBe(true);
    });

    test('isTokenExpired returns true for expired JWT tokens', () => {
      const pastExp = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      const expiredJwt = createTestJwt({ id: 'u1', role: 'user', exp: pastExp });
      expect(isTokenExpired(expiredJwt)).toBe(true);
    });

    test('isTokenExpired returns false for active unexpired JWT tokens', () => {
      const futureExp = Math.floor(Date.now() / 1000) + 7200; // 2 hours in future
      const activeJwt = createTestJwt({ id: 'u1', role: 'user', exp: futureExp });
      expect(isTokenExpired(activeJwt)).toBe(false);
    });

    test('parseJwtPayload correctly extracts token claims', () => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const token = createTestJwt({ id: 42, role: 'learner', email: 'test@example.com', exp });
      const payload = parseJwtPayload(token);
      expect(payload).not.toBeNull();
      expect(payload.id).toBe(42);
      expect(payload.role).toBe('learner');
      expect(payload.exp).toBe(exp);
    });
  });

  describe('3. Protected Route Security & getCurrentUser', () => {
    test('getCurrentUser returns null when token is expired even if user object exists', () => {
      const pastExp = Math.floor(Date.now() / 1000) - 60;
      const expiredToken = createTestJwt({ id: 'u1', exp: pastExp });
      localStorage.setItem('accessToken', expiredToken);
      localStorage.setItem('learner_user', JSON.stringify({ id: 'u1', role: 'user', name: 'Learner' }));

      // Token is expired -> user object cannot be trusted
      expect(getCurrentUser()).toBeNull();
    });

    test('getCurrentUser returns user when valid unexpired token exists', () => {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const validToken = createTestJwt({ id: 'u1', exp: futureExp });
      localStorage.setItem('accessToken', validToken);
      localStorage.setItem('learner_user', JSON.stringify({ id: 'u1', role: 'user', name: 'Learner' }));

      const user = getCurrentUser();
      expect(user).not.toBeNull();
      expect(user.id).toBe('u1');
    });

    test('getCurrentUser returns null when token is missing', () => {
      localStorage.setItem('learner_user', JSON.stringify({ id: 'u1', role: 'user' }));
      expect(getCurrentUser()).toBeNull();
    });
  });

  describe('4. api.auth.me and SESSION_TTL_MS configuration', () => {
    test('api.auth.me is defined as a function for session verification on app load', () => {
      expect(typeof api.auth.me).toBe('function');
    });

    test('SESSION_TTL_MS exports 1 hour in milliseconds', () => {
      expect(SESSION_TTL_MS).toBe(60 * 60 * 1000);
    });

    test('parseExpiryTimestamp and parseActivityTimestamp reject non-finite/negative values and clamp extreme values', () => {
      const now = 1_750_000_000_000;
      expect(parseExpiryTimestamp('Infinity', { now })).toBeNull();
      expect(parseExpiryTimestamp('NaN', { now })).toBeNull();
      expect(parseExpiryTimestamp('-500', { now })).toBeNull();
      expect(parseExpiryTimestamp('', { now })).toBeNull();
      expect(parseExpiryTimestamp(now + 10 * MAX_SESSION_TTL_MS, { now })).toBe(now + MAX_SESSION_TTL_MS);

      expect(parseActivityTimestamp('Infinity', { now })).toBeNull();
      expect(parseActivityTimestamp('-1', { now })).toBeNull();
      expect(parseActivityTimestamp('1234abc', { now })).toBeNull();
      expect(parseActivityTimestamp(now + 500_000, { now })).toBe(now);
    });

    test('isTokenExpired clock-skew fallback fails closed on tampered non-finite lastUserActivity', () => {
      const nowSec = Math.floor(Date.now() / 1000);
      // Token with > 2h clock skew triggers local lastUserActivity fallback
      const skewedToken = createTestJwt({ id: 'u1', iat: nowSec - 7200, exp: nowSec + 7200 });
      localStorage.setItem('lastUserActivity', 'Infinity');
      expect(isTokenExpired(skewedToken)).toBe(true);
    });

    test('performServerLogout awaits backend logout before clearTokens and surfaces failure on error or timeout', async () => {
      expect(LOGOUT_TIMEOUT_MS).toBe(5000);
      localStorage.setItem('accessToken', 'learner-access-token');
      const prevWebhook = process.env.REACT_APP_WEBHOOK_BASE_URL;
      process.env.REACT_APP_WEBHOOK_BASE_URL = 'http://localhost:5000';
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
        expect(localStorage.getItem('accessToken')).toBe('learner-access-token');
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining('/auth/logout'),
          expect.objectContaining({
            method: 'POST',
            credentials: 'include'
          })
        );

        resolveFetch({ ok: true });
        const okRes = await logoutPromise;
        expect(okRes.success).toBe(true);
        expect(localStorage.getItem('accessToken')).toBeNull();
        expect(toastErrorSpy).not.toHaveBeenCalled();

        localStorage.setItem('accessToken', 'learner-access-token-2');
        global.fetch = jest.fn().mockImplementation(() => new Promise(() => {}));
        const failRes = await performServerLogout({ timeoutMs: 25 });
        expect(failRes.success).toBe(false);
        expect(toastErrorSpy).toHaveBeenCalled();
        expect(localStorage.getItem('accessToken')).toBeNull();
      } finally {
        toastErrorSpy.mockRestore();
        global.fetch = originalFetch;
        if (prevWebhook !== undefined) process.env.REACT_APP_WEBHOOK_BASE_URL = prevWebhook;
        else delete process.env.REACT_APP_WEBHOOK_BASE_URL;
      }
    });

    test('getCurrentUser rejects any admin role variants via shared @xlurn/shared/roles map', () => {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      localStorage.setItem('accessToken', createTestJwt({ id: 'a1', exp: futureExp }));

      ['admin', 'ADMIN', 'client_admin', 'super_admin', 'Author Admin'].forEach((role) => {
        localStorage.setItem('learner_user', JSON.stringify({ id: 'a1', role }));
        expect(getCurrentUser()).toBeNull();
      });

      localStorage.setItem('learner_user', JSON.stringify({ id: 'a2', role_id: 2 }));
      expect(getCurrentUser()).toBeNull();

      localStorage.setItem('learner_user', JSON.stringify({ id: 'u2', role: 'end_user' }));
      expect(getCurrentUser()).toEqual({ id: 'u2', role: 'end_user' });
    });
  });
});
