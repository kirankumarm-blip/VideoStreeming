import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import PaginatedTable from '../components/PaginatedTable';
import { getAssetUrl } from '../utils/assetUrl';
import { validatePassword } from '../utils/passwordPolicy';
import { formatDate } from '../utils/dateFormatter';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

const USER_PLAN_LABELS = {
  '3': '👑 Premium Plan',
  '2': '⭐️ Intermediate Plan'
};

const getUserPlanBadgeLabel = (userPlan) => USER_PLAN_LABELS[userPlan] || 'Free Plan';

const extractArrayPayload = (res) => {
  if (Array.isArray(res)) return res;
  if (res?.data && Array.isArray(res.data)) return res.data;
  return [];
};

const unwrapProfileApiPayload = (res) => {
  const raw = Array.isArray(res) ? (res[0] || {}) : (res || {});
  const data = (raw && typeof raw === 'object' && 'json' in raw) ? raw.json : raw;
  return data?.data || data?.user || data || {};
};

const INAPPROPRIATE_FILE_KEYWORDS = [
  'explicit',
  'minor',
  'nudity',
  'sex',
  'pornography',
  'porn',
  'illegal',
  'inappropriate',
  'adult'
];

const analyzeCanvasSkinPixels = (ctx, width, height) => {
  const data = ctx.getImageData(0, 0, width, height).data;
  let skinPixels = 0;
  const totalPixels = width * height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const isSkin = (
      r > 95 && g > 40 && b > 20 &&
      (max - min) > 15 &&
      Math.abs(r - g) > 15 &&
      r > g && r > b
    );
    if (isSkin) skinPixels++;
  }

  return ((skinPixels / totalPixels) * 100) > 18;
};

const checkImageNudityContent = (file) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 80;
        canvas.height = 80;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 80, 80);
        resolve(analyzeCanvasSkinPixels(ctx, 80, 80));
      } catch (err) {
        logger.warn('Failed canvas moderation check for avatar image:', err);
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = e.target.result;
  };
  reader.onerror = () => resolve(false);
  reader.readAsDataURL(file);
});

const ProfileSectionIcon = ({ sectionId }) => {
  switch (sectionId) {
    case 'account':
      return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
          <circle cx="12" cy="7" r="4"></circle>
        </svg>
      );
    case 'password':
      return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>
      );
    case 'privacy':
      return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <polyline points="9 12 11 14 15 10"></polyline>
        </svg>
      );
    case 'notifications':
      return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
        </svg>
      );
    default:
      return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect>
          <line x1="1" y1="10" x2="23" y2="10"></line>
        </svg>
      );
  }
};

const PROFILE_MENU_SECTIONS = [
  {
    id: 'account',
    title: 'Account Information',
    subtitle: 'Update your personal details',
    iconBg: 'rgba(168, 85, 247, 0.15)',
    iconColor: '#c084fc'
  },
  {
    id: 'password',
    title: 'Change Password',
    subtitle: 'Update your password',
    iconBg: 'rgba(59, 130, 246, 0.15)',
    iconColor: '#60a5fa'
  },
  {
    id: 'privacy',
    title: 'Privacy & Security',
    subtitle: 'Manage your privacy settings',
    iconBg: 'rgba(16, 185, 129, 0.15)',
    iconColor: '#34d399'
  },
  {
    id: 'notifications',
    title: 'Notification Preferences',
    subtitle: 'Manage notification settings',
    iconBg: 'rgba(245, 158, 11, 0.15)',
    iconColor: '#fbbf24'
  },
  {
    id: 'payment',
    title: 'Payment Methods',
    subtitle: 'Manage your payment options',
    iconBg: 'rgba(236, 72, 153, 0.15)',
    iconColor: '#f472b6'
  }
];

