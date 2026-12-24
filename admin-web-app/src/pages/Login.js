import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, clearTokens, isValidToken, setSessionData, SESSION_TTL_MS } from '../services/api';
import Background3D from '../components/Background3D';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import logoImg from '../assets/logo.png';
import logger from '../utils/logger';
import { validatePassword } from '../utils/passwordPolicy';
import { ERROR_CATALOG, extractServerErrorCode } from '@xlurn/shared/errorCodes';

const resolveAdminLoginError = (err, t, showError, setError) => {
  const serverCode = extractServerErrorCode(err);
  const catalogKey = serverCode ? ERROR_CATALOG[serverCode] : null;
  if (catalogKey) {
    const localizedMsg = t(catalogKey);
    showError(localizedMsg);
    setError(localizedMsg);
    return;
  }

  const status = err?.status || err?.statusCode || err?.response?.status;
  const errMsg = String(err?.message || err || '');
  const fallbackMsg = err?.message || 'Login failed. Please check your credentials.';
  if (status === 401 || status === '401') {
    showError('Invalid Credentials');
  } else if (status === 404 || status === '404' || errMsg.includes('404')) {
    const errorMsg = 'This account does not have administrative privileges. Please use the Learner Portal to sign in.';
    showError(errorMsg, null, 'Access Denied');
    setError(errorMsg);
    return;
  } else {
    showError(fallbackMsg);
  }
  setError(fallbackMsg);
};

const unwrapAuthPayload = (rawResponse) => {
  const row = Array.isArray(rawResponse) ? (rawResponse[0] || {}) : (rawResponse || {});
  if (row && typeof row === 'object' && 'json' in row) {
    return row.json;
  }
  return row;
};

const pickFirstValidToken = (candidates) => {
  for (const candidate of candidates) {
    if (isValidToken(candidate)) {
      return candidate.trim();
    }
  }
  return null;
};

const resolveOtpTokens = (resData, loginData) => {
  let accessToken = pickFirstValidToken([resData.accessToken, loginData.accessToken, resData.jwt, loginData.jwt]);
  let refreshToken = pickFirstValidToken([resData.token, resData.refreshToken, loginData.token, loginData.refreshToken]);
  if (!accessToken && refreshToken) accessToken = refreshToken;
  if (!refreshToken && accessToken) refreshToken = accessToken;
  return { accessToken, refreshToken };
};

const clearTransientAuthStorage = (includePasswordAndTokens) => {
  const keys = [
    'accessToken',
    'refreshToken',
    'admin_accessToken',
    'admin_refreshToken',
    'user',
    'admin_user',
    'lastUserActivity'
  ];
  for (const key of keys) {
    localStorage.removeItem(key);
  }
  if (includePasswordAndTokens) {
    localStorage.removeItem('rememberedPassword');
    sessionStorage.removeItem('rememberedPassword');
  }
};

const classifyUserRole = (rawRole) => {
  const strRole = String(rawRole || '').trim().toLowerCase();
  const isSuperAdmin = rawRole === 1 || rawRole === '1' || strRole === 'super_admin' || strRole === 'superadmin';
  const isAuthorAdmin = rawRole === 4 || rawRole === '4' || strRole === '4' || strRole === 'author_admin' || strRole === 'author admin';
  const isAdmin =
    rawRole === 2 ||
    rawRole === '2' ||
    strRole === 'admin' ||
    strRole === 'client_admin' ||
    strRole === 'clientadmin' ||
    strRole === 'client admin';
  const isUser = strRole === 'user' || strRole === 'student' || strRole === 'learner' || strRole === 'end_user' || rawRole === 3 || rawRole === '3';

  let normalizedRole = 'admin';
  let roleId = 2;
  if (isSuperAdmin) {
    normalizedRole = 'super_admin';
    roleId = 1;
  } else if (isAuthorAdmin) {
    normalizedRole = 'author_admin';
    roleId = 4;
  }
  return { isUser, isAllowedAdmin: isSuperAdmin || isAuthorAdmin || isAdmin, normalizedRole, roleId };
};

