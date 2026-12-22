import React from 'react';
import PremiumSelect from '../../components/PremiumSelect';
import PremiumDatePicker from '../../components/PremiumDatePicker';
import InternationalPhoneInput from '../../components/InternationalPhoneInput';
import { getPostalCodePlaceholder } from '../../utils/postalCodeValidator';
import { getAssetUrl } from '../../utils/assetUrl';
import { resolveVideoUrl } from './superAdminHelpers';

const resolveCitySelectPlaceholder = (loadingCities, stateId, stateName) => {
  if (loadingCities) return 'Loading cities...';
  return (!stateId && !stateName) ? 'Select State First' : 'Select City';
};

const resolveClientAdminSelectPlaceholder = (loadingClientAdmins, count) => {
  if (loadingClientAdmins) return 'Loading Admins...';
  return count === 0 ? 'No admins found for selected client' : 'Select Admin';
};

const AdminModalFooterActions = ({ onClose, adminFormLoading }) => (
  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
    <button type="button" onClick={onClose} className="btn btn-secondary" style={{ background: '#e0e0e0', color: '#333333', border: 'none' }}>Cancel</button>
    <button type="submit" className="btn btn-primary" style={{ border: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={adminFormLoading}>
      {adminFormLoading ? (
        <>
          <style>{'@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }'}</style>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
            <path d="M21 12a9 9 0 11-6.219-8.56" />
          </svg>
          <span>Saving...</span>
        </>
      ) : 'Save Admin'}
    </button>
  </div>
);

const resolveReviewVideoSource = (reviewVideo) => {
  const url = resolveVideoUrl(reviewVideo);
  if (!url) return 'https://www.w3schools.com/html/mov_bbb.mp4';
  if (url.startsWith('/uploads')) {
    const ext = url.split('.').pop().toLowerCase();
    return ['mp4', 'webm', 'ogg'].includes(ext)
      ? getAssetUrl(url)
      : 'https://www.w3schools.com/html/mov_bbb.mp4';
  }
  return url;
};

export const VideoReviewModal = ({ reviewVideo, onClose }) => {
  if (!reviewVideo) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100 }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '800px', padding: '24px', background: '#111116', border: '1px solid var(--accent-secondary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Video Review: {reviewVideo.title}</h3>
          <button
            type="button"
            aria-label="Close video preview"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: '24px', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <div style={{ background: '#000', borderRadius: '12px', overflow: 'hidden', aspectRatio: '16/9', marginBottom: '16px' }}>
          <video
            src={resolveReviewVideoSource(reviewVideo)}
            controls
            autoPlay
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
            style={{ width: '100%', height: '100%', display: 'block' }}
          >
            <track kind="captions" label="Captions" />
          </video>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-secondary)' }}>
          <span>Category: {reviewVideo.category}</span>
          <span>Views: {reviewVideo.views || 0}</span>
        </div>
        <p style={{ marginTop: '12px', fontSize: '14px', lineHeight: '1.6', color: '#eee' }}>{reviewVideo.description}</p>
      </div>
    </div>
  );
};