const ProfileCustomAlertModal = ({ customAlert, onDismiss }) => {
  if (!customAlert.show) return null;
  const isSuccess = customAlert.type === 'success';
  const accent = isSuccess ? '#10b981' : '#ef4444';

  return (
    <div style={modalBackdropStyle}>
      <button
        type="button"
        aria-label="Close alert dialog"
        onClick={onDismiss}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }}
      />
      <div style={{
        ...modalCardStyle,
        position: 'relative',
        maxWidth: '380px',
        textAlign: 'center',
        padding: '32px 28px',
        borderRadius: '24px',
        background: 'var(--bg-secondary)',
        border: isSuccess ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(239, 68, 68, 0.35)',
        boxShadow: isSuccess
          ? '0 24px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(16, 185, 129, 0.18)'
          : '0 24px 50px rgba(0, 0, 0, 0.5), 0 0 35px rgba(239, 68, 68, 0.18)'
      }}>
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          background: isSuccess ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          border: `2.5px solid ${accent}`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          margin: '0 auto 20px auto',
          color: accent,
          boxShadow: isSuccess ? '0 0 20px rgba(16, 185, 129, 0.3)' : '0 0 20px rgba(239, 68, 68, 0.3)'
        }}>
          {isSuccess ? (
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          ) : (
            <span style={{ fontSize: '26px', fontWeight: 800 }}>✕</span>
          )}
        </div>

        <h3 style={{
          fontSize: '20px',
          fontWeight: 800,
          color: accent,
          margin: '0 0 10px 0',
          letterSpacing: '-0.3px'
        }}>
          {customAlert.title}
        </h3>

        <p style={{
          fontSize: '14px',
          color: 'var(--text-secondary)',
          lineHeight: '1.55',
          margin: '0 0 24px 0'
        }}>
          {customAlert.message}
        </p>

        <button
          type="button"
          onClick={() => {
            if (typeof customAlert.onConfirm === 'function') {
              customAlert.onConfirm();
            }
            onDismiss();
          }}
          style={{
            ...primaryBtnStyle,
            background: isSuccess
              ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
              : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
            boxShadow: isSuccess ? '0 6px 20px rgba(16, 185, 129, 0.35)' : '0 6px 20px rgba(239, 68, 68, 0.35)',
            padding: '12px 24px',
            fontSize: '14px',
            fontWeight: 700,
            borderRadius: '12px',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, filter 0.15s ease'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
        >
          {customAlert.buttonText || 'OK'}
        </button>
      </div>
    </div>
  );
};

const extractProfileFields = (userPayload, localUser = {}) => ({
  resName: userPayload.name || userPayload.fullname || userPayload.full_name || localUser.name || '',
  resEmail: userPayload.email || localUser.email || '',
  resPhone: userPayload.phonenumber || userPayload.phone_number || userPayload.mobile || userPayload.phone || localUser.phonenumber || localUser.mobile || '',
  resBio: userPayload.bio !== undefined && userPayload.bio !== null ? userPayload.bio : ''
});

const fetchVdUserProfileIntoState = async ({ setAccountLoading, setName, setEmail, setMobile, setBio, setProfile }) => {
  setAccountLoading(true);
  try {
    const res = await api.user.getProfile();
    const userPayload = unwrapProfileApiPayload(res);
    const { resName, resEmail, resPhone, resBio } = extractProfileFields(userPayload);

    if (resName) setName(resName);
    if (resEmail) setEmail(resEmail);
    if (resPhone) setMobile(resPhone);
    setBio(resBio);

    setProfile((prev) => ({
      ...prev,
      name: resName || prev?.name,
      email: resEmail || prev?.email,
      phonenumber: resPhone || prev?.phonenumber,
      mobile: resPhone || prev?.mobile,
      bio: resBio
    }));
  } catch (err) {
    logger.warn('Failed to fetch profile from vdUser getProfile:', err);
  } finally {
    setAccountLoading(false);
  }
};

const fetchInitialProfileIntoState = async ({ authUser, setProfile, setName, setEmail, setMobile, setBio, setAvatarPreview }) => {
  try {
    const res = await api.user.getProfile().catch(() => null);
    const userPayload = unwrapProfileApiPayload(res);
    const localUser = authUser || {};
    const { resName, resEmail, resPhone, resBio } = extractProfileFields(userPayload, {
      name: localUser.name || 'User',
      email: localUser.email || 'user@lurnax.com',
      phonenumber: localUser.phonenumber,
      mobile: localUser.mobile
    });

    const mergedUser = {
      ...localUser,
      name: resName,
      email: resEmail,
      phonenumber: resPhone,
      mobile: resPhone,
      bio: resBio
    };

    setProfile(mergedUser);
    setName(resName);
    setEmail(resEmail);
    setMobile(resPhone);
    setBio(resBio);
    if (mergedUser.avatar) {
      setAvatarPreview(getAssetUrl(mergedUser.avatar));
    }
  } catch (e) {
    logger.warn('Failed to load profile, falling back to cached auth user:', e);
    const localUser = authUser || { name: 'User', email: 'user@lurnax.com' };
    setProfile(localUser);
    setName(localUser.name || '');
    setEmail(localUser.email || 'user@lurnax.com');
    setMobile(localUser.phonenumber || localUser.mobile || '');
    setBio('');
    if (localUser.avatar) {
      setAvatarPreview(getAssetUrl(localUser.avatar));
    }
  }
};

