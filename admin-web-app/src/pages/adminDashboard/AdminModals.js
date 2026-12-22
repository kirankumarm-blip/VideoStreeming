import React from 'react';
import ThreeDLoader from '../../components/ThreeDLoader';
import InternationalPhoneInput from '../../components/InternationalPhoneInput';
import PremiumDatePicker from '../../components/PremiumDatePicker';
import PremiumSelect from '../../components/PremiumSelect';
import { getPostalCodePlaceholder } from '../../utils/postalCodeValidator';
import { resolveVideoUrl } from './adminHelpers';

const FALLBACK_REVIEW_VIDEO_URL = 'https://www.w3schools.com/html/mov_bbb.mp4';

const resolveSafeReviewUrl = (reviewVideo) => {
  const url = resolveVideoUrl(reviewVideo);
  if (!url || url.includes('commondatastorage.googleapis.com') || url.startsWith('/videos/')) {
    return FALLBACK_REVIEW_VIDEO_URL;
  }
  return url;
};

export const ReviewVideoModal = ({ t, reviewVideo, setReviewVideo }) => {
  if (!reviewVideo) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100 }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '800px', padding: '24px', background: '#111116', border: '1px solid var(--accent-secondary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{t('admin.videoReview')}: {reviewVideo.title}</h3>
          <button
            type="button"
            onClick={() => setReviewVideo(null)}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: '24px', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <div style={{ background: '#000', borderRadius: '12px', overflow: 'hidden', aspectRatio: '16/9', marginBottom: '16px' }}>
          <video
            src={resolveSafeReviewUrl(reviewVideo)}
            controls
            autoPlay
            controlsList="nodownload"
            onError={(e) => {
              e.target.onerror = null;
              if (e.target.src !== FALLBACK_REVIEW_VIDEO_URL) {
                e.target.src = FALLBACK_REVIEW_VIDEO_URL;
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-secondary)' }}>
          <span>{t('admin.tableCategory')}: {reviewVideo.category}</span>
          <span>{t('admin.tableViews')}: {reviewVideo.views || 0}</span>
        </div>
        <p style={{ marginTop: '12px', fontSize: '14px', lineHeight: '1.6', color: '#eee' }}>{reviewVideo.description}</p>
      </div>
    </div>
  );
};

const getEmailInputStyle = (isEditing) => ({
  background: isEditing ? '#e9ecef' : '#f5f5f5',
  color: isEditing ? '#6c757d' : '#333333',
  border: '1px solid #dddddd',
  cursor: isEditing ? 'not-allowed' : 'text'
});

const getLocationPlaceholder = (isLoading, hasState, loadingText, needStateText, selectText) => {
  if (isLoading) return loadingText;
  return hasState ? selectText : needStateText;
};

