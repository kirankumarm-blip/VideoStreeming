import React, { useState, useEffect, useCallback } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  getCurrentUser,
  getAccessToken,
  getRefreshToken,
  isValidToken,
  isTokenExpired,
  isSessionExpired,
  verifySession,
  clearTokens
} from '../../services/api';
import logger from '../../utils/logger';

/**
 * ProtectedRoute - Authentication Guard
 *
 * Ensures ALL local authentication checks pass (isAuthenticated && valid user &&
 * unexpired session && valid/unexpired token when present) AND waits for explicit
 * backend session verification before rendering protected content.
 * On network failure, fails closed into an offline retry state rather than trusting
 * the local clock/cache.
 */
const ProtectedRoute = ({ children }) => {
  const {
    isAuthenticated,
    isLoading: authLoading,
    user: authUser,
    isOffline: authOffline,
    offlineMessage: authOfflineMessage,
    retryVerification,
    syncAuth
  } = useAuth();
  const location = useLocation();

  const storageUser = getCurrentUser();
  const activeToken = getRefreshToken() || getAccessToken();
  const hasValidToken = !activeToken || (isValidToken(activeToken) && !isTokenExpired(activeToken));

  const hasActiveSession = Boolean(
    !authLoading &&
    isAuthenticated &&
    authUser &&
    storageUser &&
    !isSessionExpired() &&
    hasValidToken
  );

  const [verificationState, setVerificationState] = useState(() => {
    if (authOffline) return 'offline';
    if (authLoading || hasActiveSession) return 'verifying';
    return 'invalid';
  });
  const [offlineDetail, setOfflineDetail] = useState('');

  const verifyCurrentSession = useCallback(async (isActiveCheck = () => true) => {
    setVerificationState('verifying');

    try {
      const result = await verifySession();
      const verifiedStorageUser = getCurrentUser();
      const verifiedToken = getRefreshToken() || getAccessToken();
      const tokenValid =
        !verifiedToken ||
        (isValidToken(verifiedToken) && !isTokenExpired(verifiedToken));

      if (!isActiveCheck()) return;

      if (result && result.valid && verifiedStorageUser && !isSessionExpired() && tokenValid) {
        setOfflineDetail('');
        setVerificationState('verified');
      } else if (result && result.offline) {
        setOfflineDetail(result.message || 'Unable to reach server to verify session.');
        setVerificationState('offline');
      } else {
        clearTokens();
        if (typeof syncAuth === 'function') syncAuth();
        setVerificationState('invalid');
      }
    } catch (error) {
      logger.error('ProtectedRoute session verification failed:', error);
      clearTokens();
      if (isActiveCheck()) {
        if (typeof syncAuth === 'function') syncAuth();
        setVerificationState('invalid');
      }
    }
  }, [syncAuth]);

  useEffect(() => {
    let isMounted = true;

    if (authLoading) {
      setVerificationState('verifying');
      return undefined;
    }

    if (authOffline) {
      setVerificationState('offline');
      return undefined;
    }

    if (!hasActiveSession) {
      setVerificationState('invalid');
      return undefined;
    }

    void verifyCurrentSession(() => isMounted);

    return () => {
      isMounted = false;
    };
  }, [authLoading, authOffline, hasActiveSession, location.pathname, verifyCurrentSession]);

  const handleRetryVerification = useCallback(() => {
    if (authOffline && typeof retryVerification === 'function') {
      setVerificationState('verifying');
      void retryVerification();
      return;
    }
    void verifyCurrentSession(() => true);
  }, [authOffline, retryVerification, verifyCurrentSession]);

  const handleSignInAgain = useCallback(() => {
    clearTokens();
    if (typeof syncAuth === 'function') syncAuth();
    setVerificationState('invalid');
  }, [syncAuth]);

  useEffect(() => {
    if (!authOffline && verificationState !== 'offline') return undefined;
    const handleOnline = () => {
      handleRetryVerification();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [authOffline, verificationState, handleRetryVerification]);

  if (authLoading || verificationState === 'verifying') {
    return (
      <output
        data-testid="session-verifying"
        aria-live="polite"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          color: 'var(--text-secondary, #94a3b8)',
          fontSize: '14px',
          fontWeight: 500
        }}
      >
        Verifying session...
      </output>
    );
  }

  if (authOffline || verificationState === 'offline') {
    return (
      <section
        data-testid="session-offline"
        aria-live="polite"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          padding: '24px'
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            padding: '28px',
            borderRadius: '14px',
            backgroundColor: 'var(--bg-secondary, rgba(15, 23, 42, 0.92))',
            border: '1px solid var(--border-color, rgba(255, 255, 255, 0.14))',
            textAlign: 'center'
          }}
        >
          <h2 style={{ margin: '0 0 10px 0', fontSize: '18px', color: 'var(--text-primary, #f8fafc)' }}>
            Server Unreachable
          </h2>
          <p style={{ margin: '0 0 20px 0', fontSize: '14px', lineHeight: 1.5, color: 'var(--text-secondary, #94a3b8)' }}>
            {authOfflineMessage || offlineDetail || 'Unable to verify your session while offline. Verification will retry automatically when you reconnect.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleRetryVerification}
              style={{
                padding: '9px 18px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--accent-primary, #e50914)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Retry Verification
            </button>
            <button
              type="button"
              onClick={handleSignInAgain}
              style={{
                padding: '9px 18px',
                borderRadius: '8px',
                border: '1px solid var(--border-color, rgba(255, 255, 255, 0.2))',
                backgroundColor: 'transparent',
                color: 'var(--text-primary, #f8fafc)',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Back to Login
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!hasActiveSession || verificationState === 'invalid') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};

export default ProtectedRoute;