const executeSaveProfileRequest = async ({ name, mobile, bio, avatarFile, updateUser, setProfile, setActiveModal, setCustomAlert, setError }) => {
  try {
    const payload = { name, phonenumber: mobile, mobile, bio };
    await api.user.saveProfile(payload);

    if (avatarFile) {
      try {
        const avatarFormData = new FormData();
        avatarFormData.append('name', name);
        avatarFormData.append('mobile', mobile);
        avatarFormData.append('avatar', avatarFile);
        const avRes = await api.auth.updateProfile(avatarFormData);
        if (avRes?.user?.avatar) {
          payload.avatar = avRes.user.avatar;
        }
      } catch (avErr) {
        logger.warn('Avatar upload fallback error:', avErr);
      }
    }

    const updatedUser = updateUser(payload);
    setProfile((prev) => ({ ...prev, ...updatedUser }));
    setActiveModal(null);
    setCustomAlert({
      show: true,
      title: 'Profile Updated Successfully!',
      message: 'Your account information has been saved successfully.',
      type: 'success',
      buttonText: 'Done'
    });
  } catch (err) {
    setError(err.message || 'Failed to update profile');
    setCustomAlert({
      show: true,
      title: 'Update Failed',
      message: err.message || 'Failed to update account information. Please try again.',
      type: 'error',
      buttonText: 'OK'
    });
  }
};

const executeUploadProfileAvatar = async ({ file, name, mobile, profile, updateUser, fetchProfile, setSuccess, setError }) => {
  const formData = new FormData();
  formData.append('name', name || profile?.name || '');
  formData.append('mobile', mobile || profile?.mobile || '');
  formData.append('avatar', file);

  try {
    const res = await api.auth.updateProfile(formData);
    setSuccess('Profile photo updated successfully!');
    const newAvatar = res?.user?.avatar || res?.avatar;
    const newName = res?.user?.name || res?.name;
    updateUser({
      ...(newName ? { name: newName } : {}),
      ...(newAvatar ? { avatar: newAvatar } : {})
    });
    void fetchProfile();
    setTimeout(() => setSuccess(''), 4000);
  } catch (err) {
    setError(err.message || 'Failed to upload profile photo');
  }
};

const AccountInfoModal = ({
  accountLoading,
  name,
  setName,
  email,
  currentProfile,
  mobile,
  bio,
  setBio,
  onClose,
  onSubmit
}) => (
  <div style={modalBackdropStyle}>
    <button type="button" aria-label="Close modal" onClick={onClose} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
    <div style={{ ...modalCardStyle, position: 'relative' }}>
      <div style={modalHeaderStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Account Information</h3>
          {accountLoading && (
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              (Loading...)
            </span>
          )}
        </div>
        <button type="button" onClick={onClose} style={closeBtnStyle}>✕</button>
      </div>
      <form onSubmit={onSubmit} style={{ padding: '20px' }}>
        <div className="form-group" style={{ marginBottom: '16px' }}>
          <label htmlFor="profile-full-name" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>Full Name</label>
          <input
            id="profile-full-name"
            type="text"
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value.replace(/^\s+/, ''))}
            required
            style={inputStyle}
          />
        </div>

        <div className="form-group" style={{ marginBottom: '16px' }}>
          <label htmlFor="profile-email" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>Email Address</label>
          <input
            id="profile-email"
            type="email"
            className="form-input"
            value={email || currentProfile.email || 'user@lurnax.com'}
            disabled
            readOnly
            style={{ ...inputStyle, opacity: 0.7, cursor: 'not-allowed' }}
          />
        </div>

        <div className="form-group" style={{ marginBottom: '16px' }}>
          <label htmlFor="profile-mobile" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>Mobile Number</label>
          <input
            id="profile-mobile"
            type="tel"
            className="form-input"
            value={mobile}
            disabled
            readOnly
            placeholder="Mobile number"
            style={{ ...inputStyle, opacity: 0.7, cursor: 'not-allowed' }}
          />
        </div>

        <div className="form-group" style={{ marginBottom: '20px' }}>
          <label htmlFor="profile-bio" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>Bio / Quote</label>
          <textarea
            id="profile-bio"
            className="form-input"
            rows="3"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell us about yourself..."
            style={{ ...inputStyle, resize: 'none' }}
          />
        </div>

        <button type="submit" disabled={accountLoading} style={{ ...primaryBtnStyle, opacity: accountLoading ? 0.7 : 1 }}>
          {accountLoading ? 'Loading details...' : 'Save Changes'}
        </button>
      </form>
    </div>
  </div>
);

