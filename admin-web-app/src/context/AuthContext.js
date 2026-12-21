import React, { createContext, useContext, useReducer, useMemo, useCallback, useEffect } from 'react';
import { api, getCurrentUser, isSessionExpired, clearTokens, verifySession } from '../services/api';
import { normalizeRole, hasPermission, ROLES, ROLE_LABELS } from '../constants/roles';
import logger from '../utils/logger';
import { toast } from './ToastContext';

const AuthContext = createContext(null);

const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  isOffline: false,
  offlineMessage: '',
};

function authReducer(state, action) {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      if (
        state.isAuthenticated &&
        !state.isLoading &&
        !state.isOffline &&
        JSON.stringify(state.user) === JSON.stringify(action.payload.user)
      ) {
        return state;
      }
      return {
        ...state,
        user: action.payload.user,
        isAuthenticated: true,
        isLoading: false,
        isOffline: false,
        offlineMessage: '',
      };
    case 'LOGOUT':
      if (!state.isAuthenticated && !state.user && !state.isLoading && !state.isOffline) {
        return state;
      }
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        isLoading: false,
        isOffline: false,
        offlineMessage: '',
      };
    case 'SESSION_OFFLINE':
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        isLoading: false,
        isOffline: true,
        offlineMessage:
          action.payload?.message ||
          'Unable to reach server to verify session. Please check your connection and retry.',
      };
    case 'UPDATE_USER':
      return {
        ...state,
        user: action.payload,
        isAuthenticated: !isSessionExpired() && !!action.payload,
      };
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    default:
      return state;
  }
}

export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Sync authentication state from session storage (e.g. cross-tab storage changes)
  const syncAuth = useCallback(() => {
    if (isSessionExpired()) {
      dispatch({ type: 'LOGOUT' });
    } else {
      const currentUser = getCurrentUser();
      if (currentUser) {
        dispatch({ type: 'LOGIN_SUCCESS', payload: { user: currentUser } });
      } else {
        dispatch({ type: 'LOGOUT' });
      }
    }
  }, []);

  const runSessionVerification = useCallback(async (shouldUpdate = () => true) => {
    dispatch({ type: 'SET_LOADING', payload: true });

    if (isSessionExpired() || !getCurrentUser()) {
      if (shouldUpdate()) {
        dispatch({ type: 'LOGOUT' });
      }
      return { valid: false };
    }

    try {
      const result = await verifySession();
      if (!shouldUpdate()) return result || { valid: false };

      if (result && result.valid && result.user && !isSessionExpired()) {
        dispatch({ type: 'LOGIN_SUCCESS', payload: { user: result.user } });
        return result;
      }
      if (result && result.offline) {
        dispatch({ type: 'SESSION_OFFLINE', payload: { message: result.message } });
        return result;
      }
      clearTokens();
      dispatch({ type: 'LOGOUT' });
      return result || { valid: false };
    } catch (error) {
      logger.error('Admin session verification with server failed:', error);
      if (shouldUpdate()) {
        clearTokens();
        dispatch({ type: 'LOGOUT' });
      }
      return { valid: false };
    }
  }, []);

  // Verify session on initialization instead of trusting module-load storage values
  useEffect(() => {
    let isMounted = true;
    void runSessionVerification(() => isMounted);

    const handleStorageChange = (e) => {
      if (
        e.key === null ||
        e.key === 'admin_session_expires_at' ||
        e.key === 'admin_session_user' ||
        e.key === 'admin_user' ||
        e.key === 'user' ||
        e.key === 'admin_accessToken' ||
        e.key === 'admin_refreshToken' ||
        e.key === 'accessToken' ||
        e.key === 'refreshToken' ||
        e.key === 'token' ||
        e.key === 'lastUserActivity'
      ) {
        syncAuth();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      isMounted = false;
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [runSessionVerification, syncAuth]);

  const retryVerification = useCallback(() => runSessionVerification(() => true), [runSessionVerification]);

  useEffect(() => {
    if (!state.isOffline) return undefined;
    const handleOnline = () => {
      void retryVerification();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [state.isOffline, retryVerification]);

  const login = useCallback((user) => {
    dispatch({ type: 'LOGIN_SUCCESS', payload: { user } });
  }, []);

  const logout = useCallback(async () => {
    let result = { success: true };
    try {
      if (api && api.auth && typeof api.auth.logout === 'function') {
        result = (await api.auth.logout(1)) || { success: true };
      }
    } catch (error) {
      logger.error('Admin logout API call failed:', error);
      toast.error('Unable to complete server logout. Please check your connection.');
      result = { success: false };
    } finally {
      clearTokens();
      dispatch({ type: 'LOGOUT' });
      if (typeof window !== 'undefined') {
        window.location.hash = '#/login';
      }
    }
    return result;
  }, []);

  const normalizedRole = useMemo(() => {
    return state.user ? normalizeRole(state.user) : null;
  }, [state.user]);

  const roleLabel = useMemo(() => {
    return normalizedRole ? (ROLE_LABELS[normalizedRole] || normalizedRole) : '';
  }, [normalizedRole]);

  const canAccess = useCallback(
    (allowedRoles) => {
      if (state.isLoading || !state.isAuthenticated || !state.user || isSessionExpired()) {
        return false;
      }
      return hasPermission(state.user, allowedRoles);
    },
    [state.isLoading, state.isAuthenticated, state.user]
  );

  const value = useMemo(
    () => ({
      user: state.user,
      isAuthenticated: state.isAuthenticated,
      isLoading: state.isLoading,
      isOffline: state.isOffline,
      offlineMessage: state.offlineMessage,
      role: normalizedRole,
      roleLabel,
      isSuperAdmin: normalizedRole === ROLES.SUPER_ADMIN,
      isAdmin: normalizedRole === ROLES.ADMIN,
      isAuthorAdmin: normalizedRole === ROLES.AUTHOR_ADMIN,
      canAccess,
      login,
      logout,
      syncAuth,
      retryVerification,
    }),
    [
      state.user,
      state.isAuthenticated,
      state.isLoading,
      state.isOffline,
      state.offlineMessage,
      normalizedRole,
      roleLabel,
      canAccess,
      login,
      logout,
      syncAuth,
      retryVerification,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
