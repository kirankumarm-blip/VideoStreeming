import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { api, setTokens, setCurrentUser, getRefreshToken, onAuthExpired } from './api';
import { AuthExpiredRedirectHandler } from '../App';
import * as AuthContextModule from '../context/AuthContext';

describe('Learner API Service Decoupled AUTH_EXPIRED & Central Redirect Handling', () => {
  const prevApiBase = process.env.REACT_APP_API_BASE_URL;
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '#/dashboard';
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
    setCurrentUser({ id: 'u1', role: 'user' });
    setTokens('user-acc', 'user-ref');

    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) {
        return Promise.resolve({ ok: false, status: 401, text: async () => '' });
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ message: 'Unauthorized' }),
      });
    });

    const listener = jest.fn();
    const unsub = onAuthExpired(listener);

    let caughtError = null;
    try {
      await api.videos.get('1');
    } catch (err) {
      caughtError = err;
    } finally {
      unsub();
    }

    expect(caughtError).toBeTruthy();
    expect(caughtError.status).toBe(401);
    expect(caughtError.code).toBe('AUTH_EXPIRED');
    expect(caughtError.redirect).toBe('/login');
    expect(getRefreshToken()).toBeNull();
    expect(window.location.hash).toBe('#/dashboard');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(caughtError);
  });

  test('token refresh exception clears tokens, does not mutate window.location.hash, and throws AUTH_EXPIRED', async () => {
    setCurrentUser({ id: 'u1', role: 'user' });
    setTokens('user-acc', 'user-ref');

    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) {
        return Promise.reject(new Error('Network failure'));
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ message: 'Unauthorized' }),
      });
    });

    await expect(api.videos.get('1')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_EXPIRED',
      redirect: '/login',
    });

    expect(getRefreshToken()).toBeNull();
    expect(window.location.hash).toBe('#/dashboard');
  });

  test('concurrent 401 failures share one refresh call and trigger central router redirect only once', async () => {
    setCurrentUser({ id: 'u1', role: 'user' });
    setTokens('user-acc', 'user-ref');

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
      return Promise.resolve({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ message: 'Unauthorized' }),
      });
    });

    let loginRenders = 0;
    const LoginStub = () => {
      loginRenders += 1;
      return <div>Learner Login Page</div>;
    };

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthExpiredRedirectHandler isAuthPage={false} />
        <Routes>
          <Route path="/dashboard" element={<div>Learner Dashboard</div>} />
          <Route path="/login" element={<LoginStub />} />
        </Routes>
      </MemoryRouter>
    );

    const results = await Promise.allSettled([
      api.videos.get('1'),
      api.videos.get('2'),
      api.videos.get('3'),
    ]);

    expect(results.every((r) => r.status === 'rejected' && r.reason?.code === 'AUTH_EXPIRED')).toBe(true);
    expect(refreshCalls).toBe(1);

    await waitFor(() => {
      expect(screen.getByText('Learner Login Page')).toBeInTheDocument();
    });
    expect(syncAuthMock).toHaveBeenCalledTimes(1);
    expect(loginRenders).toBe(1);
    expect(window.location.hash).toBe('#/dashboard');
  });
});
