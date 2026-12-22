import logger from '../../utils/logger';
import { getAssetUrl } from '../../utils/assetUrl';
import { decryptUrl } from '../../utils/crypto';
import { validateInternationalPhoneNumber } from '../../components/InternationalPhoneInput';
import { validatePostalCode } from '../../utils/postalCodeValidator';
import { isValidDob, formatDobForSubmission } from '../../utils/dateFormatter';

export const DEFAULT_COUNTRY = { code: 'IN', dialCode: '+91', name: 'India', flag: '🇮🇳' };

export const SUPER_ADMIN_USER_GROWTH = [
  { label: 'Mon', count: 14 },
  { label: 'Tue', count: 18 },
  { label: 'Wed', count: 15 },
  { label: 'Thu', count: 22 },
  { label: 'Fri', count: 19 },
  { label: 'Sat', count: 28 },
  { label: 'Sun', count: 32 }
];

export const DEVICE_SHARE = [
  { label: 'Android Users', count: 55 },
  { label: 'iOS Users', count: 25 },
  { label: 'Web Users', count: 15 },
  { label: 'Smart TV Users', count: 5 }
];

export const SUPER_ADMIN_MENU_STRUCTURE = [
  { title: 'Dashboard', iconClass: 'fa-solid fa-house', iconColor: '#e50914', items: [] },
  { title: 'Author Management', iconClass: 'fa-solid fa-user-pen', iconColor: '#f59e0b', items: [] },
  { title: 'Client Management', iconClass: 'fa-solid fa-building-user', iconColor: '#10b981', items: [] },
  {
    title: 'Admin Management',
    iconClass: 'fa-solid fa-user-shield',
    iconColor: '#6366f1',
    items: [{ id: 'admins_all', label: 'All Admins', iconClass: 'fa-solid fa-users-gear' }]
  },
  {
    title: 'User Management',
    iconClass: 'fa-solid fa-users',
    iconColor: '#38bdf8',
    items: [
      { id: 'users_all', label: 'All Users', iconClass: 'fa-solid fa-user-group' },
      { id: 'users_logs', label: 'User Activity Logs', iconClass: 'fa-solid fa-clock-rotate-left' },
      { id: 'users_blocked', label: 'Blocked Users', iconClass: 'fa-solid fa-user-slash' }
    ]
  },
  {
    title: 'Content Management',
    iconClass: 'fa-solid fa-film',
    iconColor: '#ec4899',
    items: [
      { id: 'video_upload', label: 'Upload Video', iconClass: 'fa-solid fa-cloud-arrow-up' },
      { id: 'course_upload', label: 'Upload Course', iconClass: 'fa-solid fa-folder-plus' },
      { id: 'content_videos', label: 'All Videos', iconClass: 'fa-solid fa-video' },
      { id: 'course_all', label: 'All Courses', iconClass: 'fa-solid fa-layer-group' },
      { id: 'categories', label: 'Categories', iconClass: 'fa-solid fa-list-check' },
      { id: 'sub_categories', label: 'Sub Category', iconClass: 'fa-solid fa-sitemap' },
      { id: 'course_draft', label: 'Course Draft', iconClass: 'fa-solid fa-file-pen' }
    ]
  },
  {
    title: 'Analytics',
    iconClass: 'fa-solid fa-chart-line',
    iconColor: '#10b981',
    items: [
      { id: 'user_analytics', label: 'User Analytics', iconClass: 'fa-solid fa-chart-pie' },
      { id: 'video_analytics', label: 'Video Analytics', iconClass: 'fa-solid fa-chart-column' }
    ]
  },
  { title: 'Reports', iconClass: 'fa-solid fa-file-invoice-dollar', iconColor: '#f59e0b', items: [] },
  {
    title: 'Platform Settings',
    iconClass: 'fa-solid fa-sliders',
    iconColor: '#8b5cf6',
    items: [
      { id: 'set_general', label: 'General Settings', iconClass: 'fa-solid fa-gear' },
      { id: 'set_languages', label: 'Languages', iconClass: 'fa-solid fa-language' }
    ]
  },
  {
    title: 'AI Insights',
    iconClass: 'fa-solid fa-brain',
    iconColor: '#06b6d4',
    items: [
      { id: 'ai_trending', label: 'Trending Videos', iconClass: 'fa-solid fa-fire' },
      { id: 'ai_churn', label: 'Churn Prediction', iconClass: 'fa-solid fa-user-minus' },
      { id: 'ai_forecast', label: 'Revenue Forecast', iconClass: 'fa-solid fa-arrow-trend-up' },
      { id: 'ai_recs', label: 'User Recommendations', iconClass: 'fa-solid fa-wand-magic-sparkles' }
    ]
  },
  {
    title: 'Support Center',
    iconClass: 'fa-solid fa-headset',
    iconColor: '#f43f5e',
    items: [
      { id: 'supp_tickets', label: 'Support Tickets', iconClass: 'fa-solid fa-ticket' },
      { id: 'supp_user', label: 'User Complaints', iconClass: 'fa-solid fa-circle-exclamation' },
      { id: 'supp_admin', label: 'Admin Complaints', iconClass: 'fa-solid fa-shield-cat' },
      { id: 'supp_bugs', label: 'Bug Reports', iconClass: 'fa-solid fa-bug' },
      { id: 'supp_feedback', label: 'Feedback', iconClass: 'fa-solid fa-comment-dots' }
    ]
  }
];