const persistAdminSessionInStorage = (finalUser, { accessToken, refreshToken }) => {
  localStorage.setItem('admin_user', JSON.stringify(finalUser));
  localStorage.setItem('user', JSON.stringify(finalUser));
  if (accessToken) {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('admin_accessToken', accessToken);
  }
  if (refreshToken) {
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('admin_refreshToken', refreshToken);
    localStorage.setItem('token', refreshToken);
  }
  localStorage.setItem('lastUserActivity', Date.now().toString());
  sessionStorage.removeItem('tempLoginData');
};

const extractLocationQueryString = () => {
  const hash = window.location.hash || '';
  if (hash.includes('?')) {
    return hash.split('?')[1];
  }
  return window.location.search ? window.location.search.substring(1) : '';
};

const BackToSignInLink = ({ label, onClick }) => (
  <div style={{ textAlign: 'center', fontSize: '14px' }}>
    <button
      type="button"
      onClick={onClick}
      style={{
        background: 'none',
        border: 'none',
        padding: 0,
        font: 'inherit',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
        fontWeight: 600
      }}
    >
      {label}
    </button>
  </div>
);

// 6-Digit Pin Input Component
export const SixDigitOtpInput = ({ value, onChange, disabled }) => {
  const inputRefs = React.useRef([]);

  const digits = Array.from({ length: 6 }, (_, i) => value?.[i] || '');

  const handleChange = (e, index) => {
    const val = e.target.value.replace(/\D/g, '');
    if (!val) {
      const newDigits = [...digits];
      newDigits[index] = '';
      onChange(newDigits.join(''));
      return;
    }

    const pastedDigits = val.split('');
    const newDigits = [...digits];

    for (let i = 0; i < pastedDigits.length && (index + i) < 6; i++) {
      newDigits[index + i] = pastedDigits[i];
    }
    onChange(newDigits.join(''));

    const nextIndex = Math.min(5, index + pastedDigits.length);
    if (inputRefs.current[nextIndex] && nextIndex !== index) {
      inputRefs.current[nextIndex].focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1].focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1].focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pastedData) {
      onChange(pastedData);
      const nextFocus = Math.min(5, pastedData.length);
      if (inputRefs.current[nextFocus - 1]) {
        inputRefs.current[nextFocus - 1].focus();
      }
    }
  };

  return (
    <fieldset
      aria-label="6-digit verification code"
      style={{ display: 'flex', gap: '8px', justifyContent: 'center', margin: '20px 0 28px', border: 'none', padding: 0, minWidth: 0 }}
      onPaste={handlePaste}
    >
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={`otp-slot-${i + 1}`}
          ref={(el) => (inputRefs.current[i] = el)}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength="1"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`OTP digit ${i + 1} of 6`}
          value={digits[i]}
          onChange={(e) => handleChange(e, i)}
          onKeyDown={(e) => handleKeyDown(e, i)}
          disabled={disabled}
          style={{
            width: '44px',
            height: '50px',
            textAlign: 'center',
            fontSize: '20px',
            fontWeight: '700',
            borderRadius: '10px',
            border: digits[i] ? '2px solid var(--accent-primary, #e50914)' : '1px solid var(--border-color, #333)',
            backgroundColor: 'var(--input-bg, rgba(255, 255, 255, 0.05))',
            color: 'var(--text-primary, #ffffff)',
            outline: 'none',
            transition: 'all 0.2s ease',
            boxShadow: digits[i] ? '0 0 10px rgba(229, 9, 20, 0.25)' : 'none'
          }}
        />
      ))}
    </fieldset>
  );
};

