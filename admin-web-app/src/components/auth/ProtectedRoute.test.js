import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import * as AuthContextModule from '../../context/AuthContext';
import * as apiModule from '../../services/api';

const makeJwt = (expOffsetSeconds) => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      id: 'a1',
      role: 'admin',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds
    })
  );
  return `${header}.${payload}.sig`;
};

const renderProtected = (initialPath = '/admin') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <div>Protected Admin Content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('ProtectedRoute Authentication & Session Verification Guard', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  test('redirects to /login when AuthContext isAuthenticated is stale true but local session is expired (AND condition)', () => {
    const expiredAt = Date.now() - 10_000;
    const adminUser = { id: 'a1', role: 'admin' };
    sessionStorage.setItem('admin_session_expires_at', String(expiredAt));
    sessionStorage.setItem('admin_session_user', JSON.stringify(adminUser));

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: jest.fn()
    });
    const verifySpy = jest.spyOn(apiModule, 'verifySession');

    renderProtected();

    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(verifySpy).not.toHaveBeenCalled();
  });

  test('redirects to /login when local session is unexpired but AuthContext isAuthenticated is false', () => {
    const adminUser = { id: 'a1', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000);

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: false,
      user: adminUser,
      syncAuth: jest.fn()
    });

    renderProtected();

    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  test('redirects to /login when stored JWT token is expired even if session expiry timestamp is in future', () => {
    const adminUser = { id: 'a1', role: 'admin' };
    const expiredJwt = makeJwt(-300);
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: expiredJwt
    });

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: jest.fn()
    });

    renderProtected();

    expect(apiModule.isTokenExpired(expiredJwt)).toBe(true);
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  test('waits in explicit verifying state before rendering protected content until verifySession succeeds', async () => {
    const adminUser = { id: 'a1', role: 'admin' };
    const validJwt = makeJwt(3600);
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: validJwt
    });

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: jest.fn()
    });

    let resolveVerify;
    jest.spyOn(apiModule, 'verifySession').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveVerify = resolve;
        })
    );

    renderProtected();

    // Must not render protected children while awaiting server session verification
    expect(screen.getByTestId('session-verifying')).toBeInTheDocument();
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();

    resolveVerify({ valid: true, user: adminUser });

    await waitFor(() => {
      expect(screen.getByText('Protected Admin Content')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('session-verifying')).not.toBeInTheDocument();
  });

  test('redirects to /login when backend session verification returns valid: false', async () => {
    const adminUser = { id: 'a1', role: 'admin' };
    const validJwt = makeJwt(3600);
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: validJwt
    });

    const syncAuthMock = jest.fn();
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: syncAuthMock
    });

    jest.spyOn(apiModule, 'verifySession').mockResolvedValueOnce({
      valid: false,
      message: 'Session revoked on server'
    });

    renderProtected();

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
    expect(syncAuthMock).toHaveBeenCalled();
  });

  test('redirects to /login when backend session verification throws an error', async () => {
    const adminUser = { id: 'a1', role: 'admin' };
    const validJwt = makeJwt(3600);
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: validJwt
    });

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: jest.fn()
    });

    jest.spyOn(apiModule, 'verifySession').mockRejectedValueOnce(new Error('Network down'));

    renderProtected();

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
  });

  test('renders offline retry UI when verifySession reports { valid: false, offline: true } and retries on click and online event', async () => {
    const adminUser = { id: 'a1', role: 'admin' };
    const validJwt = makeJwt(3600);
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: validJwt
    });

    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      user: adminUser,
      syncAuth: jest.fn()
    });

    const verifySpy = jest
      .spyOn(apiModule, 'verifySession')
      .mockResolvedValueOnce({ valid: false, offline: true, message: 'Server unreachable' })
      .mockResolvedValueOnce({ valid: false, offline: true, message: 'Still offline' })
      .mockResolvedValueOnce({ valid: true, user: adminUser });

    renderProtected();

    await waitFor(() => {
      expect(screen.getByTestId('session-offline')).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();

    // Manual retry while still offline stays in offline state
    fireEvent.click(screen.getByRole('button', { name: 'Retry Verification' }));
    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Still offline')).toBeInTheDocument();
    expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();

    // Coming back online triggers automatic retry and grants access once server confirms valid session
    fireEvent(window, new Event('online'));
    await waitFor(() => {
      expect(screen.getByText('Protected Admin Content')).toBeInTheDocument();
    });
    expect(verifySpy).toHaveBeenCalledTimes(3);
  });
});
