import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getCurrentUser } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { resolveInitialCountry } from '../components/InternationalPhoneInput';
import logoImg from '../assets/logo.png';
import LiveWebcasts from './LiveWebcasts';
import ThreeDLoader from '../components/ThreeDLoader';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

import {
  deduplicateSubCategories,
  exportAdminReportResponse,
  getAssignedAdminName,
  normalizeCategoryItem,
  normalizeSubCategoryItem,
  parseJsonPayload
} from './adminDashboard/adminHelpers';
import {
  dispatchAdminTabEffects,
  buildAdminMenuStructure,
  formatSecondsToTime,
  isAuthorAdminRole,
  readVideoDurationSeconds,
  uploadBatchChapterResources,
  uploadChapterResourceFile,
  uploadChapterThumbnailImage,
  uploadValidatedImageField,
  verifyFileModeration
} from './adminDashboard/adminMediaHelpers';
import {
  extractArrayPayload,
  extractValidCoursesFromResponse,
  extractValidVideosFromResponse,
  fetchAuthorAdminsTableData,
  fetchDropdownBundleFromApi,
  fetchMergedAdminsList,
  fetchMergedAuthorAdminOptions,
  matchCourseFormSelections,
  matchVideoFormSelections,
  preparePersonEditFormData,
  printReportTable,
  resolveSourceSettings,
  submitAuthorAdminWorkflow,
  submitBulkUserWorkflow,
  submitSubCategoryWorkflow,
  submitUserWorkflow
} from './adminDashboard/adminDataLoaders';
import {
  executeCourseSubmitWorkflow,
  executeDeleteCourseWorkflow,
  executeDeleteVideoWorkflow,
  executeVideoUploadWorkflow,
  loadCourseOrDraftForEdit,
  loadVideoForEditing,
  openAssignModalWorkflow,
  submitAssignWorkflow,
  uploadChapterVideoWithTranscript
} from './adminDashboard/adminContentWorkflows';
import CourseUploadSection from './adminDashboard/CourseUploadSection';
import VideoUploadSection from './adminDashboard/VideoUploadSection';
import { AllCoursesSection, UploadedVideosSection } from './adminDashboard/ContentTablesSection';
import OverviewSection from './adminDashboard/OverviewSection';
import {
  AdminSidebarNav,
  AnalyticsSection,
  AuthorAdminSection,
  CategoriesSection,
  CourseDraftsSection,
  DynamicUsersSection,
  FallbackModuleSection,
  MonitoringSection,
  ReportsSection,
  SettingsSection,
  SubCategoriesSection,
  UserActivityLogsSection,
  UsersAllSection
} from './adminDashboard/AdminManagementSections';
import {
  AlreadyAssignedModal,
  AssignModal,
  AuthorAdminModal,
  BulkUserModal,
  CategoryModal,
  ConfirmModal,
  CustomAlertModal,
  DuplicateConflictModal,
  ExcelValidationErrorModal,
  GlobalLoadingModal,
  MissingColumnsModal,
  ReviewVideoModal,
  SubCategoryModal,
  UserModal
} from './adminDashboard/AdminModals';

export { getUserStatusConfig, USER_STATUS_CONFIG } from '../components/PaginatedTable';
export {
  resolveMediaUrl,
  resolveThumbnailUrl,
  resolveVideoUrl,
  parseQuizFromApi
} from './adminDashboard/adminHelpers';

const DEFAULT_COUNTRY = { code: 'IN', dialCode: '+91', name: 'India', flag: '🇮🇳' };

const EMPTY_PERSON_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  mobile: '',
  gender: '',
  dob: '',
  state_id: '',
  state: '',
  city_id: '',
  city: '',
  zipcode: '',
  address: ''
};

const USER_GROWTH_SERIES = [
  { label: 'Jan', count: 120 },
  { label: 'Feb', count: 340 },
  { label: 'Mar', count: 680 },
  { label: 'Apr', count: 1000 }
];

const VIDEO_VIEWS_TREND = [
  { label: 'Mon', count: 240 },
  { label: 'Tue', count: 420 },
  { label: 'Wed', count: 380 },
  { label: 'Thu', count: 620 },
  { label: 'Fri', count: 540 },
  { label: 'Sat', count: 850 },
  { label: 'Sun', count: 980 }
];

const INITIAL_EXPANDED_SECTIONS = {
  Dashboard: true,
  'User Management': false,
  'Video Management': false,
  Analytics: false,
  'Revenue & Payments': false,
  Marketing: false,
  Engagement: false,
  Monitoring: false,
  'Content Moderation': false,
  Reports: false,
  Settings: false,
  Administration: false,
  'AI Insights': false
};

const GENDER_SORT_ORDER = { male: 1, female: 2, other: 3, others: 3 };

const sortGenderOptions = (list) => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const nameA = String(a.name || a.label || a.gender || a.id || '').trim().toLowerCase();
    const nameB = String(b.name || b.label || b.gender || b.id || '').trim().toLowerCase();
    const orderA = GENDER_SORT_ORDER[nameA] ?? 99;
    const orderB = GENDER_SORT_ORDER[nameB] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return nameA.localeCompare(nameB);
  });
};

const resolveTabLabel = ({ activeTab, editingVideo, editingCourse, visibleMenuStructure, t }) => {
  if (editingVideo) return t('admin.menu.video_edit', 'Edit Video');
  if (editingCourse) return t('admin.menu.course_edit', 'Edit Course');
  for (const section of visibleMenuStructure) {
    if ((section.title === 'Author Management' || section.title === 'Author Admin') && activeTab === 'author_admin') {
      return t('admin.menu.author_admin', 'Author Management');
    }
    const item = section.items.find((i) => i.id === activeTab);
    if (item) return t(`admin.menu.${item.id}`, item.label);
  }
  if (activeTab === 'author_admin') return t('admin.menu.author_admin', 'Author Management');
  if (activeTab === 'users_all') return t('admin.menu.users_all', 'Users');
  if (activeTab === 'rep_export') return t('admin.menu.reports', 'Reports');
  return t(`admin.menu.${activeTab}`, activeTab.replaceAll('_', ' '));
};

const clearEndUserAuth = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  window.location.href = '#/login';
};

const isFallbackModuleTab = (activeTab) => {
  const knownTabs = new Set([
    'overview',
    'author_admin',
    'live_webcasts',
    'video_upload',
    'video_edit',
    'video_all',
    'course_upload',
    'course_all',
    'course_draft',
    'categories',
    'sub_categories',
    'realtime',
    'rep_export'
  ]);
  if (knownTabs.has(activeTab)) return false;
  if (activeTab.startsWith('users_') || activeTab.startsWith('mon_') || activeTab.startsWith('set_')) return false;
  return !activeTab.includes('analytics');
};

const AdminTopBar = ({ justContent, tabLabel, t, activeTab, onExport }) => {
  if (justContent) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '16px' }}>
      <div>
        <h1 style={{ fontSize: '28px', fontWeight: 800 }}>{tabLabel}</h1>
        <p style={{ color: 'var(--text-secondary)' }}>{t('admin.welcomeHub', 'Welcome to the Admin Command Control center.')}</p>
      </div>
      {activeTab === 'rep_export' && (
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => { void onExport('csv'); }} className="btn btn-secondary" style={{ fontSize: '13px', padding: '8px 16px' }}>
            {t('admin.exportCsv', 'Export CSV')}
          </button>
          <button type="button" onClick={() => { void onExport('excel'); }} className="btn btn-secondary" style={{ fontSize: '13px', padding: '8px 16px' }}>
            {t('admin.exportExcel', 'Export Excel')}
          </button>
          <button type="button" onClick={() => { void onExport('pdf'); }} className="btn btn-primary" style={{ fontSize: '13px', padding: '8px 16px' }}>
            {t('admin.exportPdf', 'Export PDF')}
          </button>
        </div>
      )}
    </div>
  );
};

const AdminCatalogAndUserTabViews = (props) => {
  const { activeTab, isAuthorAdminUser, theme } = props;
  return (
    <>
      {activeTab === 'overview' && (
        <OverviewSection
          t={props.t}
          stats={props.stats}
          users={props.users}
          courses={props.courses}
          myVideos={props.myVideos}
          userAnalytics={null}
          contentAnalytics={null}
          userGrowthData={USER_GROWTH_SERIES}
          videoViewsTrend={VIDEO_VIEWS_TREND}
        />
      )}
      {activeTab === 'author_admin' && (
        <AuthorAdminSection
          authorAdmins={props.authorAdmins}
          handleAddAuthorAdminClick={props.handleAddAuthorAdminClick}
          handleEditAuthorAdminClick={props.handleEditAuthorAdminClick}
          handleToggleAuthorAdminStatus={props.handleToggleAuthorAdminStatus}
          handleDeleteAuthorAdmin={props.handleDeleteAuthorAdmin}
        />
      )}
      {activeTab === 'users_all' && (
        <UsersAllSection
          t={props.t}
          users={props.users}
          userStatusFilter={props.userStatusFilter}
          setUserStatusFilter={props.setUserStatusFilter}
          isAuthorAdminUser={isAuthorAdminUser}
          setEditingUser={props.setEditingUser}
          setUserForm={props.setUserForm}
          setUserCountry={props.setUserCountry}
          defaultCountry={DEFAULT_COUNTRY}
          setShowUserModal={props.setShowUserModal}
          setBulkFile={props.setBulkFile}
          setBulkFileError={props.setBulkFileError}
          setShowBulkUserModal={props.setShowBulkUserModal}
          handleEditClick={props.handleEditClick}
          handleToggleUserStatus={props.handleToggleUserStatus}
        />
      )}
      {activeTab === 'categories' && !isAuthorAdminUser && (
        <CategoriesSection
          theme={theme}
          categories={props.categories}
          setEditingCategory={props.setEditingCategory}
          setCategoryForm={props.setCategoryForm}
          setShowCategoryModal={props.setShowCategoryModal}
          handleDeleteCategory={props.handleDeleteCategory}
        />
      )}
      {activeTab === 'sub_categories' && !isAuthorAdminUser && (
        <SubCategoriesSection
          theme={theme}
          categories={props.categories}
          subCategories={props.subCategories}
          fetchCategories={props.fetchCategories}
          setEditingSubCategory={props.setEditingSubCategory}
          setSubCategoryForm={props.setSubCategoryForm}
          setShowSubCategoryModal={props.setShowSubCategoryModal}
          handleDeleteSubCategory={props.handleDeleteSubCategory}
        />
      )}
      {activeTab.startsWith('users_') && activeTab !== 'users_logs' && activeTab !== 'users_all' && (
        <DynamicUsersSection
          activeTab={activeTab}
          users={props.users}
          handleUnblockUser={props.handleUnblockUser}
          handleEditClick={props.handleEditClick}
          handleToggleUserStatus={props.handleToggleUserStatus}
        />
      )}
      {activeTab === 'users_logs' && <UserActivityLogsSection userLogs={props.userLogs} />}
    </>
  );
};