const ChangePasswordModal = ({ newPassword, setNewPassword, confirmPassword, setConfirmPassword, onClose, onSubmit }) => (
  <div style={modalBackdropStyle}>
    <button type="button" aria-label="Close modal" onClick={onClose} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
    <div style={{ ...modalCardStyle, position: 'relative' }}>
      <div style={modalHeaderStyle}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Change Password</h3>
        <button type="button" onClick={onClose} style={closeBtnStyle}>✕</button>
      </div>
      <form onSubmit={onSubmit} style={{ padding: '20px' }}>
        <div className="form-group" style={{ marginBottom: '16px' }}>
          <label htmlFor="profile-new-password" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>New Password</label>
          <input
            id="profile-new-password"
            type="password"
            className="form-input"
            placeholder="Minimum 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            style={inputStyle}
          />
        </div>

        <div className="form-group" style={{ marginBottom: '20px' }}>
          <label htmlFor="profile-confirm-password" className="form-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px', display: 'block' }}>Confirm New Password</label>
          <input
            id="profile-confirm-password"
            type="password"
            className="form-input"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            style={inputStyle}
          />
        </div>

        <button type="submit" style={primaryBtnStyle}>
          Update Password
        </button>
      </form>
    </div>
  </div>
);

const PrivacyDevicesModal = ({ devices, onClose }) => (
  <div style={modalBackdropStyle}>
    <button type="button" aria-label="Close modal" onClick={onClose} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
    <div style={{ ...modalCardStyle, maxWidth: '640px', position: 'relative' }}>
      <div style={modalHeaderStyle}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Privacy & Active Devices</h3>
        <button type="button" onClick={onClose} style={closeBtnStyle}>✕</button>
      </div>
      <div style={{ padding: '20px' }}>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>
          Devices currently logged into and authorized for your account:
        </p>
        <div className="table-container">
          <PaginatedTable
            headers={['Device Agent', 'Last Login', 'Status']}
            data={devices || []}
            emptyMessage="No active device sessions captured"
            showSearch={false}
            showStatusFilter={false}
            showExport={false}
            renderRow={(dev) => (
              <tr key={dev.id || `${dev.agent}-${dev.lastLogin}`}>
                <td style={{ fontSize: '12px', fontFamily: 'monospace' }}>{dev.agent}</td>
                <td style={{ fontSize: '12px' }}>{formatDate(dev.lastLogin)}</td>
                <td>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: '12px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#10b981'
                  }}>
                    ONLINE
                  </span>
                </td>
              </tr>
            )}
          />
        </div>
      </div>
    </div>
  </div>
);

const NOTIFICATION_PREF_ITEMS = [
  { key: 'courseUpdates', label: 'Course Updates & New Lessons', desc: 'Get notified when new videos and chapters release' },
  { key: 'quizReminders', label: 'Quiz & Certificate Alerts', desc: 'Receive score summaries and completion certificates' },
  { key: 'emailDigest', label: 'Weekly Learning Digest', desc: 'Summary of watch progress and recommended topics' },
  { key: 'promotions', label: 'Special Offers & Promotions', desc: 'Discounts on premium features and live workshops' }
];

