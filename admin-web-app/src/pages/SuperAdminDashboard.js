import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import AdminDashboard from './AdminDashboard';
import ThreeDLoader from '../components/ThreeDLoader';
import PremiumSelect from '../components/PremiumSelect';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';
import SuperAdminSidebar from './superAdminDashboard/SuperAdminSidebar';
import SuperAdminOverviewSection from './superAdminDashboard/SuperAdminOverviewSection';
import {
  AdminsAllSection,
  ClientManagementSection,
  AuthorAdminSection,
  AdminsCreateSection,
  AdminPerformanceSection,
  AdminActivityLogsSection,
  AdminPermissionsSection
} from './superAdminDashboard/SuperAdminManagementSections';
import {
  UsersFilteredSection,
  UserLogsSection,
  VideoApprovalSection,
  ReportedContentSection,
  AnalyticsPlaybackSection,
  SubscriptionPlansSection,
  SubscriptionsListSection,
  SuperAdminReportsSection,
  NotificationsCampaignSection,
  RealtimeMonitoringSection,
  PlatformSettingsSection,
  FallbackSuperAdminSection
} from './superAdminDashboard/SuperAdminOperationsSections';
import {
  VideoReviewModal,
  AdminCrudModal,
  AuthorAdminCrudModal,
  ClientCrudModal,
  CategoryCrudModal,
  SubCategoryCrudModal,
  AssignVideoModal,
  PlanCrudModal,
  SuperAdminAlertModal,
  SuperAdminConfirmModal
} from './superAdminDashboard/SuperAdminModals';
import {
  DEFAULT_COUNTRY,
  INITIAL_EXPANDED_SECTIONS,
  SUPER_ADMIN_MENU_STRUCTURE,
  deduplicateSubCategories,
  dispatchSuperAdminTabEffects,
  exportSuperAdminReportFlow,
  extractArrayFromResponse,
  resolveSuperAdminPageTitle,
  safeParseJsonField,
  unwrapJsonRecord
} from './superAdminDashboard/superAdminHelpers';
import {
  deletePersonEntityWorkflow,
  fetchAuthorAdminsWorkflow,
  fetchCitiesWorkflow,
  fetchClientAdminsWorkflow,
  fetchDashboardDataWorkflow,
  fetchGendersWorkflow,
  fetchStatesWorkflow,
  loadAdminForEditWorkflow,
  loadAuthorAdminForEditWorkflow,
  loadClientForEditWorkflow,
  submitAdminWorkflow,
  submitAuthorAdminWorkflow,
  submitCategoryWorkflow,
  submitClientWorkflow,
  submitSubCategoryWorkflow
} from './superAdminDashboard/superAdminWorkflows';

export { getUserStatusConfig, USER_STATUS_CONFIG } from '../utils/statusConfig';

const EMPTY_ADMIN_FORM = {
  firstName: '', lastName: '', email: '', client_id: '', mobile: '', gender: '',
  dob: '', city: '', state: '', state_id: '', city_id: '', zipcode: '', address: ''
};

const EMPTY_CLIENT_FORM = {
  name: '', mobile: '', address_line1: '', address_line2: '',
  state_id: '', state: '', city_id: '', city: '', zipcode: ''
};

const EMPTY_AUTHOR_ADMIN_FORM = {
  firstName: '', lastName: '', email: '', mobile: '', gender: '', dob: '',
  address: '', state: '', state_id: '', city: '', city_id: '', zipcode: '', client_id: '', admin_id: ''
};

const EMBEDDED_ADMIN_TABS = new Set([
  'video_upload', 'video_edit', 'course_upload', 'course_all', 'course_draft',
  'video_all', 'content_videos', 'categories', 'sub_categories'
]);

const HANDLED_CUSTOM_TABS = new Set([
  'overview', 'author_admin', 'admins_all', 'client_management', 'categories', 'sub_categories',
  'content_videos', 'activity', 'users_logs', 'admins_perf', 'admins_logs', 'admins_perms',
  'video_upload', 'video_edit', 'course_upload', 'course_all', 'course_draft',
  'content_approval', 'content_reported', 'rep_export', 'realtime'
]);

const CLIENT_FILTER_HIDDEN_TABS = new Set([
  'video_upload', 'video_edit', 'content_upload', 'course_upload',
  'categories', 'categories_all', 'sub_categories', 'client_management'
]);

const LIVE_STREAMS = [];

const isTabHandledExplicitly = (activeTab) => (
  HANDLED_CUSTOM_TABS.has(activeTab) ||
  activeTab.startsWith('users_') ||
  activeTab.includes('analytics') ||
  activeTab.startsWith('subs_') ||
  activeTab.startsWith('notif_') ||
  activeTab.startsWith('set_')
);

