import React, { useState, useEffect, useRef } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Navigation from './components/Navigation';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Profile from './pages/Profile';
import Login from './pages/Login';
import LiveWebcasts from './pages/LiveWebcasts';
import Unauthorized from './pages/Unauthorized';
import {
  isSessionExpired,
  setSessionData,
  onAuthExpired,
  parseActivityTimestamp,
  SESSION_TTL_MS
} from './services/api';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeCustomizerProvider, useThemeCustomizer } from './context/ThemeCustomizerContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ROLES } from './constants/roles';
import ProtectedRoute from './components/auth/ProtectedRoute';
import RoleRoute from './components/auth/RoleRoute';
import { ThemeCustomizerDrawer, ScreenIdChip } from './components/AppearanceCustomizer';
import { validateApiConfiguration, getApiConfigurationError } from './utils/apiUrl';
import logger from './utils/logger';

// Clean up any legacy insecure storage keys on startup
try {
  localStorage.removeItem('server_url');
  localStorage.removeItem('serverUrl');
  localStorage.removeItem('rememberedPassword');
  sessionStorage.removeItem('rememberedPassword');
} catch (error) {
  logger.error('Failed to clean up startup browser storage:', error);
}

// Validate API configuration on application startup
try {
  validateApiConfiguration();
} catch (e) {
  logger.error('API configuration validation failed:', e.message);
}

const extractSsoQueryString = (hashVal, searchVal) => {
  if (hashVal.includes('?')) return hashVal.split('?')[1];
  return searchVal ? searchVal.substring(1) : '';
};

// Check for cross-portal SSO token handoff (e.g. redirected from User Portal)
try {
  const hash = window.location.hash || '';
  const queryPart = extractSsoQueryString(hash, window.location.search);
  const ssoParams = new URLSearchParams(queryPart);
  const ssoToken = ssoParams.get('sso_token');
  const ssoRole = ssoParams.get('sso_role');
  if (ssoToken && ssoRole && ssoRole !== 'user') {
    const ssoEmail = ssoParams.get('sso_email') || '';
    const ssoName = ssoParams.get('sso_name') || (ssoEmail ? ssoEmail.split('@')[0] : 'Admin');
    const ssoId = ssoParams.get('sso_id') || 'a-' + Date.now();
    const isSuper = ssoRole === 'super_admin' || ssoRole === '1';
    const ssoUser = {
      id: ssoId,
      name: ssoName,
      email: ssoEmail,
      role: ssoRole,
      role_id: isSuper ? 1 : 2,
      originalRole: ssoRole
    };
    setSessionData(ssoUser, Date.now() + SESSION_TTL_MS);
    localStorage.setItem('lastUserActivity', Date.now().toString());
    const targetHash = isSuper ? '#/super-admin' : '#/admin';
    window.history.replaceState(null, '', window.location.pathname + targetHash);
  }
} catch (e) {
  console.error('SSO handoff error', e);
}