const AdminContentAndSystemTabViews = (props) => {
  const { activeTab, theme } = props;
  return (
    <>
      {activeTab === 'live_webcasts' && (
        <div className="animate-fade-in" style={{ width: '100%' }}>
          <LiveWebcasts theme={theme} />
        </div>
      )}
      {(activeTab === 'video_upload' || activeTab === 'video_edit') && (
        <VideoUploadSection {...props.videoUploadProps} />
      )}
      {activeTab === 'course_upload' && <CourseUploadSection {...props.courseUploadProps} />}
      {activeTab === 'video_all' && <UploadedVideosSection {...props.uploadedVideosProps} />}
      {activeTab === 'course_all' && <AllCoursesSection {...props.allCoursesProps} />}
      {activeTab === 'course_draft' && (
        <CourseDraftsSection
          courseDrafts={props.courseDrafts}
          hideAssignAdminColumn={props.hideAssignAdminColumn}
          handleUploadDraft={props.handleUploadDraft}
          handleDeleteCourseDraft={props.handleDeleteCourseDraft}
        />
      )}
      {(activeTab.includes('analytics') || activeTab.startsWith('analytics_')) && (
        <AnalyticsSection
          userAnalytics={null}
          userGrowthData={USER_GROWTH_SERIES}
          engagementAnalytics={null}
          streamingAnalytics={null}
          stats={props.stats}
        />
      )}
      {activeTab === 'rep_export' && (
        <ReportsSection
          adminReportType={props.adminReportType}
          setAdminReportType={props.setAdminReportType}
          adminReportData={props.adminReportData}
        />
      )}
      {(activeTab === 'realtime' || activeTab.startsWith('mon_')) && (
        <MonitoringSection serverMonitoring={props.serverMonitoring} liveStreams={[]} />
      )}
      {activeTab.startsWith('set_') && (
        <SettingsSection
          activeTab={activeTab}
          settings={props.settings}
          setSettings={props.setSettings}
          showSuccess={props.showSuccess}
        />
      )}
      {isFallbackModuleTab(activeTab) && <FallbackModuleSection activeTab={activeTab} showSuccess={props.showSuccess} />}
    </>
  );
};

const AdminTabViews = (props) => (
  <>
    <AdminCatalogAndUserTabViews {...props} />
    <AdminContentAndSystemTabViews {...props} />
  </>
);