const LoginFloatingControls = ({ language, setLanguage, theme, toggleTheme }) => (
  <div style={{
    position: 'absolute',
    top: '24px',
    right: '24px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    zIndex: 100
  }}>
    <div style={{
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-color)',
      borderRadius: '20px',
      padding: '2px 10px',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      boxShadow: 'var(--shadow-md)',
      height: '40px',
      boxSizing: 'border-box'
    }}>
      <span style={{ fontSize: '15px' }}>🌐</span>
      <select
        aria-label="Language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-primary)',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
          outline: 'none'
        }}
      >
        <option value="en" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>English</option>
        <option value="hi" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>हिन्दी</option>
        <option value="kn" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>ಕನ್ನಡ</option>
      </select>
    </div>

    <button
      onClick={toggleTheme}
      style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '50%',
        width: '40px',
        height: '40px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        color: 'var(--text-primary)',
        fontSize: '20px',
        boxShadow: 'var(--shadow-md)',
        transition: 'all 0.2s'
      }}
      title="Toggle Theme"
      aria-label="Toggle Theme"
      type="button"
    >
      {theme === 'dark' ? (
        <i className="fa-solid fa-sun" style={{ color: '#f59e0b', fontSize: '18px' }}></i>
      ) : (
        <i className="fa-solid fa-moon" style={{ color: '#6366f1', fontSize: '18px' }}></i>
      )}
    </button>
  </div>
);

const LoginCustomAlertModal = ({ customAlert, onClose }) => {
  if (!customAlert.show) return null;
  const isSuccess = customAlert.type === 'success';
  const accentColor = isSuccess ? '#1890ff' : '#f5222d';

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.7)',
      backdropFilter: 'blur(5px)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 10000,
      animation: 'fadeIn 0.25s ease'
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: '16px',
        boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
        width: '100%',
        maxWidth: '360px',
        padding: '40px 24px',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        color: '#333333',
        animation: 'scaleIn 0.25s ease'
      }}>
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          border: `3px solid ${accentColor}`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          marginBottom: '20px'
        }}>
          {isSuccess ? (
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1890ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f5222d" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          )}
        </div>

        <h3 style={{ fontSize: '24px', fontWeight: 700, color: accentColor, margin: '0 0 12px 0' }}>
          {customAlert.title}
        </h3>

        <p style={{ fontSize: '14px', color: '#666666', lineHeight: '1.5', margin: '0 0 28px 0' }}>
          {customAlert.message}
        </p>

        <button
          type="button"
          onClick={onClose}
          style={{
            background: isSuccess ? '#3a78f2' : '#de2424',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            padding: '12px 24px',
            fontSize: '15px',
            fontWeight: 600,
            width: '100%',
            cursor: 'pointer',
            transition: 'opacity 0.2s',
            outline: 'none'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.9; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = 1; }}
        >
          {customAlert.buttonText}
        </button>
      </div>
    </div>
  );
};

