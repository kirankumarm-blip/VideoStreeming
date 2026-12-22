import logger from '../../utils/logger';
import {
  formatResourceSize,
  getResourceFileType,
  isImageFile
} from './adminHelpers';
import { uploadFileInChunks } from './videoFormHelpers';

const MODERATION_KEYWORDS = ['explicit', 'minor', 'nudity', 'sex', 'pornography', 'porn', 'illegal', 'inappropriate', 'adult'];

const analyzeSkinTonePixels = (ctx, width, height) => {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let skinPixels = 0;
  const totalPixels = width * height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    const isSkin = r > 95 && g > 40 && b > 20 && diff > 15 && Math.abs(r - g) > 15 && r > g && r > b;
    if (isSkin) skinPixels++;
  }

  return (skinPixels / totalPixels) * 100 > 18;
};

const scanImageForModeration = (file) =>
  new Promise((resolve) => {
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
          resolve(analyzeSkinTonePixels(ctx, 80, 80));
        } catch (err) {
          logger.warn('Image moderation canvas scan warning:', err);
          resolve(false);
        }
      };
      img.onerror = () => resolve(false);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(false);
    reader.readAsDataURL(file);
  });

const scanVideoForModeration = (file) =>
  new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    video.onloadeddata = () => {
      video.currentTime = Math.min(1.0, video.duration / 2);
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 80;
        canvas.height = 80;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, 80, 80);
        resolve(analyzeSkinTonePixels(ctx, 80, 80));
      } catch (err) {
        logger.warn('Video moderation canvas scan warning:', err);
        resolve(false);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(false);
    };
  });

export const verifyFileModeration = async (file, setCustomAlert) => {
  if (!file) return false;
  const triggerModerationAlert = () => {
    setCustomAlert({
      show: true,
      title: 'Moderation Alert',
      message: 'Inappropriate content has been detected in the uploaded file.',
      type: 'error',
      buttonText: 'OK'
    });
    return true;
  };

  const lowerName = file.name.toLowerCase();
  if (MODERATION_KEYWORDS.some((keyword) => lowerName.includes(keyword))) {
    return triggerModerationAlert();
  }

  if (file.type.startsWith('image/') && (await scanImageForModeration(file))) {
    return triggerModerationAlert();
  }
  if (file.type.startsWith('video/') && (await scanVideoForModeration(file))) {
    return triggerModerationAlert();
  }
  return false;
};

export const formatSecondsToTime = (totalSeconds) => {
  if (!totalSeconds || Number.isNaN(totalSeconds) || totalSeconds <= 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const pad = (num) => num.toString().padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
};

export const readVideoDurationSeconds = (file) =>
  new Promise((resolve) => {
    if (!file) {
      resolve(0);
      return;
    }
    try {
      const videoElement = document.createElement('video');
      videoElement.preload = 'metadata';
      videoElement.muted = true;
      videoElement.playsInline = true;
      const objectUrl = URL.createObjectURL(file);
      let resolved = false;

      const cleanupUrl = () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch (error) {
          logger.warn('Failed to revoke video object URL:', error);
        }
      };

      const timeoutId = setTimeout(() => {
        if (resolved) return;
        resolved = true;
        cleanupUrl();
        resolve(0);
      }, 6000);

      const handleMetadata = () => {
        if (resolved) return;
        const dur = videoElement.duration;
        if (dur && !Number.isNaN(dur) && Number.isFinite(dur) && dur > 0) {
          resolved = true;
          clearTimeout(timeoutId);
          cleanupUrl();
          resolve(Math.round(dur));
        }
      };

      videoElement.onloadedmetadata = handleMetadata;
      videoElement.onloadeddata = handleMetadata;
      videoElement.ondurationchange = handleMetadata;
      videoElement.onerror = () => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeoutId);
        cleanupUrl();
        resolve(0);
      };
      videoElement.src = objectUrl;
      videoElement.load();
    } catch (err) {
      logger.warn('Could not read video duration from file', err);
      resolve(0);
    }
  });