export const INITIAL_EXPANDED_SECTIONS = {
  Dashboard: true,
  'Admin Management': false,
  'User Management': false,
  'Content Management': false,
  Analytics: false,
  'Subscription Management': false,
  Notifications: false,
  'Security & Compliance': false,
  Reports: false,
  'Platform Settings': false,
  'AI Insights': false,
  'System Monitoring': false,
  'Support Center': false
};

export const unwrapJsonRecord = (item) => (item?.json ? item.json : item);

export const resolveMediaUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const url = decryptUrl(rawUrl).trim();
  return url ? getAssetUrl(url) : '';
};

export const resolveThumbnailUrl = (item) => {
  if (!item) return '';
  if (typeof item === 'string') return resolveMediaUrl(item);
  const raw =
    item.thumbnail ||
    item.thumbnailUrl ||
    item.thumbnail_url ||
    item.thumbnail_image ||
    item.thumbUrl ||
    item.thumb ||
    item.banner ||
    item.banner_image ||
    '';
  return resolveMediaUrl(raw);
};

export const resolveVideoUrl = (item) => {
  if (!item) return '';
  if (typeof item === 'string') return resolveMediaUrl(item);
  const raw = item.videoUrl || item.video_url || item.url || item.video || item.streamUrl || item.stream_url || '';
  return resolveMediaUrl(raw);
};

export const getFormattedSeconds = (sec) => {
  if (sec === undefined || sec === null) return '';
  const s = Number.parseFloat(sec);
  if (Number.isNaN(s)) return sec;
  if (s >= 3600) return `${(s / 3600).toFixed(1)} hrs`;
  if (s >= 60) return `${Math.round(s / 60)} min`;
  return `${Math.round(s)} sec`;
};

const extractSubCatKeys = (item) => ({
  idKey: String(item.id || item.sub_category_id || item.subcategory_id || '').trim(),
  nameKey: String(item.name || item.sub_category_name || item.title || '').trim().toLowerCase(),
  catKey: String(item.cat_id || item.category_id || item.catId || item.category || '').trim().toLowerCase()
});

export const deduplicateSubCategories = (items) => {
  if (!Array.isArray(items)) return [];
  const seenIds = new Set();
  const seenNames = new Set();
  const result = [];
  for (const item of items) {
    if (!item) continue;
    const { idKey, nameKey, catKey } = extractSubCatKeys(item);
    const combinedKey = catKey ? `${catKey}:::${nameKey}` : nameKey;
    const duplicate = (idKey && seenIds.has(idKey)) || (nameKey && seenNames.has(combinedKey));
    if (duplicate) continue;
    if (idKey) seenIds.add(idKey);
    if (nameKey) seenNames.add(combinedKey);
    result.push(item);
  }
  return result;
};

export const sortGenders = (list) => {
  if (!Array.isArray(list)) return [];
  const order = { male: 1, female: 2, other: 3, others: 3 };
  return [...list].sort((a, b) => {
    const nameA = String(a.name || a.label || a.gender || a.id || '').trim().toLowerCase();
    const nameB = String(b.name || b.label || b.gender || b.id || '').trim().toLowerCase();
    const orderA = order[nameA] ?? 99;
    const orderB = order[nameB] ?? 99;
    return orderA !== orderB ? orderA - orderB : nameA.localeCompare(nameB);
  });
};