// Error boundary to prevent white screens if any subcomponent errors
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0a0a0c',
          color: '#ffffff',
          fontFamily: 'sans-serif',
          padding: '24px',
          textAlign: 'center'
        }}>
          <h2 style={{ fontSize: '24px', marginBottom: '12px', color: '#e50914' }}>
            Something went wrong
          </h2>
          <p style={{ color: '#a0a0ab', marginBottom: '24px', maxWidth: '500px' }}>
            An unexpected error occurred while loading this view. You can reload or reset your session.
          </p>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={() => window.location.reload()}
              style={{
                background: '#e50914',
                color: '#fff',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              Reload Page
            </button>
            <button
              onClick={() => {
                localStorage.clear();
                window.location.href = window.location.origin + window.location.pathname + '#/login';
                window.location.reload();
              }}
              style={{
                background: '#1b1b22',
                color: '#a0a0ab',
                border: '1px solid #333',
                padding: '10px 20px',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              Clear Session & Login
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const AuthExpiredRedirectHandler = ({ isAuthPage = false }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { syncAuth } = useAuth();
  const isRedirectingRef = useRef(false);

  useEffect(() => {
    if (!isAuthPage && location.pathname !== '/login') {
      isRedirectingRef.current = false;
    }
  }, [isAuthPage, location.pathname]);

  useEffect(() => {
    return onAuthExpired((error) => {
      if (error?.code === 'AUTH_EXPIRED') {
        if (isAuthPage || location.pathname === '/login' || isRedirectingRef.current) {
          return;
        }
        isRedirectingRef.current = true;
        try {
          sessionStorage.setItem('sessionExpired', 'true');
        } catch (storageErr) {
          logger.warn('Failed to flag sessionExpired in storage:', storageErr);
        }
        if (typeof syncAuth === 'function') {
          syncAuth();
        }
        navigate(error.redirect || '/login', { replace: true });
      }
    });
  }, [isAuthPage, location.pathname, navigate, syncAuth]);

  return null;
};

// Sub-component to manage navigation rendering based on route
export const AppLayout = ({ theme, setTheme }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading, isSuperAdmin, isAdmin, isAuthorAdmin, logout } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Hide global navigation on Login / Signup screens
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';

  const activeUserKey = user?.id || user?.email || '';

  // 1 hour inactivity auto-logout listener with Cross-Tab Sync
  useEffect(() => {
    if (!isAuthenticated || isAuthPage) return;

    const INACTIVITY_TIMEOUT_MS = SESSION_TTL_MS;
    const ACTIVITY_SYNC_INTERVAL_MS = 30 * 1000; // Limit cross-tab localStorage sync to once every 30s
    let timeoutId = null;
    let lastStorageWrite = 0;

    const checkAndPerformAutoLogout = async () => {
      if (isSessionExpired()) {
        sessionStorage.setItem('inactivityLoggedOut', 'true');
        await logout();
        return;
      }
      const now = Date.now();
      const rawLastActivity = localStorage.getItem('lastUserActivity');
      const lastActivity = parseActivityTimestamp(rawLastActivity, { now });
      if (lastActivity === null) {
        sessionStorage.setItem('inactivityLoggedOut', 'true');
        await logout();
        return;
      }
      const timeSinceLastActivity = Math.max(0, now - lastActivity);

      if (timeSinceLastActivity >= INACTIVITY_TIMEOUT_MS) {
        sessionStorage.setItem('inactivityLoggedOut', 'true');
        await logout();
      } else {
        const remainingTime = Math.min(INACTIVITY_TIMEOUT_MS, INACTIVITY_TIMEOUT_MS - timeSinceLastActivity);
        timeoutId = setTimeout(checkAndPerformAutoLogout, remainingTime);
      }
    };

    const resetTimer = () => {
      const now = Date.now();
      if (now - lastStorageWrite >= ACTIVITY_SYNC_INTERVAL_MS) {
        try {
          localStorage.setItem('lastUserActivity', now.toString());
          lastStorageWrite = now;
        } catch (error) {
          logger.warn('Failed to update lastUserActivity in localStorage:', error);
        }
      }

      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(checkAndPerformAutoLogout, INACTIVITY_TIMEOUT_MS);
    };

    const handleStorageChange = (e) => {
      if (e.key === 'lastUserActivity') {
        if (timeoutId) clearTimeout(timeoutId);
        if (e.newValue === null) {
          void checkAndPerformAutoLogout();
          return;
        }
        const now = Date.now();
        const lastActivity = parseActivityTimestamp(e.newValue, { now });
        if (lastActivity === null) {
          void checkAndPerformAutoLogout();
          return;
        }
        if (lastActivity > lastStorageWrite) {
          lastStorageWrite = lastActivity;
        }
        const elapsed = Math.max(0, now - lastActivity);
        const remainingTime = Math.min(INACTIVITY_TIMEOUT_MS, INACTIVITY_TIMEOUT_MS - elapsed);
        if (remainingTime > 0) {
          timeoutId = setTimeout(checkAndPerformAutoLogout, remainingTime);
        } else {
          void checkAndPerformAutoLogout();
        }
      }
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    
    let lastEventTime = Date.now();
    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastEventTime > 1000) {
        lastEventTime = now;
        resetTimer();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    activityEvents.forEach(event => window.addEventListener(event, handleUserActivity));

    const rawInitialActivity = localStorage.getItem('lastUserActivity');
    if (rawInitialActivity !== null) {
      const now = Date.now();
      const initialLastActivity = parseActivityTimestamp(rawInitialActivity, { now });
      if (initialLastActivity === null || now - initialLastActivity >= INACTIVITY_TIMEOUT_MS) {
        void checkAndPerformAutoLogout();
        return undefined;
      }
      if (now - initialLastActivity < ACTIVITY_SYNC_INTERVAL_MS) {
        lastStorageWrite = initialLastActivity;
      }
    }
    resetTimer();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      window.removeEventListener('storage', handleStorageChange);
      activityEvents.forEach(event => window.removeEventListener(event, handleUserActivity));
    };
  }, [activeUserKey, isAuthPage, isAuthenticated, logout]);

  const toggleSidebar = () => {
    setIsSidebarOpen(prev => !prev);
  };

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  const contentPadding = !isAuthPage && !(isAdmin || isSuperAdmin || isAuthorAdmin) ? '40px' : '0';
  const renderLoginRoute = () => {
    if (isLoading) return null;
    return isAuthenticated ? <Navigate to="/" replace /> : <Login />;
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)', width: '100%', maxWidth: '100vw', overflow: 'hidden' }}>
      <AuthExpiredRedirectHandler isAuthPage={isAuthPage} />
      {!isAuthPage && isAuthenticated && (
        <Navigation 
          toggleSidebar={toggleSidebar} 
          theme={theme} 
          setTheme={setTheme} 
        />
      )}
      <div style={{ flex: 1, display: 'flex', position: 'relative', height: 'calc(100vh - 60px)', overflow: 'hidden' }}>
        <div style={{ 
          flex: 1, 
          padding: contentPadding,
          position: 'relative',
          minWidth: 0,
          height: '100%',
          overflowY: 'auto'
        }}>
          <Routes>
          {/* Public Authentication routes */}
          <Route path="/login" element={renderLoginRoute()} />

          {/* Protected routes - Authenticated users only */}
          <Route path="/profile" element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          } />

          <Route path="/" element={
            <ProtectedRoute>
              <DashboardRedirect />
            </ProtectedRoute>
          } />

          {/* Admin Specific Paths - Authorization guard */}
          <Route path="/admin" element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.AUTHOR_ADMIN]}>
                <AdminDashboard isSidebarOpen={isSidebarOpen} toggleSidebar={toggleSidebar} theme={theme} />
              </RoleRoute>
            </ProtectedRoute>
          } />

          {/* Super Admin Specific Paths - Authorization guard */}
          <Route path="/super-admin" element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                <SuperAdminDashboard isSidebarOpen={isSidebarOpen} toggleSidebar={toggleSidebar} theme={theme} />
              </RoleRoute>
            </ProtectedRoute>
          } />

          {/* Live Webcast Studio Path & Live Classes Alias - Authorization guard */}
          <Route path="/live-webcasts" element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.AUTHOR_ADMIN]}>
                <LiveWebcasts theme={theme} />
              </RoleRoute>
            </ProtectedRoute>
          } />
          <Route path="/live-classes" element={
            <ProtectedRoute>
              <RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.AUTHOR_ADMIN]}>
                <LiveWebcasts theme={theme} />
              </RoleRoute>
            </ProtectedRoute>
          } />

          {/* 403 Forbidden / Unauthorized Route */}
          <Route path="/unauthorized" element={
            <ProtectedRoute>
              <Unauthorized />
            </ProtectedRoute>
          } />

          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  </div>
  );
};