export const AdminCrudModal = ({
  show,
  isMobile,
  editingAdmin,
  adminForm,
  setAdminForm,
  adminClientsList,
  loadingAdminClients,
  adminCountry,
  setAdminCountry,
  adminFormLoading,
  genders,
  statesList,
  citiesList,
  loadingStates,
  loadingCities,
  handleStateChange,
  handleAdminSubmit,
  onClose
}) => {
  if (!show) return null;
  const cityPlaceholder = resolveCitySelectPlaceholder(loadingCities, adminForm.state_id, adminForm.state);

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <div
        className="animate-fade-in"
        style={{
          width: isMobile ? '90%' : '100%',
          maxWidth: '640px',
          padding: isMobile ? '24px 16px' : '32px',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
          color: '#333333',
          maxHeight: isMobile ? '85vh' : 'auto',
          overflowY: isMobile ? 'auto' : 'visible'
        }}
      >
        <h3 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px', color: '#111111' }}>{editingAdmin ? 'Edit Admin' : 'Add Admin'}</h3>
        <form onSubmit={handleAdminSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="admin-modal-first-name" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>First Name</label>
              <input
                id="admin-modal-first-name"
                type="text"
                className="form-input"
                placeholder="Enter first name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={adminForm.firstName}
                onChange={(e) => setAdminForm({ ...adminForm, firstName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out first name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="admin-modal-last-name" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Last Name</label>
              <input
                id="admin-modal-last-name"
                type="text"
                className="form-input"
                placeholder="Enter last name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={adminForm.lastName}
                onChange={(e) => setAdminForm({ ...adminForm, lastName: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out last name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="admin-modal-email" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Email Address</label>
              <input
                id="admin-modal-email"
                type="email"
                className="form-input"
                placeholder="Enter email address"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value.trim() })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
                disabled={Boolean(editingAdmin)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Client</span>
              <PremiumSelect
                options={adminClientsList}
                value={adminForm.client_id}
                onChange={(e) => setAdminForm({ ...adminForm, client_id: e.target.value })}
                placeholder={loadingAdminClients ? 'Loading clients...' : 'Select Client'}
                searchable={true}
                icon="fa-solid fa-building-user"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Phone Number</span>
              <InternationalPhoneInput
                selectedCountry={adminCountry}
                onCountryChange={setAdminCountry}
                value={adminForm.mobile}
                onChange={(e) => setAdminForm({ ...adminForm, mobile: e.target.value })}
                placeholder="Enter phone number"
                disabled={adminFormLoading}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Gender</span>
              <PremiumSelect
                options={genders}
                value={adminForm.gender}
                onChange={(e) => setAdminForm({ ...adminForm, gender: e.target.value })}
                placeholder="Select Gender"
                icon="fa-solid fa-venus-mars"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Date of Birth</span>
              <PremiumDatePicker
                value={adminForm.dob}
                onChange={(e) => setAdminForm({ ...adminForm, dob: e.target.value })}
                placeholder="YYYY-MM-DD"
              />
            </div>
            <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
              <label htmlFor="admin-modal-address" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address</label>
              <input
                id="admin-modal-address"
                type="text"
                className="form-input"
                placeholder="Enter address"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={adminForm.address}
                onChange={(e) => setAdminForm({ ...adminForm, address: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>State *</span>
              <PremiumSelect
                options={statesList}
                value={adminForm.state_id || adminForm.state}
                onChange={(e) => { void handleStateChange(e.target.value); }}
                placeholder={loadingStates ? 'Loading states...' : 'Select State'}
                icon="fa-solid fa-map-location-dot"
                disabled={loadingStates}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>City *</span>
              <PremiumSelect
                options={citiesList}
                value={adminForm.city_id || adminForm.city}
                onChange={(e) => {
                  const selectedCityObj = citiesList.find((c) => String(c.id) === String(e.target.value));
                  setAdminForm({
                    ...adminForm,
                    city_id: e.target.value,
                    city: selectedCityObj ? selectedCityObj.name : e.target.value
                  });
                }}
                placeholder={cityPlaceholder}
                icon="fa-solid fa-city"
                disabled={loadingCities || (!adminForm.state_id && !adminForm.state)}
              />
            </div>
            <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
              <label htmlFor="admin-modal-zipcode" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Zipcode</label>
              <input
                id="admin-modal-zipcode"
                type="text"
                className="form-input"
                placeholder={getPostalCodePlaceholder(adminCountry.code)}
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={adminForm.zipcode}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '').slice(0, 12);
                  setAdminForm({ ...adminForm, zipcode: value });
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out zipcode')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
          </div>
          <AdminModalFooterActions onClose={onClose} adminFormLoading={adminFormLoading} />
        </form>
      </div>
    </div>
  );
};

const AuthorAdminOrgFields = ({
  editingAuthorAdmin,
  authorAdminForm,
  setAuthorAdminForm,
  dropdownClients,
  clientAdminsList,
  loadingClientAdmins,
  fetchClientAdmins,
  setClientAdminsList,
  adminSelectPlaceholder
}) => (
  <>
    <div className="form-group" style={{ marginBottom: 0 }}>
      <span className="form-label" style={{ color: '#444444', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
        <i className="fa-solid fa-building" style={{ color: '#f59e0b', fontSize: '13px' }} />
        <span>Client *</span>
      </span>
      <PremiumSelect
        options={(dropdownClients || []).filter((c) => String(c.id) !== '0').map((c) => ({ id: c.id, name: c.name }))}
        value={authorAdminForm.client_id}
        placeholder="Select Client"
        icon="fa-solid fa-building"
        disabled={Boolean(editingAuthorAdmin)}
        onChange={(e) => {
          const newClientId = e.target.value;
          setAuthorAdminForm((prev) => ({ ...prev, client_id: newClientId, admin_id: '' }));
          if (newClientId) void fetchClientAdmins(newClientId);
          else setClientAdminsList([]);
        }}
      />
    </div>
    <div className="form-group" style={{ marginBottom: 0 }}>
      <span className="form-label" style={{ color: '#444444', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
        <i className="fa-solid fa-user-shield" style={{ color: '#6366f1', fontSize: '13px' }} />
        <span>Admin *</span>
      </span>
      <PremiumSelect
        options={clientAdminsList.map((a) => ({ id: a.id, name: a.name }))}
        value={authorAdminForm.admin_id}
        placeholder={adminSelectPlaceholder}
        disabled={Boolean(editingAuthorAdmin) || loadingClientAdmins || clientAdminsList.length === 0}
        icon="fa-solid fa-user-shield"
        onChange={(e) => setAuthorAdminForm((prev) => ({ ...prev, admin_id: e.target.value }))}
      />
    </div>
  </>
);

const AuthorAdminLocationFields = ({
  isMobile,
  authorAdminForm,
  setAuthorAdminForm,
  statesList,
  citiesList,
  loadingStates,
  loadingCities,
  fetchCities,
  cityPlaceholder,
  authorAdminCountry
}) => (
  <>
    <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
      <label htmlFor="author-modal-address" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address *</label>
      <input
        id="author-modal-address"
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
      <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>State *</span>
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
      <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>City *</span>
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
        placeholder={cityPlaceholder}
        icon="fa-solid fa-city"
        disabled={loadingCities || (!authorAdminForm.state_id && !authorAdminForm.state)}
      />
    </div>
    <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
      <label htmlFor="author-modal-zipcode" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Zipcode *</label>
      <input
        id="author-modal-zipcode"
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
  </>
);

export const AuthorAdminCrudModal = ({
  show,
  isMobile,
  editingAuthorAdmin,
  authorAdminForm,
  setAuthorAdminForm,
  dropdownClients,
  clientAdminsList,
  loadingClientAdmins,
  fetchClientAdmins,
  setClientAdminsList,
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
  const adminSelectPlaceholder = resolveClientAdminSelectPlaceholder(loadingClientAdmins, clientAdminsList.length);
  const cityPlaceholder = resolveCitySelectPlaceholder(loadingCities, authorAdminForm.state_id, authorAdminForm.state);
  const emailReadOnly = Boolean(editingAuthorAdmin);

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
          {editingAuthorAdmin ? 'Edit Author Admin' : 'Add Author Admin'}
        </h3>
        <form onSubmit={handleAuthorAdminSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="author-modal-first-name" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>First Name *</label>
              <input
                id="author-modal-first-name"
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
              <label htmlFor="author-modal-last-name" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Last Name *</label>
              <input
                id="author-modal-last-name"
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
              <label htmlFor="author-modal-email" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Email Address *</label>
              <input
                id="author-modal-email"
                type="email"
                className="form-input"
                placeholder="Enter email address"
                style={{ background: emailReadOnly ? '#e9ecef' : '#f5f5f5', color: emailReadOnly ? '#6c757d' : '#333333', border: '1px solid #dddddd', cursor: emailReadOnly ? 'not-allowed' : 'text' }}
                value={authorAdminForm.email}
                onChange={(e) => { if (!emailReadOnly) setAuthorAdminForm({ ...authorAdminForm, email: e.target.value.trim() }); }}
                readOnly={emailReadOnly}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out email address')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <AuthorAdminOrgFields
              editingAuthorAdmin={editingAuthorAdmin}
              authorAdminForm={authorAdminForm}
              setAuthorAdminForm={setAuthorAdminForm}
              dropdownClients={dropdownClients}
              clientAdminsList={clientAdminsList}
              loadingClientAdmins={loadingClientAdmins}
              fetchClientAdmins={fetchClientAdmins}
              setClientAdminsList={setClientAdminsList}
              adminSelectPlaceholder={adminSelectPlaceholder}
            />
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Phone Number *</span>
              <InternationalPhoneInput
                selectedCountry={authorAdminCountry}
                onCountryChange={setAuthorAdminCountry}
                value={authorAdminForm.mobile}
                onChange={(e) => { if (!emailReadOnly) setAuthorAdminForm({ ...authorAdminForm, mobile: e.target.value }); }}
                placeholder="Enter phone number"
                disabled={emailReadOnly || authorAdminFormLoading}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Gender *</span>
              <PremiumSelect options={genders} value={authorAdminForm.gender} onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, gender: e.target.value })} placeholder="Select Gender" icon="fa-solid fa-venus-mars" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Date of Birth *</span>
              <PremiumDatePicker value={authorAdminForm.dob} onChange={(e) => setAuthorAdminForm({ ...authorAdminForm, dob: e.target.value })} placeholder="YYYY-MM-DD" />
            </div>
            <AuthorAdminLocationFields
              isMobile={isMobile}
              authorAdminForm={authorAdminForm}
              setAuthorAdminForm={setAuthorAdminForm}
              statesList={statesList}
              citiesList={citiesList}
              loadingStates={loadingStates}
              loadingCities={loadingCities}
              fetchCities={fetchCities}
              cityPlaceholder={cityPlaceholder}
              authorAdminCountry={authorAdminCountry}
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ background: '#e0e0e0', color: '#333333', border: 'none' }}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ border: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={authorAdminFormLoading}>
              {authorAdminFormLoading ? 'Saving...' : 'Save Author Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const ClientCrudModal = ({
  show,
  isMobile,
  editingClient,
  clientForm,
  setClientForm,
  clientCountry,
  setClientCountry,
  clientFormLoading,
  statesList,
  citiesList,
  loadingStates,
  loadingCities,
  fetchCities,
  handleClientSubmit,
  onClose
}) => {
  if (!show) return null;
  const cityPlaceholder = resolveCitySelectPlaceholder(loadingCities, clientForm.state_id, clientForm.state);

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
        <h3 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px', color: '#111111' }}>{editingClient ? 'Edit Client' : 'Add Client'}</h3>
        <form onSubmit={handleClientSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="client-modal-name" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Client Name *</label>
              <input
                id="client-modal-name"
                type="text"
                className="form-input"
                placeholder="Enter client name"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={clientForm.name}
                onChange={(e) => setClientForm({ ...clientForm, name: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out client name')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Phone Number *</span>
              <InternationalPhoneInput
                selectedCountry={clientCountry}
                onCountryChange={setClientCountry}
                value={clientForm.mobile}
                onChange={(e) => setClientForm({ ...clientForm, mobile: e.target.value })}
                placeholder="Enter phone number"
                disabled={clientFormLoading}
                required
              />
            </div>
            <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
              <label htmlFor="client-modal-addr1" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address Line 1 *</label>
              <input
                id="client-modal-addr1"
                type="text"
                className="form-input"
                placeholder="Enter address line 1"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={clientForm.address_line1}
                onChange={(e) => setClientForm({ ...clientForm, address_line1: e.target.value.replace(/^\s+/, '') })}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out address line 1')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
            <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
              <label htmlFor="client-modal-addr2" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Address Line 2</label>
              <input
                id="client-modal-addr2"
                type="text"
                className="form-input"
                placeholder="Suite, apartment, unit, building (optional)"
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={clientForm.address_line2}
                onChange={(e) => setClientForm({ ...clientForm, address_line2: e.target.value.replace(/^\s+/, '') })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>State *</span>
              <PremiumSelect
                options={statesList}
                value={clientForm.state_id || clientForm.state}
                onChange={(e) => {
                  const selectedStateId = e.target.value;
                  const selectedStateObj = statesList.find((s) => String(s.id) === String(selectedStateId));
                  setClientForm((prev) => ({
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
              <span className="form-label" style={{ color: '#444444', fontWeight: 600 }}>City *</span>
              <PremiumSelect
                options={citiesList}
                value={clientForm.city_id || clientForm.city}
                onChange={(e) => {
                  const selectedCityObj = citiesList.find((c) => String(c.id) === String(e.target.value));
                  setClientForm((prev) => ({
                    ...prev,
                    city_id: e.target.value,
                    city: selectedCityObj ? selectedCityObj.name : e.target.value
                  }));
                }}
                placeholder={cityPlaceholder}
                icon="fa-solid fa-city"
                disabled={loadingCities || (!clientForm.state_id && !clientForm.state)}
              />
            </div>
            <div className="form-group" style={{ gridColumn: isMobile ? 'span 1' : 'span 2', marginBottom: 0 }}>
              <label htmlFor="client-modal-zipcode" className="form-label" style={{ color: '#444444', fontWeight: 600 }}>Zipcode *</label>
              <input
                id="client-modal-zipcode"
                type="text"
                className="form-input"
                placeholder={getPostalCodePlaceholder(clientCountry.code)}
                style={{ background: '#f5f5f5', color: '#333333', border: '1px solid #dddddd' }}
                value={clientForm.zipcode}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '').slice(0, 12);
                  setClientForm({ ...clientForm, zipcode: value });
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out zipcode')}
                onInput={(e) => e.target.setCustomValidity('')}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ background: '#e0e0e0', color: '#333333', border: 'none' }}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ border: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={clientFormLoading}>
              {clientFormLoading ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const CategoryCrudModal = ({ show, editingCategory, categoryForm, setCategoryForm, handleCategorySubmit, onClose }) => {
  if (!show) return null;
  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in">
        <h3 className="admin-modal-title">{editingCategory ? 'Edit Category' : 'Add New Category'}</h3>
        <form onSubmit={handleCategorySubmit}>
          <div className="form-group">
            <label htmlFor="superadmin-category-name" className="form-label">Category Name</label>
            <input
              id="superadmin-category-name"
              type="text"
              className="form-input"
              placeholder="e.g., Technology, Entertainment, Science & Tech"
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value.replace(/^\s+/, '') })}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out category name')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="superadmin-category-desc" className="form-label">Description</label>
            <textarea
              id="superadmin-category-desc"
              className="form-input form-textarea-fixed"
              placeholder="Enter category description (optional)..."
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value.replace(/^\s+/, '') })}
              rows="3"
            />
          </div>
          <div className="admin-form-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SubCategoryCrudModal = ({ show, editingSubCategory, subCategoryForm, setSubCategoryForm, categories, handleSubCategorySubmit, onClose }) => {
  if (!show) return null;
  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in">
        <h3 className="admin-modal-title">{editingSubCategory ? 'Edit Sub Category' : 'Add Sub Category'}</h3>
        <form onSubmit={handleSubCategorySubmit}>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <span className="form-label">Category</span>
            <PremiumSelect
              options={categories.map((cat) => ({ id: String(cat.id || cat.category_id), name: cat.name || cat.category_name }))}
              value={String(subCategoryForm.cat_id)}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, cat_id: e.target.value })}
              placeholder="Select Category"
              searchable={true}
              icon="fa-solid fa-list-check"
              style={{ height: '48px', borderRadius: '12px' }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label htmlFor="superadmin-subcat-name" className="form-label">Sub Category Name</label>
            <input
              id="superadmin-subcat-name"
              type="text"
              className="form-input"
              placeholder="e.g., Mobile Development, Machine Learning, Web Design"
              value={subCategoryForm.name}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, name: e.target.value.replace(/^\s+/, '') })}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out sub category name')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
            />
          </div>
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label htmlFor="superadmin-subcat-desc" className="form-label">Description</label>
            <textarea
              id="superadmin-subcat-desc"
              className="form-input form-textarea-fixed"
              placeholder="Enter sub category description (optional)..."
              value={subCategoryForm.description}
              onChange={(e) => setSubCategoryForm({ ...subCategoryForm, description: e.target.value.replace(/^\s+/, '') })}
              rows="3"
            />
          </div>
          <div className="admin-form-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AssignVideoModal = ({ show, admins, assignForm, setAssignForm, handleAssignSubmit, onClose }) => {
  if (!show) return null;
  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in">
        <h3 className="admin-modal-title">Assign Admins to Video</h3>
        <form onSubmit={handleAssignSubmit}>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            Select which administrators can manage and view metrics for this course video lesson.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '200px', overflowY: 'auto', padding: '8px', border: '1px solid var(--border-color)', borderRadius: '8px', marginBottom: '20px' }}>
            {admins.map((admin) => (
              <label key={admin.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={assignForm.assignedAdmins.includes(admin.id)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAssignForm((prev) => {
                      const list = checked ? [...prev.assignedAdmins, admin.id] : prev.assignedAdmins.filter((id) => id !== admin.id);
                      return { ...prev, assignedAdmins: list };
                    });
                  }}
                />
                <span>{admin.name} ({admin.email})</span>
              </label>
            ))}
          </div>
          <div className="admin-form-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const PlanCrudModal = ({
  show,
  editingPlan,
  planForm,
  setPlanForm,
  api,
  onSaved,
  showSuccess,
  showError,
  onClose
}) => {
  if (!show) return null;
  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in">
        <h3 className="admin-modal-title">{editingPlan ? 'Edit Subscription Plan' : 'Add New Plan'}</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (editingPlan) {
                await api.plans.update(editingPlan.id, planForm.name, planForm.price, planForm.durationDays, planForm.features);
                showSuccess('Plan updated successfully!');
              } else {
                await api.plans.create(planForm.name, planForm.price, planForm.durationDays, planForm.features);
                showSuccess('Plan created successfully!');
              }
              onSaved();
            } catch (err) {
              showError(err.message || 'Failed to save plan');
            }
          }}
        >
          <div className="form-group">
            <label htmlFor="superadmin-plan-name" className="form-label">Plan Name</label>
            <input id="superadmin-plan-name" type="text" className="form-input" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="superadmin-plan-price" className="form-label">Price (INR)</label>
            <input id="superadmin-plan-price" type="number" className="form-input" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="superadmin-plan-duration" className="form-label">Duration (Days)</label>
            <input id="superadmin-plan-duration" type="number" className="form-input" value={planForm.durationDays} onChange={(e) => setPlanForm({ ...planForm, durationDays: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="superadmin-plan-features" className="form-label">Features (Comma separated)</label>
            <input id="superadmin-plan-features" type="text" className="form-input" value={planForm.features} onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })} placeholder="e.g. Ad-free, 4K Streaming" />
          </div>
          <div className="admin-form-actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Submit</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SuperAdminAlertModal = ({ customAlert, onClose }) => {
  if (!customAlert.show) return null;
  const isSuccess = customAlert.type === 'success';
  const accentColor = isSuccess ? '#1890ff' : '#f5222d';

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, animation: 'fadeIn 0.25s ease' }}>
      <div style={{ background: '#ffffff', borderRadius: '16px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)', width: '100%', maxWidth: '360px', padding: '40px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#333333', animation: 'scaleIn 0.25s ease' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', border: `3px solid ${accentColor}`, display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '20px' }}>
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
        <h3 style={{ fontSize: '24px', fontWeight: 700, color: accentColor, margin: '0 0 12px 0' }}>{customAlert.title}</h3>
        <p style={{ fontSize: '14px', color: '#666666', lineHeight: '1.5', margin: '0 0 28px 0' }}>{customAlert.message}</p>
        <button
          type="button"
          onClick={onClose}
          style={{ background: isSuccess ? '#3a78f2' : '#de2424', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '12px 24px', fontSize: '15px', fontWeight: 600, width: '100%', cursor: 'pointer', transition: 'opacity 0.2s', outline: 'none' }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = 0.9; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = 1; }}
        >
          {customAlert.buttonText}
        </button>
      </div>
    </div>
  );
};

export const SuperAdminConfirmModal = ({ confirmModal, onCancel, onConfirm }) => {
  if (!confirmModal.show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(5px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, animation: 'fadeIn 0.25s ease' }}>
      <div style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '16px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)', width: '100%', maxWidth: '400px', padding: '36px 28px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', color: 'var(--text-primary, #333333)', animation: 'scaleIn 0.25s ease', border: '1px solid var(--border-color, rgba(0,0,0,0.1))' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', border: '3px solid #ef4444', display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '20px' }}>
          <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '26px', color: '#ef4444' }} />
        </div>
        <h3 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary, #111827)', margin: '0 0 10px 0' }}>{confirmModal.title || 'Confirm Action'}</h3>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary, #6b7280)', lineHeight: '1.5', margin: '0 0 28px 0' }}>{confirmModal.message}</p>
        <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
          <button type="button" onClick={onCancel} className="btn btn-secondary" style={{ flex: 1, padding: '12px', fontSize: '14px', fontWeight: 600, borderRadius: '10px' }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{ flex: 1, background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)', transition: 'all 0.2s ease' }}
          >
            {confirmModal.confirmText || 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
};