const NotificationPrefsModal = ({ notifPrefs, setNotifPrefs, onSave, onClose }) => (
  <div style={modalBackdropStyle}>
    <button type="button" aria-label="Close modal" onClick={onClose} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
    <div style={{ ...modalCardStyle, position: 'relative' }}>
      <div style={modalHeaderStyle}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Notification Preferences</h3>
        <button type="button" onClick={onClose} style={closeBtnStyle}>✕</button>
      </div>
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {NOTIFICATION_PREF_ITEMS.map((pref) => (
          <div key={pref.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{pref.label}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{pref.desc}</div>
            </div>
            <input
              type="checkbox"
              aria-label={pref.label}
              checked={notifPrefs[pref.key]}
              onChange={(e) => setNotifPrefs({ ...notifPrefs, [pref.key]: e.target.checked })}
              style={{ width: '18px', height: '18px', accentColor: '#8b5cf6', cursor: 'pointer' }}
            />
          </div>
        ))}
        <button type="button" onClick={onSave} style={{ ...primaryBtnStyle, marginTop: '8px' }}>
          Save Preferences
        </button>
      </div>
    </div>
  </div>
);

const PaymentMethodsModal = ({ onUpgrade, onClose }) => (
  <div style={modalBackdropStyle}>
    <button type="button" aria-label="Close modal" onClick={onClose} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
    <div style={{ ...modalCardStyle, position: 'relative' }}>
      <div style={modalHeaderStyle}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Payment & Subscription</h3>
        <button type="button" onClick={onClose} style={closeBtnStyle}>✕</button>
      </div>
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{
          padding: '16px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.15) 0%, rgba(236, 72, 153, 0.15) 100%)',
          border: '1px solid rgba(168, 85, 247, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: 700 }}>Current Plan: Free Tier</span>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#10b981' }}>Active</span>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Enjoy free course previews, chapter quizzes, and basic telemetry tracking.
          </span>
        </div>

        <div style={{
          padding: '16px',
          borderRadius: '16px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>👑</span>
            <span style={{ fontSize: '14px', fontWeight: 700 }}>Upgrade to Premium VIP</span>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Unlock unlimited HD 4K streaming, offline video downloads, and priority certificates for $9.99/mo.
          </span>
          <button
            type="button"
            onClick={onUpgrade}
            style={{
              padding: '10px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#000000',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              marginTop: '4px'
            }}
          >
            Upgrade to VIP ➔
          </button>
        </div>
      </div>
    </div>
  </div>
);

const ProfileActiveModal = ({
  activeModal,
  accountLoading,
  name,
  setName,
  email,
  currentProfile,
  mobile,
  bio,
  setBio,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  notifPrefs,
  setNotifPrefs,
  onClose,
  onUpdateProfile,
  onChangePassword,
  onSaveNotifPrefs,
  onUpgradePlan
}) => {
  switch (activeModal) {
    case 'account':
      return (
        <AccountInfoModal
          accountLoading={accountLoading}
          name={name}
          setName={setName}
          email={email}
          currentProfile={currentProfile}
          mobile={mobile}
          bio={bio}
          setBio={setBio}
          onClose={onClose}
          onSubmit={onUpdateProfile}
        />
      );
    case 'password':
      return (
        <ChangePasswordModal
          newPassword={newPassword}
          setNewPassword={setNewPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          onClose={onClose}
          onSubmit={onChangePassword}
        />
      );
    case 'privacy':
      return <PrivacyDevicesModal devices={currentProfile.devices} onClose={onClose} />;
    case 'notifications':
      return (
        <NotificationPrefsModal
          notifPrefs={notifPrefs}
          setNotifPrefs={setNotifPrefs}
          onSave={onSaveNotifPrefs}
          onClose={onClose}
        />
      );
    case 'payment':
      return <PaymentMethodsModal onUpgrade={onUpgradePlan} onClose={onClose} />;
    default:
      return null;
  }
};

const Profile = () => {
  const navigate = useNavigate();
  const { user: authUser, updateUser } = useAuth();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states - managed in component state without storing profile details in localStorage
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [bio, setBio] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);

  // Active Modal State ('account', 'password', 'privacy', 'notifications', 'payment', null)
  const [activeModal, setActiveModal] = useState(null);

  // Stats Counters
  const [stats, setStats] = useState({
    watched: 28,
    watchLater: 12,
    downloads: 8
  });

  // Password change states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Notification Preferences State
  const [notifPrefs, setNotifPrefs] = useState({
    courseUpdates: true,
    quizReminders: true,
    promotions: false,
    emailDigest: true
  });

  const [customAlert, setCustomAlert] = useState({
    show: false,
    title: '',
    message: '',
    type: 'error',
    buttonText: 'OK'
  });

  const verifyFileContent = async (file) => {
    if (!file) return false;

    const fileName = file.name.toLowerCase();
    const isNameInappropriate = INAPPROPRIATE_FILE_KEYWORDS.some((keyword) => fileName.includes(keyword));
    if (isNameInappropriate) {
      setCustomAlert({
        show: true,
        title: 'Moderation Alert',
        message: 'Inappropriate content has been detected in the uploaded file.',
        type: 'error',
        buttonText: 'OK'
      });
      return true;
    }

    if (file.type.startsWith('image/')) {
      const hasNudity = await checkImageNudityContent(file);
      if (hasNudity) {
        setCustomAlert({
          show: true,
          title: 'Moderation Alert',
          message: 'Inappropriate content has been detected in the uploaded file.',
          type: 'error',
          buttonText: 'OK'
        });
        return true;
      }
    }

    return false;
  };

  const fetchProfileRef = useRef(null);
  const fetchUserStatsRef = useRef(null);

  useEffect(() => {
    fetchProfileRef.current?.();
    fetchUserStatsRef.current?.();
  }, []);

  // Fetch fresh profile from vdUser with formstep = getProfile when Account modal opens
  const fetchVdUserProfile = async () => {
    await fetchVdUserProfileIntoState({
      setAccountLoading,
      setName,
      setEmail,
      setMobile,
      setBio,
      setProfile
    });
  };

  useEffect(() => {
    if (activeModal === 'account') {
      void fetchVdUserProfile();
    }
  }, [activeModal]);

  const fetchProfile = async () => {
    await fetchInitialProfileIntoState({
      authUser,
      setProfile,
      setName,
      setEmail,
      setMobile,
      setBio,
      setAvatarPreview
    });
  };
  fetchProfileRef.current = fetchProfile;

  const fetchUserStats = async () => {
    try {
      const recent = await api.dashboard.getUser('recently_palyed').catch(() => []);
      const recentList = extractArrayPayload(recent);

      const quizzes = await api.dashboard.getUser('getQuizHistory', { formstep: 'getQuizHistory' }).catch(() => []);
      const quizList = extractArrayPayload(quizzes);

      setStats({
        watched: recentList.length || 28,
        watchLater: 12,
        downloads: quizList.length || 8
      });
    } catch (err) {
      logger.error('Failed to fetch user profile stats:', err);
      toast.warn('Unable to load latest activity stats. Showing default values.');
    }
  };
  fetchUserStatsRef.current = fetchUserStats;

  const handleAvatarSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (await verifyFileContent(file)) {
      e.target.value = '';
      return;
    }

    setAvatarFile(file);
    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);

    await executeUploadProfileAvatar({
      file,
      name,
      mobile,
      profile,
      updateUser,
      fetchProfile,
      setSuccess,
      setError
    });
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    await executeSaveProfileRequest({
      name,
      mobile,
      bio,
      avatarFile,
      updateUser,
      setProfile,
      setActiveModal,
      setCustomAlert,
      setError
    });
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!newPassword) {
      setError('Please fill out new password');
      return;
    }

    const pwdValidation = validatePassword(newPassword);
    if (!pwdValidation.isValid) {
      setError(pwdValidation.firstError);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    const userEmail = currentProfile.email || profile?.email || authUser?.email;
    if (!userEmail) {
      setError('User email not found. Please log in again.');
      return;
    }

    try {
      // Calling the same resetPassword API used in login page forgot password section
      const res = await api.auth.resetPassword(userEmail, newPassword);
      const msg = res?.message || 'Password updated successfully!';
      setSuccess(msg);
      setNewPassword('');
      setConfirmPassword('');
      setActiveModal(null);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to update password. Please check your inputs.');
    }
  };

  const currentProfile = profile || authUser || { name: 'User', email: 'user@lurnax.com' };

  return (
    <div className="profile-page-wrapper" style={{
      maxWidth: '780px',
      margin: '0 auto',
      padding: '24px 20px 60px 20px',
      color: 'var(--text-primary)',
      boxSizing: 'border-box'
    }}>
      {/* Page Header */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: 800, margin: '0 0 4px 0', letterSpacing: '-0.02em' }}>
          My Profile
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: 0 }}>
          Manage your account, preferences and plan
        </p>
      </div>

      {/* Toast Notifications */}
      {error && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.12)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          color: '#ef4444',
          padding: '12px 16px',
          borderRadius: '12px',
          marginBottom: '20px',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span>{error}</span>
          <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {success && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          color: '#10b981',
          padding: '12px 16px',
          borderRadius: '12px',
          marginBottom: '20px',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span>{success}</span>
          <button onClick={() => setSuccess('')} style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* Hidden File Input for Avatar */}
      <input 
        type="file" 
        ref={fileInputRef} 
        accept="image/*" 
        onChange={handleAvatarSelect} 
        style={{ display: 'none' }} 
      />

      {/* Top Profile Hero Card */}
      <div className="profile-hero-card" style={{
        position: 'relative',
        borderRadius: '24px',
        padding: '28px',
        marginBottom: '20px',
        background: 'var(--profile-hero-bg, linear-gradient(135deg, rgba(28, 18, 48, 0.95) 0%, rgba(14, 15, 26, 0.98) 100%))',
        border: '1px solid var(--profile-hero-border, rgba(139, 92, 246, 0.25))',
        boxShadow: '0 12px 36px rgba(0, 0, 0, 0.25)',
        overflow: 'hidden'
      }}>
        {/* Subtle Decorative Background Curve Graphic */}
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '280px',
          height: '100%',
          opacity: 0.35,
          pointerEvents: 'none',
          backgroundImage: 'radial-gradient(ellipse at top right, rgba(168, 85, 247, 0.4), transparent 70%)',
          backgroundRepeat: 'no-repeat'
        }}>
          <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 200 200" fill="none" style={{ opacity: 0.4 }}>
            <path d="M50 0 C100 80, 120 120, 200 150" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M20 30 C80 100, 130 140, 200 180" stroke="#ec4899" strokeWidth="1" />
            <path d="M0 60 C60 120, 110 160, 200 200" stroke="#8b5cf6" strokeWidth="1.5" />
          </svg>
        </div>

        {/* User Info Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '24px', position: 'relative', zIndex: 2, flexWrap: 'wrap' }}>
          {/* Avatar with Edit Badge */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div style={{
              width: '105px',
              height: '105px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
              padding: '3px',
              boxShadow: '0 8px 24px rgba(168, 85, 247, 0.35)'
            }}>
              <div style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                backgroundColor: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                color: 'var(--text-primary)',
                fontWeight: 800,
                fontSize: '38px',
                userSelect: 'none'
              }}>
                {avatarPreview ? (
                  <img 
                    src={avatarPreview} 
                    alt="User Avatar" 
                    width={100} 
                    height={100} 
                    loading="lazy" 
                    decoding="async" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                  />
                ) : (
                  (name || currentProfile.name || currentProfile.email || 'U').charAt(0).toUpperCase()
                )}
              </div>
            </div>

            {/* Edit Photo Pencil Badge */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Change Profile Photo"
              style={{
                position: 'absolute',
                bottom: '2px',
                right: '2px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#7c3aed',
                border: '2.5px solid var(--bg-secondary)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(124, 58, 237, 0.5)',
                transition: 'transform 0.15s ease'
              }}
              onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
            >
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
            </button>
          </div>

          {/* Details Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '220px', flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                {name || currentProfile.name || 'User Name'}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/plans')}
                title="Click to view & upgrade plans"
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '20px',
                  background: 'rgba(124, 58, 237, 0.25)',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                  color: '#c084fc',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
              >
                {getUserPlanBadgeLabel(currentProfile?.user_plan)}
              </button>
            </div>

            <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {email || currentProfile.email || 'user@lurnax.com'}
            </div>

            {/* Quote / Bio */}
            {bio ? (
              <div style={{
                fontSize: '12px',
                color: 'var(--text-secondary)',
                marginTop: '4px',
                lineHeight: '1.4',
                fontStyle: 'italic',
                whiteSpace: 'pre-line',
                opacity: 0.85
              }}>
                "{bio}"
              </div>
            ) : null}
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: '1px', background: 'var(--border-color)', margin: '22px 0 18px 0', opacity: 0.7 }} />

        {/* Stats Row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '12px',
          position: 'relative',
          zIndex: 2
        }}>
          {/* Stat 1: Videos Watched */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '0 8px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#c084fc',
              fontSize: '20px'
            }}>
              ▷
            </div>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {stats.watched}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Videos Watched
              </div>
            </div>
          </div>

          {/* Stat 2: Watch Later */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            padding: '0 8px',
            borderLeft: '1px solid var(--border-color)',
            borderRight: '1px solid var(--border-color)'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#c084fc',
              fontSize: '18px'
            }}>
              🔖
            </div>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {stats.watchLater}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Watch Later
              </div>
            </div>
          </div>

          {/* Stat 3: Downloads */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '0 8px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#c084fc',
              fontSize: '18px'
            }}>
              📥
            </div>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {stats.downloads}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Downloads
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Navigation List Card */}
      <div className="profile-menu-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '24px',
        overflow: 'hidden',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)'
      }}>
        {PROFILE_MENU_SECTIONS.map((item, idx) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setActiveModal(item.id)}
            style={{
              width: '100%',
              textAlign: 'left',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px 20px',
              cursor: 'pointer',
              borderBottom: idx === PROFILE_MENU_SECTIONS.length - 1 ? 'none' : '1px solid var(--border-color)',
              transition: 'background 0.15s ease'
            }}
            className="profile-menu-item"
            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-tertiary)'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
          >
            {/* Left: Icon Box + Title/Subtitle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: item.iconBg,
                color: item.iconColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <ProfileSectionIcon sectionId={item.id} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {item.title}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {item.subtitle}
                </span>
              </div>
            </div>

            {/* Right: Chevron Arrow */}
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-secondary)', opacity: 0.6 }}>
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        ))}
      </div>

      {/* --- MODAL DIALOGS FOR SETTINGS SECTIONS --- */}
      <ProfileActiveModal
        activeModal={activeModal}
        accountLoading={accountLoading}
        name={name}
        setName={setName}
        email={email}
        currentProfile={currentProfile}
        mobile={mobile}
        bio={bio}
        setBio={setBio}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        confirmPassword={confirmPassword}
        setConfirmPassword={setConfirmPassword}
        notifPrefs={notifPrefs}
        setNotifPrefs={setNotifPrefs}
        onClose={() => setActiveModal(null)}
        onUpdateProfile={handleUpdateProfile}
        onChangePassword={handleChangePassword}
        onSaveNotifPrefs={() => {
          setSuccess('Notification preferences saved!');
          setActiveModal(null);
          setTimeout(() => setSuccess(''), 4000);
        }}
        onUpgradePlan={() => {
          setActiveModal(null);
          navigate('/plans');
        }}
      />

      {/* --- CUSTOM POPUP MODAL (SUCCESS & ERROR) --- */}
      <ProfileCustomAlertModal
        customAlert={customAlert}
        onDismiss={() => setCustomAlert((prev) => ({ ...prev, show: false }))}
      />
    </div>
  );
};