// Helper component to redirect authenticated user to their role-specific dashboard
const DashboardRedirect = () => {
  const { isSuperAdmin, isAdmin, isAuthorAdmin } = useAuth();
  if (isSuperAdmin) {
    return <Navigate to="/super-admin" replace />;
  }
  if (isAdmin || isAuthorAdmin) {
    return <Navigate to="/admin" replace />;
  }
  return <Navigate to="/unauthorized" replace />;
};

const AppContent = () => {
  const { settings, updateSetting } = useThemeCustomizer();
  const theme = settings?.mode || 'dark';
  const setTheme = (nextMode) => updateSetting('mode', nextMode);
  const apiConfigError = getApiConfigurationError();

  if (apiConfigError) {
    return (
      <div
        role="alert"
        data-testid="api-config-error"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--bg-primary, #0f172a)',
          color: 'var(--text-primary, #f8fafc)',
        }}
      >
        <div
          style={{
            maxWidth: '520px',
            padding: '28px',
            borderRadius: '14px',
            border: '1px solid rgba(239, 68, 68, 0.45)',
            background: 'rgba(239, 68, 68, 0.08)',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: '0 0 10px 0', color: '#f87171' }}>API Configuration Error</h2>
          <p style={{ margin: 0, lineHeight: 1.6, fontSize: '14px' }}>{apiConfigError}</p>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <AppLayout theme={theme} setTheme={setTheme} />
      <ThemeCustomizerDrawer />
      <ScreenIdChip />
    </Router>
  );
};

function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeCustomizerProvider>
          <AuthProvider>
            <ToastProvider>
              <AppContent />
            </ToastProvider>
          </AuthProvider>
        </ThemeCustomizerProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;