export const uploadValidatedImageField = async ({
  file,
  label,
  verifyFileContent,
  showError,
  setPreview,
  setUploading,
  setUrl
}) => {
  if (!file) return;
  if (file.size === 0) {
    showError(`The selected ${label} file is empty (0 bytes). Please select a valid image file.`);
    return;
  }
  if (!isImageFile(file)) {
    showError('Unsupported file format. Please select an image file (JPG, PNG, WebP).');
    return;
  }
  if (await verifyFileContent(file)) return;
  try {
    setPreview(URL.createObjectURL(file));
  } catch (error) {
    logger.warn(`Failed to create ${label} preview URL:`, error);
  }
  setUploading(true);
  try {
    const completeRes = await uploadFileInChunks(file);
    setUrl(completeRes.minioUrl);
  } catch (err) {
    showError(`Failed to upload ${label}: ${err.message}`);
  } finally {
    setUploading(false);
  }
};

export const uploadChapterThumbnailImage = async ({ chapterId, videoId, file, verifyFileContent, showError, updateVideoProp }) => {
  if (!file) return;
  if (file.size === 0) {
    showError('The selected thumbnail file is empty (0 bytes). Please select a valid image file.');
    return;
  }
  if (!isImageFile(file)) {
    showError('Unsupported file format. Please select an image file (JPG, PNG, WebP).');
    return;
  }
  if (await verifyFileContent(file)) return;
  try {
    updateVideoProp(chapterId, videoId, 'thumbnailPreview', URL.createObjectURL(file));
  } catch (error) {
    logger.warn('Failed to create chapter thumbnail preview URL:', error);
  }
  updateVideoProp(chapterId, videoId, 'thumbStatus', 'uploading');
  updateVideoProp(chapterId, videoId, 'thumbName', file.name);
  try {
    const completeRes = await uploadFileInChunks(file);
    updateVideoProp(chapterId, videoId, 'thumbStatus', 'success');
    updateVideoProp(chapterId, videoId, 'thumbnailUrl', completeRes.minioUrl);
  } catch (err) {
    logger.error('Failed to upload chapter thumbnail:', err);
    updateVideoProp(chapterId, videoId, 'thumbStatus', 'error');
    showError(`Failed to upload thumbnail: ${err.message}`);
  }
};

export const uploadChapterResourceFile = async ({ chapterId, resourceId, file, chapters, verifyFileContent, showError, updateResourceProp }) => {
  if (!file) return;
  if (await verifyFileContent(file)) return;

  const detectedType = getResourceFileType(file.name, file.type);
  updateResourceProp(chapterId, resourceId, 'uploadStatus', 'uploading');
  updateResourceProp(chapterId, resourceId, 'fileName', file.name);
  updateResourceProp(chapterId, resourceId, 'fileSize', formatResourceSize(file.size));
  updateResourceProp(chapterId, resourceId, 'type', detectedType);

  const targetCh = (chapters || []).find((c) => c.id === chapterId);
  const targetRes = (targetCh?.resources || []).find((r) => r.id === resourceId);
  if (!targetRes?.title || targetRes.title.trim() === '') {
    updateResourceProp(chapterId, resourceId, 'title', file.name.replace(/\.[^/.]+$/, ''));
  }

  try {
    const completeRes = await uploadFileInChunks(file, {
      contentTypeFallback: 'application/octet-stream',
      onProgress: (percent) => updateResourceProp(chapterId, resourceId, 'uploadProgress', percent)
    });
    updateResourceProp(chapterId, resourceId, 'uploadStatus', 'success');
    updateResourceProp(chapterId, resourceId, 'uploadProgress', 100);
    updateResourceProp(chapterId, resourceId, 'fileUrl', completeRes.minioUrl);
  } catch (err) {
    logger.error('Failed to upload resource:', err);
    updateResourceProp(chapterId, resourceId, 'uploadStatus', 'error');
    showError(`Failed to upload resource: ${err.message}`);
  }
};