export const AuthorAdminModal = ({
  show,
  isMobile,
  editingAuthorAdmin,
  authorAdminForm,
  setAuthorAdminForm,
  authorAdminCountry,
  setAuthorAdminCountry,
  authorAdminFormLoading,
  genders,
  statesList,
  citiesList,
  loadingStates,
  loadingCities,
  fetchCities,
  handleAuthorAdminSubmit,
  onClose
}) => {
  if (!show) return null;

  const isEditing = Boolean(editingAuthorAdmin);
  const hasState = Boolean(authorAdminForm.state_id || authorAdminForm.state);
  const spanGrid = isMobile ? 'span 1' : 'span 2';

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <div
        className="animate-fade-in"
        style={{
          width: isMobile ? '92%' : '100%',
          maxWidth: '640px',
          padding: isMobile ? '24px 16px' : '32px',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
          color: '#333333',
          maxHeight: isMobile ? '85vh' : '90vh',
          overflowY: 'auto'
        }}
      >
        <h3 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px', color: '#111111' }}>
          {isEditing ? 'Edit Author Admin' : 'Add Author Admin'}
        </h3>
        <form onSubmit={handleAuthorAdminSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>First Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter first name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={authorAdminForm.firstName}
                onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, firstName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out first name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Last Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter last name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={authorAdminForm.lastName}
                onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, lastName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out last name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Email Address *</label>
              <input
                type="email"
                className="form-input"
                placeholder="Enter email address"
                style={getEmailInputStyle(isEditing)}
                value={authorAdminForm.email}
                onChange={(e) => {
                  if (!isEditing) setAuthorAdminForm({ ...authorAdminForm, email: e.target.value.trim() });
                }}
                readOnly={isEditing}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Phone Number *</label>
              <InternationalPhoneInput
                selectedCountry={authorAdminCountry}
                onCountryChange={setAuthorAdminCountry}
                value={authorAdminForm.mobile}
                onChange={(e) => {
                  if (!isEditing) setAuthorAdminForm({ ...authorAdminForm, mobile: e.target.value });
                }}
                placeholder="Enter phone number"
                disabled={isEditing || authorAdminFormLoading}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Gender *</label>
              <PremiumSelect
                options={genders}
                value={authorAdminForm.gender}
                onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, gender: e.target.value })}
                placeholder="Select Gender"
                icon="fa-solid fa-venus-mars"
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Date of Birth *</label>
              <PremiumDatePicker
                value={authorAdminForm.dob}
                onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, dob: e.target.value })}
                placeholder="YYYY-MM-DD"
              />
            </div>

            <div className="form-group" style={{ gridColumn: spanGrid, marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter full address"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={authorAdminForm.address}
                onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, address: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>State *</label>
              <PremiumSelect
                options={statesList}
                value={authorAdminForm.state_id || authorAdminForm.state}
                onChange={(e) => {
                  const selectedStateId = e.target.value;
                  const selectedStateObj = statesList.find((s) => String(s.id) === String(selectedStateId));
                  setAuthorAdminForm((prev) => ({
                    ...prev,
                    state_id: selectedStateId,
                    state: selectedStateObj ? selectedStateObj.name : '',
                    city_id: '',
                    city: ''
                  }));
                  if (selectedStateId) void fetchCities(selectedStateId);
                }}
                placeholder={loadingStates ? 'Loading states...' : 'Select State'}
                icon="fa-solid fa-map-location-dot"
                disabled={loadingStates}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>City *</label>
              <PremiumSelect
                options={citiesList}
                value={authorAdminForm.city_id || authorAdminForm.city}
                onChange={(e) => {
                  const selectedCityObj = citiesList.find((c) => String(c.id) === String(e.target.value));
                  setAuthorAdminForm((prev) => ({
                    ...prev,
                    city_id: e.target.value,
                    city: selectedCityObj ? selectedCityObj.name : e.target.value
                  }));
                }}
                placeholder={getLocationPlaceholder(loadingCities, hasState, 'Loading cities...', 'Select State First', 'Select City')}
                icon="fa-solid fa-city"
                disabled={loadingCities || !hasState}
              />
            </div>

            <div className="form-group" style={{ gridColumn: spanGrid, marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Zipcode *</label>
              <input
                type="text"
                className="form-input"
                placeholder={getPostalCodePlaceholder(authorAdminCountry.code)}
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={authorAdminForm.zipcode}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '').slice(0, 12);
                  setAuthorAdminForm({ ...authorAdminForm, zipcode: value });
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out zipcode')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ background: '#e0e0e0', color: '#333333', border: 'none' }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ border: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={authorAdminFormLoading}>
              {authorAdminFormLoading ? 'Saving...' : 'Save Author Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const UserModal = ({
  show,
  isMobile,
  editingUser,
  userForm,
  setUserForm,
  userCountry,
  setUserCountry,
  userFormLoading,
  genders,
  statesList,
  citiesList,
  loadingStates,
  loadingCities,
  handleStateChange,
  handleUserSubmit,
  onClose
}) => {
  if (!show) return null;

  const hasState = Boolean(userForm.state_id || userForm.state);
  const spanGrid = isMobile ? 'span 1' : 'span 2';

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <div
        className="animate-fade-in"
        style={{
          width: isMobile ? '92%' : '100%',
          maxWidth: '640px',
          padding: isMobile ? '24px 16px' : '32px',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
          color: '#333333',
          maxHeight: isMobile ? '85vh' : '90vh',
          overflowY: 'auto'
        }}
      >
        <h3 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px', color: '#111111' }}>{editingUser ? 'Edit User' : 'Add User'}</h3>
        <form onSubmit={handleUserSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>First Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter first name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={userForm.firstName}
                onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out first name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Last Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter last name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={userForm.lastName}
                onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out last name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Email Address</label>
              <input
                type="email"
                className="form-input"
                placeholder="Enter email address"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value.trim() })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
                disabled={Boolean(editingUser)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Phone Number</label>
              <InternationalPhoneInput
                selectedCountry={userCountry}
                onCountryChange={setUserCountry}
                value={userForm.mobile}
                onChange={(e) => setUserForm({ ...userForm, mobile: e.target.value })}
                placeholder="Enter phone number"
                disabled={userFormLoading}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Gender</label>
              <PremiumSelect
                options={genders}
                value={userForm.gender}
                onChange={(e) => setUserForm({ ...userForm, gender: e.target.value })}
                placeholder="Select Gender"
                icon="fa-solid fa-venus-mars"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Date of Birth</label>
              <PremiumDatePicker
                value={userForm.dob}
                onChange={(e) => setUserForm({ ...userForm, dob: e.target.value })}
                placeholder="YYYY-MM-DD"
              />
            </div>
            <div className="form-group" style={{ gridColumn: spanGrid, marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address</label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter address"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={userForm.address}
                onChange={(e) => setUserForm({ ...userForm, address: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>State *</label>
              <PremiumSelect
                options={statesList}
                value={userForm.state_id || userForm.state}
                onChange={(e) => { void handleStateChange(e.target.value); }}
                placeholder={loadingStates ? 'Loading states...' : 'Select State'}
                icon="fa-solid fa-map-location-dot"
                disabled={loadingStates}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>City *</label>
              <PremiumSelect
                options={citiesList}
                value={userForm.city_id || userForm.city}
                onChange={(e) => {
                  const selectedCityObj = citiesList.find((c) => String(c.id) === String(e.target.value));
                  setUserForm({
                    ...userForm,
                    city_id: e.target.value,
                    city: selectedCityObj ? selectedCityObj.name : e.target.value
                  });
                }}
                placeholder={getLocationPlaceholder(loadingCities, hasState, 'Loading cities...', 'Select State First', 'Select City')}
                icon="fa-solid fa-city"
                disabled={loadingCities || !hasState}
              />
            </div>
            <div className="form-group" style={{ gridColumn: spanGrid, marginBottom: 0 }}>
              <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Zipcode</label>
              <input
                type="text"
                className="form-input"
                placeholder={getPostalCodePlaceholder(userCountry.code)}
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={userForm.zipcode}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '').slice(0, 12);
                  setUserForm({ ...userForm, zipcode: value });
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out zipcode')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ background: '#e0e0e0', color: '#333333', border: 'none' }}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ border: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={userFormLoading}>
              {userFormLoading ? (
                <>
                  <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
                    <path d="M21 12a9 9 0 11-6.219-8.56" />
                  </svg>
                  <span>Saving...</span>
                </>
              ) : 'Save User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const isAdminMatchSelected = (assignedAdminId, admin) => {
  if (!assignedAdminId) return false;
  const target = String(assignedAdminId).trim().toLowerCase();
  const candidates = [admin.id, admin.name, admin.username, admin.email];
  return candidates.some((val) => String(val || '').trim().toLowerCase() === target);
};

const buildAssignableAdminList = (authorAdminsList, adminsList) => {
  if (authorAdminsList.length > 0) {
    return authorAdminsList.filter((a) => a.id && a.name);
  }
  return adminsList
    .map((a) => {
      const fullName = a.first_name ? `${a.first_name} ${a.last_name || ''}`.trim() : '';
      return {
        id: String(a.id || a.admin_id || a.user_id || ''),
        name: a.name || fullName || a.username || a.email || String(a.id || ''),
        email: a.email || ''
      };
    })
    .filter((a) => a.id && a.name);
};

export const AssignModal = ({
  show,
  assignForm,
  setAssignForm,
  assignSearchQuery,
  setAssignSearchQuery,
  authorAdminsList,
  adminsList,
  loadingAuthorAdmins,
  loadingAdminsList,
  handleAssignSubmit,
  onClose
}) => {
  if (!show) return null;

  const assignableList = buildAssignableAdminList(authorAdminsList, adminsList);
  const queryLower = assignSearchQuery.toLowerCase();
  const filteredList = assignableList.filter(
    (admin) => !assignSearchQuery || admin.name.toLowerCase().includes(queryLower) || (admin.email && admin.email.toLowerCase().includes(queryLower))
  );

  const renderAssignListContent = () => {
    if (loadingAuthorAdmins || loadingAdminsList) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '36px 0', gap: '10px', color: 'var(--text-secondary)', fontSize: '13px' }}>
          <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '24px', color: 'var(--accent-primary)' }}></i>
          <span>Fetching Authors...</span>
        </div>
      );
    }
    if (filteredList.length === 0) {
      return (
        <div style={{ textAlign: 'center', padding: '36px 16px', fontSize: '13px', color: 'var(--text-secondary)', background: 'var(--bg-primary)', borderRadius: '10px', border: '1px dashed var(--border-color)' }}>
          <i className="fa-solid fa-users-slash" style={{ fontSize: '24px', marginBottom: '8px', opacity: 0.5, display: 'block' }}></i>
          No Authors found matching "{assignSearchQuery}".
        </div>
      );
    }
    return filteredList.map((admin) => {
      const isSelected = isAdminMatchSelected(assignForm.assignedAdminId, admin);
      const radioId = `assign-admin-radio-${admin.id}`;
      return (
        <label
          key={admin.id}
          htmlFor={radioId}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderRadius: '10px',
            cursor: 'pointer',
            background: isSelected ? 'rgba(124, 58, 237, 0.08)' : 'var(--bg-primary)',
            border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: isSelected ? 'var(--accent-primary)' : 'var(--border-color)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700 }}>
              {(admin.name || 'A').charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{admin.name}</div>
              {admin.email && <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{admin.email}</div>}
            </div>
          </div>
          <input
            id={radioId}
            type="radio"
            name="assignedAdmin"
            checked={isSelected}
            onChange={() => setAssignForm((prev) => ({ ...prev, assignedAdminId: String(admin.id) }))}
            style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
          />
        </label>
      );
    });
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(6px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '520px', padding: '28px 32px', borderRadius: '16px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
          <div>
            <h3 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <i className="fa-solid fa-user-gear" style={{ color: 'var(--accent-primary)', fontSize: '18px' }}></i>
              Assign Authors to {assignForm.itemType === 'video' ? 'Video' : 'Course'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px', marginBottom: 0 }}>
              Select authors to grant access rights for <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{assignForm.title}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '20px', cursor: 'pointer', padding: '4px', lineHeight: 1 }}
            type="button"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleAssignSubmit}>
          <div style={{ marginBottom: '14px', position: 'relative' }}>
            <input
              type="text"
              placeholder="🔍 Search author by name..."
              value={assignSearchQuery}
              onChange={(e) => setAssignSearchQuery(e.target.value)}
              className="form-input"
              style={{ width: '100%', padding: '8px 14px', fontSize: '13px', borderRadius: '8px', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto', padding: '4px', marginBottom: '24px' }}>
            {renderAssignListContent()}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
              {assignForm.assignedAdminId ? '1 author selected' : 'No author selected'}
            </span>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" onClick={onClose} className="btn btn-secondary" style={{ padding: '8px 18px', fontSize: '13px' }}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ padding: '8px 20px', fontSize: '13px', fontWeight: 600 }} disabled={!assignForm.assignedAdminId}>Save Assignment</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AlreadyAssignedModal = ({
  show,
  alreadyAssignedItemType,
  pendingAssignItem,
  alreadyAssignedAdminName,
  onCancel,
  onProceed
}) => {
  if (!show) return null;
  const itemTitle = pendingAssignItem?.item?.title || pendingAssignItem?.item?.course_title;

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(6px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2500, padding: '16px' }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '440px', padding: '28px 32px', borderRadius: '16px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)', textAlign: 'center' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', margin: '0 auto 16px auto' }}>
          <i className="fa-solid fa-user-shield"></i>
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
          {alreadyAssignedItemType === 'course' ? 'Course Currently Assigned' : 'Video Currently Assigned'}
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: 1.5 }}>
          This {alreadyAssignedItemType === 'course' ? 'course' : 'video'}{itemTitle ? ` ("${itemTitle}")` : ''} is currently assigned to <strong style={{ color: 'var(--accent-primary)' }}>{alreadyAssignedAdminName}</strong>.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button type="button" onClick={onCancel} className="btn btn-secondary" style={{ padding: '9px 20px', fontSize: '13px', borderRadius: '8px' }}>Cancel</button>
          <button type="button" onClick={onProceed} className="btn btn-primary" style={{ padding: '9px 20px', fontSize: '13px', fontWeight: 600, borderRadius: '8px' }}>Proceed to Re-Assign</button>
        </div>
      </div>
    </div>
  );
};