const formatIsoDatePart = (str) => {
  const parts = str.split('T')[0].split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }
  return null;
};

const formatSlashDatePart = (str) => {
  const parts = str.split('/');
  if (parts.length !== 3) return null;
  if (parts[2].length === 4) {
    return `${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  }
  if (parts[0].length === 4) {
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }
  return null;
};

export const formatDateToYYYYMMDD = (dobRaw) => {
  if (!dobRaw) return '';
  const str = String(dobRaw).trim();
  const iso = str.includes('-') ? formatIsoDatePart(str) : null;
  if (iso) return iso;
  const slash = str.includes('/') ? formatSlashDatePart(str) : null;
  if (slash) return slash;

  try {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${month}-${day}`;
    }
  } catch (e) {
    logger.warn('Error formatting date:', e);
  }
  return str;
};

export const extractArrayFromResponse = (res, preferredKeys = []) => {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  for (const key of preferredKeys) {
    if (Array.isArray(res[key])) return res[key];
  }
  const arrayProp = Object.values(res).find((val) => Array.isArray(val));
  return arrayProp || [];
};

export const safeParseJsonField = (rawJson) => {
  if (!rawJson) return {};
  if (typeof rawJson !== 'string') return rawJson;
  try {
    return JSON.parse(rawJson);
  } catch (err) {
    logger.warn('Failed to parse nested json string:', err);
    return {};
  }
};

export const matchOptionRecord = (list, rawVal, idKeys = ['id'], nameKeys = ['name']) => {
  const target = String(rawVal || '').trim().toLowerCase();
  if (!target || !Array.isArray(list)) return null;
  return list.find((opt) => {
    const idHit = idKeys.some((k) => opt[k] !== undefined && String(opt[k]).toLowerCase() === target);
    const nameHit = nameKeys.some((k) => opt[k] !== undefined && String(opt[k]).toLowerCase() === target);
    return idHit || nameHit;
  }) || null;
};

export const resolveSuperAdminPageTitle = (activeTab, t) => {
  const labels = {
    author_admin: ['admin.menu.author_admin', 'Author Management'],
    video_edit: ['admin.menu.video_edit', 'Edit Video'],
    video_upload: ['admin.menu.video_upload', 'Upload Video'],
    course_upload: ['admin.menu.course_upload', 'Upload Course'],
    content_videos: ['admin.menu.content_videos', 'All Videos'],
    course_all: ['admin.menu.course_all', 'All Courses'],
    course_draft: ['admin.menu.course_draft', 'Course Draft'],
    admins_all: ['admin.menu.admins_all', 'All Admins'],
    users_all: ['admin.menu.users_all', 'All Users'],
    categories: ['admin.menu.categories', 'Categories'],
    sub_categories: ['admin.menu.sub_categories', 'Sub Category'],
    client_management: ['admin.menu.client_management', 'Client Management']
  };
  if (labels[activeTab]) {
    return t(labels[activeTab][0], labels[activeTab][1]);
  }
  if (activeTab === 'rep_export' || activeTab.startsWith('rep_')) {
    return t('admin.menu.reports', 'Reports');
  }
  return t(`admin.menu.${activeTab}`, activeTab.replaceAll('_', ' '));
};

export const formatReportCompletionPct = (item) => {
  const compVal = item.completion_percentage ?? item.completionPercentage ?? item.comp_percentage ?? item.completion;
  if (compVal === undefined || compVal === null || compVal === '') return '0%';
  const parsed = Number.parseFloat(compVal);
  return Number.isNaN(parsed) ? '0%' : `${Math.round(parsed)}%`;
};

export const formatDurationWatchSeconds = (sec, fallback = '0h 0m') => {
  if (sec === undefined || sec === null || Number.isNaN(Number(sec))) return fallback;
  const totalSec = Number(sec);
  if (totalSec === 0) return '0m';
  if (totalSec < 60) return `${totalSec}s`;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const remSec = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
};