// Common Modal Styling Constants
const modalBackdropStyle = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.75)',
  backdropFilter: 'blur(8px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 3000,
  padding: '20px'
};

const modalCardStyle = {
  width: '100%',
  maxWidth: '480px',
  backgroundColor: 'var(--bg-secondary)',
  border: '1px solid var(--border-color)',
  borderRadius: '20px',
  boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  animation: 'modalZoomIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
};

const modalHeaderStyle = {
  padding: '16px 20px',
  borderBottom: '1px solid var(--border-color)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  background: 'var(--bg-tertiary)'
};

const closeBtnStyle = {
  width: '30px',
  height: '30px',
  borderRadius: '50%',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border-color)',
  color: 'var(--text-primary)',
  fontSize: '13px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0
};

const inputStyle = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: '10px',
  border: '1px solid var(--border-color)',
  background: 'var(--bg-primary)',
  color: 'var(--text-primary)',
  fontSize: '13px',
  outline: 'none',
  boxSizing: 'border-box'
};

const primaryBtnStyle = {
  width: '100%',
  padding: '11px',
  borderRadius: '10px',
  border: 'none',
  background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
  color: '#ffffff',
  fontSize: '13px',
  fontWeight: 700,
  cursor: 'pointer',
  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.3)'
};

export default Profile;
