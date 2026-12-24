import React, { useState, useEffect, useCallback } from 'react';
import PaginatedTable, { UserAvatar, TableStatusBadge, TableRoleBadge, TableActionButton } from '../../components/PaginatedTable';
import PremiumSelect from '../../components/PremiumSelect';
import PremiumDatePicker from '../../components/PremiumDatePicker';
import { api as defaultApi } from '../../services/api';
import logger from '../../utils/logger';
import { formatDate } from '../../utils/dateFormatter';
import { formatMetricValue } from '../../utils/metricFormatter';
import { DEFAULT_COUNTRY, unwrapJsonRecord } from './superAdminHelpers';

const isEntityStatusActive = (status) =>
  status === true || String(status).toLowerCase() === 'true' || String(status).toLowerCase() === 'active';

export const AdminsAllSection = ({
  admins,
  loading,
  setEditingAdmin,
  setAdminForm,
  setAdminCountry,
  setShowAdminModal,
  handleEditClick,
  handleToggleAdminStatus,
  handleDeleteAdmin
}) => (
  <div className="animate-fade-in glass-card">
    <div className="admin-section-header">
      <h2 className="admin-section-title">All Administrators</h2>
      <button
        type="button"
        onClick={() => {
          setEditingAdmin(null);
          setAdminForm({ firstName: '', lastName: '', email: '', client_id: '', mobile: '', gender: '', dob: '', city: '', state: '', zipcode: '', address: '' });
          setAdminCountry(DEFAULT_COUNTRY);
          setShowAdminModal(true);
        }}
        className="btn btn-primary"
      >
        Add Admin
      </button>
    </div>

    <div className="table-container">
      <PaginatedTable
        headers={['Name', 'Email', 'Mobile', 'Status', 'Role', 'Actions']}
        data={admins}
        loading={loading}
        emptyMessage="No administrators registered yet"
        renderRow={(admin, index) => {
          const isAdminActive = isEntityStatusActive(admin.status);
          const fullName = admin.first_name ? `${admin.first_name} ${admin.last_name || ''}` : admin.name || 'Admin';
          const fallbackRole = admin.isSuperAdmin ? 'Super Admin' : 'Admin';
          const roleName = admin.role || fallbackRole;
          const toggleClass = isAdminActive ? 'status-toggle-btn status-toggle-deactivate' : 'status-toggle-btn status-toggle-activate';
          return (
            <tr key={admin.id || index}>
              <td><UserAvatar name={fullName} index={index} /></td>
              <td style={{ color: '#475569' }}>{admin.email}</td>
              <td style={{ color: '#475569' }}>{admin.phonenumber || admin.mobile}</td>
              <td><TableStatusBadge status={isAdminActive} /></td>
              <td><TableRoleBadge role={roleName} /></td>
              <td>
                <div className="flex-align-center gap-sm">
                  <TableActionButton icon="fa-solid fa-pen" title="Edit Admin" onClick={() => { void handleEditClick(admin); }} />
                  <button
                    type="button"
                    onClick={() => { void handleToggleAdminStatus(admin); }}
                    className={toggleClass}
                    title={isAdminActive ? 'Deactivate Admin' : 'Activate Admin'}
                  >
                    {isAdminActive ? 'InActive' : 'Active'}
                  </button>
                  <TableActionButton icon="fa-solid fa-trash-can" type="delete" title="Delete Admin" onClick={() => handleDeleteAdmin(admin)} />
                </div>
              </td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

export const ClientManagementSection = ({
  clients,
  loading,
  setEditingClient,
  setClientForm,
  setClientCountry,
  setShowClientModal,
  handleEditClient,
  handleDeleteClient
}) => (
  <div className="animate-fade-in glass-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>Client Management</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>Manage client profiles, contact numbers, and registered locations.</p>
      </div>
      <button
        type="button"
        onClick={() => {
          setEditingClient(null);
          setClientForm({ name: '', mobile: '', address_line1: '', address_line2: '', state_id: '', state: '', city_id: '', city: '', zipcode: '' });
          setClientCountry(DEFAULT_COUNTRY);
          setShowClientModal(true);
        }}
        className="btn btn-primary"
        style={{ padding: '8px 18px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <i className="fa-solid fa-plus" /> Add Client
      </button>
    </div>

    <div className="table-container">
      <PaginatedTable
        headers={['Client Name', 'Phone Number', 'Address Line 1', 'Address Line 2', 'State', 'City', 'Zipcode', 'Actions']}
        data={clients}
        loading={loading}
        emptyMessage="No clients found"
        renderRow={(client, index) => (
          <tr key={client.id || index}>
            <td style={{ fontWeight: 600 }}>{client.name || client.client_name}</td>
            <td>{client.phonenumber || client.mobile || client.phone_number || '-'}</td>
            <td>{client.address_line1 || client.address1 || '-'}</td>
            <td style={{ color: 'var(--text-secondary)' }}>{client.address_line2 || client.address2 || '-'}</td>
            <td>
              <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                {client.state || 'N/A'}
              </span>
            </td>
            <td>
              <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                {client.city || 'N/A'}
              </span>
            </td>
            <td>{client.zipcode || '-'}</td>
            <td>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => { void handleEditClient(client); }} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
                  Edit
                </button>
                <button type="button" onClick={() => handleDeleteClient(client.id)} className="btn" style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                  Delete
                </button>
              </div>
            </td>
          </tr>
        )}
      />
    </div>
  </div>
);

export const AuthorAdminSection = ({
  authorAdmins,
  loading,
  handleAddAuthorAdminClick,
  handleEditAuthorAdminClick,
  handleToggleAuthorAdminStatus,
  handleDeleteAuthorAdmin
}) => (
  <div className="animate-fade-in glass-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>Author Admin</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>Manage author admin accounts, profiles, and publishing access.</p>
      </div>
      <button
        type="button"
        onClick={() => { void handleAddAuthorAdminClick(); }}
        className="btn btn-primary"
        style={{ padding: '8px 18px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <i className="fa-solid fa-plus" /> Add Author Admin
      </button>
    </div>

    <div className="table-container">
      <PaginatedTable
        headers={['Name', 'Email', 'Mobile', 'Status', 'Actions']}
        data={authorAdmins}
        loading={loading}
        emptyMessage="No author admins registered yet"
        renderRow={(item, index) => {
          const admin = unwrapJsonRecord(item);
          const isAdminActive = isEntityStatusActive(admin.status);
          const fullName = admin.first_name ? `${admin.first_name} ${admin.last_name || ''}`.trim() : admin.name || 'Author Admin';
          return (
            <tr key={admin.id || index}>
              <td><UserAvatar name={fullName} index={index} /></td>
              <td style={{ color: 'var(--text-primary)' }}>{admin.email || '-'}</td>
              <td style={{ color: 'var(--text-primary)' }}>{admin.phonenumber || admin.mobile || '-'}</td>
              <td><TableStatusBadge status={isAdminActive} /></td>
              <td>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <TableActionButton icon="fa-solid fa-pen" title="Edit Author Admin" onClick={() => { void handleEditAuthorAdminClick(admin); }} />
                  <button
                    type="button"
                    onClick={() => { void handleToggleAuthorAdminStatus(admin); }}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: isAdminActive ? '#fee2e2' : '#dcfce7',
                      color: isAdminActive ? '#dc2626' : '#16a34a',
                      transition: 'all 0.2s ease',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    title={isAdminActive ? 'Deactivate Author Admin' : 'Activate Author Admin'}
                  >
                    {isAdminActive ? 'InActive' : 'Active'}
                  </button>
                  <TableActionButton icon="fa-solid fa-trash-can" type="delete" title="Delete Author Admin" onClick={() => handleDeleteAuthorAdmin(admin)} />
                </div>
              </td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

export const AdminsCreateSection = ({
  adminForm,
  setAdminForm,
  adminClientsList,
  loadingAdminClients,
  handleAdminSubmit
}) => (
  <div className="glass-card animate-fade-in" style={{ maxWidth: '540px', margin: '0 auto' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Create New Admin</h2>
    <form onSubmit={handleAdminSubmit}>
      <div className="form-group">
        <label htmlFor="create-admin-name" className="form-label">Full Name</label>
        <input
          id="create-admin-name"
          type="text"
          className="form-input"
          value={adminForm.name}
          onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
          placeholder="e.g. John Doe"
          required
        />
      </div>
      <div className="form-group">
        <label htmlFor="create-admin-email" className="form-label">Email Address</label>
        <input
          id="create-admin-email"
          type="email"
          className="form-input"
          value={adminForm.email}
          onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
          placeholder="e.g. admin@stream.com"
          required
        />
      </div>
      <div className="form-group">
        <span className="form-label">Client</span>
        <PremiumSelect
          options={adminClientsList}
          value={adminForm.client_id}
          onChange={(e) => setAdminForm({ ...adminForm, client_id: e.target.value })}
          placeholder={loadingAdminClients ? 'Loading clients...' : 'Select Client'}
          searchable={true}
          icon="fa-solid fa-building-user"
        />
      </div>
      <div className="form-group">
        <label htmlFor="create-admin-mobile" className="form-label">Mobile Number</label>
        <input
          id="create-admin-mobile"
          type="tel"
          className="form-input"
          value={adminForm.mobile}
          onChange={(e) => setAdminForm({ ...adminForm, mobile: e.target.value })}
          placeholder="e.g. 9876543210"
          required
        />
      </div>
      <div className="form-group">
        <label htmlFor="create-admin-password" className="form-label">Password</label>
        <input
          id="create-admin-password"
          type="password"
          className="form-input"
          value={adminForm.password}
          onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
          placeholder="At least 6 characters"
          required
        />
      </div>
      <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '24px' }}>
        Create Administrator
      </button>
    </form>
  </div>
);

export const AdminPerformanceSection = ({ admins, videos }) => (
  <div className="animate-fade-in glass-card">
    <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Admin Performance Metrics</h2>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
      {admins.map((admin) => {
        const fallbackUploads = Array.isArray(videos) ? videos.filter((v) => v.uploadedBy === admin.id).length : null;
        const hasUploaded = admin.videosUploaded !== undefined && admin.videosUploaded !== null;
        const uploadedCount = hasUploaded ? admin.videosUploaded : fallbackUploads;

        return (
          <div key={admin.id} className="glass-card" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--accent-secondary)' }}>{admin.name}</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{admin.email}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Videos Uploaded:</span>
                <span style={{ fontWeight: 700 }}>{formatMetricValue(uploadedCount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Issues Resolved:</span>
                <span style={{ fontWeight: 700, color: '#10b981' }}>{formatMetricValue(admin.issuesResolved)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Approvals Completed:</span>
                <span style={{ fontWeight: 700 }}>{formatMetricValue(admin.approvalsCount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Active Time:</span>
                <span style={{ fontWeight: 700 }}>{formatMetricValue(admin.activeHours, { suffix: ' hrs' })}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

export const AdminActivityLogsSection = ({ adminLogFilters, setAdminLogFilters, fetchAdminLogs, adminLogs }) => (
  <div className="animate-fade-in glass-card">
    <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Admin Activity Logs</h2>
    <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
      <div className="form-group" style={{ margin: 0, minWidth: '150px' }}>
        <span className="form-label">Date</span>
        <PremiumDatePicker
          value={adminLogFilters.date}
          onChange={(e) => {
            const newF = { ...adminLogFilters, date: e.target.value };
            setAdminLogFilters(newF);
            void fetchAdminLogs(newF);
          }}
          placeholder="Select Date"
        />
      </div>
      <div className="form-group" style={{ margin: 0, minWidth: '200px' }}>
        <label htmlFor="admin-log-filter-name" className="form-label">Admin Name</label>
        <input
          id="admin-log-filter-name"
          type="text"
          placeholder="Search Admin..."
          className="form-input"
          value={adminLogFilters.admin}
          onChange={(e) => {
            const newF = { ...adminLogFilters, admin: e.target.value };
            setAdminLogFilters(newF);
            void fetchAdminLogs(newF);
          }}
        />
      </div>
      <div className="form-group" style={{ margin: 0, minWidth: '180px' }}>
        <label htmlFor="admin-log-filter-action" className="form-label">Action Type</label>
        <select
          id="admin-log-filter-action"
          className="form-input"
          value={adminLogFilters.actionType}
          onChange={(e) => {
            const newF = { ...adminLogFilters, actionType: e.target.value };
            setAdminLogFilters(newF);
            void fetchAdminLogs(newF);
          }}
        >
          <option value="">All Actions</option>
          <option value="login">Login</option>
          <option value="upload">Upload</option>
          <option value="approve">Approve</option>
          <option value="settings">Settings</option>
          <option value="ban">Ban</option>
        </select>
      </div>
    </div>

    <div className="table-container">
      <PaginatedTable
        headers={['Admin Name', 'Action', 'IP Address', 'Date']}
        data={adminLogs}
        emptyMessage="No activity logs found matching the filters"
        renderRow={(log, index) => (
          <tr key={log.id || index}>
            <td style={{ fontWeight: 600 }}>{log.adminName}</td>
            <td>
              <span style={{ fontWeight: 500, color: 'var(--accent-secondary)' }}>{log.action.toUpperCase()}</span>
              {log.details && <span style={{ fontSize: '11px', color: 'var(--text-secondary)', marginLeft: '8px' }}>({log.details})</span>}
            </td>
            <td><code>{log.ip}</code></td>
            <td>{formatDate(log.timestamp)}</td>
          </tr>
        )}
      />
    </div>
  </div>
);

const PERM_ROWS = [
  { module: 'User Management', key: 'user', defaults: ['support_admin', 'technical_admin'] },
  { module: 'Content Moderation', key: 'content', defaults: ['moderator', 'content_manager', 'technical_admin'] },
  { module: 'Plans & Payments', key: 'revenue', defaults: ['revenue_manager', 'technical_admin'] },
  { module: 'Campaigns & Notifications', key: 'notifications', defaults: ['content_manager', 'technical_admin'] },
  { module: 'Platform Settings', key: 'settings', defaults: ['technical_admin'] }
];

const PERM_ROLES = ['moderator', 'content_manager', 'revenue_manager', 'support_admin', 'technical_admin'];

export const buildDefaultPermissionsMatrix = () => {
  const initial = {};
  for (const row of PERM_ROWS) {
    const roleMap = {};
    for (const role of PERM_ROLES) {
      roleMap[role] = row.defaults.includes(role);
    }
    initial[row.key] = roleMap;
  }
  return initial;
};

export const normalizePermissionsMatrix = (rawPayload) => {
  const source = rawPayload?.permissions && typeof rawPayload.permissions === 'object'
    ? rawPayload.permissions
    : rawPayload;
  const base = buildDefaultPermissionsMatrix();
  if (!source || typeof source !== 'object') {
    return base;
  }

  for (const row of PERM_ROWS) {
    const rowData = source[row.key];
    if (rowData && typeof rowData === 'object') {
      for (const role of PERM_ROLES) {
        if (typeof rowData[role] === 'boolean') {
          base[row.key][role] = rowData[role];
        }
      }
    }
  }
  return base;
};

export const AdminPermissionsSection = ({ api: apiProp, showSuccess, showError }) => {
  const apiClient = apiProp || defaultApi;
  const [matrix, setMatrix] = useState(buildDefaultPermissionsMatrix);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient?.permissions?.getMatrix?.();
      if (response) {
        setMatrix(normalizePermissionsMatrix(response));
      }
    } catch (err) {
      logger.warn('Failed to load admin permissions matrix; using defaults:', err);
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const handleTogglePermission = (moduleKey, roleKey) => {
    setMatrix((prev) => ({
      ...prev,
      [moduleKey]: {
        ...prev[moduleKey],
        [roleKey]: !prev[moduleKey]?.[roleKey]
      }
    }));
  };

  const handleSavePermissions = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await apiClient.permissions.updateMatrix(matrix);
      if (response?.success === false) {
        throw new Error(response?.message || 'Failed to update permissions matrix');
      }
      if (response?.permissions) {
        setMatrix(normalizePermissionsMatrix(response.permissions));
      }
      showSuccess?.(response?.message || 'Permissions matrix updated successfully!');
    } catch (err) {
      logger.error('Failed to save permissions matrix:', err);
      showError?.(err?.message || 'Failed to save permissions matrix.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-in glass-card">
      <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Admin Permissions Matrix</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
        Assign capabilities and dashboard visibility settings across administrator access groups.
      </p>
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Module / Role</th>
              <th>Moderator</th>
              <th>Content Manager</th>
              <th>Revenue Manager</th>
              <th>Support Admin</th>
              <th>Technical Admin</th>
            </tr>
          </thead>
          <tbody>
            {PERM_ROWS.map((row) => (
              <tr key={row.key}>
                <td style={{ fontWeight: 600 }}>{row.module}</td>
                {PERM_ROLES.map((role) => (
                  <td key={role} style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      aria-label={`${row.module} - ${role}`}
                      checked={Boolean(matrix[row.key]?.[role])}
                      disabled={loading || saving}
                      onChange={() => handleTogglePermission(row.key, role)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px' }}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading || saving}
          onClick={handleSavePermissions}
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
};
