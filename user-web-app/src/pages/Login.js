import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { api, clearTokens, isValidToken } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Background3D from '../components/Background3D';
import { useLanguage } from '../context/LanguageContext';
import { validatePassword } from '../utils/passwordPolicy';
import logoImg from '../assets/logo.png';
import logger from '../utils/logger';
import { ERROR_CATALOG, extractServerErrorCode, resolveCatalogErrorMessage } from '@xlurn/shared/errorCodes';

const unwrapPayloadObject = (rawPayload) => {
  const firstItem = Array.isArray(rawPayload) ? (rawPayload[0] || {}) : (rawPayload || {});
  if (firstItem && typeof firstItem === 'object' && 'json' in firstItem) {
    return firstItem.json;
  }
  return firstItem;
};

const pickFirstValidToken = (...candidates) => {
  for (const candidate of candidates) {
    if (isValidToken(candidate)) {
      return candidate.trim();
    }
  }
  return null;
};

const ADMIN_ROLE_IDS = new Set([1, 2, 4, '1', '2', '4']);
const ADMIN_ROLE_NAMES = new Set([
  'super_admin',
  'superadmin',
  'admin',
  'client_admin',
  'clientadmin',
  'client admin',
  'author_admin',
  'author admin'
]);

const isAdminPortalRole = (rawRole, strRole) => {
  return ADMIN_ROLE_IDS.has(rawRole) || ADMIN_ROLE_NAMES.has(strRole);
};

const buildAdminSsoRedirectUrl = ({ accessToken, refreshToken, userEmail, name, userId, strRole }) => {
  return `http://localhost:3000/VideoStreeming/admin/#/?sso_token=${encodeURIComponent(accessToken)}&sso_refresh_token=${encodeURIComponent(refreshToken)}&sso_email=${encodeURIComponent(userEmail)}&sso_name=${encodeURIComponent(name)}&sso_id=${encodeURIComponent(userId)}&sso_role=${encodeURIComponent(strRole)}`;
};

const getSsoQueryString = () => {
  const hash = window.location.hash || '';
  if (hash.includes('?')) {
    return hash.split('?')[1];
  }
  return window.location.search ? window.location.search.substring(1) : '';
};

const getSavedEmailInitialState = () => {
  try {
    return localStorage.getItem('rememberedEmail') || '';
  } catch (err) {
    logger.warn('Failed to read remembered email:', err);
    return '';
  }
};

const getInitialAuthMode = (initialAuthMode, pathname) => {
  if (initialAuthMode) return initialAuthMode;
  if (pathname === '/forgot-password') return 'forgot';
  if (pathname === '/reset-password') return 'reset';
  return 'login';
};

