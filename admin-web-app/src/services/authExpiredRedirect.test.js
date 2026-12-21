import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { api, setSessionData, getAccessToken, onAuthExpired } from './api';
import { AuthExpiredRedirectHandler } from '../App';
import * as AuthContextModule from '../context/AuthContext';

describe('Admin API Service Decoupled AUTH_EXPIRED & Central Redirect Handling', () => {
  const prevApiBase = process.env.REACT_APP_API_BASE_URL;
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '#/admin';
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000/api';
    jest.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (prevApiBase === undefined) {
      delete process.env.REACT_APP_API_BASE_URL;
    } else {
      process.env.REACT_APP_API_BASE_URL = prevApiBase;
    }
    localStorage.clear();
    sessionStorage.clear();
  });

  test('failed token refresh clears tokens, does not mutate window.location.hash, and throws AUTH_EXPIRED', async () => {
    setSessionData({ id: 'a1', role: 'admin' }, Date.now() + 3600_000, {
      accessToken: 'admin-acc',
      refreshToken: 'admin-ref',
    });

    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) {
        return Promise.resolve({ ok: false, status: 401, json: async () => ({}) });
      }
      return Promise.resolve({ ok: false, status: 401, json: async () => ({ message: 'Expired' }) });
    });

    const listener = jest.fn();
    const unsub = onAuthExpired(listener);

    let caughtError = null;
    try {
      await api.videos.list();
    } catch (err) {
      caughtError = err;
    } finally {
      unsub();
    }

    expect(caughtError).toBeTruthy();
    expect(caughtError.status).toBe(401);
    expect(caughtError.code).toBe('AUTH_EXPIRED');
    expect(caughtError.redirect).toBe('/login');
    expect(getAccessToken()).toBeNull();
    expect(window.location.hash).toBe('#/admin');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(caughtError);
  });

  test('token refresh exception clears tokens, does not mutate window.location.hash, and throws AUTH_EXPIRED', async () => {
    setSessionData({ id: 'a1', role: 'admin' }, Date.now() + 3600_000, {
      accessToken: 'admin-acc',
      refreshToken: 'admin-ref',
    });

    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) {
        return Promise.reject(new Error('Refresh network down'));
      }
      return Promise.resolve({ ok: false, status: 401, json: async () => ({}) });
    });

    await expect(api.videos.list()).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_EXPIRED',
      redirect: '/login',
    });

    expect(getAccessToken()).toBeNull();
    expect(window.location.hash).toBe('#/admin');
  });

  test('concurrent 401 failures share one refresh call and trigger central router redirect only once', async () => {
    setSessionData({ id: 'a1', role: 'admin' }, Date.now() + 3600_000, {
      accessToken: 'admin-acc',
      refreshToken: 'admin-ref',
    });

    const syncAuthMock = jest.fn();
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      syncAuth: syncAuthMock,
    });

    let refreshCalls = 0;
    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) {
        refreshCalls += 1;
        return new Promise((resolve) =>
          setTimeout(() => resolve({ ok: false, status: 401, json: async () => ({}) }), 10)
        );
      }
      return Promise.resolve({ ok: false, status: 401, json: async () => ({}) });
    });

    let loginRenders = 0;
    const LoginStub = () => {
      loginRenders += 1;
      return <div>Admin Login Page</div>;
    };

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthExpiredRedirectHandler isAuthPage={false} />
        <Routes>
          <Route path="/admin" element={<div>Admin Dashboard</div>} />
          <Route path="/login" element={<LoginStub />} />
        </Routes>
      </MemoryRouter>
    );

    const results = await Promise.allSettled([
      api.videos.list(),
      api.videos.list(),
      api.videos.list(),
    ]);

    expect(results.every((r) => r.status === 'rejected' && r.reason?.code === 'AUTH_EXPIRED')).toBe(true);
    expect(refreshCalls).toBe(1);

    await waitFor(() => {
      expect(screen.getByText('Admin Login Page')).toBeInTheDocument();
    });
    expect(syncAuthMock).toHaveBeenCalledTimes(1);
    expect(loginRenders).toBe(1);
    expect(window.location.hash).toBe('#/admin');
  });
});
