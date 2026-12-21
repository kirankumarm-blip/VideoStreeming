import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Background3D from '../components/Background3D';
import { useLanguage } from '../context/LanguageContext';
import PremiumSelect from '../components/PremiumSelect';
import PremiumDatePicker from '../components/PremiumDatePicker';
import InternationalPhoneInput, { validateInternationalPhoneNumber } from '../components/InternationalPhoneInput';
import PasswordRequirementList from '../components/PasswordRequirementList';
import { validatePassword, calculatePasswordStrength } from '../utils/passwordPolicy';
import logoImg from '../assets/logo.png';

const Signup = () => {
  const navigate = useNavigate();
  const { theme: authTheme, setTheme: authSetTheme } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [genderId, setGenderId] = useState('');
  const [genders, setGenders] = useState([]);
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [selectedCountry, setSelectedCountry] = useState({ code: 'IN', dialCode: '+91', name: 'India', flag: '🇮🇳' });
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [termsAcceptedAt, setTermsAcceptedAt] = useState(null);
  const [privacyAcceptedAt, setPrivacyAcceptedAt] = useState(null);

  const handleTermsChange = (e) => {
    const isChecked = e.target.checked;
    setAcceptedTerms(isChecked);
    setTermsAcceptedAt(isChecked ? new Date().toISOString() : null);
  };

  const handlePrivacyChange = (e) => {
    const isChecked = e.target.checked;
    setAcceptedPrivacy(isChecked);
    setPrivacyAcceptedAt(isChecked ? new Date().toISOString() : null);
  };
  
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');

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

  const showError = (message, onConfirm = null) => {
    setCustomAlert({
      show: true,
      type: 'error',
      title: 'Oops!',
      message,
      buttonText: 'Try Again',
      onConfirm
    });
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    // Field Validations
    if (!firstName || !firstName.trim()) {
      showError('Please fill out first name');
      return;
    }
    if (!lastName || !lastName.trim()) {
      showError('Please fill out last name');
      return;
    }
    if (!genderId) {
      showError('Please select gender');
      return;
    }
    if (!dob || !dob.trim()) {
      showError('Please select date of birth');
      return;
    }

    const trimmedDob = dob.trim();
    // Validate format: YYYY-MM-DD
    const dobMatch = trimmedDob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dobMatch) {
      showError('Please enter a valid date of birth in YYYY-MM-DD format');
      return;
    }

    const dobYear = parseInt(dobMatch[1], 10);
    const dobMonth = parseInt(dobMatch[2], 10);
    const dobDay = parseInt(dobMatch[3], 10);

    if (dobMonth < 1 || dobMonth > 12) {
      showError('Invalid month in date of birth');
      return;
    }

    // Days in month validation (including leap year for February)
    const isLeapYear = (dobYear % 4 === 0 && dobYear % 100 !== 0) || (dobYear % 400 === 0);
    const daysInMonth = [0, 31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const maxDays = daysInMonth[dobMonth];

    if (dobDay < 1 || dobDay > maxDays) {
      showError(`Invalid date of birth: ${trimmedDob} is an impossible calendar date`);
      return;
    }

    // DOB cannot be today or in the future
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (trimmedDob >= todayStr) {
      showError('Date of birth cannot be today or in the future');
      return;
    }

    if (dobYear < 1900) {
      showError('Please enter a valid date of birth (year must be 1900 or later)');
      return;
    }

    // Minimum Age Enforcement (16+ as per Terms of Service)
    let age = now.getFullYear() - dobYear;
    const mDiff = (now.getMonth() + 1) - dobMonth;
    if (mDiff < 0 || (mDiff === 0 && now.getDate() < dobDay)) {
      age--;
    }

    if (age < 16) {
      showError('You must be at least 16 years old to register as per our Terms of Service.');
      return;
    }
    if (!email || !email.trim()) {
      showError('Please fill out email address');
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
      showError('Please enter a valid email address (e.g. name@domain.com)');
      return;
    }
    const phoneValidation = validateInternationalPhoneNumber(mobile, selectedCountry.code, selectedCountry.name);
    if (!phoneValidation.isValid) {
      showError(phoneValidation.error);
      return;
    }
    if (!password) {
      showError('Please fill out password');
      return;
    }
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      showError(passwordValidation.firstError);
      return;
    }
    if (!confirmPassword) {
      showError('Please fill out confirm password');
      return;
    }
    if (password !== confirmPassword) {
      showError('Passwords do not match');
      return;
    }
    if (!acceptedTerms) {
      showError("Please agree to XLURN's Terms of Service to create an account.");
      return;
    }
    if (!acceptedPrivacy) {
      showError("Please agree to XLURN's Privacy Policy to create an account.");
      return;
    }

    const consentTimestamp = new Date().toISOString();
    setLoading(true);

    try {
      await api.auth.signup({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        genderId,
        dob: trimmedDob,
        email: email.trim(),
        country_code: selectedCountry.dialCode,
        dial_code: selectedCountry.dialCode,
        country_iso: selectedCountry.code,
        mobile: phoneValidation.nationalNumber,
        password,
        type: 'selfSignUp',
        acceptedTerms: true,
        acceptedPrivacy: true,
        accepted_terms: true,
        accepted_privacy: true,
        termsAcceptedAt: termsAcceptedAt || consentTimestamp,
        privacyAcceptedAt: privacyAcceptedAt || consentTimestamp,
        terms_accepted_at: termsAcceptedAt || consentTimestamp,
        privacy_accepted_at: privacyAcceptedAt || consentTimestamp,
        acceptedAt: consentTimestamp,
        accepted_at: consentTimestamp
      });
      showSuccess('user creates successfully', () => {
        navigate('/login');
      });
    } catch (err) {
      showError(err.message || 'Registration failed. Check if email is already in use.');
    } finally {
      setLoading(false);
    }
  };

  const strength = calculatePasswordStrength(password);
  const [theme, setTheme] = useState(() => authTheme || localStorage.getItem('theme') || 'dark');

  React.useEffect(() => {
    localStorage.setItem('theme', theme);
    if (theme === 'light') {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }
  }, [theme]);

  React.useEffect(() => {
    const fetchGenders = async () => {
      try {
        const response = await api.auth.getGenders();
        let rawList = [];
        if (Array.isArray(response)) {
          rawList = response;
        } else if (response && Array.isArray(response.data)) {
          rawList = response.data;
        } else if (response && Array.isArray(response.genders)) {
          rawList = response.genders;
        } else if (response && typeof response === 'object') {
          for (const key in response) {
            if (Array.isArray(response[key])) {
              rawList = response[key];
              break;
            }
          }
        }

        // Extract the nested 'json' object if present (e.g. UAT network responses)
        const genderList = rawList.map(item => {
          if (item && item.json) {
            return item.json;
          }
          return item;
        });

        const order = { 'male': 1, 'female': 2, 'other': 3, 'others': 3 };
        const sortedGenders = [...genderList].sort((a, b) => {
          const nameA = String(a.name || a.label || a.gender || a.id || '').trim().toLowerCase();
          const nameB = String(b.name || b.label || b.gender || b.id || '').trim().toLowerCase();
          const orderA = order[nameA] !== undefined ? order[nameA] : 99;
          const orderB = order[nameB] !== undefined ? order[nameB] : 99;
          if (orderA !== orderB) return orderA - orderB;
          return nameA.localeCompare(nameB);
        });

        setGenders(sortedGenders);
      } catch (err) {
        console.error('Failed to fetch genders:', err);
      }
    };
    fetchGenders();
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (authSetTheme) authSetTheme(next);
      return next;
    });
  };

  return (
    <div className="auth-wrapper" style={{ background: 'var(--bg-primary)', overflow: 'hidden', position: 'relative', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      {/* 3D Motion Graphics Canvas Background */}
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
          type="button"
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </div>

      {/* Form Container */}
      <div className="auth-card glass-card animate-fade-in" style={{ position: 'relative', zIndex: 10, maxWidth: '640px' }}>

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid #ef4444',
            color: '#ef4444',
            padding: '12px',
            borderRadius: '8px',
            fontSize: '14px',
            marginBottom: '20px',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid #10b981',
            color: '#10b981',
            padding: '12px',
            borderRadius: '8px',
            fontSize: '14px',
            marginBottom: '20px',
            textAlign: 'center'
          }}>
            {success}
          </div>
        )}
        <form aria-label="Sign up form" onSubmit={handleSignupSubmit}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px', textAlign: 'center' }}>
            {t('auth.signUp')}
          </h2>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">First Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter first name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value.replace(/^\s+/, ''))}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out first name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Last Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value.replace(/^\s+/, ''))}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out last name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Gender</label>
              <PremiumSelect
                options={genders}
                value={genderId}
                onChange={(e) => setGenderId(e.target.value)}
                placeholder="Select Gender"
                icon="fa-solid fa-venus-mars"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Date of Birth</label>
              <PremiumDatePicker
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                placeholder="YYYY-MM-DD"
                minAge={16}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">{t('auth.emailAddress')}</label>
            <input
              type="email"
              className="form-input"
              placeholder={t('auth.enterEmail')}
              value={email}
              onChange={(e) => setEmail(e.target.value.trim())}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Phone Number</label>
            <InternationalPhoneInput
              selectedCountry={selectedCountry}
              onCountryChange={setSelectedCountry}
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Enter phone number"
              disabled={loading}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '10px' }}>
            <label className="form-label">{t('auth.password')}</label>
            <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? "text" : "password"}
                className="form-input"
                placeholder={t('auth.passwordMin')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out password')}
                onInput={(e) => e.target.setCustomValidity('')}
                style={{ width: '100%', paddingRight: '50px' }}
                required
              />
              <button 
                type="button"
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
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.815 7.815 3 3m-3-3-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Password Strength Meter & Requirement Indicators */}
          {password && (
            <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <span>Password Strength:</span>
                <span style={{ color: strength.color, fontWeight: 700 }}>{strength.label}</span>
              </div>
              <div style={{ width: '100%', height: '4px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '2px', overflow: 'hidden' }}>
                <div style={{ width: `${strength.pct}%`, height: '100%', backgroundColor: strength.color, transition: 'width 0.3s' }} />
              </div>
              <PasswordRequirementList requirements={strength.requirements} />
            </div>
          )}

          <div className="form-group" style={{ marginBottom: '24px' }}>
            <label className="form-label">{t('auth.confirmPassword')}</label>
            <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
              <input
                type={showConfirmPassword ? "text" : "password"}
                className="form-input"
                placeholder={t('auth.reenterPassword')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={{ width: '100%', paddingRight: '50px' }}
                required
              />
              <button 
                type="button"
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
                {showConfirmPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.815 7.815 3 3m-3-3-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" style={{ width: '20px', height: '20px' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Legal Agreement & Required Consent Checkboxes */}
          <div style={{
            marginBottom: '20px',
            padding: '14px 16px',
            borderRadius: '10px',
            border: '1px solid var(--border-color)',
            background: 'rgba(148, 163, 184, 0.06)',
            fontSize: '13px',
            color: 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '12px' }}>
              By creating an account, you agree to XLURN&apos;s Terms of Service and Privacy Policy:
            </div>

            <label
              htmlFor="signup-accept-terms"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                cursor: 'pointer',
                fontSize: '13px',
                lineHeight: 1.4,
                color: 'var(--text-primary)'
              }}
            >
              <input
                id="signup-accept-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={handleTermsChange}
                required
                style={{
                  marginTop: '2px',
                  width: '16px',
                  height: '16px',
                  accentColor: 'var(--accent-primary)',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              />
              <span>
                I accept XLURN&apos;s{' '}
                <Link
                  to="/terms"
                  onClick={(e) => e.stopPropagation()}
                  style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}
                >
                  Terms of Service
                </Link>
              </span>
            </label>

            <label
              htmlFor="signup-accept-privacy"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                cursor: 'pointer',
                fontSize: '13px',
                lineHeight: 1.4,
                color: 'var(--text-primary)'
              }}
            >
              <input
                id="signup-accept-privacy"
                type="checkbox"
                checked={acceptedPrivacy}
                onChange={handlePrivacyChange}
                required
                style={{
                  marginTop: '2px',
                  width: '16px',
                  height: '16px',
                  accentColor: 'var(--accent-primary)',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              />
              <span>
                I accept XLURN&apos;s{' '}
                <Link
                  to="/privacy"
                  onClick={(e) => e.stopPropagation()}
                  style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}
                >
                  Privacy Policy
                </Link>
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{
              width: '100%',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              opacity: (loading || !acceptedTerms || !acceptedPrivacy) ? 0.65 : 1,
              cursor: (loading || !acceptedTerms || !acceptedPrivacy) ? 'not-allowed' : 'pointer'
            }}
            disabled={loading || !acceptedTerms || !acceptedPrivacy}
          >
            {loading ? (
              <>
                <style>{`
                  @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                  }
                `}</style>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
                  <path d="M21 12a9 9 0 11-6.219-8.56" />
                </svg>
                <span>{t('auth.creatingAccount')}</span>
              </>
            ) : t('auth.signUp')}
          </button>

          <div style={{ textAlign: 'center', fontSize: '14px', color: 'var(--text-secondary)' }}>
            {t('auth.alreadyHaveAccount')}{' '}
            <Link to="/login" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>
              {t('auth.signIn')}
            </Link>
          </div>

          {/* Support & Legal Links */}
          <div style={{
            marginTop: '20px',
            paddingTop: '16px',
            borderTop: '1px solid var(--border-color)',
            textAlign: 'center',
            fontSize: '12px',
            color: 'var(--text-secondary)',
            display: 'flex',
            justifyContent: 'center',
            gap: '14px'
          }}>
            <Link to="/faq" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Help & FAQ</Link>
            <span>•</span>
            <Link to="/privacy" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Privacy Policy</Link>
            <span>•</span>
            <Link to="/terms" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Terms & Conditions</Link>
          </div>
        </form>
      </div>

      {customAlert.show && (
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
            {/* Circle Icon */}
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              border: `3px solid ${customAlert.type === 'success' ? '#1890ff' : '#f5222d'}`,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              marginBottom: '20px'
            }}>
              {customAlert.type === 'success' ? (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1890ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f5222d" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              )}
            </div>

            {/* Title */}
            <h3 style={{
              fontSize: '24px',
              fontWeight: 700,
              color: customAlert.type === 'success' ? '#1890ff' : '#f5222d',
              margin: '0 0 12px 0'
            }}>
              {customAlert.title}
            </h3>

            {/* Message */}
            <p style={{
              fontSize: '14px',
              color: '#666666',
              lineHeight: '1.5',
              margin: '0 0 28px 0'
            }}>
              {customAlert.message}
            </p>

            {/* Button */}
            <button
              onClick={() => {
                setCustomAlert(prev => ({ ...prev, show: false }));
                if (customAlert.onConfirm) customAlert.onConfirm();
              }}
              style={{
                background: customAlert.type === 'success' ? '#3a78f2' : '#de2424',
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
              onMouseEnter={e => e.currentTarget.style.opacity = 0.9}
              onMouseLeave={e => e.currentTarget.style.opacity = 1}
            >
              {customAlert.buttonText}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Signup;