const PasswordVisibilityIcon = ({ visible }) => {
  if (visible) {
    return (
      <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.815 7.815 3 3m-3-3-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </svg>
  );
};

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
      style={{
        border: 'none',
        padding: 0,
        display: 'flex',
        gap: '8px',
        justifyContent: 'center',
        margin: '20px 0 28px'
      }}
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

const resolveOtpTokens = (resData, loginData) => {
  const access = pickFirstValidToken(
    resData.accessToken,
    loginData.accessToken,
    resData.jwt,
    loginData.jwt
  );
  const refresh = pickFirstValidToken(
    resData.token,
    resData.refreshToken,
    loginData.token,
    loginData.refreshToken
  );
  return {
    accessToken: access || refresh,
    refreshToken: refresh || access
  };
};

const resolveOtpIdentity = (resData, loginData, email) => {
  const userObj = resData.user || loginData.user || null;
  const rawRole = resData.role ?? resData.role_id ?? userObj?.role ?? userObj?.role_id ?? loginData.role ?? loginData.role_id ?? '';
  const strRole = String(rawRole || '').trim().toLowerCase();
  const name = resData.name || userObj?.name || loginData.name || email.split('@')[0];
  const userEmail = resData.email || userObj?.email || email;
  const userId = resData.id || resData.user_id || userObj?.id || userObj?.user_id || loginData.id || `u-${Date.now()}`;
  return { rawRole, strRole, name, userEmail, userId };
};

const clearTemporaryLoginStorage = (contextLabel) => {
  const suffix = contextLabel ? ` ${contextLabel}` : '';
  try {
    sessionStorage.removeItem('tempLoginData');
  } catch (error) {
    logger.warn(`Failed to clear temporary login data${suffix}:`, error);
  }
};

const notifyStoredAuthAlerts = (showError) => {
  if (sessionStorage.getItem('inactivityLoggedOut') === 'true') {
    sessionStorage.removeItem('inactivityLoggedOut');
    showError('You have been automatically logged out due to 1 hour of inactivity.');
  } else if (sessionStorage.getItem('sessionExpired') === 'true') {
    sessionStorage.removeItem('sessionExpired');
    showError('Your session has expired. Please log in again.', null, 'Session Expired');
  }
};

const PasswordSignInForm = ({
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  rememberMe,
  setRememberMe,
  loading,
  onSubmit,
  onForgotClick,
  t
}) => (
  <form onSubmit={onSubmit} autoComplete="on">
    <h2 style={{ fontSize: '28px', fontWeight: 800, marginBottom: '8px', textAlign: 'center', color: 'var(--text-primary)', fontFamily: "'Space Grotesk', sans-serif" }}>
      {t('auth.welcomeBack', 'Welcome Back! 👋')}
    </h2>
    <p style={{ fontSize: '15px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '28px' }}>
      {t('auth.signInSubtitle', 'Sign in to continue your learning journey.')}
    </p>

    <div className="form-group">
      <label htmlFor="username" className="form-label">{t('auth.emailAddress')}</label>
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
      <label htmlFor="password" className="form-label">{t('auth.password')}</label>
      <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
        <input
          type={showPassword ? 'text' : 'password'}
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
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-secondary)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
        >
          <PasswordVisibilityIcon visible={showPassword} />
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
        onClick={onForgotClick}
        style={{
          background: 'none',
          border: 'none',
          padding: 0,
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

    <div style={{ textAlign: 'center', fontSize: '14px', color: 'var(--text-secondary)' }}>
      Don't have an account?{' '}
      <Link to="/signup" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>
        Sign Up
      </Link>
    </div>
  </form>
);

const OtpVerificationForm = ({ otpCode, setOtpCode, loading, timer, onResend, onSubmit, onBack, t }) => (
  <form onSubmit={onSubmit}>
    <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' }}>
      OTP Verification
    </h2>
    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '24px' }}>
      Please enter the 6-digit verification code sent to your registered email.
    </p>

    <div className="form-group">
      <div className="form-label" style={{ textAlign: 'center', display: 'block' }}>Enter OTP</div>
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
          onClick={onResend}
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

    <div style={{ textAlign: 'center', fontSize: '14px' }}>
      <button
        type="button"
        onClick={onBack}
        style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}
      >
        {t('auth.backToSignIn')}
      </button>
    </div>
  </form>
);

const handleLoginRequestError = (err, showError, t) => {
  const serverCode = extractServerErrorCode(err);
  const catalogKey = serverCode ? ERROR_CATALOG[serverCode] : null;
  if (catalogKey) {
    showError(resolveCatalogErrorMessage(err, t));
    return;
  }

  const status = err?.status || err?.statusCode || err?.response?.status;
  const errMsg = String(err?.message || err || '');
  if (status === 401 || status === '401') {
    showError('Invalid Credentials');
    return;
  }
  if (status === 404 || status === '404' || errMsg.includes('404')) {
    showError(
      'This account is registered for administrative access. Please use the Admin Portal to sign in.',
      null,
      'Access Denied'
    );
    return;
  }
  showError(err?.message || 'Login failed. Please check your credentials.');
};

const handleOtpVerificationError = (err, showError) => {
  const status = err?.status || err?.statusCode || err?.response?.status;
  const errMsg = String(err?.message || err || '');
  if (status === 402 || status === '402') {
    showError('Invalid OTP');
    return;
  }
  if (status === 404 || status === '404' || errMsg.includes('404')) {
    showError(
      'This account is registered for administrative access. Please use the Admin Portal to sign in.',
      null,
      'Access Denied'
    );
    return;
  }
  showError(err?.message || 'Invalid OTP code. Please enter the correct code.');
};

const LoginTopChrome = ({ language, setLanguage, theme, onToggleTheme }) => (
  <>
    <div style={{
      position: 'absolute',
      top: '24px',
      left: '24px',
      zIndex: 100
    }}>
      <img src={logoImg} alt="XLurn" width={180} height={50} decoding="async" style={{ height: '50px', width: 'auto', maxWidth: '180px', objectFit: 'contain', objectPosition: 'left', imageRendering: '-webkit-optimize-contrast' }} />
    </div>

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
        onClick={onToggleTheme}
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
        type="button"
      >
        {theme === 'dark' ? '☀️' : '🌙'}
      </button>
    </div>
  </>
);

const LoginCustomAlertModal = ({ customAlert, onClose }) => {
  if (!customAlert.show) return null;
  const accentColor = customAlert.type === 'success' ? '#1890ff' : '#f5222d';
  const buttonColor = customAlert.type === 'success' ? '#3a78f2' : '#de2424';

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
          {customAlert.type === 'success' ? (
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

        <h3 style={{
          fontSize: '24px',
          fontWeight: 700,
          color: accentColor,
          margin: '0 0 12px 0'
        }}>
          {customAlert.title}
        </h3>

        <p style={{
          fontSize: '14px',
          color: '#666666',
          lineHeight: '1.5',
          margin: '0 0 28px 0'
        }}>
          {customAlert.message}
        </p>

        <button
          onClick={onClose}
          style={{
            background: buttonColor,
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

const Login = ({ initialAuthMode }) => {
  const { login: authLogin, theme: authTheme, setTheme: authSetTheme } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language, setLanguage } = useLanguage();
  const [email, setEmail] = useState(getSavedEmailInitialState);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(getSavedEmailInitialState()));
  const [loading, setLoading] = useState(false);

  // States for forgot password flow
  const [authMode, setAuthMode] = useState(() => getInitialAuthMode(initialAuthMode, location.pathname)); // 'login', 'forgot', 'reset', 'otp'
  const [forgotEmail, setForgotEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // OTP Verification States
  const [tempLoginData, setTempLoginData] = useState(() => {
    try {
      const saved = sessionStorage.getItem('tempLoginData');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      logger.warn('Failed to parse temporary login data:', e);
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

  useEffect(() => {
    const resolvedMode = getInitialAuthMode(initialAuthMode, location.pathname);
    if (resolvedMode !== 'login') {
      setAuthMode(resolvedMode);
    }
  }, [initialAuthMode, location.pathname]);

  useEffect(() => {
    notifyStoredAuthAlerts(showError);
  }, []);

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
    setLoading(true);

    try {
      // 1. Validate credentials
      const res = await api.auth.login(email, password);
      
      // 2. Call vdotp workflow to generate and send OTP
      await api.auth.otp(email, 'generateOtp');

      showSuccess('OTP sent successfully', () => {
        // Clear existing tokens from storage until OTP is verified
        clearTokens();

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
      handleLoginRequestError(err, showError, t);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      // 3. Call vdotp workflow to verify OTP
      const otpRes = await api.auth.otp(email, 'verifyOtp', otpCode);
      const resData = unwrapPayloadObject(otpRes);
      const loginData = unwrapPayloadObject(tempLoginData);
      const { accessToken: finalAccessToken, refreshToken: finalRefreshToken } = resolveOtpTokens(resData, loginData);

      if (!isValidToken(finalAccessToken) || !isValidToken(finalRefreshToken)) {
        clearTokens();
        clearTemporaryLoginStorage();
        showError('Login failed: Authentication token was not received. Please try again.');
        return;
      }

      const { rawRole, strRole, name, userEmail, userId } = resolveOtpIdentity(resData, loginData, email);

      if (isAdminPortalRole(rawRole, strRole)) {
        clearTokens();
        clearTemporaryLoginStorage('during admin SSO redirect');
        const adminUrl = buildAdminSsoRedirectUrl({
          accessToken: finalAccessToken,
          refreshToken: finalRefreshToken,
          userEmail,
          name,
          userId,
          strRole
        });
        showSuccess(`Welcome, ${name}! You are logged in as an Admin. Redirecting to the Admin Portal...`, () => {
          window.location.href = adminUrl;
        });
        setTimeout(() => {
          window.location.href = adminUrl;
        }, 1500);
        return;
      }

      const finalUser = {
        id: userId,
        name,
        email: userEmail,
        role: 'user',
        role_id: 3,
        originalRole: rawRole,
        accessToken: finalAccessToken,
        refreshToken: finalRefreshToken,
        token: finalRefreshToken
      };

      authLogin(finalUser, { accessToken: finalAccessToken, refreshToken: finalRefreshToken, token: finalRefreshToken });
      clearTemporaryLoginStorage('after login');
      localStorage.removeItem('rememberedPassword');
      sessionStorage.removeItem('rememberedPassword');
      setTimerActive(false);

      navigate('/');
    } catch (err) {
      handleOtpVerificationError(err, showError);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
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

    if (!newPassword) {
      showError('Please fill out password');
      return;
    }

    const pwdValidation = validatePassword(newPassword);
    if (!pwdValidation.isValid) {
      showError(pwdValidation.firstError);
      return;
    }

    if (newPassword !== confirmPassword) {
      showError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const res = await api.auth.resetPassword(forgotEmail, newPassword);
      const msg = res?.message || 'Password reset successfully. Please login with your new password.';
      showSuccess(msg, () => {
        setAuthMode('login');
        setEmail(forgotEmail);
        setPassword('');
        setNewPassword('');
        setConfirmPassword('');
      });
    } catch (err) {
      showError(err.message || 'Failed to reset password. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  // Pre-fill email and password if remembered
  const [theme, setTheme] = useState(() => authTheme || localStorage.getItem('theme') || 'dark');
  const authLoginRef = useRef(authLogin);
  authLoginRef.current = authLogin;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  React.useEffect(() => {
    // Automatically purge legacy saved passwords from browser storage
    localStorage.removeItem('rememberedPassword');
    sessionStorage.removeItem('rememberedPassword');

    // Check for cross-portal SSO token handoff (e.g. redirected from Admin Portal)
    const params = new URLSearchParams(getSsoQueryString());
    const ssoToken = params.get('sso_token');
    const ssoRefreshToken = params.get('sso_refresh_token') || ssoToken;
    if (ssoToken) {
      const ssoEmail = params.get('sso_email') || '';
      const ssoName = params.get('sso_name') || (ssoEmail ? ssoEmail.split('@')[0] : 'Learner');
      const ssoId = params.get('sso_id') || 'u-' + Date.now();
      const finalUser = {
        id: ssoId,
        name: ssoName,
        email: ssoEmail,
        role: 'user',
        role_id: 3,
        originalRole: 'USER'
      };
      authLoginRef.current(finalUser, { accessToken: ssoToken, refreshToken: ssoRefreshToken, token: ssoRefreshToken });
      navigateRef.current('/');
      return;
    }

    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
    // Password field must always remain empty
    setPassword('');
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
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (authSetTheme) authSetTheme(next);
      return next;
    });
  };

  return (
    <div className="auth-wrapper" style={{ background: 'var(--bg-primary)', overflow: 'hidden', position: 'relative', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      {/* Dynamic 3D Motion Graphics Canvas */}
      <Background3D />

      {/* Top Branding & Controls */}
      <LoginTopChrome
        language={language}
        setLanguage={setLanguage}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Auth Form Overlay Container */}
      <div className="auth-card glass-card animate-fade-in" style={{ position: 'relative', zIndex: 10 }}>
        {authMode === 'login' && (
          <PasswordSignInForm
            email={email}
            setEmail={setEmail}
            password={password}
            setPassword={setPassword}
            showPassword={showPassword}
            setShowPassword={setShowPassword}
            rememberMe={rememberMe}
            setRememberMe={setRememberMe}
            loading={loading}
            onSubmit={handleLoginSubmit}
            onForgotClick={() => {
              setAuthMode('forgot');
              setForgotEmail(email);
            }}
            t={t}
          />
        )}

        {authMode === 'otp' && (
          <OtpVerificationForm
            otpCode={otpCode}
            setOtpCode={setOtpCode}
            loading={loading}
            timer={timer}
            onResend={handleResendOtp}
            onSubmit={handleOtpSubmit}
            onBack={() => { setAuthMode('login'); setOtpCode(''); setTimerActive(false); }}
            t={t}
          />
        )}

        {(authMode === 'forgot' || authMode === 'reset') && (
          <form onSubmit={handleForgotSubmit}>
            <h2 style={{ fontSize: '24px', fontWeight: 800, marginBottom: '8px', textAlign: 'center', color: 'var(--text-primary)', fontFamily: "'Space Grotesk', sans-serif" }}>
              {t('auth.forgotPassword') || 'Forgot Password'}
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '24px' }}>
              Enter your email and new password to reset your account credentials.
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

            <div className="form-group">
              <label htmlFor="new-password" className="form-label">{t('auth.newPassword') || 'New Password'}</label>
              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  className="form-input"
                  placeholder={t('auth.passwordMin') || 'Minimum 6 characters'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  style={{ width: '100%', paddingRight: '50px' }}
                  required
                />
                <button 
                  type="button"
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  onClick={() => setShowNewPassword(!showNewPassword)}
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
                  <PasswordVisibilityIcon visible={showNewPassword} />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password" className="form-label">{t('auth.confirmPassword') || 'Confirm New Password'}</label>
              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  className="form-input"
                  placeholder={t('auth.reenterPassword') || 'Re-enter new password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  style={{ width: '100%', paddingRight: '50px' }}
                  required
                />
                <button 
                  type="button"
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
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
                  <PasswordVisibilityIcon visible={showConfirmPassword} />
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '16px' }} disabled={loading}>
              {loading ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <svg aria-hidden="true" style={{ animation: 'spin 1s linear infinite', width: '16px', height: '16px' }} viewBox="0 0 24 24" fill="none">
                    <circle style={{ opacity: 0.25 }} cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path style={{ opacity: 0.75 }} fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Submitting...</span>
                </span>
              ) : 'Submit'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '14px' }}>
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}
              >
                {t('auth.backToSignIn')}
              </button>
            </div>
          </form>
        )}

        {/* Legal & Help Footer Links */}
        <div style={{
          marginTop: '24px',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-color)',
          textAlign: 'center',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px'
        }}>
          <div>
            By continuing, you agree to our{' '}
            <Link to="/terms" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>Terms</Link>
            {' '}&{' '}
            <Link to="/privacy" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>Privacy Policy</Link>.
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', marginTop: '2px' }}>
            <Link to="/faq" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Help & FAQ</Link>
            <span>•</span>
            <Link to="/privacy" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Privacy Policy</Link>
            <span>•</span>
            <Link to="/terms" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Terms & Conditions</Link>
          </div>
        </div>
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
