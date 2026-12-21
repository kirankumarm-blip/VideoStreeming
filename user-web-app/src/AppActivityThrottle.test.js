import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppLayout } from './App';

const mockLogout = jest.fn();

jest.mock('./components/Navigation', () => () => <div data-testid="mock-nav" />);
jest.mock('./components/Sidebar', () => () => <div data-testid="mock-sidebar" />);
jest.mock('./pages/Login', () => () => <div>Login</div>);
jest.mock('./pages/Signup', () => () => <div>Signup</div>);
jest.mock('./pages/UserDashboard', () => () => <div>Dashboard</div>);
jest.mock('./pages/VideoWatch', () => () => <div>VideoWatch</div>);
jest.mock('./pages/Profile', () => () => <div>Profile</div>);
jest.mock('./pages/UserQuizzes', () => () => <div>UserQuizzes</div>);
jest.mock('./pages/Certificates', () => () => <div>Certificates</div>);
jest.mock('./pages/Plans', () => () => <div>Plans</div>);
jest.mock('./pages/StudyRooms', () => () => <div>StudyRooms</div>);
jest.mock('./pages/LiveClasses', () => () => <div>LiveClasses</div>);
jest.mock('./pages/LiveClassroom', () => () => <div>LiveClassroom</div>);
jest.mock('./pages/FAQ', () => () => <div>FAQ</div>);
jest.mock('./pages/PrivacyPolicy', () => () => <div>PrivacyPolicy</div>);
jest.mock('./pages/TermsConditions', () => () => <div>TermsConditions</div>);
jest.mock('./components/AppearanceCustomizer', () => ({
  ThemeCustomizerDrawer: () => null,
  ScreenIdChip: () => null
}));

jest.mock('./context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({
    user: { id: 'u1', email: 'learner@example.com', role: 'user' },
    isAuthenticated: true,
    isLearner: true,
    isLoading: false,
    role: 'user',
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
  onAuthExpired: () => jest.fn(),
  SESSION_TTL_MS: jest.requireActual('./services/api').SESSION_TTL_MS,
  parseActivityTimestamp: jest.requireActual('./services/api').parseActivityTimestamp
}));

const getActivityWrites = (spy) =>
  spy.mock.calls.filter(([key]) => key === 'lastUserActivity');

describe('User App lastUserActivity 30-second storage throttle', () => {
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

    // Initial mount records initial activity once
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    // Frequent mouse movements every 2s for 28s must NOT write to localStorage again
    for (let i = 0; i < 14; i += 1) {
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      fireEvent(window, new MouseEvent('mousemove'));
    }
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    // At >= 30s elapsed, the next activity event writes to localStorage once
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(2);
    expect(getActivityWrites(setItemSpy)[1][1]).toBe(String(Date.now()));

    // Additional mouse movements within the next 30s window do not trigger writes
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(2);
  });

  test('still resets local inactivity timeout on activity without waiting for 30s storage sync', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppLayout theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    // Move mouse at +20s (does not write to localStorage, but resets local 1-hour timer to +3620s)
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    // At +3600s (1 hour after mount, 59m40s after mousemove), local timer must NOT have logged out yet
    act(() => {
      jest.advanceTimersByTime(3580000);
    });
    expect(mockLogout).not.toHaveBeenCalled();

    // Advancing past +3620s triggers inactivity check and logout
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(mockLogout).toHaveBeenCalledWith(2);
  });

  test('respects recent cross-tab storage updates before writing lastUserActivity again', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppLayout theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    // Another tab updates lastUserActivity at +25s
    act(() => {
      jest.advanceTimersByTime(25000);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'lastUserActivity',
          newValue: String(Date.now())
        })
      );
    });

    // At +31s (only 6s after cross-tab update), local mousemove should not write
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(1);

    // Once 30s passes after the cross-tab update (+55s total), mousemove updates storage
    act(() => {
      jest.advanceTimersByTime(24000);
    });
    fireEvent(window, new MouseEvent('mousemove'));
    expect(getActivityWrites(setItemSpy)).toHaveLength(2);
  });
});
