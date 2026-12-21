import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import * as apiModule from '../services/api';

const AuthStateProbe = () => {
  const { user, isAuthenticated, isLoading, logout, canAccess } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="user-email">{user?.email || 'none'}</span>
      <span data-testid="can-access-admin">{String(canAccess(['admin']))}</span>
      <button type="button" onClick={logout}>
        Logout
      </button>
    </div>
  );
};

describe('AuthContext Initialization & Async Session Verification', () => {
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

  test('initializes with isLoading: true, isAuthenticated: false, user: null and waits for verifySession()', async () => {
    const adminUser = { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-1'
    });

    let resolveVerify;
    const verifySpy = jest.spyOn(apiModule, 'verifySession').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveVerify = resolve;
        })
    );

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    // Must remain loading and unauthenticated until verifySession resolves
    expect(screen.getByTestId('loading').textContent).toBe('true');
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(screen.getByTestId('user-email').textContent).toBe('none');
    expect(verifySpy).toHaveBeenCalledTimes(1);

    resolveVerify({ valid: true, user: adminUser });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });
    expect(screen.getByTestId('authenticated').textContent).toBe('true');
    expect(screen.getByTestId('user-email').textContent).toBe('admin@example.com');
  });

  test('treats expired local session as unauthenticated and finishes loading immediately', async () => {
    const adminUser = { id: 'a2', name: 'Expired Admin', email: 'expired@example.com', role: 'admin' };
    sessionStorage.setItem('admin_session_user', JSON.stringify(adminUser));
    sessionStorage.setItem('admin_session_expires_at', String(Date.now() - 5000));

    const verifySpy = jest.spyOn(apiModule, 'verifySession');

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(screen.getByTestId('user-email').textContent).toBe('none');
    expect(verifySpy).not.toHaveBeenCalled();
  });

  test('treats invalid verifySession response as unauthenticated and clears tokens', async () => {
    const adminUser = { id: 'a3', name: 'Revoked Admin', email: 'revoked@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-2'
    });

    jest.spyOn(apiModule, 'verifySession').mockResolvedValueOnce({
      valid: false,
      message: 'Invalid session'
    });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(screen.getByTestId('user-email').textContent).toBe('none');
  });

  test('ProtectedRoute waits while AuthContext verifies session, then renders protected route only if valid', async () => {
    const adminUser = { id: 'a4', name: 'Valid Admin', email: 'valid@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-3'
    });

    let resolveInitVerify;
    jest
      .spyOn(apiModule, 'verifySession')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInitVerify = resolve;
          })
      )
      .mockResolvedValue({ valid: true, user: adminUser });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <div>Secret Admin Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByTestId('session-verifying')).toBeInTheDocument();
    expect(screen.queryByText('Secret Admin Dashboard')).not.toBeInTheDocument();
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument();

    resolveInitVerify({ valid: true, user: adminUser });

    await waitFor(() => {
      expect(screen.getByText('Secret Admin Dashboard')).toBeInTheDocument();
    });
  });

  test('ProtectedRoute redirects to /login after AuthContext fails session verification', async () => {
    const adminUser = { id: 'a5', name: 'Bad Admin', email: 'bad@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-4'
    });

    jest.spyOn(apiModule, 'verifySession').mockRejectedValueOnce(new Error('401 Unauthorized'));

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <div>Secret Admin Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(screen.queryByText('Secret Admin Dashboard')).not.toBeInTheDocument();
  });

  test('logout awaits server logout and sets user: null and isAuthenticated: false while ignoring stale storage values', async () => {
    const adminUser = { id: 'a6', name: 'Active Admin', email: 'active@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-5'
    });
    jest.spyOn(apiModule, 'verifySession').mockResolvedValue({ valid: true, user: adminUser });
    const logoutSpy = jest.spyOn(apiModule.api.auth, 'logout').mockResolvedValue({ success: true });
    // Even if storage is not cleared cleanly, context value must use reducer state only
    const getCurrentUserSpy = jest.spyOn(apiModule, 'getCurrentUser').mockReturnValue(adminUser);
    jest.spyOn(apiModule, 'clearTokens').mockImplementation(() => {});

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });
    expect(screen.getByTestId('user-email').textContent).toBe('active@example.com');
    expect(screen.getByTestId('can-access-admin').textContent).toBe('true');

    getCurrentUserSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('false');
    });
    expect(logoutSpy).toHaveBeenCalledWith(1);
    expect(screen.getByTestId('user-email').textContent).toBe('none');
    expect(screen.getByTestId('can-access-admin').textContent).toBe('false');
    expect(getCurrentUserSpy).not.toHaveBeenCalled();
  });

  test('cross-tab storage event synchronizes login and logout into reducer via syncAuth', async () => {
    jest.spyOn(apiModule, 'verifySession').mockResolvedValue({ valid: false });

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });
    expect(screen.getByTestId('authenticated').textContent).toBe('false');

    // Another tab logs in and updates localStorage
    const otherTabUser = { id: 'a7', name: 'Other Tab', email: 'tab2@example.com', role: 'admin' };
    apiModule.setSessionData(otherTabUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-6'
    });

    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'admin_user',
        newValue: JSON.stringify(otherTabUser)
      })
    );

    expect(screen.getByTestId('authenticated').textContent).toBe('true');
    expect(screen.getByTestId('user-email').textContent).toBe('tab2@example.com');

    // Another tab logs out / clears localStorage
    apiModule.clearTokens();
    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'admin_user',
        newValue: null
      })
    );

    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(screen.getByTestId('user-email').textContent).toBe('none');
  });

  test('AuthContext keeps user unauthenticated on offline verifySession and unlocks on retry/online recovery', async () => {
    const adminUser = { id: 'a8', name: 'Offline Admin', email: 'offline@example.com', role: 'admin' };
    apiModule.setSessionData(adminUser, Date.now() + 3600_000, {
      accessToken: 'opaque-token-7'
    });

    jest
      .spyOn(apiModule, 'verifySession')
      .mockResolvedValueOnce({ valid: false, offline: true, message: 'Server down' })
      .mockResolvedValueOnce({ valid: true, user: adminUser });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <div>Secret Admin Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('session-offline')).toBeInTheDocument();
    });
    expect(screen.queryByText('Secret Admin Dashboard')).not.toBeInTheDocument();

    fireEvent(window, new Event('online'));

    await waitFor(() => {
      expect(screen.getByText('Secret Admin Dashboard')).toBeInTheDocument();
    });
  });
});