export const CategoryModal = ({ show, editingCategory, categoryForm, setCategoryForm, handleCategorySubmit, onClose }) => {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <div className="animate-fade-in" style={{ width: '100%', maxWidth: '480px', padding: '32px', background: '#ffffff', color: '#18181b', borderRadius: '16px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)' }}>
        <h3 style={{ fontSize: '20px', marginBottom: '24px', fontWeight: 700, color: '#111111' }}>{editingCategory ? 'Edit Category' : 'Add New Category'}</h3>
        <form onSubmit={handleCategorySubmit}>
          <div className="form-group">
            <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Category Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g., Technology, Entertainment, Science & Tech"
              style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value.replace(/^\s+/, '') })}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out category name')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Description</label>
            <textarea
              className="form-input"
              placeholder="Enter category description (optional)..."
              style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd', resize: 'none' }}
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value.replace(/^\s+/, '') })}
              rows="3"
            />
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SubCategoryModal = ({ show, editingSubCategory, categories, subCategoryForm, setSubCategoryForm, handleSubCategorySubmit, onClose }) => {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <div className="animate-fade-in" style={{ width: '100%', maxWidth: '480px', padding: '32px', background: '#ffffff', color: '#18181b', borderRadius: '16px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)' }}>
        <h3 style={{ fontSize: '20px', marginBottom: '24px', fontWeight: 700, color: '#111111' }}>
          {editingSubCategory ? 'Edit Sub Category' : 'Add Sub Category'}
        </h3>
        <form onSubmit={handleSubCategorySubmit}>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Category</label>
            <PremiumSelect
              options={categories.map((cat) => ({ id: String(cat.id || cat.category_id), name: cat.name || cat.category_name }))}
              value={String(subCategoryForm.cat_id)}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, cat_id: e.target.value })}
              placeholder="Select Category"
              searchable={true}
              icon="fa-solid fa-list-check"
              style={{ height: '44px', borderRadius: '8px' }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Sub Category Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g., Mobile Development, Machine Learning, Web Design"
              style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
              value={subCategoryForm.name}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, name: e.target.value.replace(/^\s+/, '') })}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out sub category name')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Description</label>
            <textarea
              className="form-input"
              placeholder="Enter sub category description (optional)..."
              style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd', resize: 'none' }}
              value={subCategoryForm.description}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, description: e.target.value.replace(/^\s+/, '') })}
              rows="3"
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