const AdminDashboard = ({ isSidebarOpen, toggleSidebar, theme, activeTabOverride, justContent, selectedAdminId, onTabChange }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState(activeTabOverride || 'overview');

  const currentUser = getCurrentUser();
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isSuperAdminView = Boolean(justContent || isSuperAdmin || currentUser?.role_id === 1);
  const isAuthorAdminUser = isAuthorAdminRole(currentUser);
  const hideAssignAdminColumn = Boolean(isSuperAdminView || isAuthorAdminUser);
  const isRegularAdmin = !isSuperAdminView && !isAuthorAdminUser;

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 992);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [error, setError] = useState('');
  const [customAlert, setCustomAlert] = useState({ show: false, title: '', message: '', type: 'error', buttonText: 'OK' });

  const isFetchingDashboardRef = useRef(false);
  const lastFetchedDashboardRef = useRef(null);
  const isFetchingCoursesRef = useRef(false);
  const lastFetchedCoursesRef = useRef(null);

  const [expandedSections, setExpandedSections] = useState(INITIAL_EXPANDED_SECTIONS);
  const [reviewVideo, setReviewVideo] = useState(null);

  const [userCountry, setUserCountry] = useState(DEFAULT_COUNTRY);
  const [users, setUsers] = useState([]);
  const [userLogs, setUserLogs] = useState([]);
  const [userForm, setUserForm] = useState(EMPTY_PERSON_FORM);
  const [editingUser, setEditingUser] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showBulkUserModal, setShowBulkUserModal] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkFileError, setBulkFileError] = useState('');
  const [bulkUploading, setBulkUploading] = useState(false);
  const [missingColumnsList, setMissingColumnsList] = useState([]);
  const [showMissingColumnsModal, setShowMissingColumnsModal] = useState(false);
  const [excelDataErrorsList, setExcelDataErrorsList] = useState([]);
  const [showExcelValidationErrorModal, setShowExcelValidationErrorModal] = useState(false);
  const [duplicateConflictModal, setDuplicateConflictModal] = useState({ show: false, type: '', title: '', message: '', items: [] });
  const [userFormLoading, setUserFormLoading] = useState(false);
  const [genders, setGenders] = useState([]);
  const [statesList, setStatesList] = useState([]);
  const [citiesList, setCitiesList] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [userStatusFilter, setUserStatusFilter] = useState('all');

  const [categories, setCategories] = useState([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' });

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({ itemType: 'video', itemId: '', title: '', assignedAdminId: '' });
  const [authorAdminsList, setAuthorAdminsList] = useState([]);
  const [loadingAuthorAdmins, setLoadingAuthorAdmins] = useState(false);
  const [assignSearchQuery, setAssignSearchQuery] = useState('');
  const [showAlreadyAssignedModal, setShowAlreadyAssignedModal] = useState(false);
  const [alreadyAssignedAdminName, setAlreadyAssignedAdminName] = useState('');
  const [alreadyAssignedItemType, setAlreadyAssignedItemType] = useState('video');
  const [pendingAssignItem, setPendingAssignItem] = useState(null);
  const [quizTypesList, setQuizTypesList] = useState([
    { id: '1', name: 'Multiple Choice(MCQ)' },
    { id: '2', name: 'True or False' },
    { id: '3', name: 'Fill in the Blank' }
  ]);
  const loadingQuizTypes = false;

  const [subCategories, setSubCategories] = useState([]);
  const lastFetchedSubCatIdRef = useRef(null);
  const isFetchingSubCategoriesRef = useRef(null);
  const [showSubCategoryModal, setShowSubCategoryModal] = useState(false);
  const [editingSubCategory, setEditingSubCategory] = useState(null);
  const [subCategoryForm, setSubCategoryForm] = useState({ id: '', cat_id: '', name: '', description: '' });

  const [authorAdminCountry, setAuthorAdminCountry] = useState(DEFAULT_COUNTRY);
  const [authorAdmins, setAuthorAdmins] = useState([]);
  const [showAuthorAdminModal, setShowAuthorAdminModal] = useState(false);
  const [editingAuthorAdmin, setEditingAuthorAdmin] = useState(null);
  const [authorAdminFormLoading, setAuthorAdminFormLoading] = useState(false);
  const [authorAdminForm, setAuthorAdminForm] = useState(EMPTY_PERSON_FORM);

  const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', confirmText: 'Delete', onConfirm: null });
  const [editingVideo, setEditingVideo] = useState(null);
  const [visibilities, setVisibilities] = useState([]);
  const [levels, setLevels] = useState([]);
  const [videoSubTab, setVideoSubTab] = useState('assigned');
  const [assignedVideos, setAssignedVideos] = useState([]);
  const [myPersonalVideos, setMyPersonalVideos] = useState([]);
  const [courseSubTab, setCourseSubTab] = useState('assigned');
  const [assignedCourses, setAssignedCourses] = useState([]);
  const [myPersonalCourses, setMyPersonalCourses] = useState([]);

  const [uploadForm, setUploadForm] = useState({
    title: '',
    description: '',
    category: '',
    subCategory: '',
    tags: '',
    visibility: '',
    planId: '',
    languageId: '',
    adminId: '',
    uploadForClient: true,
    videoSource: 2
  });

  const lastFetchedVideosRef = useRef(null);
  const isFetchingVideosRef = useRef(false);
  const [loadingSubCategories, setLoadingSubCategories] = useState(false);
  const [plans, setPlans] = useState([]);
  const loadingPlans = false;
  const [languages, setLanguages] = useState([]);
  const loadingLanguages = false;
  const [adminsList, setAdminsList] = useState([]);
  const [loadingAdminsList, setLoadingAdminsList] = useState(false);
  const isFetchingAdminsListRef = useRef(false);
  const adminsListPromiseRef = useRef(null);
  const isFetchingAuthorAdminsListRef = useRef(false);
  const authorAdminsPromiseRef = useRef(null);
  const isFetchingDropdownDataRef = useRef(false);
  const lastFetchedDropdownRef = useRef(null);
  const dropdownPromiseRef = useRef(null);
  const isFetchingStatesRef = useRef(false);
  const isFetchingGendersRef = useRef(false);

  const [videoFile, setVideoFile] = useState(null);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState(null);
  const [videoFileError, setVideoFileError] = useState('');
  const [thumbFileError, setThumbFileError] = useState('');
  const [previewTab, setPreviewTab] = useState('video');
  const [uploadProgress, setUploadProgress] = useState('');
  const [myVideos, setMyVideos] = useState([]);

  const [courses, setCourses] = useState([]);
  const [courseDrafts, setCourseDrafts] = useState([]);
  const isFetchingCourseDraftsRef = useRef(false);
  const lastFetchedCourseDraftRef = useRef(null);
  const courseTranscriptsRef = useRef({});
  const isNavigatingFromDraftRef = useRef(false);
  const uploadingDraftIdRef = useRef(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [isCourseViewOnly, setIsCourseViewOnly] = useState(false);

  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    category: '',
    subCategory: '',
    languageId: '',
    instructor: '',
    author_id: '',
    level: 'Beginner',
    tags: '',
    totalChapters: '',
    visibility: '',
    adminId: '',
    uploadForClient: true,
    videoSource: 2
  });

  const [chapters, setChapters] = useState([]);
  const [courseThumbnailUrl, setCourseThumbnailUrl] = useState('');
  const [courseBannerUrl, setCourseBannerUrl] = useState('');
  const [courseThumbnailPreview, setCourseThumbnailPreview] = useState(null);
  const [courseBannerPreview, setCourseBannerPreview] = useState(null);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);

  const [serverMonitoring, setServerMonitoring] = useState(null);
  const [settings, setSettings] = useState({});
  const [adminReportType, setAdminReportType] = useState('course_analytics');
  const [adminReportData, setAdminReportData] = useState([]);
  const adminEffectsRef = useRef({});

  const showError = (message, onConfirm = null) => {
    toast.error(message);
    setCustomAlert({ show: true, title: 'Oops!', message, type: 'error', buttonText: 'Try Again', onConfirm });
  };

  const showSuccess = (message, onConfirm = null) => {
    toast.success(message);
    setCustomAlert({ show: true, title: 'Success!', message, type: 'success', buttonText: 'Continue', onConfirm });
  };

  const showConfirmDelete = (message, onConfirm) => {
    setConfirmModal({ show: true, title: 'Confirm Delete', message, confirmText: 'Delete', onConfirm });
  };

  const verifyFileContent = (file) => verifyFileModeration(file, setCustomAlert);

  const resetVideoFormToDefault = () => {
    setEditingVideo(null);
    setVideoFile(null);
    setThumbnailFile(null);
    setThumbPreviewUrl(null);
    setVideoPreviewUrl(null);
    setVideoFileError('');
    setThumbFileError('');
    const vInput = document.getElementById('videoInput');
    if (vInput) vInput.value = '';
    const tInput = document.getElementById('thumbInput');
    if (tInput) tInput.value = '';
    setUploadForm({
      title: '',
      description: '',
      category: categories[0]?.id || '',
      subCategory: '',
      tags: '',
      visibility: visibilities[0]?.id || '',
      planId: plans[0]?.id || '',
      languageId: languages[0]?.id || languages[0]?.language_id || '',
      adminId: isSuperAdmin && selectedAdminId ? selectedAdminId : '',
      uploadForClient: true
    });
  };

  const resetCourseFormToDefault = () => {
    uploadingDraftIdRef.current = null;
    lastFetchedSubCatIdRef.current = null;
    setEditingCourse(null);
    setIsCourseViewOnly(false);
    setCourseForm({
      title: '',
      description: '',
      category: categories[0]?.id || '',
      subCategory: '',
      languageId: languages[0]?.id || languages[0]?.language_id || '',
      instructor: '',
      level: levels[0]?.id || levels[0]?.level || '1',
      tags: '',
      totalChapters: '',
      visibility: visibilities[0]?.id || '',
      adminId: isSuperAdmin && selectedAdminId ? selectedAdminId : '',
      uploadForClient: true
    });
    setChapters([]);
    setCourseThumbnailUrl('');
    setCourseBannerUrl('');
    setCourseThumbnailPreview(null);
    setCourseBannerPreview(null);
  };

  const changeTab = (newTab) => {
    if (newTab === 'video_upload') {
      resetVideoFormToDefault();
    }
    setActiveTab(newTab);
    if (typeof onTabChange === 'function') {
      onTabChange(newTab);
    }
  };

  const currentUserId = currentUser?.id;
  const currentUserRole = currentUser?.role;
  const currentUserRoleId = currentUser?.role_id;
  const hasCurrentUser = Boolean(currentUser);

  useEffect(() => {
    if (!hasCurrentUser) return undefined;
    const userRole = String(currentUserRole || currentUserRoleId || '').toLowerCase();
    if (userRole === 'user' || userRole === 'student' || userRole === 'end_user') {
      toast.error('Access Denied: End users cannot log into the Admin Portal.');
      showError('Access Denied: End users cannot log into the Admin Portal.', clearEndUserAuth);
      const timer = setTimeout(clearEndUserAuth, 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [hasCurrentUser, currentUserId, currentUserRole, currentUserRoleId]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(thumbnailFile);
    setThumbPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);

  useEffect(() => {
    if (!videoFile) {
      setVideoPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  const isVisibilityPrivate = (visValue = uploadForm.visibility) => {
    const visText = String(visValue || '').toLowerCase();
    const selectedVisObj = visibilities.find(
      (v) => v.id?.toString() === visValue?.toString() || v.name?.toString().toLowerCase() === visText
    );
    const objPrivate =
      selectedVisObj &&
      (selectedVisObj.name?.toLowerCase() === 'private' ||
        selectedVisObj.visibility?.toString().toLowerCase() === 'private' ||
        ['private', '2'].includes(String(selectedVisObj.id || '').toLowerCase()));
    return Boolean(objPrivate || (visValue && (visText === 'private' || visText === '2')));
  };

  const fetchMonitoringData = async () => {
    try {
      const s = await api.monitoring.getServer();
      setServerMonitoring(s);
      await api.monitoring.getSecurity();
      await api.monitoring.getAlerts();
    } catch (err) {
      logger.error('Failed to load monitoring data:', err);
    }
  };

  const fetchSettingsData = async () => {
    try {
      const s = await api.settings.get();
      setSettings(s);
    } catch (err) {
      logger.error('Failed to load settings data:', err);
    }
  };

  const fetchAdminReport = async (reportType = adminReportType) => {
    try {
      const res = await api.reports.getAdminReport(reportType);
      if (Array.isArray(res)) {
        setAdminReportData(res);
      } else if (Array.isArray(res?.data)) {
        setAdminReportData(res.data);
      } else if (res && typeof res === 'object') {
        const arr = Object.values(res).find((v) => Array.isArray(v));
        setAdminReportData(arr || [res]);
      } else {
        setAdminReportData([]);
      }
    } catch (err) {
      logger.error('Failed to fetch admin report:', err);
      setAdminReportData([]);
    }
  };

  const handleExport = async (format) => {
    try {
      const res = await api.reports.getAdminReport(adminReportType, { type: 'Report', export_type: format, format });
      if (exportAdminReportResponse(res, format, adminReportType, adminReportData)) {
        return;
      }
      const exportList = extractArrayPayload(res);
      const listToPrint = exportList.length > 0 ? exportList : adminReportData;
      if (listToPrint?.length > 0 && format === 'pdf' && printReportTable(adminReportType, listToPrint)) {
        return;
      }
      showError('No details available');
    } catch (err) {
      logger.error('Failed to export report:', err);
      showError('No details available');
    }
  };

  const fetchDashboardData = async (formStep = 'overview') => {
    const key = `${formStep}`;
    if (isFetchingDashboardRef.current) return;
    if (lastFetchedDashboardRef.current === key && formStep === 'overview' && stats) return;

    isFetchingDashboardRef.current = true;
    lastFetchedDashboardRef.current = key;
    if (!stats) setLoading(true);

    try {
      const data = await api.dashboard.getAdmin(formStep);
      setStats(data);
    } catch (err) {
      if (err.status === 403 || err.statusCode === 403 || err.isForbidden || err.response?.status === 403) {
        navigate('/unauthorized', { replace: true });
        return;
      }
      setError('Failed to load admin dashboard data');
    } finally {
      isFetchingDashboardRef.current = false;
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    setUsers([]);
    try {
      if (activeTab === 'users_blocked') {
        const data = await api.users.listBlocked();
        setUsers(Array.isArray(data) ? data : []);
      } else if (activeTab === 'users_logs') {
        const data = await api.users.getUserLogs();
        setUserLogs(Array.isArray(data) ? data : []);
      } else {
        const data = await api.users.list();
        setUsers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      logger.error('Failed to fetch users:', err);
      setUsers([]);
      setUserLogs([]);
    }
  };

  const fetchGenders = async () => {
    if (genders.length > 0 || isFetchingGendersRef.current) return genders;
    isFetchingGendersRef.current = true;
    try {
      const res = await api.users.getGender();
      let list = [];
      if (Array.isArray(res)) list = res.map((item) => item.json || item);
      else if (Array.isArray(res?.data)) list = res.data.map((item) => item.json || item);
      else if (res && typeof res === 'object') {
        const arrayProp = Object.values(res).find((val) => Array.isArray(val));
        if (arrayProp) list = arrayProp.map((item) => item.json || item);
      }
      const sorted = sortGenderOptions(list);
      setGenders(sorted);
      return sorted;
    } catch (err) {
      logger.error('Failed to fetch user genders:', err);
      setGenders([]);
      return [];
    } finally {
      isFetchingGendersRef.current = false;
    }
  };

  const fetchStates = async () => {
    if (statesList.length > 0 || isFetchingStatesRef.current) return statesList;
    isFetchingStatesRef.current = true;
    setLoadingStates(true);
    try {
      const res = await api.vdcategories.getStates();
      const list = Array.isArray(res) ? res : (res?.data || res?.result || []);
      const formatted = list.map((item) => ({
        id: String(item.state_id || item.id || item.stat_id),
        name: item.name || item.state_name || item.title || item.state
      }));
      setStatesList(formatted);
      return formatted;
    } catch (err) {
      logger.error('Failed to fetch states:', err);
      return [];
    } finally {
      isFetchingStatesRef.current = false;
      setLoadingStates(false);
    }
  };

  const fetchCities = async (stateId) => {
    if (!stateId) {
      setCitiesList([]);
      return [];
    }
    setLoadingCities(true);
    try {
      const res = await api.vdcategories.getCity(stateId);
      const list = Array.isArray(res) ? res : (res?.data || res?.result || []);
      const formatted = list.map((item) => ({
        id: String(item.city_id || item.id),
        name: item.name || item.city_name || item.title || item.city
      }));
      setCitiesList(formatted);
      return formatted;
    } catch (err) {
      logger.error('Failed to fetch cities:', err);
      setCitiesList([]);
      return [];
    } finally {
      setLoadingCities(false);
    }
  };

  const fetchAllSubCategories = async () => {
    setLoadingSubCategories(true);
    try {
      const res = await api.vdcategories.listAllSubCategories();
      const rawSubCats = extractArrayPayload(res);
      const uniqueSubCats = deduplicateSubCategories(rawSubCats.map((item) => normalizeSubCategoryItem(item)));
      setSubCategories(uniqueSubCats);
      return uniqueSubCats;
    } catch (err) {
      logger.error('Failed to fetch all sub categories:', err);
      setSubCategories([]);
      return [];
    } finally {
      setLoadingSubCategories(false);
    }
  };

  const fetchSubCategories = async (categoryId = null, clientId = null, uploadType = null, videoSource = null, type = null) => {
    if (!categoryId) {
      setSubCategories([]);
      lastFetchedSubCatIdRef.current = null;
      return [];
    }
    let targetId = String(categoryId).trim();
    const targetCatStr = targetId.toLowerCase();
    const foundCat = categories.find(
      (c) => String(c.id).toLowerCase() === targetCatStr || String(c.name || c.category || c.category_name || c.title || '').trim().toLowerCase() === targetCatStr
    );
    if (foundCat) targetId = String(foundCat.id);
    if (!targetId) return [];

    const currentType = type || (activeTab === 'course_upload' || editingCourse ? 'course' : 'video');
    const activeForm = currentType === 'course' ? courseForm : uploadForm;
    const { effectiveUploadType, effectiveVideoSource } = resolveSourceSettings(activeForm, isSuperAdmin, isVisibilityPrivate, uploadType, videoSource);

    const uploadKey = effectiveUploadType === null ? 'none' : String(Number(effectiveUploadType));
    const sourceKey = effectiveVideoSource === null ? 'none' : String(effectiveVideoSource);
    const refKey = `${targetId}_${clientId || ''}_${uploadKey}_${sourceKey}_${currentType}`;
    if (lastFetchedSubCatIdRef.current === refKey || isFetchingSubCategoriesRef.current === refKey) {
      return subCategories;
    }

    isFetchingSubCategoriesRef.current = refKey;
    lastFetchedSubCatIdRef.current = refKey;
    setLoadingSubCategories(true);
    try {
      const res = await api.vdcategories.getSubCategories(targetId, clientId, effectiveUploadType, effectiveVideoSource, currentType);
      const subCats = extractArrayPayload(res).map((item) => normalizeSubCategoryItem(item));
      setSubCategories(subCats);
      return subCats;
    } catch (err) {
      logger.error('Failed to fetch sub categories:', err);
      setSubCategories([]);
      return [];
    } finally {
      setLoadingSubCategories(false);
      isFetchingSubCategoriesRef.current = null;
    }
  };

  const fetchCategories = async (clientId = null, uploadType = null, videoSource = null) => {
    try {
      const data = await api.vdcategories.getCategories(clientId, uploadType, videoSource);
      const normalizedList = extractArrayPayload(data).map((item) => normalizeCategoryItem(item));
      setCategories(normalizedList);
      return normalizedList;
    } catch (err) {
      logger.error('Failed to fetch categories:', err);
      showError(err.message || 'Failed to load categories');
      setCategories([]);
      return [];
    }
  };

  const fetchAuthorAdmins = async () => {
    try {
      const list = await fetchAuthorAdminsTableData(api);
      setAuthorAdmins(list);
    } catch (err) {
      logger.error('Failed to fetch author admins:', err);
      setAuthorAdmins([]);
    }
  };

  const fetchAuthorAdminsList = async (force = false) => {
    if (!force && authorAdminsList?.length > 0) return authorAdminsList;
    if (authorAdminsPromiseRef.current) return authorAdminsPromiseRef.current;
    if (isFetchingAuthorAdminsListRef.current) return authorAdminsList;
    isFetchingAuthorAdminsListRef.current = true;
    setLoadingAuthorAdmins(true);

    const promise = (async () => {
      try {
        const mapped = await fetchMergedAuthorAdminOptions(api);
        setAuthorAdminsList(mapped);
        return mapped;
      } catch (err) {
        logger.error('Failed to fetch author admins list:', err);
        return [];
      } finally {
        isFetchingAuthorAdminsListRef.current = false;
        setLoadingAuthorAdmins(false);
        authorAdminsPromiseRef.current = null;
      }
    })();

    authorAdminsPromiseRef.current = promise;
    return promise;
  };

  const fetchAdminsList = async (force = false) => {
    if (!force && adminsList?.length > 0) return adminsList;
    if (adminsListPromiseRef.current) return adminsListPromiseRef.current;
    if (isFetchingAdminsListRef.current) return adminsList;
    isFetchingAdminsListRef.current = true;
    setLoadingAdminsList(true);

    const promise = (async () => {
      try {
        const admList = await fetchMergedAdminsList(api);
        setAdminsList(admList);
        return admList;
      } catch (err) {
        logger.error('Failed to fetch admins list:', err);
        setAdminsList([]);
        return [];
      } finally {
        isFetchingAdminsListRef.current = false;
        setLoadingAdminsList(false);
        adminsListPromiseRef.current = null;
      }
    })();

    adminsListPromiseRef.current = promise;
    return promise;
  };

  const applyDropdownDefaultsForCreate = ({ bundle, clientId, type, effectiveUploadType, effectiveVideoSource }) => {
    const firstCatId = bundle.normalizedCats[0]?.id || '';
    const firstLangId = bundle.normalizedLangs[0]?.id || '';
    const firstVisId = bundle.normalizedVis[0]?.id || '';
    const targetFormCat = type === 'course' ? courseForm.category : uploadForm.category;
    const targetCatLower = String(targetFormCat || '').trim().toLowerCase();
    const foundCat = targetFormCat
      ? bundle.normalizedCats.find((c) => String(c.id).toLowerCase() === targetCatLower || String(c.name || '').trim().toLowerCase() === targetCatLower)
      : null;
    const resolvedCat = foundCat ? String(foundCat.id) : (firstCatId || targetFormCat);

    if (type === 'course') {
      setCourseForm((prev) => ({
        ...prev,
        category: resolvedCat,
        language: prev.language || firstLangId,
        visibility: prev.visibility || firstVisId,
        level: prev.level || bundle.rawObj.levels?.[0]?.id || 'Beginner'
      }));
    } else {
      setUploadForm((prev) => ({
        ...prev,
        category: resolvedCat,
        languageId: prev.languageId || firstLangId,
        visibility: prev.visibility || firstVisId
      }));
    }
    if (resolvedCat) {
      void fetchSubCategories(resolvedCat, clientId, effectiveUploadType, effectiveVideoSource);
    }
  };

  const loadDropdownBundleSafe = async ({ clientId, type, isEdit, effectiveUploadType, effectiveVideoSource }) => {
    try {
      const bundle = await fetchDropdownBundleFromApi({ api, clientId, type, effectiveUploadType, effectiveVideoSource, showError });
      if (!bundle) return [];

      setCategories(bundle.normalizedCats);
      setLanguages(bundle.normalizedLangs);
      setVisibilities(bundle.normalizedVis);
      if (bundle.normalizedLevels) setLevels(bundle.normalizedLevels);
      if (bundle.normalizedPlans.length > 0) setPlans(bundle.normalizedPlans);
      if (bundle.normalizedQuizTypes) setQuizTypesList(bundle.normalizedQuizTypes);
      if (bundle.admins) setAdminsList(bundle.admins);
      else void fetchAdminsList();
      if (bundle.mappedAuthors) setAuthorAdminsList(bundle.mappedAuthors);
      else void fetchAuthorAdminsList();

      if (!isEdit) {
        applyDropdownDefaultsForCreate({ bundle, clientId, type, effectiveUploadType, effectiveVideoSource });
      }
      return {
        categories: bundle.normalizedCats,
        languages: bundle.normalizedLangs,
        visibilities: bundle.normalizedVis,
        levels: bundle.rawObj.levels,
        plans: bundle.normalizedPlans
      };
    } catch (err) {
      logger.error('Failed to fetch dropdown data with client:', err);
      try {
        const directCats = await api.vdcategories.getCategories(clientId, effectiveUploadType, effectiveVideoSource);
        const rawDirect = extractArrayPayload(directCats);
        if (rawDirect.length > 0) {
          const normalizedFallback = rawDirect.map((item) => normalizeCategoryItem(item));
          setCategories(normalizedFallback);
          return { categories: normalizedFallback };
        }
      } catch (fbErr) {
        logger.error('Direct fallback categories fetch also failed:', fbErr);
      }
      showError(err.message || 'Failed to load category dropdown options. Please refresh or try again.');
      return [];
    } finally {
      isFetchingDropdownDataRef.current = false;
      dropdownPromiseRef.current = null;
    }
  };

  const fetchDropdownDataWithClient = async (clientId = null, type = null, isEdit = false, force = false, uploadType = null, videoSource = null) => {
    const formObj = type === 'course' ? courseForm : uploadForm;
    const { effectiveUploadType, effectiveVideoSource } = resolveSourceSettings(formObj, isSuperAdmin, isVisibilityPrivate, uploadType, videoSource);

    const uploadKey = effectiveUploadType === null ? 'none' : String(Number(effectiveUploadType));
    const sourceKey = effectiveVideoSource === null ? 'none' : String(effectiveVideoSource);
    const refKey = `${clientId || 'default'}_${type || 'default'}_${isEdit ? '1' : '0'}_${uploadKey}_${sourceKey}`;

    if (!force && lastFetchedDropdownRef.current === refKey && categories.length > 0) {
      return { categories, languages, visibilities, levels, plans };
    }
    if (dropdownPromiseRef.current && isFetchingDropdownDataRef.current === refKey) {
      return dropdownPromiseRef.current;
    }
    if (isFetchingDropdownDataRef.current === refKey) return [];

    isFetchingDropdownDataRef.current = refKey;
    lastFetchedDropdownRef.current = refKey;
    const promise = loadDropdownBundleSafe({ clientId, type, isEdit, effectiveUploadType, effectiveVideoSource });
    dropdownPromiseRef.current = promise;
    return promise;
  };

  const handleToggleUploadForClient = async (checked) => {
    const currentVis = uploadForm.visibility;
    setCategories([]);
    setSubCategories([]);
    lastFetchedSubCatIdRef.current = null;
    lastFetchedDropdownRef.current = null;
    isFetchingDropdownDataRef.current = false;

    if (!checked) {
      setUploadForm((prev) => ({ ...prev, uploadForClient: false, videoSource: 1, category: '', subCategory: '', visibility: currentVis }));
      void fetchDropdownDataWithClient(null, 'video', false, true, false, 1);
      return;
    }

    if (adminsList.length === 0) {
      await fetchAdminsList();
    }
    const targetClientId = String(uploadForm.adminId || '').trim();
    setUploadForm((prev) => ({
      ...prev,
      uploadForClient: true,
      videoSource: 2,
      adminId: prev.adminId || '',
      category: '',
      subCategory: '',
      visibility: currentVis
    }));
    void fetchDropdownDataWithClient(targetClientId && targetClientId !== '0' ? targetClientId : null, 'video', false, true, true, 2);
  };

  const handleToggleCourseUploadForClient = async (checked) => {
    const currentVis = courseForm.visibility;
    setCategories([]);
    setSubCategories([]);
    lastFetchedSubCatIdRef.current = null;
    lastFetchedDropdownRef.current = null;
    isFetchingDropdownDataRef.current = false;

    if (!checked) {
      setCourseForm((prev) => ({ ...prev, uploadForClient: false, videoSource: 1, category: '', subCategory: '', visibility: currentVis }));
      void fetchDropdownDataWithClient(null, 'course', false, true, false, 1);
      return;
    }

    const admList = adminsList.length === 0 ? await fetchAdminsList() : adminsList;
    const firstAdmId = Array.isArray(admList) && admList.length > 0 ? (admList[0].id || admList[0].alpha_id || admList[0].admin_id) : courseForm.adminId;
    const targetClientId = String(courseForm.adminId || firstAdmId || '').trim();
    setCourseForm((prev) => ({
      ...prev,
      uploadForClient: true,
      videoSource: 2,
      adminId: prev.adminId || String(firstAdmId || ''),
      category: '',
      subCategory: '',
      visibility: currentVis
    }));
    void fetchDropdownDataWithClient(targetClientId && targetClientId !== '0' ? targetClientId : null, 'course', false, true, true, 2);
  };

  const fetchAssignedVideos = async (adminId = selectedAdminId) => {
    try {
      const data = await api.videos.getAssignedVideos({ adminId });
      const validVideos = extractValidVideosFromResponse(data);
      setAssignedVideos(validVideos);
      return validVideos;
    } catch (err) {
      logger.error('Failed to fetch assigned videos:', err);
      setAssignedVideos([]);
      return [];
    }
  };

  const fetchMyPersonalVideos = async (adminId = selectedAdminId) => {
    try {
      const data = await api.videos.getMyVideos({ adminId });
      const validVideos = extractValidVideosFromResponse(data);
      setMyPersonalVideos(validVideos);
      return validVideos;
    } catch (err) {
      logger.error('Failed to fetch my videos:', err);
      setMyPersonalVideos([]);
      return [];
    }
  };

  const fetchVideos = async (adminId = selectedAdminId) => {
    if (isFetchingVideosRef.current) return;
    setMyVideos([]);
    setAssignedVideos([]);
    setMyPersonalVideos([]);
    setLoading(true);
    isFetchingVideosRef.current = true;
    try {
      if (isAuthorAdminUser) {
        void fetchAssignedVideos(adminId);
        void fetchMyPersonalVideos(adminId);
      } else {
        const data = await api.videos.list({ adminId });
        setMyVideos(extractValidVideosFromResponse(data));
      }
    } catch (err) {
      logger.error('Failed to fetch videos:', err);
      setMyVideos([]);
    } finally {
      isFetchingVideosRef.current = false;
      setLoading(false);
    }
  };

  const fetchAssignedCourses = async (adminId = selectedAdminId) => {
    try {
      const data = await api.videos.getAssignedCourse({ adminId });
      const validCourses = extractValidCoursesFromResponse(data);
      setAssignedCourses(validCourses);
      return validCourses;
    } catch (err) {
      logger.error('Failed to fetch assigned courses:', err);
      setAssignedCourses([]);
      return [];
    }
  };

  const fetchMyPersonalCourses = async (adminId = selectedAdminId) => {
    try {
      const data = await api.videos.getMyCourse({ adminId });
      const validCourses = extractValidCoursesFromResponse(data);
      setMyPersonalCourses(validCourses);
      return validCourses;
    } catch (err) {
      logger.error('Failed to fetch my courses:', err);
      setMyPersonalCourses([]);
      return [];
    }
  };

  const fetchCourses = async (adminId = selectedAdminId) => {
    if (isFetchingCoursesRef.current) return;
    setCourses([]);
    setAssignedCourses([]);
    setMyPersonalCourses([]);
    setLoadingCourses(true);
    isFetchingCoursesRef.current = true;
    if (isAuthorAdminUser) {
      void fetchAssignedCourses(adminId);
      void fetchMyPersonalCourses(adminId);
      isFetchingCoursesRef.current = false;
      setLoadingCourses(false);
      return;
    }
    try {
      const data = await api.videos.listCourses(adminId);
      setCourses(extractValidCoursesFromResponse(data));
    } catch (err) {
      logger.error('Failed to fetch courses:', err);
      setCourses([]);
    } finally {
      isFetchingCoursesRef.current = false;
      setLoadingCourses(false);
    }
  };

  const fetchCourseDrafts = async (adminId = selectedAdminId) => {
    const key = `${adminId || '0'}`;
    if (isFetchingCourseDraftsRef.current) return;
    if (lastFetchedCourseDraftRef.current === key && courseDrafts?.length > 0) return;

    isFetchingCourseDraftsRef.current = true;
    lastFetchedCourseDraftRef.current = key;
    try {
      const getDraftsFn = api.drafts?.getCourseDrafts || api.videos?.getCourseDrafts;
      const data = await getDraftsFn(adminId);
      const rawList = extractArrayPayload(data);
      const validDrafts = rawList
        .map((item) => (item && typeof item === 'object' && item.json ? { ...item, ...parseJsonPayload(item.json, 'course draft') } : item))
        .filter((c) => c && typeof c === 'object' && Object.keys(c).length > 0 && (c.id || c.title || c.course_title || c.name));
      setCourseDrafts(validDrafts);
    } catch (err) {
      logger.error('Failed to fetch course drafts:', err);
      setCourseDrafts([]);
    } finally {
      isFetchingCourseDraftsRef.current = false;
    }
  };

  const courseCtx = {
    toast,
    api,
    categories,
    subCategories,
    languages,
    levels,
    visibilities,
    authorAdminsList,
    adminsList,
    courseForm,
    chapters,
    courseThumbnailUrl,
    courseBannerUrl,
    editingCourse,
    isSuperAdmin,
    isSuperAdminView,
    isAuthorAdminUser,
    currentUser,
    selectedAdminId,
    isNavigatingFromDraftRef,
    uploadingDraftIdRef,
    lastFetchedSubCatIdRef,
    lastFetchedDropdownRef,
    isFetchingDropdownDataRef,
    dropdownPromiseRef,
    courseTranscriptsRef,
    lastFetchedCourseDraftRef,
    setIsCourseViewOnly,
    setEditingCourse,
    setCourseForm,
    setCourseThumbnailUrl,
    setCourseBannerUrl,
    setChapters,
    setActiveTab,
    setUploadProgress,
    fetchDropdownDataWithClient,
    fetchSubCategories,
    fetchCourseDrafts,
    fetchCourses,
    changeTab,
    showError,
    showSuccess,
    setCustomAlert
  };

  const handleEditCourse = (course, isViewOnly = false) => {
    void loadCourseOrDraftForEdit({ item: course, isDraftMode: false, isViewOnly, ctx: courseCtx });
  };

  const handleViewCourseDetails = (course) => {
    handleEditCourse(course, true);
  };

  const handleUploadDraft = (draft) => {
    void loadCourseOrDraftForEdit({ item: draft, isDraftMode: true, isViewOnly: false, ctx: courseCtx });
  };

  const handleDeleteCourseDraft = (draft) => {
    if (!draft) return;
    const draftObj = draft.json && typeof draft.json === 'object' ? { ...draft, ...draft.json } : draft;
    const draftId = draftObj.id || draft.id;
    if (!draftId) return;
    const draftName = draftObj.course_title || draftObj.title || 'Course Draft';
    showConfirmDelete(`Are you sure you want to delete draft "${draftName}"?`, async () => {
      try {
        const deleteFn = api.drafts?.deleteCourseDraft || api.videos?.deleteCourseDraft;
        await deleteFn(draftId);
        showSuccess('Draft deleted successfully');
        lastFetchedCourseDraftRef.current = null;
        void fetchCourseDrafts(selectedAdminId);
      } catch (err) {
        logger.error('Failed to delete draft:', err);
        showError('Failed to delete draft');
      }
    });
  };

  const handleDeleteCourse = (courseOrId) =>
    executeDeleteCourseWorkflow({
      courseOrId,
      courses,
      assignedCourses,
      myPersonalCourses,
      isSuperAdminView,
      selectedAdminId,
      currentUser,
      api,
      setCustomAlert,
      showConfirmDelete,
      setLoading,
      showSuccess,
      showError,
      lastFetchedCoursesRef,
      fetchCourses
    });

  const handleEditVideo = (video) => {
    void loadVideoForEditing({
      video,
      ctx: {
        toast,
        api,
        categories,
        languages,
        plans,
        isSuperAdminView,
        selectedAdminId,
        isFetchingDropdownDataRef,
        lastFetchedSubCatIdRef,
        lastFetchedDropdownRef,
        dropdownPromiseRef,
        setCustomAlert,
        setEditingVideo,
        setUploadForm,
        setThumbPreviewUrl,
        setVideoPreviewUrl,
        setCategories,
        changeTab,
        fetchAdminsList,
        fetchDropdownDataWithClient,
        fetchSubCategories
      }
    });
  };

  const handleDeleteVideo = (videoOrId) =>
    executeDeleteVideoWorkflow({
      videoOrId,
      myVideos,
      assignedVideos,
      myPersonalVideos,
      isSuperAdminView,
      selectedAdminId,
      currentUser,
      api,
      setCustomAlert,
      showConfirmDelete,
      setLoading,
      showSuccess,
      showError,
      lastFetchedVideosRef,
      fetchVideos
    });

  const handleOpenAssignModal = (item, itemType = 'video') => {
    void openAssignModalWorkflow({
      item,
      itemType,
      api,
      toast,
      setAssignSearchQuery,
      setAssignForm,
      setShowAssignModal,
      setLoadingAuthorAdmins,
      setAuthorAdminsList
    });
  };

  const handleAssignButtonClick = (item, itemType = 'video') => {
    const currentAdminName = getAssignedAdminName(item);
    if (currentAdminName && currentAdminName !== 'None') {
      setPendingAssignItem({ item, itemType });
      setAlreadyAssignedAdminName(currentAdminName);
      setAlreadyAssignedItemType(itemType);
      setShowAlreadyAssignedModal(true);
      return;
    }
    handleOpenAssignModal(item, itemType);
  };

  const handleAssignSubmit = (e) => {
    e.preventDefault();
    void submitAssignWorkflow({
      assignForm,
      authorAdminsList,
      adminsList,
      api,
      setCourses,
      setAssignedCourses,
      setMyPersonalCourses,
      setMyVideos,
      setShowAssignModal,
      showSuccess,
      showError,
      fetchCourses,
      fetchVideos,
      fetchDashboardData,
      selectedAdminId,
      activeTab
    });
  };

  const courseCat = courseForm.category;
  const courseSubCat = courseForm.subCategory;
  const courseVis = courseForm.visibility;

  useEffect(() => {
    if (!editingCourse) return;
    const updates = matchCourseFormSelections({ courseCat, courseSubCat, courseVis, categories, subCategories, visibilities });
    if (updates) {
      setCourseForm((prev) => ({ ...prev, ...updates }));
    }
  }, [editingCourse, categories, visibilities, subCategories, courseCat, courseSubCat, courseVis]);

  const uploadCat = uploadForm.category;
  const uploadSubCat = uploadForm.subCategory;
  const uploadPlanId = uploadForm.planId;

  useEffect(() => {
    if (!editingVideo) return;
    const updates = matchVideoFormSelections({ uploadCat, uploadSubCat, uploadPlanId, categories, subCategories, plans });
    if (updates) {
      setUploadForm((prev) => ({ ...prev, ...updates }));
    }
  }, [editingVideo, categories, visibilities, subCategories, plans, uploadCat, uploadSubCat, uploadPlanId]);

  useEffect(() => {
    if (activeTabOverride && activeTabOverride !== activeTab) {
      setActiveTab(activeTabOverride);
    }
  }, [activeTabOverride, activeTab]);

  useEffect(() => {
    dispatchAdminTabEffects({
      activeTab,
      activeTabOverride,
      justContent,
      editingVideo,
      editingCourse,
      isNavigatingFromDraftRef,
      selectedAdminId,
      adminReportType,
      setLoading,
      setUsers,
      effects: adminEffectsRef.current
    });
  }, [activeTab, activeTabOverride, justContent, editingVideo, editingCourse, selectedAdminId, adminReportType]);

  useEffect(() => {
    if (activeTab === 'video_upload' && String(uploadForm.visibility || '').toLowerCase() === 'private' && adminsList.length === 0) {
      adminEffectsRef.current.fetchAdminsList?.();
    }
  }, [uploadForm.visibility, activeTab, adminsList.length]);

  const authorAdminStateId = authorAdminForm.state_id;
  const authorAdminState = authorAdminForm.state;
  const gendersCount = genders.length;
  const statesCount = statesList.length;

  useEffect(() => {
    if (showUserModal || showAuthorAdminModal) {
      if (gendersCount === 0) adminEffectsRef.current.fetchGenders?.();
      if (statesCount === 0) adminEffectsRef.current.fetchStates?.();
    }
    if (showAuthorAdminModal && (authorAdminStateId || authorAdminState)) {
      adminEffectsRef.current.fetchCities?.(authorAdminStateId || authorAdminState);
    }
  }, [showUserModal, showAuthorAdminModal, gendersCount, statesCount, authorAdminStateId, authorAdminState]);

  const handleStateChange = async (selectedStateId) => {
    const selectedStateObj = statesList.find((s) => String(s.id) === String(selectedStateId));
    setUserForm((prev) => ({
      ...prev,
      state_id: selectedStateId,
      state: selectedStateObj ? selectedStateObj.name : '',
      city_id: '',
      city: ''
    }));
    if (selectedStateId) {
      await fetchCities(selectedStateId);
    } else {
      setCitiesList([]);
    }
  };

  const handleAddAuthorAdminClick = () => {
    setEditingAuthorAdmin(null);
    setAuthorAdminForm(EMPTY_PERSON_FORM);
    setCitiesList([]);
    setAuthorAdminCountry(DEFAULT_COUNTRY);
    setShowAuthorAdminModal(true);
  };

  const handleEditAuthorAdminClick = async (admin) => {
    const rawRecord = admin?.json ? admin.json : admin;
    setEditingAuthorAdmin(rawRecord);
    const { form, country } = await preparePersonEditFormData({
      rawRecord,
      statesList,
      genders,
      fetchStates,
      fetchGenders,
      fetchCities,
      resolveInitialCountry
    });
    setAuthorAdminForm(form);
    setAuthorAdminCountry(country);
    setShowAuthorAdminModal(true);
  };

  const handleToggleAuthorAdminStatus = async (admin) => {
    const isAdminActive = admin.status === true || String(admin.status).toLowerCase() === 'true' || String(admin.status).toLowerCase() === 'active';
    const nextStatus = !isAdminActive;
    try {
      await api.vdadmins.toggleAuthorAdminStatus(admin.id || admin.user_id, nextStatus);
      void fetchAuthorAdmins();
      showSuccess(`Author Admin ${nextStatus ? 'activated' : 'deactivated'} successfully!`);
    } catch (err) {
      logger.error('Failed to update author admin status:', err);
      showError(err.message || 'Failed to update author admin status');
    }
  };

  const handleDeleteAuthorAdmin = (admin) => {
    showConfirmDelete('Are you sure you want to delete this author admin?', async () => {
      try {
        await api.vdadmins.deleteAuthorAdmin(admin.id || admin.user_id);
        void fetchAuthorAdmins();
        showSuccess('Author admin deleted successfully!');
      } catch (err) {
        logger.error('Failed to delete author admin:', err);
        const status = err?.status || err?.statusCode || err?.response?.status;
        const rawMsg = err?.message || 'Failed to delete author admin';
        const isActiveUserErr = status === 310 || status === '310' || String(rawMsg).includes('310') || String(err).includes('310');
        showError(isActiveUserErr ? 'Unable to delete, Active users are online!' : rawMsg);
      }
    });
  };

  const handleAuthorAdminSubmit = (e) => {
    e.preventDefault();
    void submitAuthorAdminWorkflow({
      authorAdminForm,
      editingAuthorAdmin,
      authorAdminCountry,
      api,
      setAuthorAdminFormLoading,
      setShowAuthorAdminModal,
      setAuthorAdminForm,
      fetchAuthorAdmins,
      showError,
      showSuccess
    });
  };

  const handleEditClick = async (user) => {
    setEditingUser(user);
    let userData = user;
    try {
      const res = await api.users.get(user.id);
      if (res && (res.id || res.email)) userData = res;
    } catch (err) {
      logger.warn('Failed to fetch user details, using local data:', err);
    }
    const { form, country } = await preparePersonEditFormData({
      rawRecord: userData,
      statesList,
      genders,
      fetchStates,
      fetchGenders,
      fetchCities,
      resolveInitialCountry,
      formatDob: true
    });
    setUserForm(form);
    setUserCountry(country);
    setShowUserModal(true);
  };

  const handleUserSubmit = (e) => {
    e.preventDefault();
    void submitUserWorkflow({
      userForm,
      editingUser,
      userCountry,
      api,
      setUserFormLoading,
      setShowUserModal,
      setUserForm,
      setEditingUser,
      fetchUsers,
      fetchDashboardData,
      showError,
      showSuccess
    });
  };

  const handleBulkUserSubmit = (e) => {
    e?.preventDefault?.();
    void submitBulkUserWorkflow({
      bulkFile,
      api,
      setBulkFileError,
      setBulkUploading,
      setMissingColumnsList,
      setShowMissingColumnsModal,
      setExcelDataErrorsList,
      setShowExcelValidationErrorModal,
      setShowBulkUserModal,
      setBulkFile,
      setDuplicateConflictModal,
      fetchUsers,
      showSuccess,
      showError
    });
  };

  const handleToggleUserStatus = (user, statusVal, isBlock = false) => {
    let config = {
      actionType: 'disable',
      confirmMsg: 'Are you sure you want to disable this user?',
      confirmTitle: 'Confirm Disable',
      confirmBtn: 'Disable',
      btnColor: '#ef4444',
      successMsg: 'User disabled successfully!'
    };
    if (isBlock) {
      config = {
        actionType: 'block',
        confirmMsg: 'Are you sure you want to block this user?',
        confirmTitle: 'Confirm Block',
        confirmBtn: 'Block',
        btnColor: '#f59e0b',
        successMsg: 'User blocked successfully!'
      };
    } else if (statusVal) {
      config = {
        actionType: 'enable',
        confirmMsg: 'Are you sure you want to enable this user?',
        confirmTitle: 'Confirm Enable',
        confirmBtn: 'Enable',
        btnColor: '#10b981',
        successMsg: 'User enabled successfully!'
      };
    }

    setConfirmModal({
      show: true,
      title: config.confirmTitle,
      message: config.confirmMsg,
      confirmText: config.confirmBtn,
      buttonColor: config.btnColor,
      onConfirm: async () => {
        try {
          await api.users.changeStatus(user.id, statusVal, isBlock);
          void fetchUsers();
          showSuccess(config.successMsg);
        } catch (err) {
          logger.error('Failed to update user status:', err);
          showError(err.message || `Failed to ${config.actionType} user`);
        }
      }
    });
  };

  const handleUnblockUser = (user) => {
    setConfirmModal({
      show: true,
      title: 'Confirm Unblock',
      message: 'Are you sure you want to unblock this user?',
      confirmText: 'Unblock',
      buttonColor: '#10b981',
      onConfirm: async () => {
        try {
          await api.users.unblock(user.id);
          void fetchUsers();
          showSuccess('User unblocked successfully!');
        } catch (err) {
          logger.error('Failed to unblock user:', err);
          showError(err.message || 'Failed to unblock user');
        }
      }
    });
  };

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    const cleanName = String(categoryForm.name || '').trim();
    if (!cleanName) {
      showError('Please fill out category name');
      return;
    }
    const cleanDesc = String(categoryForm.description || '').trim();
    try {
      if (editingCategory) {
        const catId = editingCategory.id || editingCategory.category_id || editingCategory.json?.id;
        await api.vdcategories.editCategory(catId, cleanName, cleanDesc);
        showSuccess('Category updated successfully!');
      } else {
        await api.vdcategories.addCategory(cleanName, cleanDesc);
        showSuccess('Category created successfully!');
      }
      setShowCategoryModal(false);
      setCategoryForm({ name: '', description: '' });
      setEditingCategory(null);
      void fetchCategories();
      void fetchDashboardData();
    } catch (err) {
      logger.error('Category error:', err);
      const is410 =
        err?.status === 410 ||
        err?.response?.status === 410 ||
        String(err?.message || '').includes('410') ||
        String(err?.message || '').toLowerCase().includes('already exist');
      showError(is410 ? 'Category already exist' : (err?.message || 'Failed to save category'));
    }
  };

  const handleDeleteCategory = (id) => {
    showConfirmDelete('Are you sure you want to delete this category?', async () => {
      try {
        await api.vdcategories.deleteCategory(id);
        void fetchCategories();
        void fetchDashboardData();
        showSuccess('Category deleted successfully!');
      } catch (err) {
        showError(err.message || 'Failed to delete category');
      }
    });
  };

  const handleSubCategorySubmit = (e) => {
    e.preventDefault();
    void submitSubCategoryWorkflow({
      subCategoryForm,
      editingSubCategory,
      categories,
      api,
      setShowSubCategoryModal,
      setSubCategoryForm,
      setEditingSubCategory,
      fetchAllSubCategories,
      setSubCategories,
      showSuccess,
      showError
    });
  };

  const handleDeleteSubCategory = (id) => {
    showConfirmDelete('Are you sure you want to delete this sub category?', async () => {
      try {
        await api.vdcategories.deleteSubCategory(id);
        setSubCategories((prev) => (prev || []).filter((s) => String(s.id || s.sub_category_id) !== String(id)));
        await fetchAllSubCategories();
        showSuccess('Sub category deleted successfully!');
      } catch (err) {
        showError(err.message || 'Failed to delete sub category');
      }
    });
  };

  const showComingSoonAlert = () => {
    setCustomAlert({ show: true, title: 'Coming Soon!', message: 'Coming soon!', type: 'info', buttonText: 'OK' });
  };

  const addChapter = () => {
    const expectedChaptersCount = Number.parseInt(courseForm.totalChapters, 10);
    if (!Number.isNaN(expectedChaptersCount) && expectedChaptersCount > 0 && chapters.length >= expectedChaptersCount) {
      showError(`Total chapters specified is ${expectedChaptersCount}. Cannot add more than ${expectedChaptersCount} chapters.`);
      return;
    }
    setChapters((prev) => {
      const numericIds = prev.map((c) => (typeof c.id === 'number' ? c.id : 0));
      const newId = prev.length > 0 ? Math.max(...numericIds) + 1 : 1;
      return [
        ...prev,
        { id: newId, isNew: true, title: `Chapter ${newId}`, description: '', visibility: visibilities[0]?.id || '', order: newId, videos: [], resources: [] }
      ];
    });
  };

  const removeChapter = (id) => {
    if (editingCourse) return showComingSoonAlert();
    setChapters((prev) => prev.filter((c) => c.id !== id));
  };

  const updateChapterProp = (id, prop, val) => {
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, [prop]: val } : c)));
  };

  const addVideoToChapter = (chapterId) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const numericIds = ch.videos.map((v) => (typeof v.id === 'number' ? v.id : 0));
        const newId = ch.videos.length > 0 ? Math.max(...numericIds) + 1 : 1;
        return {
          ...ch,
          videos: [...ch.videos, { id: newId, isNew: true, title: 'New Lesson', file: null, fileName: '', thumbnail: null, thumbName: '', duration: '', isPreview: false }]
        };
      })
    );
  };

  const removeVideoFromChapter = (chapterId, videoId) => {
    if (editingCourse) return showComingSoonAlert();
    setChapters((prev) => prev.map((ch) => (ch.id === chapterId ? { ...ch, videos: ch.videos.filter((v) => v.id !== videoId) } : ch)));
  };

  const updateVideoProp = (chapterId, videoId, prop, val) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (String(ch.id) !== String(chapterId)) return ch;
        const updatedVideos = ch.videos.map((v) => (String(v.id) === String(videoId) ? { ...v, [prop]: val } : v));
        return { ...ch, videos: updatedVideos };
      })
    );
  };

  const addResourceToChapter = (chapterId) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const newId = `res-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        return {
          ...ch,
          resources: [...(ch.resources || []), { id: newId, isNew: true, title: '', fileName: '', fileUrl: '', fileSize: 0, type: 'pdf', uploadStatus: null, uploadProgress: 0 }]
        };
      })
    );
  };

  const removeResourceFromChapter = (chapterId, resourceId) => {
    if (editingCourse) return showComingSoonAlert();
    setChapters((prev) =>
      prev.map((ch) => (ch.id === chapterId ? { ...ch, resources: (ch.resources || []).filter((r) => r.id !== resourceId) } : ch))
    );
  };

  const updateResourceProp = (chapterId, resourceId, prop, val) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const updatedResources = (ch.resources || []).map((r) => (r.id === resourceId ? { ...r, [prop]: val } : r));
        return { ...ch, resources: updatedResources };
      })
    );
  };

  const toggleChapterQuiz = (chapterId) => {
    const targetChapter = (chapters || []).find((ch) => ch.id === chapterId);
    if (editingCourse && targetChapter?.quiz) return showComingSoonAlert();
    setChapters(
      chapters.map((ch) => {
        if (ch.id !== chapterId) return ch;
        if (ch.quiz) return { ...ch, quiz: null };
        return {
          ...ch,
          quiz: {
            title: `${ch.title || 'Chapter'} Quiz`,
            questions: [{ id: `q-${Date.now()}`, type: '1', question: '', options: ['', '', '', ''], correctAnswer: 0, tfAnswer: 'true', blankAnswer: '' }]
          }
        };
      })
    );
  };

  const updateChapterQuiz = (chapterId, updater) => {
    setChapters(chapters.map((ch) => (ch.id === chapterId && ch.quiz ? { ...ch, quiz: updater(ch.quiz, ch) } : ch)));
  };

  const updateQuizTitle = (chapterId, title) => updateChapterQuiz(chapterId, (qz) => ({ ...qz, title }));

  const addQuizQuestion = (chapterId) => {
    const newQuestion = {
      id: `new-q-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      isNew: true,
      existingId: null,
      type: '1',
      question: '',
      options: ['', '', '', ''],
      correctAnswer: 0,
      tfAnswer: 'true',
      blankAnswer: ''
    };
    setChapters(
      chapters.map((ch) => {
        if (ch.id !== chapterId) return ch;
        return { ...ch, quiz: { ...ch.quiz, title: ch.quiz?.title || `${ch.title || 'Chapter'} Quiz`, questions: [...(ch.quiz?.questions || []), newQuestion] } };
      })
    );
  };

  const removeQuizQuestion = (chapterId, questionId) => {
    if (editingCourse) return showComingSoonAlert();
    updateChapterQuiz(chapterId, (qz) => ({ ...qz, questions: qz.questions.filter((q) => q.id !== questionId) }));
  };

  const updateQuestionField = (chapterId, questionId, mapper) => {
    updateChapterQuiz(chapterId, (qz) => ({ ...qz, questions: qz.questions.map((q) => (q.id === questionId ? mapper(q) : q)) }));
  };

  const updateQuestionType = (chapterId, questionId, type) =>
    updateQuestionField(chapterId, questionId, (q) => ({
      ...q,
      type,
      options: q.options || ['', '', '', ''],
      correctAnswer: q.correctAnswer ?? 0,
      tfAnswer: q.tfAnswer || 'true',
      blankAnswer: q.blankAnswer || ''
    }));

  const updateQuestionTFAnswer = (chapterId, questionId, tfVal) => updateQuestionField(chapterId, questionId, (q) => ({ ...q, tfAnswer: tfVal }));
  const updateQuestionBlankAnswer = (chapterId, questionId, val) => updateQuestionField(chapterId, questionId, (q) => ({ ...q, blankAnswer: val }));
  const updateQuestionText = (chapterId, questionId, text) => updateQuestionField(chapterId, questionId, (q) => ({ ...q, question: text }));
  const updateQuestionCorrectAnswer = (chapterId, questionId, correctIdx) =>
    updateQuestionField(chapterId, questionId, (q) => ({ ...q, correctAnswer: correctIdx }));

  const updateQuestionOption = (chapterId, questionId, optIdx, val) =>
    updateQuestionField(chapterId, questionId, (q) => {
      const newOptions = [...q.options];
      newOptions[optIdx] =
        typeof newOptions[optIdx] === 'object' && newOptions[optIdx] !== null
          ? { ...newOptions[optIdx], text: val, option_text: val }
          : val;
      return { ...q, options: newOptions };
    });

  const handleCourseThumbnailUpload = (file) =>
    uploadValidatedImageField({
      file,
      label: 'thumbnail',
      verifyFileContent,
      showError,
      setPreview: setCourseThumbnailPreview,
      setUploading: setThumbnailUploading,
      setUrl: setCourseThumbnailUrl
    });

  const handleCourseBannerUpload = (file) =>
    uploadValidatedImageField({
      file,
      label: 'banner',
      verifyFileContent,
      showError,
      setPreview: setCourseBannerPreview,
      setUploading: setBannerUploading,
      setUrl: setCourseBannerUrl
    });

  const handleChapterVideoUpload = (chapterId, videoId, file) =>
    uploadChapterVideoWithTranscript({
      chapterId,
      videoId,
      file,
      ctx: {
        api,
        editingCourse,
        courseForm,
        isSuperAdminView,
        selectedAdminId,
        courseTranscriptsRef,
        getVideoDuration: readVideoDurationSeconds,
        formatSecondsToTime,
        verifyFileContent,
        updateVideoProp,
        showError
      }
    });

  const handleChapterThumbnailUpload = (chapterId, videoId, file) =>
    uploadChapterThumbnailImage({ chapterId, videoId, file, verifyFileContent, showError, updateVideoProp });

  const handleChapterResourceUpload = (chapterId, resourceId, file) =>
    uploadChapterResourceFile({ chapterId, resourceId, file, chapters, verifyFileContent, showError, updateResourceProp });

  const handleBatchResourceUpload = (chapterId, fileList) =>
    uploadBatchChapterResources({ chapterId, fileList, verifyFileContent, setChapters, updateResourceProp });

  const handleCourseSubmit = (e, isDraft = false) => {
    e?.preventDefault?.();
    void executeCourseSubmitWorkflow({ isDraft, ctx: courseCtx });
  };

  const handleVideoUpload = (e) => {
    e.preventDefault();
    void executeVideoUploadWorkflow({
      ctx: {
        api,
        uploadForm,
        editingVideo,
        videoFile,
        thumbnailFile,
        thumbPreviewUrl,
        subCategories,
        visibilities,
        languages,
        isSuperAdmin,
        selectedAdminId,
        lastFetchedVideosRef,
        isVisibilityPrivate,
        verifyFileContent,
        getVideoDuration: readVideoDurationSeconds,
        resetVideoFormToDefault,
        fetchVideos,
        changeTab,
        setError,
        setUploadProgress,
        showError,
        showSuccess
      }
    });
  };

  const visibleMenuStructure = buildAdminMenuStructure(isSuperAdmin, isAuthorAdminUser).filter((section) => {
    if (!isAuthorAdminUser) return true;
    return !['Author Management', 'Author Admin', 'Administration', 'AI Insights'].includes(section.title);
  });

  const tabLabel = resolveTabLabel({ activeTab, editingVideo, editingCourse, visibleMenuStructure, t });

  adminEffectsRef.current = {
    fetchDashboardData,
    fetchUsers,
    resetVideoFormToDefault,
    fetchDropdownDataWithClient,
    resetCourseFormToDefault,
    fetchCategories,
    fetchAllSubCategories,
    fetchAuthorAdmins,
    fetchVideos,
    fetchCourses,
    fetchCourseDrafts,
    fetchMonitoringData,
    fetchSettingsData,
    fetchAdminReport,
    fetchAdminsList,
    fetchGenders,
    fetchStates,
    fetchCities
  };

  const containerStyle = justContent
    ? { display: 'block', width: '100%', background: 'var(--bg-primary)' }
    : { display: 'flex', height: 'calc(100vh - 60px)', background: 'var(--bg-primary)', marginLeft: 0, width: '100%', maxWidth: '100vw', overflow: 'hidden' };

  const contentAreaStyle = justContent
    ? { flex: 1, minWidth: 0 }
    : {
        marginLeft: '260px',
        padding: '15px',
        width: 'calc(100% - 260px)',
        height: 'calc(100vh - 60px)',
        overflowY: 'auto',
        boxSizing: 'border-box',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)'
      };

  const sharedDropdownRefs = {
    lastFetchedSubCatIdRef,
    lastFetchedDropdownRef,
    isFetchingDropdownDataRef
  };

  return (
    <div style={containerStyle}>
      {!justContent && isSidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={toggleSidebar}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            border: 'none',
            padding: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            zIndex: 990,
            backdropFilter: 'blur(4px)'
          }}
          className="mobile-sidebar-backdrop"
        />
      )}

      <AdminSidebarNav
        t={t}
        justContent={justContent}
        isMobile={isMobile}
        isSidebarOpen={isSidebarOpen}
        toggleSidebar={toggleSidebar}
        logoImg={logoImg}
        visibleMenuStructure={visibleMenuStructure}
        activeTab={activeTab}
        expandedSections={expandedSections}
        toggleSection={(name) => setExpandedSections((prev) => ({ ...prev, [name]: !prev[name] }))}
        setActiveTab={setActiveTab}
        setError={setError}
        resetCourseFormToDefault={resetCourseFormToDefault}
        resetVideoFormToDefault={resetVideoFormToDefault}
      />

      <div style={contentAreaStyle} className="admin-content-container">
        <AdminTopBar justContent={justContent} tabLabel={tabLabel} t={t} activeTab={activeTab} onExport={handleExport} />

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', color: '#ef4444', padding: '12px', borderRadius: '8px', marginBottom: '24px' }}>
            {error}
          </div>
        )}

        {loading && !stats ? (
          <ThreeDLoader text="Loading telemetry data..." theme={theme} />
        ) : (
        <AdminTabViews
          t={t}
          theme={theme}
          activeTab={activeTab}
          isAuthorAdminUser={isAuthorAdminUser}
          stats={stats}
          users={users}
          userLogs={userLogs}
          courses={courses}
          myVideos={myVideos}
          authorAdmins={authorAdmins}
          userStatusFilter={userStatusFilter}
          setUserStatusFilter={setUserStatusFilter}
          setEditingUser={setEditingUser}
          setUserForm={setUserForm}
          setUserCountry={setUserCountry}
          setShowUserModal={setShowUserModal}
          setBulkFile={setBulkFile}
          setBulkFileError={setBulkFileError}
          setShowBulkUserModal={setShowBulkUserModal}
          handleAddAuthorAdminClick={handleAddAuthorAdminClick}
          handleEditAuthorAdminClick={handleEditAuthorAdminClick}
          handleToggleAuthorAdminStatus={handleToggleAuthorAdminStatus}
          handleDeleteAuthorAdmin={handleDeleteAuthorAdmin}
          handleEditClick={handleEditClick}
          handleToggleUserStatus={handleToggleUserStatus}
          handleUnblockUser={handleUnblockUser}
          courseDrafts={courseDrafts}
          hideAssignAdminColumn={hideAssignAdminColumn}
          handleUploadDraft={handleUploadDraft}
          handleDeleteCourseDraft={handleDeleteCourseDraft}
          categories={categories}
          subCategories={subCategories}
          fetchCategories={fetchCategories}
          setEditingCategory={setEditingCategory}
          setCategoryForm={setCategoryForm}
          setShowCategoryModal={setShowCategoryModal}
          handleDeleteCategory={handleDeleteCategory}
          setEditingSubCategory={setEditingSubCategory}
          setSubCategoryForm={setSubCategoryForm}
          setShowSubCategoryModal={setShowSubCategoryModal}
          handleDeleteSubCategory={handleDeleteSubCategory}
          adminReportType={adminReportType}
          setAdminReportType={setAdminReportType}
          adminReportData={adminReportData}
          serverMonitoring={serverMonitoring}
          settings={settings}
          setSettings={setSettings}
          showSuccess={showSuccess}
          videoUploadProps={{
            t,
            editingVideo,
            resetVideoFormToDefault,
            changeTab,
            handleVideoUpload,
            uploadForm,
            setUploadForm,
            categories,
            subCategories,
            languages,
            visibilities,
            plans,
            adminsList,
            loadingSubCategories,
            loadingLanguages,
            loadingAdminsList,
            loadingPlans,
            isSuperAdmin,
            isVisibilityPrivate,
            fetchSubCategories,
            setSubCategories,
            setCategories,
            fetchAdminsList,
            fetchDropdownDataWithClient,
            handleToggleUploadForClient,
            ...sharedDropdownRefs,
            videoFile,
            setVideoFile,
            thumbnailFile,
            setThumbnailFile,
            videoFileError,
            setVideoFileError,
            thumbFileError,
            setThumbFileError,
            setThumbPreviewUrl,
            verifyFileContent,
            showError,
            getVideoDuration: readVideoDurationSeconds,
            uploadProgress,
            videoPreviewUrl,
            thumbPreviewUrl,
            previewTab,
            setPreviewTab
          }}
          courseUploadProps={{
            theme,
            isCourseViewOnly,
            setIsCourseViewOnly,
            editingCourse,
            courseForm,
            setCourseForm,
            resetCourseFormToDefault,
            changeTab,
            handleCourseSubmit,
            categories,
            setCategories,
            subCategories,
            setSubCategories,
            loadingSubCategories,
            ...sharedDropdownRefs,
            fetchSubCategories,
            fetchDropdownDataWithClient,
            fetchAdminsList,
            languages,
            loadingLanguages,
            visibilities,
            isVisibilityPrivate,
            isSuperAdmin,
            isSuperAdminView,
            isAuthorAdminUser,
            isRegularAdmin,
            selectedAdminId,
            adminsList,
            authorAdminsList,
            authorAdmins,
            loadingAdminsList,
            loadingAuthorAdmins,
            handleToggleCourseUploadForClient,
            levels,
            courseThumbnailPreview,
            courseThumbnailUrl,
            thumbnailUploading,
            handleCourseThumbnailUpload,
            courseBannerPreview,
            courseBannerUrl,
            bannerUploading,
            handleCourseBannerUpload,
            chapters,
            addChapter,
            removeChapter,
            updateChapterProp,
            addVideoToChapter,
            removeVideoFromChapter,
            updateVideoProp,
            handleChapterVideoUpload,
            handleChapterThumbnailUpload,
            addResourceToChapter,
            removeResourceFromChapter,
            updateResourceProp,
            handleChapterResourceUpload,
            handleBatchResourceUpload,
            toggleChapterQuiz,
            updateQuizTitle,
            addQuizQuestion,
            removeQuizQuestion,
            updateQuestionType,
            updateQuestionTFAnswer,
            updateQuestionBlankAnswer,
            updateQuestionText,
            updateQuestionOption,
            updateQuestionCorrectAnswer,
            quizTypesList,
            loadingQuizTypes,
            uploadProgress,
            verifyFileContent,
            showError
          }}
          uploadedVideosProps={{
            t,
            loading,
            isAuthorAdminUser,
            isSuperAdminView,
            hideAssignAdminColumn,
            videoSubTab,
            setVideoSubTab,
            assignedVideos,
            myPersonalVideos,
            myVideos,
            setReviewVideo,
            handleEditVideo,
            handleAssignButtonClick,
            handleDeleteVideo
          }}
          allCoursesProps={{
            t,
            loadingCourses,
            isAuthorAdminUser,
            isSuperAdminView,
            hideAssignAdminColumn,
            courseSubTab,
            setCourseSubTab,
            assignedCourses,
            myPersonalCourses,
            courses,
            handleEditCourse,
            handleViewCourseDetails,
            handleAssignButtonClick,
            handleDeleteCourse
          }}
        />
        )}
      </div>

      <ReviewVideoModal t={t} reviewVideo={reviewVideo} setReviewVideo={setReviewVideo} />

      <AuthorAdminModal
        show={showAuthorAdminModal}
        isMobile={isMobile}
        editingAuthorAdmin={editingAuthorAdmin}
        authorAdminForm={authorAdminForm}
        setAuthorAdminForm={setAuthorAdminForm}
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

      <UserModal
        show={showUserModal}
        isMobile={isMobile}
        editingUser={editingUser}
        userForm={userForm}
        setUserForm={setUserForm}
        userCountry={userCountry}
        setUserCountry={setUserCountry}
        userFormLoading={userFormLoading}
        genders={genders}
        statesList={statesList}
        citiesList={citiesList}
        loadingStates={loadingStates}
        loadingCities={loadingCities}
        handleStateChange={handleStateChange}
        handleUserSubmit={handleUserSubmit}
        onClose={() => setShowUserModal(false)}
      />

      <AssignModal
        show={showAssignModal}
        assignForm={assignForm}
        setAssignForm={setAssignForm}
        assignSearchQuery={assignSearchQuery}
        setAssignSearchQuery={setAssignSearchQuery}
        authorAdminsList={authorAdminsList}
        adminsList={adminsList}
        loadingAuthorAdmins={loadingAuthorAdmins}
        loadingAdminsList={loadingAdminsList}
        handleAssignSubmit={handleAssignSubmit}
        onClose={() => setShowAssignModal(false)}
      />

      <AlreadyAssignedModal
        show={showAlreadyAssignedModal}
        alreadyAssignedItemType={alreadyAssignedItemType}
        pendingAssignItem={pendingAssignItem}
        alreadyAssignedAdminName={alreadyAssignedAdminName}
        onCancel={() => {
          setShowAlreadyAssignedModal(false);
          setPendingAssignItem(null);
        }}
        onProceed={() => {
          const pending = pendingAssignItem;
          setShowAlreadyAssignedModal(false);
          setPendingAssignItem(null);
          if (pending) {
            handleOpenAssignModal(pending.item, pending.itemType);
          }
        }}
      />

      <CategoryModal
        show={showCategoryModal}
        editingCategory={editingCategory}
        categoryForm={categoryForm}
        setCategoryForm={setCategoryForm}
        handleCategorySubmit={handleCategorySubmit}
        onClose={() => setShowCategoryModal(false)}
      />

      <SubCategoryModal
        show={showSubCategoryModal}
        editingSubCategory={editingSubCategory}
        categories={categories}
        subCategoryForm={subCategoryForm}
        setSubCategoryForm={setSubCategoryForm}
        handleSubCategorySubmit={handleSubCategorySubmit}
        onClose={() => setShowSubCategoryModal(false)}
      />

      <BulkUserModal
        show={showBulkUserModal}
        bulkFile={bulkFile}
        setBulkFile={setBulkFile}
        bulkFileError={bulkFileError}
        setBulkFileError={setBulkFileError}
        bulkUploading={bulkUploading}
        handleBulkUserSubmit={handleBulkUserSubmit}
        onClose={() => setShowBulkUserModal(false)}
      />

      <MissingColumnsModal
        show={showMissingColumnsModal}
        missingColumnsList={missingColumnsList}
        onClose={() => setShowMissingColumnsModal(false)}
      />

      <ExcelValidationErrorModal
        show={showExcelValidationErrorModal}
        excelDataErrorsList={excelDataErrorsList}
        onClose={() => setShowExcelValidationErrorModal(false)}
      />

      <DuplicateConflictModal
        duplicateConflictModal={duplicateConflictModal}
        onClose={() => setDuplicateConflictModal({ show: false, type: '', title: '', message: '', items: [] })}
      />

      <ConfirmModal confirmModal={confirmModal} setConfirmModal={setConfirmModal} />
      <CustomAlertModal customAlert={customAlert} setCustomAlert={setCustomAlert} />
      <GlobalLoadingModal uploadProgress={uploadProgress} theme={theme} />
    </div>
  );
};

export default AdminDashboard;
