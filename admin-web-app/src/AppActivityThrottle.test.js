import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppLayout } from './App';

const mockLogout = jest.fn();

jest.mock('./components/Navigation', () => () => <div data-testid="mock-nav" />);
jest.mock('./pages/SuperAdminDashboard', () => () => <div>SuperAdminDashboard</div>);
jest.mock('./pages/AdminDashboard', () => () => <div>AdminDashboard</div>);
jest.mock('./pages/Profile', () => () => <div>Profile</div>);
jest.mock('./pages/Login', () => () => <div>Login</div>);
jest.mock('./pages/LiveWebcasts', () => () => <div>LiveWebcasts</div>);
jest.mock('./pages/Unauthorized', () => () => <div>Unauthorized</div>);
jest.mock('./components/auth/ProtectedRoute', () => ({ children }) => children);
jest.mock('./components/auth/RoleRoute', () => ({ children }) => children);
jest.mock('./components/AppearanceCustomizer', () => ({
  ThemeCustomizerDrawer: () => null,
  ScreenIdChip: () => null
}));

jest.mock('./context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({
    user: { id: 'a1', email: 'admin@example.com', role: 'admin' },
    isAuthenticated: true,
    isLoading: false,
    isSuperAdmin: false,
    isAdmin: true,
    isAuthorAdmin: false,
    logout: mockLogout,
    syncAuth: jest.fn()
  })
}));

jest.mock('./context/ThemeCustomizerContext', () => ({
  ThemeCustomizerProvider: ({ children }) => children,
  useThemeCustomizer: () => ({ settings: { mode: 'dark' }, updateSetting: jest.fn() })
}));

jest.mock('./context/LanguageContext', () => ({
  LanguageProvider: ({ children }) => children
}));

jest.mock('./context/ToastContext', () => ({
  ToastProvider: ({ children }) => children
}));

jest.mock('./services/api', () => ({
  getCurrentUser: () => ({ id: 'a1', role: 'admin' }),
  getAccessToken: () => 'token',
  getRefreshToken: () => 'refresh',
  clearTokens: jest.fn(),
  isValidToken: () => true,
  isSessionExpired: () => false,
  setSessionData: jest.fn(),
  verifySession: jest.fn(),
  onAuthExpired: () => jest.fn(),
  SESSION_TTL_MS: jest.requireActual('./services/api').SESSION_TTL_MS,
  parseActivityTimestamp: jest.requireActual('./services/api').parseActivityTimestamp,
  api: {}
}));

const getActivityWrites = (spy) =>
  spy.mock.calls.filter(([key]) => key === 'lastUserActivity');

describe('Admin App lastUserActivity 30-second storage throttle', () => {
  let setItemSpy;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-11T07:00:00.000Z'));
    localStorage.clear();
    sessionStorage.clear();
    mockLogout.mockClear();
    setItemSpy = jest.spyOn(Storage.prototype, 'setItem');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('limits lastUserActivity localStorage writes to at most once every 30 seconds across frequent mouse movements', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppLayout theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    for (let i = 0; i < 14; i += 1) {
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      fireEvent(window, new MouseEvent('mousemove'));
    }
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(2);
    expect(getActivityWrites(setItemSpy)[1][1]).toBe(String(Date.now()));
  });

  test('skips redundant storage write on mount if lastUserActivity was updated within 30s and resets local timer', () => {
    localStorage.setItem('lastUserActivity', String(Date.now() - 5000));
    setItemSpy.mockClear();

    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppLayout theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    expect(getActivityWrites(setItemSpy)).toHaveLength(0);

    // Move mouse 10s later (15s since initialLastActivity < 30s): still no storage write
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(0);

    // Move mouse 15s later (30s since initialLastActivity >= 30s): now writes once
    act(() => {
      jest.advanceTimersByTime(15000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);
  });
});