const renderTabWithPrefix = (activeTab, props) => {
  if (activeTab.startsWith('users_') && activeTab !== 'users_logs') {
    return <UsersFilteredSection activeTab={activeTab} users={props.users} />;
  }
  if (activeTab.includes('analytics')) {
    return <AnalyticsPlaybackSection stats={props.stats} />;
  }
  if (activeTab.startsWith('subs_') && activeTab !== 'subs_plans') {
    return <SubscriptionsListSection activeTab={activeTab} subscriptions={props.subscriptions} />;
  }
  if (activeTab.startsWith('notif_')) {
    return <NotificationsCampaignSection activeTab={activeTab} api={props.api} showSuccess={props.showSuccess} showError={props.showError} />;
  }
  if (activeTab.startsWith('set_')) {
    return <PlatformSettingsSection activeTab={activeTab} settings={props.settings} setSettings={props.setSettings} api={props.api} showSuccess={props.showSuccess} showError={props.showError} />;
  }
  return !isTabHandledExplicitly(activeTab)
    ? <FallbackSuperAdminSection activeTab={activeTab} showSuccess={props.showSuccess} />
    : null;
};

const DIRECT_TAB_RENDERERS = {
  overview: (p) => <SuperAdminOverviewSection stats={p.stats} users={p.users} videos={p.videos} t={p.t} />,
  admins_all: (p) => <AdminsAllSection {...p} />,
  client_management: (p) => <ClientManagementSection {...p} />,
  author_admin: (p) => <AuthorAdminSection {...p} />,
  admins_create: (p) => <AdminsCreateSection {...p} />,
  activity: (p) => <UserLogsSection searchQuery={p.searchQuery} setSearchQuery={p.setSearchQuery} filteredActivities={p.filteredActivities} />,
  admins_perf: (p) => <AdminPerformanceSection admins={p.admins} videos={p.videos} />,
  admins_logs: (p) => <AdminActivityLogsSection {...p} />,
  admins_perms: (p) => <AdminPermissionsSection api={p.api} showSuccess={p.showSuccess} showError={p.showError} />,
  users_logs: (p) => <UserLogsSection searchQuery={p.searchQuery} setSearchQuery={p.setSearchQuery} filteredActivities={p.filteredActivities} useExtendedFields />,
  content_approval: (p) => <VideoApprovalSection {...p} />,
  content_reported: (p) => <ReportedContentSection {...p} />,
  subs_plans: (p) => <SubscriptionPlansSection {...p} />,
  rep_export: (p) => <SuperAdminReportsSection {...p} />,
  realtime: (p) => <RealtimeMonitoringSection serverMonitoring={p.serverMonitoring} liveStreams={LIVE_STREAMS} systemAlerts={p.systemAlerts} securityMonitoring={p.securityMonitoring} />
};

const SuperAdminWorkspaceBody = (props) => {
  const { activeTab, loading, theme, selectedAdminId, setActiveTab } = props;
  if (loading) return <ThreeDLoader showText={false} theme={theme} />;

  if (EMBEDDED_ADMIN_TABS.has(activeTab)) {
    const mappedTab = activeTab === 'content_videos' ? 'video_all' : activeTab;
    return (
      <AdminDashboard
        justContent={true}
        activeTabOverride={mappedTab}
        selectedAdminId={selectedAdminId}
        theme={theme}
        onTabChange={(tab) => setActiveTab(tab === 'video_all' ? 'content_videos' : tab)}
      />
    );
  }
  const directRenderer = DIRECT_TAB_RENDERERS[activeTab];
  if (directRenderer) return directRenderer(props);
  return renderTabWithPrefix(activeTab, props);
};