const validateBasicIdentityFields = ({ form, requireEmail, requireClient, requireAdmin }) => {
  if (!form.firstName?.trim()) return 'Please fill out first name';
  if (!form.lastName?.trim()) return 'Please fill out last name';
  if (!form.email?.trim()) return 'Please fill out email address';
  if (requireEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(form.email)) {
    return 'Please enter a valid email address with a valid domain suffix (e.g. name@domain.com)';
  }
  if (requireClient && (!form.client_id || String(form.client_id).trim() === '' || String(form.client_id).trim() === '0')) {
    return 'Please select client';
  }
  if (requireAdmin && !form.admin_id) return 'Please select admin';
  return null;
};

export const validateAdminPersonForm = ({ form, country, requireEmail, requireClient, requireAdmin }) => {
  const basicError = validateBasicIdentityFields({ form, requireEmail, requireClient, requireAdmin });
  if (basicError) return { error: basicError };

  const phoneValidation = validateInternationalPhoneNumber(form.mobile, country.code, country.name);
  if (!phoneValidation.isValid) return { error: phoneValidation.error };
  if (!form.gender) return { error: 'Please select gender' };
  if (!form.dob) return { error: 'Please select date of birth' };
  if (!isValidDob(form.dob)) return { error: 'Please enter a valid date of birth' };
  if (!form.address?.trim()) return { error: 'Please fill out address' };
  if (!form.state_id && !form.state) return { error: 'Please select state' };
  if (!form.city_id && !form.city) return { error: 'Please select city' };
  const postalValidation = validatePostalCode(form.zipcode, country.code, country.name);
  if (!postalValidation.isValid) return { error: postalValidation.error };
  return { phoneValidation, postalValidation };
};

export const validateClientRecordForm = (clientForm, clientCountry) => {
  if (!clientForm.name?.trim()) return { error: 'Please fill out client name' };
  const phoneValidation = validateInternationalPhoneNumber(clientForm.mobile, clientCountry.code, clientCountry.name);
  if (!phoneValidation.isValid) return { error: phoneValidation.error };
  if (!clientForm.address_line1?.trim()) return { error: 'Please fill out address line 1' };
  if (!clientForm.state_id && !clientForm.state) return { error: 'Please select state' };
  if (!clientForm.city_id && !clientForm.city) return { error: 'Please select city' };
  const postalValidation = validatePostalCode(clientForm.zipcode, clientCountry.code, clientCountry.name);
  if (!postalValidation.isValid) return { error: postalValidation.error };
  return { phoneValidation, postalValidation };
};

export const buildAdminSubmissionPayload = ({ form, country, phoneValidation, postalValidation, resolvedClientId }) => ({
  first_name: form.firstName.trim(),
  last_name: form.lastName.trim(),
  email: form.email.trim(),
  client_id: resolvedClientId,
  admin_id: resolvedClientId,
  phonenumber: phoneValidation.nationalNumber || form.mobile.trim(),
  mobile: phoneValidation.nationalNumber || form.mobile.trim(),
  country_code: country.dialCode,
  country_iso: country.code,
  dial_code: country.dialCode,
  gender_id: form.gender ? (Number.parseInt(form.gender, 10) || form.gender) : null,
  date_of_birth: formatDobForSubmission(form.dob),
  address: form.address.trim(),
  stat_id: form.state_id || form.state,
  state_id: form.state_id || form.state,
  city_id: form.city_id || form.city,
  state: String(form.state || form.state_id).trim(),
  city: String(form.city || form.city_id).trim(),
  zipcode: postalValidation.postalCode || form.zipcode.trim()
});

export const buildAuthorAdminSubmissionPayload = ({ form, country, phoneValidation, postalValidation, editingAuthorAdmin, selectedClientId }) => {
  const isEditing = Boolean(editingAuthorAdmin);
  return {
    formstep: isEditing ? 'editAuthor' : 'addAuthorAdmin',
    id: isEditing ? (editingAuthorAdmin.id || editingAuthorAdmin.user_id || editingAuthorAdmin.admin_id || editingAuthorAdmin._id) : undefined,
    first_name: form.firstName.trim(),
    last_name: form.lastName.trim(),
    email: form.email.trim(),
    phonenumber: phoneValidation.nationalNumber || form.mobile.trim(),
    mobile: phoneValidation.nationalNumber || form.mobile.trim(),
    country_code: country.dialCode,
    country_iso: country.code,
    dial_code: country.dialCode,
    gender_id: form.gender ? (Number.parseInt(form.gender, 10) || form.gender) : null,
    date_of_birth: formatDobForSubmission(form.dob),
    address: form.address.trim(),
    state_id: form.state_id || form.state,
    state: String(form.state || form.state_id).trim(),
    city_id: form.city_id || form.city,
    city: String(form.city || form.city_id).trim(),
    zipcode: postalValidation.postalCode || form.zipcode.trim(),
    client_id: form.client_id || selectedClientId || '0',
    admin_id: form.admin_id || ''
  };
};