export const uploadBatchChapterResources = async ({ chapterId, fileList, verifyFileContent, setChapters, updateResourceProp }) => {
  if (!fileList || fileList.length === 0) return;
  for (const file of Array.from(fileList)) {
    if (await verifyFileContent(file)) continue;
    const newResId = `res-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newResource = {
      id: newResId,
      isNew: true,
      title: file.name.replace(/\.[^/.]+$/, ''),
      fileName: file.name,
      fileSize: formatResourceSize(file.size),
      type: getResourceFileType(file.name, file.type),
      fileUrl: '',
      uploadStatus: 'uploading',
      uploadProgress: 0
    };

    setChapters((prev) =>
      prev.map((ch) => (ch.id === chapterId ? { ...ch, resources: [...(ch.resources || []), newResource] } : ch))
    );

    void (async () => {
      try {
        const completeRes = await uploadFileInChunks(file, {
          contentTypeFallback: 'application/octet-stream',
          onProgress: (percent) => updateResourceProp(chapterId, newResId, 'uploadProgress', percent)
        });
        updateResourceProp(chapterId, newResId, 'uploadStatus', 'success');
        updateResourceProp(chapterId, newResId, 'uploadProgress', 100);
        updateResourceProp(chapterId, newResId, 'fileUrl', completeRes.minioUrl);
      } catch (err) {
        logger.error('Batch resource upload failed:', err);
        updateResourceProp(chapterId, newResId, 'uploadStatus', 'error');
      }
    })();
  }
};

export const isAuthorAdminRole = (currentUser) => {
  if (!currentUser) return false;
  const authorVals = new Set([4, '4', 'author_admin', 'author admin']);
  return authorVals.has(currentUser.role_id) || authorVals.has(currentUser.role) || authorVals.has(currentUser.originalRole);
};

export const buildAdminMenuStructure = (isSuperAdmin, isAuthorAdminUser) => {
  let contentItems;
  if (isSuperAdmin) {
    contentItems = [
      { id: 'video_upload', label: 'Upload video', iconClass: 'fa-solid fa-cloud-arrow-up' },
      { id: 'course_upload', label: 'Upload Course', iconClass: 'fa-solid fa-folder-plus' },
      { id: 'course_all', label: 'All Courses', iconClass: 'fa-solid fa-layer-group' },
      { id: 'categories', label: 'Categories', iconClass: 'fa-solid fa-list-check' },
      { id: 'sub_categories', label: 'Sub Category', iconClass: 'fa-solid fa-sitemap' },
      { id: 'course_draft', label: 'Course Draft', iconClass: 'fa-solid fa-file-pen' }
    ];
  } else if (isAuthorAdminUser) {
    contentItems = [
      { id: 'video_upload', label: 'Upload Video', iconClass: 'fa-solid fa-cloud-arrow-up' },
      { id: 'course_upload', label: 'Upload Course', iconClass: 'fa-solid fa-folder-plus' },
      { id: 'video_all', label: 'All Videos', iconClass: 'fa-solid fa-video' },
      { id: 'course_all', label: 'All Courses', iconClass: 'fa-solid fa-layer-group' },
      { id: 'course_draft', label: 'Course Draft', iconClass: 'fa-solid fa-file-pen' }
    ];
  } else {
    contentItems = [
      { id: 'video_upload', label: 'Upload Video', iconClass: 'fa-solid fa-cloud-arrow-up' },
      { id: 'course_upload', label: 'Upload Course', iconClass: 'fa-solid fa-folder-plus' },
      { id: 'video_all', label: 'All Videos', iconClass: 'fa-solid fa-video' },
      { id: 'course_all', label: 'All Courses', iconClass: 'fa-solid fa-layer-group' },
      { id: 'categories', label: 'Categories', iconClass: 'fa-solid fa-list-check' },
      { id: 'sub_categories', label: 'Sub Category', iconClass: 'fa-solid fa-sitemap' },
      { id: 'course_draft', label: 'Course Draft', iconClass: 'fa-solid fa-file-pen' }
    ];
  }

  return [
    { title: 'Dashboard', iconClass: 'fa-solid fa-house', iconColor: '#e50914', items: [] },
    { title: 'Author Management', iconClass: 'fa-solid fa-user-pen', iconColor: '#f59e0b', items: [] },
    {
      title: 'User Management',
      iconClass: 'fa-solid fa-users',
      iconColor: '#38bdf8',
      items: [
        { id: 'users_all', label: 'Users', iconClass: 'fa-solid fa-user-group' },
        { id: 'users_logs', label: 'User Activity Logs', iconClass: 'fa-solid fa-clock-rotate-left' },
        { id: 'users_blocked', label: 'Blocked Users', iconClass: 'fa-solid fa-user-slash' }
      ]
    },
    {
      title: isSuperAdmin ? 'Content Management' : 'Video Management',
      iconClass: 'fa-solid fa-film',
      iconColor: '#ec4899',
      items: contentItems
    },
    { title: 'Virtual Classroom', iconClass: 'fa-solid fa-tower-broadcast', iconColor: '#ef4444', items: [] },
    {
      title: 'Analytics',
      iconClass: 'fa-solid fa-chart-line',
      iconColor: '#10b981',
      items: [
        { id: 'analytics_video', label: 'Video Analytics', iconClass: 'fa-solid fa-chart-column' },
        { id: 'analytics_user', label: 'User Analytics', iconClass: 'fa-solid fa-chart-pie' }
      ]
    },
    { title: 'Reports', iconClass: 'fa-solid fa-file-invoice-dollar', iconColor: '#6366f1', items: [] },
    {
      title: 'Settings',
      iconClass: 'fa-solid fa-sliders',
      iconColor: '#8b5cf6',
      items: [
        { id: 'set_general', label: 'General Settings', iconClass: 'fa-solid fa-gear' },
        { id: 'set_languages', label: 'Languages', iconClass: 'fa-solid fa-language' }
      ]
    },
    {
      title: 'Administration',
      iconClass: 'fa-solid fa-building-user',
      iconColor: '#06b6d4',
      items: [
        { id: 'admin_users', label: 'Admin Management', iconClass: 'fa-solid fa-user-gear' },
        { id: 'admin_roles', label: 'Roles & Permissions', iconClass: 'fa-solid fa-key' },
        { id: 'admin_audit', label: 'Audit Logs', iconClass: 'fa-solid fa-receipt' },
        { id: 'admin_activity', label: 'Activity Logs', iconClass: 'fa-solid fa-list-check' }
      ]
    },
    {
      title: 'AI Insights',
      iconClass: 'fa-solid fa-brain',
      iconColor: '#f43f5e',
      items: [
        { id: 'ai_churn', label: 'Churn Prediction', iconClass: 'fa-solid fa-user-minus' },
        { id: 'ai_trending', label: 'Trending Videos', iconClass: 'fa-solid fa-fire' },
        { id: 'ai_recs', label: 'User Recommendations', iconClass: 'fa-solid fa-wand-magic-sparkles' },
        { id: 'ai_time', label: 'Best Upload Time', iconClass: 'fa-solid fa-business-time' }
      ]
    }
  ];
};

const syncUploadFormEffects = ({ activeTab, editingVideo, editingCourse, isNavigatingFromDraftRef, effects }) => {
  if (activeTab === 'video_upload' && !editingVideo) {
    effects.resetVideoFormToDefault?.();
    effects.fetchDropdownDataWithClient?.(null);
  }
  if (activeTab !== 'course_upload') return;
  if (isNavigatingFromDraftRef.current) {
    isNavigatingFromDraftRef.current = false;
  } else if (!editingCourse) {
    effects.resetCourseFormToDefault?.();
    effects.fetchDropdownDataWithClient?.(null, 'course');
  }
};

const dispatchCatalogAndContentEffects = ({ activeTab, activeTabOverride, selectedAdminId, effects }) => {
  if (activeTab === 'categories') effects.fetchCategories?.();
  if (activeTab === 'sub_categories' || activeTab === 'sub_category') effects.fetchAllSubCategories?.();
  if (activeTab === 'author_admin') effects.fetchAuthorAdmins?.();
  if (activeTab === 'video_all' || activeTabOverride === 'video_all' || activeTabOverride === 'content_videos') {
    effects.fetchVideos?.(selectedAdminId);
  }
  if (activeTab === 'course_all') effects.fetchCourses?.(selectedAdminId);
  if (activeTab === 'course_draft') effects.fetchCourseDrafts?.(selectedAdminId);
};

const dispatchAnalyticsAndSystemEffects = ({ activeTab, adminReportType, effects }) => {
  if (activeTab === 'analytics' || activeTab.startsWith('analytics_')) effects.fetchDashboardData?.('analytics');
  if (activeTab === 'realtime' || activeTab.startsWith('mon_')) effects.fetchMonitoringData?.();
  if (activeTab.startsWith('set_')) effects.fetchSettingsData?.();
  if (activeTab === 'rep_export') effects.fetchAdminReport?.(adminReportType);
};

export const dispatchAdminTabEffects = ({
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
  effects
}) => {
  if (activeTab === 'overview' && !justContent) {
    effects.fetchDashboardData?.('overview');
  } else {
    setLoading(false);
  }
  if (activeTab === 'users_all' || activeTab.startsWith('users_')) {
    setUsers([]);
    effects.fetchUsers?.();
  }
  syncUploadFormEffects({ activeTab, editingVideo, editingCourse, isNavigatingFromDraftRef, effects });
  dispatchCatalogAndContentEffects({ activeTab, activeTabOverride, selectedAdminId, effects });
  dispatchAnalyticsAndSystemEffects({ activeTab, adminReportType, effects });
};