const Login = () => {
  const navigate = useNavigate();
  const { login: authLogin } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  // eslint-disable-next-line no-unused-vars
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // States for forgot password flow
  const [authMode, setAuthMode] = useState('login'); // 'login', 'forgot', 'reset', 'otp'
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // eslint-disable-next-line no-unused-vars
  const [successMessage, setSuccessMessage] = useState('');
  
  // OTP Verification States
  const [tempLoginData, setTempLoginData] = useState(() => {
    try {
      const saved = sessionStorage.getItem('tempLoginData');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      logger.warn('Failed to parse temporary login data from sessionStorage:', e);
      return null;
    }
  });
  const [otpCode, setOtpCode] = useState('');

  // OTP Timer & Resend States
  const [timer, setTimer] = useState(120);
  const [timerActive, setTimerActive] = useState(false);

  // Custom Alert Modal States
  const [customAlert, setCustomAlert] = useState({
    show: false,
    type: 'success',
    title: '',
    message: '',
    buttonText: 'Continue',
    onConfirm: null
  });

  const showSuccess = (message, onConfirm = null) => {
    setCustomAlert({
      show: true,
      type: 'success',
      title: 'Success!',
      message,
      buttonText: 'Continue',
      onConfirm
    });
  };

  const showError = (message, onConfirm = null, title = 'Oops!') => {
    setCustomAlert({
      show: true,
      type: 'error',
      title: title || 'Oops!',
      message,
      buttonText: 'Try Again',
      onConfirm
    });
  };

  useEffect(() => {
    if (sessionStorage.getItem('inactivityLoggedOut') === 'true') {
      sessionStorage.removeItem('inactivityLoggedOut');
      showError('You have been automatically logged out due to 1 hour of inactivity.');
    }
  }, []);

  useEffect(() => {
    let interval = null;
    if (timerActive && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else if (timer === 0 && timerActive) {
      setTimerActive(false);
      showError('OTP Expired');
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer, timerActive]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // 1. Validate credentials
      const res = await api.auth.login(email, password);
      
      // 2. Call vdotp workflow to generate and send OTP
      await api.auth.otp(email, 'generateOtp');

      showSuccess('OTP sent successfully', () => {
        // Clear existing tokens from storage until OTP is verified
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        localStorage.removeItem('admin_user');
        localStorage.removeItem('lastUserActivity');

        if (rememberMe) {
          localStorage.setItem('rememberedEmail', email);
        } else {
          localStorage.removeItem('rememberedEmail');
        }
        localStorage.removeItem('rememberedPassword');
        sessionStorage.removeItem('rememberedPassword');

        setTempLoginData(res);
        try {
          sessionStorage.setItem('tempLoginData', JSON.stringify(res));
        } catch (error) {
          logger.warn('Failed to store temporary login data in sessionStorage:', error);
        }
        setAuthMode('otp');
        setTimer(120);
        setTimerActive(true);
      });
    } catch (err) {
      resolveAdminLoginError(err, t, showError, setError);
    } finally {
      setLoading(false);
    }
  };

  const redirectToLearnerPortal = ({ accessToken, refreshToken, userEmail, name, userId }) => {
    clearTransientAuthStorage(true);
    try {
      sessionStorage.removeItem('tempLoginData');
    } catch (error) {
      logger.warn('Failed to clear temporary login data during learner redirect:', error);
    }

    const learnerUrl = `http://localhost:3001/VideoStreeming/#/?sso_token=${encodeURIComponent(accessToken)}&sso_refresh_token=${encodeURIComponent(refreshToken)}&sso_email=${encodeURIComponent(userEmail)}&sso_name=${encodeURIComponent(name)}&sso_id=${encodeURIComponent(userId)}&sso_role=user`;
    showSuccess(`Welcome, ${name}! You are logged in as a Learner. Redirecting to the Learner Portal...`, () => {
      window.location.href = learnerUrl;
    });
    setTimeout(() => {
      window.location.href = learnerUrl;
    }, 1500);
  };

  const handleOtpVerificationError = (err) => {
    const status = err?.status || err?.statusCode || err?.response?.status;
    const errMsg = String(err?.message || err || '');
    if (err.status === 402 || status === 402 || status === '402') {
      showError('Invalid OTP');
      setError(err.message || 'Invalid OTP code. Please enter the correct code.');
      return;
    }
    if (status === 404 || status === '404' || errMsg.includes('404')) {
      const errorMsg = 'This account does not have administrative privileges. Please use the Learner Portal to sign in.';
      showError(errorMsg, null, 'Access Denied');
      setError(errorMsg);
      return;
    }
    const fallback = err.message || 'Invalid OTP code. Please enter the correct code.';
    showError(fallback);
    setError(fallback);
  };

  const handleMissingOtpTokens = () => {
    clearTokens();
    try {
      sessionStorage.removeItem('tempLoginData');
    } catch (error) {
      logger.warn('Failed to remove temporary login data:', error);
    }
    const msg = 'Login failed: Authentication token was not received. Please try again.';
    showError(msg);
    setError(msg);
  };

  const handleUnrecognizedRole = () => {
    clearTransientAuthStorage(false);
    try {
      sessionStorage.removeItem('tempLoginData');
    } catch (error) {
      logger.warn('Failed to clear temporary login data for unrecognized role:', error);
    }
    showError('Access Denied: Unrecognized role for the Admin Portal.');
  };

  const completeAdminOtpLogin = ({ resData, finalUser, accessToken, refreshToken }) => {
    const expiresAt = resData.expiresAt || (Date.now() + SESSION_TTL_MS);
    setSessionData(finalUser, expiresAt, { accessToken, refreshToken });
    try {
      persistAdminSessionInStorage(finalUser, { accessToken, refreshToken });
    } catch (error) {
      logger.error('Failed to persist admin session after OTP verification:', error);
      showError('Unable to save login session in browser storage. Please check browser settings.');
    }

    if (typeof authLogin === 'function') {
      authLogin(finalUser);
    }
    setSuccessMessage('');
    setTimerActive(false);

    if (finalUser.role === 'super_admin') {
      navigate('/super-admin');
      return;
    }
    if (finalUser.role === 'admin' || finalUser.role === 'author_admin') {
      navigate('/admin');
      return;
    }
    clearTokens();
    showError('Access Denied: End users cannot access the Admin Portal.');
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // 3. Call vdotp workflow to verify OTP
      const otpRes = await api.auth.otp(email, 'verifyOtp', otpCode);
      const resData = unwrapAuthPayload(otpRes);
      const loginData = unwrapAuthPayload(tempLoginData);
      const userObj = resData.user || loginData.user || null;
      const { accessToken, refreshToken } = resolveOtpTokens(resData, loginData);

      // Reject undefined, null, empty strings, whitespace-only values, literal "undefined" or "null"
      if (!isValidToken(accessToken) || !isValidToken(refreshToken)) {
        handleMissingOtpTokens();
        return;
      }

      const rawRole = resData.role ?? resData.role_id ?? userObj?.role ?? userObj?.role_id ?? loginData.role ?? loginData.role_id ?? '';
      const name = resData.name || userObj?.name || loginData.name || email.split('@')[0];
      const userEmail = resData.email || userObj?.email || email;
      const userId = resData.id || resData.user_id || userObj?.id || userObj?.user_id || loginData.id || `u-${Date.now()}`;
      const { isUser, isAllowedAdmin, normalizedRole, roleId } = classifyUserRole(rawRole);

      if (isUser) {
        redirectToLearnerPortal({ accessToken, refreshToken, userEmail, name, userId });
        return;
      }
      if (!isAllowedAdmin) {
        handleUnrecognizedRole();
        return;
      }

      const finalUser = {
        id: userId,
        name,
        email: userEmail,
        role: normalizedRole,
        role_id: roleId,
        originalRole: rawRole
      };
      completeAdminOtpLogin({ resData, finalUser, accessToken, refreshToken });
    } catch (err) {
      handleOtpVerificationError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setLoading(true);
    try {
      await api.auth.otp(email, 'generateOtp');
      showSuccess('OTP sent successfully', () => {
        setTimer(120);
        setTimerActive(true);
      });
    } catch (err) {
      showError(err.message || 'Failed to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const trimmedEmail = (forgotEmail || '').trim();
    if (!trimmedEmail) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.auth.forgotPassword(trimmedEmail);
      const msg =
        res?.message ||
        'If an account exists for that email address, password reset instructions have been sent.';
      setSuccessMessage(msg);
      setResetToken('');
      setAuthMode('reset');
    } catch (err) {
      logger.error('Forgot password request failed:', err);
      setError(err?.message || 'Failed to send password reset instructions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const trimmedToken = (resetToken || '').trim();
    if (!trimmedToken) {
      setError('Please enter the reset token sent to your email.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    const validation = validatePassword(newPassword);
    if (!validation.isValid) {
      setError(validation.firstError);
      return;
    }

    setLoading(true);
    try {
      const res = await api.auth.resetPassword(
        (forgotEmail || '').trim(),
        trimmedToken,
        newPassword
      );
      const msg =
        res?.message ||
        'Password reset successfully. Please login with your new password.';
      setSuccessMessage(msg);
      setAuthMode('login');
      setEmail((forgotEmail || '').trim());
      setPassword('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      logger.error('Reset password request failed:', err);
      setError(err?.message || 'Failed to reset password. Please check your reset token and try again.');
    } finally {
      setLoading(false);
    }
  };

  // Pre-fill email and password if remembered
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  const authLoginRef = useRef(authLogin);
  authLoginRef.current = authLogin;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const handleSsoRedirectOnMount = (params) => {
    const ssoToken = params.get('sso_token');
    const ssoRefreshToken = params.get('sso_refresh_token') || ssoToken;
    const ssoRole = params.get('sso_role');
    if (!ssoToken || !ssoRole || ssoRole === 'user') {
      return false;
    }

    const ssoEmail = params.get('sso_email') || '';
    const ssoName = params.get('sso_name') || (ssoEmail ? ssoEmail.split('@')[0] : 'Admin');
    const ssoId = params.get('sso_id') || `a-${Date.now()}`;
    const finalUser = {
      id: ssoId,
      name: ssoName,
      email: ssoEmail,
      role: ssoRole,
      role_id: ssoRole === 'super_admin' ? 1 : 2,
      originalRole: ssoRole
    };
    setSessionData(finalUser, Date.now() + SESSION_TTL_MS, { accessToken: ssoToken, refreshToken: ssoRefreshToken });
    try {
      persistAdminSessionInStorage(finalUser, { accessToken: ssoToken, refreshToken: ssoRefreshToken });
    } catch (error) {
      logger.error('Failed to persist SSO login session in browser storage:', error);
      showError('Unable to save login session in browser storage. Please check browser settings.');
    }
    if (typeof authLoginRef.current === 'function') {
      authLoginRef.current(finalUser);
    }
    navigateRef.current(ssoRole === 'super_admin' ? '/super-admin' : '/admin');
    return true;
  };

  React.useEffect(() => {
    // Automatically purge legacy saved passwords from browser storage
    localStorage.removeItem('rememberedPassword');
    sessionStorage.removeItem('rememberedPassword');

    // Check for cross-portal SSO token handoff (e.g. redirected from Learner Portal)
    const params = new URLSearchParams(extractLocationQueryString());
    if (handleSsoRedirectOnMount(params)) {
      return;
    }

    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
    // Password field must always remain empty
    setPassword('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    localStorage.setItem('theme', theme);
    if (theme === 'light') {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  return (
    <div className="auth-wrapper" style={{ background: 'var(--bg-primary)', overflow: 'hidden', position: 'relative', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      {/* Dynamic 3D Motion Graphics Canvas */}
      <Background3D />

      {/* Top Left Branding Logo */}
      <div style={{
        position: 'absolute',
        top: '24px',
        left: '24px',
        zIndex: 100
      }}>
        <img src={logoImg} alt="XLurn" width={180} height={50} decoding="async" style={{ height: '50px', width: 'auto', maxWidth: '180px', objectFit: 'contain', objectPosition: 'left', imageRendering: '-webkit-optimize-contrast' }} />
      </div>

      {/* Floating Controls: Language Switcher & Theme Toggle */}
      <LoginFloatingControls
        language={language}
        setLanguage={setLanguage}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      {/* Auth Form Overlay Container */}
      <div className="auth-card glass-card animate-fade-in" style={{ position: 'relative', zIndex: 10 }}>
        {error && (
          <div
            role="alert"
            style={{
              marginBottom: '16px',
              padding: '12px 14px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#f87171',
              fontSize: '13px',
              fontWeight: 600,
              textAlign: 'center'
            }}
          >
            {error}
          </div>
        )}
        {successMessage && (
          <output
            style={{
              display: 'block',
              marginBottom: '16px',
              padding: '12px 14px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#34d399',
              fontSize: '13px',
              fontWeight: 600,
              textAlign: 'center'
            }}
          >
            {successMessage}
          </output>
        )}
        {authMode === 'login' && (
          <form onSubmit={handleLoginSubmit} autoComplete="on">
            <h2 style={{ fontSize: '28px', fontWeight: 800, marginBottom: '8px', textAlign: 'center', color: 'var(--text-primary)', fontFamily: "'Space Grotesk', sans-serif" }}>
              {t('auth.welcomeBack', 'Welcome Back! 👋')}
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '28px' }}>
              {t('auth.signInSubtitle', 'Sign in to continue your learning journey.')}
            </p>
            
            <div className="form-group">
              <label className="form-label">{t('auth.emailAddress')}</label>
              <input
                type="email"
                id="username"
                name="username"
                autoComplete="username"
                className="form-input"
                placeholder={t('auth.enterEmail')}
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t('auth.password')}</label>
              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  className="form-input"
                  placeholder={t('auth.enterPassword')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onInvalid={(e) => e.target.setCustomValidity('Please fill out password')}
                  onInput={(e) => e.target.setCustomValidity('')}
                  style={{ width: '100%', paddingRight: '50px' }}
                  required
                />
                <button 
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: '16px',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-secondary)',
                    transition: 'color 0.2s',
                    outline: 'none'
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = 'var(--accent-secondary)'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-secondary)'}
                >
                  {showPassword ? (
                    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.815 7.815 3 3m-3-3-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                    </svg>
                  ) : (
                    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setAuthMode('forgot');
                  setForgotEmail(email);
                  setError('');
                  setSuccessMessage('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  fontSize: '14px',
                  color: 'var(--accent-primary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'none'
                }}
              >
                {t('auth.forgotPassword') || 'Forgot Password?'}
              </button>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '16px' }} disabled={loading}>
              {loading ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>
        )}

        {authMode === 'otp' && (
          <form onSubmit={handleOtpSubmit}>
            <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' }}>
              OTP Verification
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '24px' }}>
              Please enter the 6-digit verification code sent to your registered email.
            </p>

            <div className="form-group">
              <span className="form-label" style={{ textAlign: 'center', display: 'block' }}>Enter OTP</span>
              <SixDigitOtpInput 
                value={otpCode}
                onChange={setOtpCode}
                disabled={loading}
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '16px' }} disabled={loading}>
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>

            <div style={{ textAlign: 'center', marginBottom: '16px', fontSize: '13px', color: 'var(--text-secondary)' }}>
              {timer > 0 ? (
                <span>Resend OTP in {Math.floor(timer / 60)}:{(timer % 60).toString().padStart(2, '0')}</span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-primary)',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    fontWeight: 600,
                    padding: 0
                  }}
                >
                  Resend OTP
                </button>
              )}
            </div>

            <BackToSignInLink
              label={t('auth.backToSignIn')}
              onClick={() => {
                setAuthMode('login');
                setError('');
                setSuccessMessage('');
                setOtpCode('');
                setTimerActive(false);
              }}
            />
          </form>
        )}

        {authMode === 'forgot' && (
          <form onSubmit={handleForgotSubmit}>
            <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' }}>
              {t('auth.forgotPassword')}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '24px' }}>
              {t('auth.forgotText')}
            </p>

            <div className="form-group">
              <label htmlFor="forgot-email" className="form-label">{t('auth.emailAddress')}</label>
              <input
                id="forgot-email"
                type="email"
                className="form-input"
                placeholder="name@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '16px' }} disabled={loading}>
              {loading ? t('auth.sending') : t('auth.sendResetLink')}
            </button>

            <BackToSignInLink
              label={t('auth.backToSignIn')}
              onClick={() => {
                setAuthMode('login');
                setError('');
                setSuccessMessage('');
              }}
            />
          </form>
        )}

        {authMode === 'reset' && (
          <form onSubmit={handleResetSubmit}>
            <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' }}>
              {t('auth.updatePassword')}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '24px' }}>
              {t('auth.resetText')}
            </p>

            <div className="form-group">
              <label htmlFor="reset-token" className="form-label">{t('auth.resetToken')}</label>
              <input
                id="reset-token"
                type="text"
                className="form-input"
                placeholder="Enter token"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="new-password" className="form-label">{t('auth.newPassword')}</label>
              <input
                id="new-password"
                type="password"
                className="form-input"
                placeholder={t('auth.passwordMin')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password" className="form-label">{t('auth.confirmPassword')}</label>
              <input
                id="confirm-password"
                type="password"
                className="form-input"
                placeholder={t('auth.reenterPassword')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '16px' }} disabled={loading}>
              {loading ? t('auth.resetting') : t('auth.updatePassword')}
            </button>

            <BackToSignInLink
              label={t('auth.backToSignIn')}
              onClick={() => {
                setAuthMode('login');
                setError('');
                setSuccessMessage('');
              }}
            />
          </form>
        )}
      </div>

      {/* --- CUSTOM ALERT MODAL --- */}
      <LoginCustomAlertModal
        customAlert={customAlert}
        onClose={() => {
          setCustomAlert((prev) => ({ ...prev, show: false }));
          if (customAlert.onConfirm) customAlert.onConfirm();
        }}
      />
    </div>
  );
};

export default Login;