export const resolveDeleteErrorMessage = (err, defaultMsg) => {
  const msg = err?.message || defaultMsg;
  const status = err?.status || err?.statusCode || err?.response?.status;
  if (status === 310 || status === '310' || String(msg).includes('310') || String(err).includes('310')) {
    return 'Unable to delete, Active users are online!';
  }
  if (status === 421 || status === '421' || String(msg).includes('421') || String(err).includes('421')) {
    return 'Unable to delete client: Active users are currently online.';
  }
  return msg;
};

export const isDuplicateError410 = (err) => {
  const msg = String(err?.message || '').toLowerCase();
  return err?.status === 410 || err?.response?.status === 410 || msg.includes('410') || msg.includes('already exist');
};

const triggerHrefDownload = (href, filename) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

const downloadTextBlob = (content, mimeType, filename) => {
  const blob = new Blob([content], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  triggerHrefDownload(blobUrl, filename);
  URL.revokeObjectURL(blobUrl);
};

const resolveDirectReportUrl = (res) => {
  if (typeof res === 'string' && (res.startsWith('http://') || res.startsWith('https://') || res.startsWith('data:'))) {
    return res;
  }
  if (res && typeof res === 'object' && !Array.isArray(res)) {
    return res.file_url || res.url || res.download_url || res.file || res.data_url || null;
  }
  return null;
};

const openReportPdfPrintWindow = (selectedReportType, dataToExport) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  const doc = printWindow.document;
  doc.title = `${selectedReportType.toUpperCase()} REPORT PDF`;
  doc.body.style.padding = '20px';

  const heading = doc.createElement('h2');
  heading.textContent = `${selectedReportType.replace('_', ' ').toUpperCase()} REPORT`;
  const stamp = doc.createElement('p');
  stamp.style.color = '#666';
  stamp.style.fontSize = '12px';
  stamp.textContent = `Generated on: ${new Date().toLocaleString()}`;

  const table = doc.createElement('table');
  table.border = '1';
  table.style.borderCollapse = 'collapse';
  table.style.width = '100%';
  table.style.fontFamily = 'sans-serif';
  table.style.fontSize = '12px';

  const headers = Object.keys(dataToExport[0]).filter((k) => k !== 'pairedItem');
  const thead = doc.createElement('thead');
  const headRow = doc.createElement('tr');
  headRow.style.background = '#f2f2f2';
  for (const h of headers) {
    const th = doc.createElement('th');
    th.style.padding = '8px';
    th.textContent = h;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = doc.createElement('tbody');
  for (const row of dataToExport) {
    const tr = doc.createElement('tr');
    for (const h of headers) {
      const td = doc.createElement('td');
      td.style.padding = '8px';
      td.textContent = String(row[h] ?? '');
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  doc.body.appendChild(heading);
  doc.body.appendChild(stamp);
  doc.body.appendChild(table);
  printWindow.focus();
  printWindow.print();
};

const resolveExportDataset = (res, reportData) => {
  if (Array.isArray(res) && res.length > 0) return res;
  return Array.isArray(reportData) && reportData.length > 0 ? reportData : [];
};

const resolveReportMimeType = (format) => {
  if (format === 'excel') return 'application/vnd.ms-excel;charset=utf-8;';
  if (format === 'pdf') return 'application/pdf;';
  return 'text/csv;charset=utf-8;';
};

const exportPlatformReportFallback = async ({ api, format, showError }) => {
  try {
    const data = await api.reports.getSuperAdmin();
    if (format === 'csv') {
      downloadTextBlob(data.exportData.csv, 'text/csv;charset=utf-8;', 'platform_report.csv');
    } else {
      showError(`Exporting platform statistics report in ${format.toUpperCase()} format...`);
    }
  } catch (e) {
    logger.warn('Platform stats report export failed:', e);
    showError('Failed to export report');
  }
};

const exportDatasetRows = (dataToExport, format, selectedReportType, filename) => {
  if (format === 'pdf') {
    openReportPdfPrintWindow(selectedReportType, dataToExport);
    return;
  }
  if (format === 'csv' || format === 'excel') {
    const headers = Object.keys(dataToExport[0]).filter((k) => k !== 'pairedItem');
    const rows = dataToExport.map((row) => headers.map((h) => `"${String(row[h] ?? '').replaceAll('"', '""')}"`).join(','));
    const csvString = [headers.join(','), ...rows].join('\n');
    const mime = format === 'excel' ? 'application/vnd.ms-excel;charset=utf-8;' : 'text/csv;charset=utf-8;';
    downloadTextBlob(csvString, mime, filename);
  }
};

export const exportSuperAdminReportFlow = async ({
  activeTab,
  format,
  api,
  selectedReportType,
  selectedAdminId,
  reportData,
  setLoading,
  showError
}) => {
  if (activeTab !== 'rep_export') {
    await exportPlatformReportFallback({ api, format, showError });
    return;
  }

  try {
    setLoading(true);
    const res = await api.reports.getSuperAdminReport(selectedReportType, {
      admin_id: selectedAdminId,
      type: 'Report',
      export_type: format,
      format
    });
    const ext = format === 'excel' ? 'csv' : format;
    const filename = `${selectedReportType}_report_${new Date().toISOString().slice(0, 10)}.${ext}`;

    const directUrl = resolveDirectReportUrl(res);
    if (directUrl) {
      triggerHrefDownload(directUrl, filename);
      return;
    }
    if (typeof res === 'string' && res.trim().length > 0) {
      downloadTextBlob(res, resolveReportMimeType(format), filename);
      return;
    }

    const dataToExport = resolveExportDataset(res, reportData);
    if (dataToExport.length === 0) {
      showError('No details available');
      return;
    }
    exportDatasetRows(dataToExport, format, selectedReportType, filename);
  } catch (err) {
    logger.error('Report export error:', err);
    showError(err.message || 'No details available');
  } finally {
    setLoading(false);
  }
};

const EMBEDDED_SKIP_TABS = new Set(['categories', 'sub_categories', 'video_upload', 'course_upload', 'course_draft', 'course_all']);

const dispatchDirectTabEffect = (activeTab, { selectedClientId, selectedReportType, effects }) => {
  const directMap = {
    overview: () => effects.fetchDashboardData?.('overview', selectedClientId),
    admins_all: () => effects.fetchAdmins?.(),
    realtime: () => effects.fetchMonitoringData?.(),
    admins_logs: () => effects.fetchAdminLogs?.(),
    content_approval: () => effects.fetchModerationData?.(),
    content_reported: () => effects.fetchModerationData?.(),
    rep_export: () => effects.fetchReportData?.(selectedReportType, selectedClientId),
    client_management: () => effects.fetchClients?.(),
    author_admin: () => effects.fetchAuthorAdmins?.()
  };
  if (directMap[activeTab]) {
    directMap[activeTab]();
    return true;
  }
  return false;
};

export const dispatchSuperAdminTabEffects = ({
  activeTab,
  selectedClientId,
  selectedReportType,
  dropdownClientsCount,
  setLoading,
  setUsers,
  effects
}) => {
  if (EMBEDDED_SKIP_TABS.has(activeTab)) {
    setLoading(false);
    return;
  }
  if (dropdownClientsCount === 0) effects.fetchDropdownClients?.(activeTab);

  if (dispatchDirectTabEffect(activeTab, { selectedClientId, selectedReportType, effects })) return;

  if (activeTab === 'analytics' || activeTab.includes('analytics')) effects.fetchDashboardData?.('analytics', selectedClientId);
  else if (activeTab.includes('sys_') || activeTab.includes('sec_')) effects.fetchMonitoringData?.();
  else if (activeTab.includes('subs_')) effects.fetchSubscriptionData?.();
  else if (activeTab.includes('set_')) effects.fetchSettingsData?.();
  else if (activeTab === 'users_all' || activeTab.startsWith('users_')) {
    setUsers([]);
    effects.fetchUsers?.();
  }
};