const SuperAdminDashboard = ({ isSidebarOpen, toggleSidebar, theme }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedSections, setExpandedSections] = useState(INITIAL_EXPANDED_SECTIONS);
  const [reviewVideo, setReviewVideo] = useState(null);

  const [adminCountry, setAdminCountry] = useState(DEFAULT_COUNTRY);
  const [clientCountry, setClientCountry] = useState(DEFAULT_COUNTRY);
  const [authorAdminCountry, setAuthorAdminCountry] = useState(DEFAULT_COUNTRY);
  const [admins, setAdmins] = useState([]);
  const [adminForm, setAdminForm] = useState(EMPTY_ADMIN_FORM);
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminFormLoading, setAdminFormLoading] = useState(false);
  const [statesList, setStatesList] = useState([]);
  const [citiesList, setCitiesList] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [adminClientsList, setAdminClientsList] = useState([]);
  const [loadingAdminClients, setLoadingAdminClients] = useState(false);

  const [clients, setClients] = useState([]);
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [clientFormLoading, setClientFormLoading] = useState(false);
  const [clientForm, setClientForm] = useState(EMPTY_CLIENT_FORM);

  const [authorAdmins, setAuthorAdmins] = useState([]);
  const [showAuthorAdminModal, setShowAuthorAdminModal] = useState(false);
  const [editingAuthorAdmin, setEditingAuthorAdmin] = useState(null);
  const [authorAdminFormLoading, setAuthorAdminFormLoading] = useState(false);
  const [clientAdminsList, setClientAdminsList] = useState([]);
  const [loadingClientAdmins, setLoadingClientAdmins] = useState(false);
  const [authorAdminForm, setAuthorAdminForm] = useState(EMPTY_AUTHOR_ADMIN_FORM);

  const [customAlert, setCustomAlert] = useState({ show: false, type: 'success', title: '', message: '', buttonText: 'OK', onConfirm: null });
  const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', confirmText: 'Delete', onConfirm: null });

  const [categories, setCategories] = useState([]);
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' });
  const [editingCategory, setEditingCategory] = useState(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  const [subCategories, setSubCategories] = useState([]);
  const [subCategoryForm, setSubCategoryForm] = useState({ id: '', cat_id: '', name: '', description: '' });
  const [editingSubCategory, setEditingSubCategory] = useState(null);
  const [showSubCategoryModal, setShowSubCategoryModal] = useState(false);

  const [videos, setVideos] = useState([]);
  const [assignForm, setAssignForm] = useState({ videoId: '', assignedAdmins: [] });
  const [showAssignModal, setShowAssignModal] = useState(false);

  const [activities, setActivities] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState([]);

  const [serverMonitoring, setServerMonitoring] = useState(null);
  const [securityMonitoring, setSecurityMonitoring] = useState(null);
  const [systemAlerts, setSystemAlerts] = useState([]);
  const [adminLogs, setAdminLogs] = useState([]);
  const [adminLogFilters, setAdminLogFilters] = useState({ date: '', admin: '', actionType: '' });

  const [subscriptions, setSubscriptions] = useState({ active: [], expired: [], failed: [] });
  const [plans, setPlans] = useState([]);
  const [planForm, setPlanForm] = useState({ name: '', price: '', durationDays: 30, features: '' });
  const [editingPlan, setEditingPlan] = useState(null);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 992);

  const [moderationReports, setModerationReports] = useState({ reportedVideos: [], reportedUsers: [], copyrightIssues: [], spamDetection: [] });
  const [settings, setSettings] = useState({});
  const [dropdownClients, setDropdownClients] = useState([{ id: '0', name: 'Super Admin' }]);
  const [selectedClientId, setSelectedClientId] = useState('0');
  const selectedAdminId = selectedClientId;
  const [genders, setGenders] = useState([]);
  const [selectedReportType, setSelectedReportType] = useState('user_activity');
  const [reportData, setReportData] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);

  const superAdminEffectsRef = useRef({});
  const isFetchingDashboardRef = useRef(false);
  const lastFetchedDashboardRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showConfirmDelete = (message, onConfirm) => {
    setConfirmModal({ show: true, title: 'Confirm Delete', message, confirmText: 'Delete', onConfirm });
  };

  const showSuccess = (message, onConfirm = null) => {
    toast.success(message);
    setCustomAlert({ show: true, type: 'success', title: 'Success!', message, buttonText: 'Continue', onConfirm });
  };

  const showError = (message, onConfirm = null) => {
    toast.error(message);
    setCustomAlert({ show: true, type: 'error', title: 'Oops!', message, buttonText: 'Try Again', onConfirm });
  };

  const toggleSection = (sectionName) => {
    setExpandedSections((prev) => ({ ...prev, [sectionName]: !prev[sectionName] }));
  };

  const fetchStates = () => fetchStatesWorkflow({ api, setStatesList, setLoadingStates });
  const fetchCities = (stateId) => fetchCitiesWorkflow({ stateId, api, setCitiesList, setLoadingCities });
  const fetchClientAdmins = (clientId = selectedClientId) => fetchClientAdminsWorkflow({ clientId, api, setClientAdminsList, setLoadingClientAdmins });
  const fetchAuthorAdmins = (clientId = selectedClientId) => fetchAuthorAdminsWorkflow({ clientId, api, setAuthorAdmins, setLoading });
  const fetchGenders = () => fetchGendersWorkflow({ api, setGenders });

  const fetchDropdownClients = async () => {
    try {
      const res = await api.vdclients.getClients();
      const list = extractArrayFromResponse(res, ['data', 'clients']);
      const formatted = list
        .map((item) => ({
          id: String(item.id ?? item.client_id ?? item.value ?? ''),
          name: item.name || item.client_name || item.title || item.label || `Client ${item.id}`
        }))
        .filter((c) => c.id !== '' && c.id !== '0' && c.name);
      const finalDropdownList = [{ id: '0', name: 'Super Admin' }, ...formatted];
      setDropdownClients(finalDropdownList);
      return finalDropdownList;
    } catch (err) {
      logger.error('Failed to fetch dropdown clients', err);
      const fallback = [{ id: '0', name: 'Super Admin' }];
      setDropdownClients(fallback);
      return fallback;
    }
  };

  const fetchDropdownAdmins = () => { void fetchDropdownClients(); };

  const fetchAdminClientsOptions = async () => {
    setLoadingAdminClients(true);
    try {
      const res = await api.vdadmins.getAdmins();
      const list = extractArrayFromResponse(res, ['data', 'clients', 'result']);
      setAdminClientsList(
        list.map((item) => ({ id: String(item.id || item.client_id || item.value || ''), name: item.name || item.client_name || item.title || item.label || '' }))
          .filter((item) => item.id && item.name)
      );
    } catch (err) {
      logger.error('Failed to fetch admin clients options:', err);
      setAdminClientsList([]);
    } finally {
      setLoadingAdminClients(false);
    }
  };

  const fetchMonitoringData = async () => {
    try {
      const [s, sec, a] = await Promise.all([api.monitoring.getServer(), api.monitoring.getSecurity(), api.monitoring.getAlerts()]);
      setServerMonitoring(s);
      setSecurityMonitoring(sec);
      setSystemAlerts(a);
    } catch (err) {
      logger.error('Failed to load monitoring data', err);
    }
  };

  const fetchAdminLogs = async (filters = adminLogFilters) => {
    try {
      setAdminLogs(await api.adminLogs.list(filters));
    } catch (err) {
      logger.error('Failed to load admin logs', err);
    }
  };

  const fetchSubscriptionData = async () => {
    try {
      const [subs, p] = await Promise.all([api.subscriptions.list(), api.plans.list()]);
      setSubscriptions(subs);
      setPlans(p);
    } catch (err) {
      logger.error('Failed to load subscription data', err);
    }
  };

  const fetchModerationData = async () => {
    try {
      setModerationReports(await api.moderation.getReports());
    } catch (err) {
      logger.error('Failed to load moderation data', err);
    }
  };

  const fetchSettingsData = async () => {
    try {
      setSettings(await api.settings.get());
    } catch (err) {
      logger.error('Failed to load settings data', err);
    }
  };

  const fetchReportData = async (reportType = selectedReportType, clientId = selectedClientId) => {
    setReportLoading(true);
    try {
      const res = await api.reports.getSuperAdminReport(reportType, clientId ? { client_id: clientId } : {});
      const list = extractArrayFromResponse(res, ['data', 'report', 'result']);
      setReportData(list.map(unwrapJsonRecord));
    } catch (e) {
      logger.error('Failed to fetch report data:', e);
      setReportData([]);
    } finally {
      setReportLoading(false);
    }
  };

  const fetchDashboardData = (formStep = 'overview', clientId = selectedClientId) =>
    fetchDashboardDataWorkflow({
      formStep,
      clientId,
      ctx: {
        api, navigate, stats, setStats, setVideos, setCategories, setUsers, setActivities,
        setLoading, setError, isFetchingDashboardRef, lastFetchedDashboardRef
      }
    });

  const fetchAdmins = async (clientId = selectedClientId) => {
    setAdmins([]);
    setLoading(true);
    try {
      const data = await api.vdadmins.list({ client_id: clientId || '0' });
      const rawList = extractArrayFromResponse(data, ['admins', 'data', 'result']);
      const validAdmins = rawList.map(unwrapJsonRecord).filter((a) => a && typeof a === 'object' && Object.keys(a).length > 0);
      setAdmins(validAdmins);
    } catch (e) {
      logger.error('Failed to fetch admins:', e);
      setAdmins([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = () => fetchDashboardData('categories', selectedAdminId);
  const fetchVideos = () => fetchDashboardData('content_videos', selectedAdminId);

  const fetchSubCategories = async () => {
    try {
      const data = await api.vdcategories.listAllSubCategories();
      const rawList = extractArrayFromResponse(data, ['data']);
      const list = rawList.map((item) => {
        const jsonObj = safeParseJsonField(item?.json);
        return {
          ...item,
          ...jsonObj,
          id: String(item.id || jsonObj.id || item.sub_category_id || jsonObj.sub_category_id || ''),
          name: item.name || jsonObj.name || item.sub_category_name || jsonObj.sub_category_name || '',
          cat_id: String(item.cat_id || jsonObj.cat_id || item.category_id || jsonObj.category_id || item.catId || jsonObj.catId || ''),
          description: item.description || jsonObj.description || item.desc || jsonObj.desc || item.details || jsonObj.details || item.sub_category_description || jsonObj.sub_category_description || ''
        };
      });
      const uniqueList = deduplicateSubCategories(list);
      setSubCategories(uniqueList);
      return uniqueList;
    } catch (e) {
      logger.error('Error fetching subcategories:', e);
      setSubCategories([]);
      return [];
    }
  };

  const fetchUsers = async () => {
    setUsers([]);
    if (activeTab === 'users_all' || activeTab === 'users_blocked' || activeTab === 'users_logs') {
      void fetchDashboardData(activeTab, selectedAdminId);
      return;
    }
    try {
      const data = await api.users.list();
      setUsers(Array.isArray(data) ? data : []);
    } catch (e) {
      logger.error('Failed to fetch users:', e);
      setUsers([]);
    }
  };

  const fetchClients = async () => {
    setClients([]);
    setLoading(true);
    try {
      const res = await api.vdclients.getClients();
      setClients(extractArrayFromResponse(res, ['data', 'clients']));
    } catch (err) {
      logger.error('Failed to fetch clients:', err);
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  const adminModalStatesCount = statesList.length;
  const adminModalGendersCount = genders.length;
  const dropdownClientsCount = dropdownClients.length;
  const authorAdminStateId = authorAdminForm.state_id;
  const authorAdminState = authorAdminForm.state;

  useEffect(() => {
    if (!showAdminModal) return;
    if (adminModalStatesCount === 0) void superAdminEffectsRef.current.fetchStates?.();
    if (adminModalGendersCount === 0) void superAdminEffectsRef.current.fetchGenders?.();
  }, [showAdminModal, adminModalStatesCount, adminModalGendersCount]);

  useEffect(() => {
    dispatchSuperAdminTabEffects({
      activeTab,
      selectedClientId,
      selectedReportType,
      dropdownClientsCount,
      setLoading,
      setUsers,
      effects: superAdminEffectsRef.current
    });
  }, [activeTab, selectedClientId, selectedReportType, dropdownClientsCount]);

  useEffect(() => {
    if ((showClientModal || showAuthorAdminModal) && adminModalStatesCount === 0) {
      void superAdminEffectsRef.current.fetchStates?.();
    }
    if (showAuthorAdminModal) {
      if (adminModalGendersCount === 0) void superAdminEffectsRef.current.fetchGenders?.();
      if (authorAdminStateId || authorAdminState) {
        void superAdminEffectsRef.current.fetchCities?.(authorAdminStateId || authorAdminState);
      }
    }
  }, [showClientModal, showAuthorAdminModal, adminModalStatesCount, adminModalGendersCount, authorAdminStateId, authorAdminState]);

  useEffect(() => {
    if (showAdminModal || activeTab === 'admins_create') {
      void superAdminEffectsRef.current.fetchAdminClientsOptions?.();
    }
  }, [showAdminModal, activeTab]);

  const handleStateChange = async (selectedStateId) => {
    const selectedStateObj = statesList.find((s) => String(s.id) === String(selectedStateId));
    setAdminForm((prev) => ({
      ...prev,
      state_id: selectedStateId,
      state: selectedStateObj ? selectedStateObj.name : '',
      city_id: '',
      city: ''
    }));
    if (selectedStateId) {
      void fetchCities(selectedStateId);
    } else {
      setCitiesList([]);
    }
  };

  const handleAddAuthorAdminClick = async () => {
    setEditingAuthorAdmin(null);
    let clientOpts = dropdownClients;
    if (!clientOpts || clientOpts.length <= 1) {
      clientOpts = (await fetchDropdownClients()) || [];
    }
    const fallbackClient = clientOpts.find((c) => String(c.id) !== '0');
    const fallbackClientId = fallbackClient?.id || '';
    const initialClientId = (selectedClientId && selectedClientId !== '0') ? selectedClientId : fallbackClientId;

    setAuthorAdminCountry(DEFAULT_COUNTRY);
    setAuthorAdminForm({ ...EMPTY_AUTHOR_ADMIN_FORM, client_id: initialClientId });
    setCitiesList([]);
    setShowAuthorAdminModal(true);
    if (statesList.length === 0) void fetchStates();
    if (genders.length === 0) void fetchGenders();
    if (initialClientId) void fetchClientAdmins(initialClientId);
    else setClientAdminsList([]);
  };

  const handleEditAuthorAdminClick = (admin) =>
    loadAuthorAdminForEditWorkflow({
      admin,
      ctx: {
        setEditingAuthorAdmin, statesList, fetchStates, genders, fetchGenders, fetchCities,
        selectedClientId, fetchClientAdmins, setClientAdminsList, setAuthorAdminForm,
        setAuthorAdminCountry, setShowAuthorAdminModal, fetchDropdownClients
      }
    });

  const handleToggleAuthorAdminStatus = async (admin) => {
    const isAdminActive = admin.status === true || String(admin.status).toLowerCase() === 'true' || String(admin.status).toLowerCase() === 'active';
    const nextStatus = !isAdminActive;
    const resolvedClientId = admin.client_id || admin.clientId || selectedClientId || null;
    try {
      await api.vdadmins.toggleAuthorAdminStatus(admin.id || admin.user_id, nextStatus, resolvedClientId);
      void fetchAuthorAdmins();
      showSuccess(`Author Admin ${nextStatus ? 'activated' : 'deactivated'} successfully!`);
    } catch (err) {
      logger.error('Failed to update author admin status:', err);
      showError(err.message || 'Failed to update author admin status');
    }
  };

  const handleDeleteAuthorAdmin = (admin) =>
    deletePersonEntityWorkflow({
      confirmMessage: 'Are you sure you want to delete this author admin?',
      deleteFn: () => api.vdadmins.deleteAuthorAdmin(admin.id || admin.user_id, admin.client_id || admin.clientId || selectedClientId || null),
      onSuccessRefresh: fetchAuthorAdmins,
      successMessage: 'Author admin deleted successfully!',
      defaultFailMsg: 'Failed to delete author admin',
      showConfirmDelete, showSuccess, showError, t
    });

  const handleAuthorAdminSubmit = async (e) => {
    e.preventDefault();
    await submitAuthorAdminWorkflow({
      ctx: {
        authorAdminForm, authorAdminCountry, editingAuthorAdmin, selectedClientId, api,
        showError, showSuccess, setAuthorAdminFormLoading, setShowAuthorAdminModal,
        setAuthorAdminForm, fetchAuthorAdmins
      }
    });
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    await submitAdminWorkflow({
      ctx: {
        adminForm, adminCountry, editingAdmin, selectedClientId, api,
        showError, showSuccess, setAdminFormLoading, setShowAdminModal,
        setAdminForm, setEditingAdmin, fetchAdmins, fetchDashboardData, setActiveTab
      }
    });
  };

  const handleEditClick = (admin) =>
    loadAdminForEditWorkflow({
      admin,
      ctx: {
        setEditingAdmin, api, genders, statesList, setStatesList, setCitiesList,
        selectedClientId, setAdminForm, setAdminCountry, setShowAdminModal
      }
    });

  const handleToggleAdminStatus = async (admin) => {
    const isAdminActive = admin.status === true || String(admin.status).toLowerCase() === 'true' || String(admin.status).toLowerCase() === 'active';
    const nextStatus = !isAdminActive;
    const resolvedClientId = admin.client_id || admin.clientId || selectedClientId || null;
    try {
      await api.admins.toggleStatus(admin.id, nextStatus, resolvedClientId);
      void fetchAdmins();
    } catch (err) {
      logger.error('Failed to update admin status:', err);
      setError(err.message || 'Failed to update admin status');
    }
  };

  const handleDeleteAdmin = (admin) =>
    deletePersonEntityWorkflow({
      confirmMessage: 'Are you sure you want to delete this admin?',
      deleteFn: () => api.vdadmins.deleteAdmin(admin.id || admin.user_id, admin.client_id || admin.clientId || selectedClientId || null),
      onSuccessRefresh: fetchAdmins,
      successMessage: 'Admin deleted successfully!',
      defaultFailMsg: 'Failed to delete admin',
      showConfirmDelete, showSuccess, showError, t
    });

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    await submitCategoryWorkflow({
      ctx: {
        categoryForm, editingCategory, api, showError, showSuccess,
        setShowCategoryModal, setCategoryForm, setEditingCategory, fetchCategories, fetchDashboardData
      }
    });
  };

  const handleSubCategorySubmit = async (e) => {
    e.preventDefault();
    await submitSubCategoryWorkflow({
      ctx: {
        subCategoryForm, editingSubCategory, api, showError, showSuccess,
        setShowSubCategoryModal, setSubCategoryForm, setEditingSubCategory, fetchSubCategories, setSubCategories
      }
    });
  };

  const handleClientSubmit = async (e) => {
    e.preventDefault();
    await submitClientWorkflow({
      ctx: {
        clientForm, clientCountry, editingClient, api, showError, showSuccess,
        setClientFormLoading, setShowClientModal, setClientForm, setEditingClient, fetchClients
      }
    });
  };

  const handleEditClient = (client) =>
    loadClientForEditWorkflow({
      client,
      ctx: { setEditingClient, statesList, fetchStates, fetchCities, setClientForm, setClientCountry, setShowClientModal }
    });

  const handleDeleteClient = (id) =>
    deletePersonEntityWorkflow({
      confirmMessage: 'Are you sure you want to delete this client?',
      deleteFn: () => api.vdclients.deleteClient(id),
      onSuccessRefresh: fetchClients,
      successMessage: 'Client deleted successfully!',
      defaultFailMsg: 'Failed to delete client',
      showConfirmDelete, showSuccess, showError, t
    });

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.videos.assign(assignForm.videoId, assignForm.assignedAdmins);
      setShowAssignModal(false);
      void fetchVideos();
    } catch (err) {
      setError(err.message || 'Failed to assign video');
    }
  };

  const handleExport = (format) =>
    exportSuperAdminReportFlow({
      activeTab, format, api, selectedReportType, selectedAdminId, reportData, setLoading, showError
    });

  const handleClientChange = (e) => {
    lastFetchedDashboardRef.current = null;
    setSelectedClientId(e.target.value);
  };

  const filteredActivities = activities.filter((act) => {
    if (!act) return false;
    const q = searchQuery.toLowerCase();
    const userMatch = String(act.user_name || act.user || '').toLowerCase().includes(q);
    const videoMatch = String(act.video_name || act.video || act.videoLesson || '').toLowerCase().includes(q);
    const actionMatch = String(act.watch_activity || act.action || '').toLowerCase().includes(q);
    return userMatch || videoMatch || actionMatch;
  });

  superAdminEffectsRef.current = {
    fetchStates, fetchGenders, fetchCities, fetchDropdownClients, fetchAdminClientsOptions,
    fetchDashboardData, fetchAdmins, fetchMonitoringData, fetchAdminLogs,
    fetchSubscriptionData, fetchModerationData, fetchSettingsData,
    fetchReportData, fetchUsers, fetchClients, fetchAuthorAdmins
  };

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 60px)', background: 'var(--bg-primary)', marginLeft: 0, width: '100%', maxWidth: '100vw', overflow: 'hidden' }}>
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={toggleSidebar}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.5)', border: 'none', padding: 0, zIndex: 990, backdropFilter: 'blur(4px)'
          }}
          className="mobile-sidebar-backdrop"
        />
      )}

      <SuperAdminSidebar
        isSidebarOpen={isSidebarOpen}
        toggleSidebar={toggleSidebar}
        isMobile={isMobile}
        menuStructure={SUPER_ADMIN_MENU_STRUCTURE}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        setError={setError}
        expandedSections={expandedSections}
        toggleSection={toggleSection}
        fetchDropdownAdmins={fetchDropdownAdmins}
        t={t}
      />

      <div
        style={{
          marginLeft: '260px', padding: '15px', width: 'calc(100% - 260px)',
          height: 'calc(100vh - 60px)', overflowY: 'auto', boxSizing: 'border-box',
          backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)'
        }}
        className="admin-content-container"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: 800 }}>{resolveSuperAdminPageTitle(activeTab, t)}</h1>
            <p style={{ color: 'var(--text-secondary)' }}>{t('admin.superAdminHub', 'Super Admin Command & Control Hub')}</p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            {!CLIENT_FILTER_HIDDEN_TABS.has(activeTab) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600 }}>{t('admin.clientLabel', 'Client:')}</span>
                <PremiumSelect
                  options={dropdownClients.map((client) => ({
                    id: String(client.id ?? client.client_id ?? '0'),
                    name: client.name || client.client_name || client.username || client.email || 'Super Admin'
                  }))}
                  value={String(selectedClientId)}
                  onChange={handleClientChange}
                  searchable={dropdownClients.length > 5}
                  icon="fa-solid fa-building-user"
                  placeholder="Select Client"
                  style={{ minWidth: '170px', height: '38px', borderRadius: '8px' }}
                />
              </div>
            )}
            {activeTab === 'rep_export' && (
              <>
                <button type="button" onClick={() => { void handleExport('csv'); }} className="btn btn-secondary" style={{ fontSize: '13px', padding: '8px 16px' }}>Export CSV</button>
                <button type="button" onClick={() => { void handleExport('excel'); }} className="btn btn-secondary" style={{ fontSize: '13px', padding: '8px 16px' }}>Export Excel</button>
                <button type="button" onClick={() => { void handleExport('pdf'); }} className="btn btn-primary" style={{ fontSize: '13px', padding: '8px 16px' }}>Export PDF</button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', color: '#ef4444', padding: '12px', borderRadius: '8px', marginBottom: '24px' }}>
            {error}
          </div>
        )}

        <SuperAdminWorkspaceBody
          activeTab={activeTab}
          loading={loading}
          theme={theme}
          selectedAdminId={selectedAdminId}
          setActiveTab={setActiveTab}
          stats={stats}
          users={users}
          videos={videos}
          admins={admins}
          clients={clients}
          authorAdmins={authorAdmins}
          adminForm={adminForm}
          setAdminForm={setAdminForm}
          adminClientsList={adminClientsList}
          loadingAdminClients={loadingAdminClients}
          setEditingAdmin={setEditingAdmin}
          setAdminCountry={setAdminCountry}
          setShowAdminModal={setShowAdminModal}
          setEditingClient={setEditingClient}
          setClientForm={setClientForm}
          setClientCountry={setClientCountry}
          setShowClientModal={setShowClientModal}
          handleEditClick={handleEditClick}
          handleToggleAdminStatus={handleToggleAdminStatus}
          handleDeleteAdmin={handleDeleteAdmin}
          handleAdminSubmit={handleAdminSubmit}
          handleEditClient={handleEditClient}
          handleDeleteClient={handleDeleteClient}
          handleAddAuthorAdminClick={handleAddAuthorAdminClick}
          handleEditAuthorAdminClick={handleEditAuthorAdminClick}
          handleToggleAuthorAdminStatus={handleToggleAuthorAdminStatus}
          handleDeleteAuthorAdmin={handleDeleteAuthorAdmin}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          filteredActivities={filteredActivities}
          adminLogFilters={adminLogFilters}
          setAdminLogFilters={setAdminLogFilters}
          fetchAdminLogs={fetchAdminLogs}
          adminLogs={adminLogs}
          api={api}
          fetchVideos={fetchVideos}
          moderationReports={moderationReports}
          fetchModerationData={fetchModerationData}
          showConfirmDelete={showConfirmDelete}
          showSuccess={showSuccess}
          showError={showError}
          plans={plans}
          setEditingPlan={setEditingPlan}
          setPlanForm={setPlanForm}
          setShowPlanModal={setShowPlanModal}
          fetchSubscriptionData={fetchSubscriptionData}
          subscriptions={subscriptions}
          selectedReportType={selectedReportType}
          setSelectedReportType={setSelectedReportType}
          fetchReportData={fetchReportData}
          reportData={reportData}
          reportLoading={reportLoading}
          serverMonitoring={serverMonitoring}
          systemAlerts={systemAlerts}
          securityMonitoring={securityMonitoring}
          settings={settings}
          setSettings={setSettings}
          t={t}
        />
      </div>

      <VideoReviewModal reviewVideo={reviewVideo} onClose={() => setReviewVideo(null)} />

      <AdminCrudModal
        show={showAdminModal}
        isMobile={isMobile}
        editingAdmin={editingAdmin}
        adminForm={adminForm}
        setAdminForm={setAdminForm}
        adminClientsList={adminClientsList}
        loadingAdminClients={loadingAdminClients}
        adminCountry={adminCountry}
        setAdminCountry={setAdminCountry}
        adminFormLoading={adminFormLoading}
        genders={genders}
        statesList={statesList}
        citiesList={citiesList}
        loadingStates={loadingStates}
        loadingCities={loadingCities}
        handleStateChange={handleStateChange}
        handleAdminSubmit={handleAdminSubmit}
        onClose={() => setShowAdminModal(false)}
      />

      <AuthorAdminCrudModal
        show={showAuthorAdminModal}
        isMobile={isMobile}
        editingAuthorAdmin={editingAuthorAdmin}
        authorAdminForm={authorAdminForm}
        setAuthorAdminForm={setAuthorAdminForm}
        dropdownClients={dropdownClients}
        clientAdminsList={clientAdminsList}
        loadingClientAdmins={loadingClientAdmins}
        fetchClientAdmins={fetchClientAdmins}
        setClientAdminsList={setClientAdminsList}
        authorAdminCountry={authorAdminCountry}
        setAuthorAdminCountry={setAuthorAdminCountry}
        authorAdminFormLoading={authorAdminFormLoading}
        genders={genders}
        statesList={statesList}
        citiesList={citiesList}
        loadingStates={loadingStates}
        loadingCities={loadingCities}
        fetchCities={fetchCities}
        handleAuthorAdminSubmit={handleAuthorAdminSubmit}
        onClose={() => setShowAuthorAdminModal(false)}
      />

      <ClientCrudModal
        show={showClientModal}
        isMobile={isMobile}
        editingClient={editingClient}
        clientForm={clientForm}
        setClientForm={setClientForm}
        clientCountry={clientCountry}
        setClientCountry={setClientCountry}
        clientFormLoading={clientFormLoading}
        statesList={statesList}
        citiesList={citiesList}
        loadingStates={loadingStates}
        loadingCities={loadingCities}
        fetchCities={fetchCities}
        handleClientSubmit={handleClientSubmit}
        onClose={() => setShowClientModal(false)}
      />

      <CategoryCrudModal
        show={showCategoryModal}
        editingCategory={editingCategory}
        categoryForm={categoryForm}
        setCategoryForm={setCategoryForm}
        handleCategorySubmit={handleCategorySubmit}
        onClose={() => setShowCategoryModal(false)}
      />

      <SubCategoryCrudModal
        show={showSubCategoryModal}
        editingSubCategory={editingSubCategory}
        subCategoryForm={subCategoryForm}
        setSubCategoryForm={setSubCategoryForm}
        categories={categories}
        existingSubCategoriesCount={subCategories.length}
        handleSubCategorySubmit={handleSubCategorySubmit}
        onClose={() => setShowSubCategoryModal(false)}
      />

      <AssignVideoModal
        show={showAssignModal}
        admins={admins}
        assignForm={assignForm}
        setAssignForm={setAssignForm}
        handleAssignSubmit={handleAssignSubmit}
        onClose={() => setShowAssignModal(false)}
      />

      <PlanCrudModal
        show={showPlanModal}
        editingPlan={editingPlan}
        planForm={planForm}
        setPlanForm={setPlanForm}
        api={api}
        onSaved={() => {
          setShowPlanModal(false);
          void fetchSubscriptionData();
        }}
        showSuccess={showSuccess}
        showError={showError}
        onClose={() => setShowPlanModal(false)}
      />

      <SuperAdminAlertModal
        customAlert={customAlert}
        onClose={() => {
          setCustomAlert((prev) => ({ ...prev, show: false }));
          if (customAlert.onConfirm) customAlert.onConfirm();
        }}
      />

      <SuperAdminConfirmModal
        confirmModal={confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, show: false }))}
        onConfirm={() => {
          const onConf = confirmModal.onConfirm;
          setConfirmModal((prev) => ({ ...prev, show: false }));
          if (onConf) onConf();
        }}
      />
    </div>
  );
};

export default SuperAdminDashboard;