const getDropzoneBorderColor = (bulkFile, bulkFileError) => {
  if (bulkFile) return '#10b981';
  if (bulkFileError) return '#ef4444';
  return 'var(--border-color, #cbd5e1)';
};

export const BulkUserModal = ({
  show,
  bulkFile,
  setBulkFile,
  bulkFileError,
  setBulkFileError,
  bulkUploading,
  handleBulkUserSubmit,
  onClose
}) => {
  if (!show) return null;
  const borderColor = getDropzoneBorderColor(bulkFile, bulkFileError);

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2100 }}>
      <div className="animate-fade-in glass-card" style={{ width: '90%', maxWidth: '520px', padding: '32px', borderRadius: '16px', background: 'var(--bg-secondary, #ffffff)', color: 'var(--text-primary)', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
              <i className="fa-solid fa-file-excel" />
            </div>
            <div>
              <h3 style={{ fontSize: '20px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Bulk Upload Users</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>Upload Excel spreadsheet to import users</p>
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '20px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            &times;
          </button>
        </div>

        <form onSubmit={handleBulkUserSubmit}>
          <div style={{ marginBottom: '20px' }}>
            <label htmlFor="bulkUserFileInput" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-primary)' }}>
              Select Excel File (.xlsx, .xls, .csv) *
            </label>
            <input
              type="file"
              id="bulkUserFileInput"
              accept=".xlsx, .xls, .csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) {
                  setBulkFile(file);
                  setBulkFileError('');
                }
              }}
            />
            <button
              type="button"
              style={{
                width: '100%',
                border: `2px dashed ${borderColor}`,
                borderRadius: '12px',
                padding: '24px',
                textAlign: 'center',
                backgroundColor: bulkFile ? 'rgba(16, 185, 129, 0.04)' : 'var(--bg-tertiary, #f8fafc)',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
              onClick={() => document.getElementById('bulkUserFileInput')?.click()}
            >
              {bulkFile ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-file-circle-check" style={{ fontSize: '32px', color: '#10b981' }} />
                  <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>{bulkFile.name}</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>({(bulkFile.size / 1024).toFixed(1)} KB)</span>
                  <span style={{ fontSize: '12px', color: '#3b82f6', textDecoration: 'underline', marginTop: '4px' }}>Click to choose a different file</span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '32px', color: '#64748b' }} />
                  <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>Click to browse Excel file</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Supports .xlsx, .xls, .csv files</span>
                </div>
              )}
            </button>
            {bulkFileError && (
              <div style={{ color: '#ef4444', fontSize: '12px', marginTop: '8px', fontWeight: 600 }}>
                {bulkFileError}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ padding: '10px 20px', borderRadius: '8px', fontWeight: 600 }} disabled={bulkUploading}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ padding: '10px 24px', backgroundColor: '#10b981', border: 'none', color: '#ffffff', borderRadius: '8px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              disabled={bulkUploading}
            >
              {bulkUploading ? (
                <>
                  <span className="spinner" style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid #fff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s infinite linear' }} />
                  Uploading...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-upload" /> Upload Users
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const MissingColumnsModal = ({ show, missingColumnsList, onClose }) => {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2200 }}>
      <div className="animate-fade-in glass-card" style={{ width: '90%', maxWidth: '500px', padding: '32px', borderRadius: '16px', background: 'var(--bg-secondary, #ffffff)', color: 'var(--text-primary)', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', fontSize: '28px' }}>
          <i className="fa-solid fa-triangle-exclamation" />
        </div>
        <h3 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>Missing Excel Columns</h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.5' }}>
          The uploaded file is missing mandatory required column(s):
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', marginBottom: '20px', padding: '12px', background: 'rgba(239, 68, 68, 0.05)', borderRadius: '10px', border: '1px dashed rgba(239, 68, 68, 0.3)' }}>
          {missingColumnsList.map((col) => (
            <span key={col} style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700, backgroundColor: 'rgba(239, 68, 68, 0.15)', color: '#dc2626' }}>
              ❌ {col}
            </span>
          ))}
        </div>
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.4' }}>
          Required columns: <strong>First Name, Last Name, Email Address, Phone Number, Gender, Date Of Birth, Address, State, City, Zipcode, Password</strong>.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button type="button" onClick={onClose} className="btn btn-primary" style={{ padding: '10px 28px', backgroundColor: '#ef4444', border: 'none', color: '#ffffff', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer' }}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

export const ExcelValidationErrorModal = ({ show, excelDataErrorsList, onClose }) => {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2300 }}>
      <div className="animate-fade-in glass-card" style={{ width: '90%', maxWidth: '540px', padding: '32px', borderRadius: '16px', background: 'var(--bg-secondary, #ffffff)', color: 'var(--text-primary)', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', fontSize: '28px' }}>
          <i className="fa-solid fa-triangle-exclamation" />
        </div>
        <h3 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>Excel Validation Errors</h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.5' }}>
          Please correct the following data formatting issues in your Excel spreadsheet:
        </p>
        <div style={{ maxHeight: '220px', overflowY: 'auto', padding: '12px', background: 'rgba(239, 68, 68, 0.05)', borderRadius: '10px', border: '1px dashed rgba(239, 68, 68, 0.3)', marginBottom: '20px', textAlign: 'left' }}>
          {excelDataErrorsList.map((errItem) => (
            <div key={errItem} style={{ padding: '6px 10px', marginBottom: '6px', borderRadius: '6px', fontSize: '12px', fontWeight: 600, backgroundColor: 'rgba(239, 68, 68, 0.12)', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>❌</span> <span>{errItem}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button type="button" onClick={onClose} className="btn btn-primary" style={{ padding: '10px 28px', backgroundColor: '#ef4444', border: 'none', color: '#ffffff', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer' }}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

export const DuplicateConflictModal = ({ duplicateConflictModal, onClose }) => {
  if (!duplicateConflictModal.show) return null;
  const items = duplicateConflictModal.items || [];
  const iconClass = duplicateConflictModal.type === 'email' ? 'fa-solid fa-envelope' : 'fa-solid fa-phone';

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2400 }}>
      <div className="animate-fade-in glass-card" style={{ width: '90%', maxWidth: '500px', padding: '32px', borderRadius: '16px', background: 'var(--bg-secondary, #ffffff)', color: 'var(--text-primary)', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', fontSize: '28px' }}>
          <i className="fa-solid fa-triangle-exclamation" />
        </div>
        <h3 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
          {duplicateConflictModal.title}
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.5' }}>
          {duplicateConflictModal.message}
        </p>

        <div style={{ maxHeight: '200px', overflowY: 'auto', padding: '12px', background: 'rgba(245, 158, 11, 0.06)', borderRadius: '10px', border: '1px dashed rgba(245, 158, 11, 0.35)', marginBottom: '24px', textAlign: 'left' }}>
          {items.length > 0 ? (
            items.map((item) => (
              <div key={item} style={{ padding: '8px 12px', marginBottom: '6px', borderRadius: '6px', fontSize: '13px', fontWeight: 700, backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#b45309', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className={iconClass} style={{ fontSize: '14px' }} />
                <span>{item}</span>
              </div>
            ))
          ) : (
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center' }}>
              Conflicting records detected by system.
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button type="button" onClick={onClose} className="btn btn-primary" style={{ padding: '10px 28px', backgroundColor: '#f59e0b', border: 'none', color: '#ffffff', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer' }}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConfirmModal = ({ confirmModal, setConfirmModal }) => {
  if (!confirmModal.show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
      <div className="animate-fade-in glass-card" style={{ width: '90%', maxWidth: '420px', padding: '32px', textAlign: 'center', background: 'var(--bg-secondary, #ffffff)', color: 'var(--text-primary)' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', fontSize: '24px' }}>
          <i className="fa-solid fa-triangle-exclamation"></i>
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>{confirmModal.title}</h3>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>{confirmModal.message}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button type="button" onClick={() => setConfirmModal((prev) => ({ ...prev, show: false }))} className="btn btn-secondary" style={{ padding: '8px 20px', fontSize: '13px' }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const cb = confirmModal.onConfirm;
              setConfirmModal((prev) => ({ ...prev, show: false }));
              if (cb) cb();
            }}
            className="btn"
            style={{ padding: '8px 20px', fontSize: '13px', background: confirmModal.buttonColor || '#ef4444', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
          >
            {confirmModal.confirmText || 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
};

const getAlertVisuals = (type) => {
  if (type === 'success') {
    return {
      color: '#1890ff',
      buttonBg: '#1890ff',
      icon: (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1890ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )
    };
  }
  if (type === 'warning') {
    return {
      color: '#f59e0b',
      buttonBg: '#f59e0b',
      icon: (
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      )
    };
  }
  return {
    color: '#f5222d',
    buttonBg: '#de2424',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f5222d" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    )
  };
};

export const CustomAlertModal = ({ customAlert, setCustomAlert }) => {
  if (!customAlert.show) return null;
  const { color, buttonBg, icon } = getAlertVisuals(customAlert.type);

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000 }}>
      <div style={{ background: '#ffffff', borderRadius: '16px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)', width: '100%', maxWidth: '360px', padding: '40px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#333333' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', border: `3px solid ${color}`, display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '20px' }}>
          {icon}
        </div>
        <h3 style={{ fontSize: '24px', fontWeight: 700, color, margin: '0 0 12px 0' }}>{customAlert.title}</h3>
        <p style={{ fontSize: '14px', color: '#666666', lineHeight: '1.5', margin: '0 0 28px 0' }}>{customAlert.message}</p>
        <button
          type="button"
          onClick={() => {
            setCustomAlert((prev) => ({ ...prev, show: false }));
            if (customAlert.onConfirm) customAlert.onConfirm();
          }}
          style={{ background: buttonBg, color: '#ffffff', border: 'none', borderRadius: '8px', padding: '12px 24px', fontSize: '15px', fontWeight: 600, width: '100%', cursor: 'pointer', transition: 'opacity 0.2s', outline: 'none' }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.9; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = 1; }}
        >
          {customAlert.buttonText}
        </button>
      </div>
    </div>
  );
};

export const GlobalLoadingModal = ({ uploadProgress, theme }) => {
  if (!uploadProgress) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'transparent', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999999, pointerEvents: 'all' }}>
      <ThreeDLoader showText={false} theme={theme} />
    </div>
  );
};
