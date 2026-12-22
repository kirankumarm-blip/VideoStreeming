import { decryptUrl } from '../../utils/crypto';
import logger from '../../utils/logger';
import {
  findMatchingOption,
  getAssignedAdminName,
  isMp4File,
  mergeItemJson,
  normalizeCategoryItem,
  resolveThumbnailUrl,
  resolveVideoUrl
} from './adminHelpers';
import { extractArrayPayload, normalizeAuthorAdminsResponse } from './adminDataLoaders';
import {
  hydrateCourseChapters,
  resolveCourseFormSetup,
  syncCourseTranscriptsInBackground,
  validateCourseFormSubmission,
  buildCourseSubmissionPayload
} from './courseFormHelpers';
import {
  buildRegisterVideoPayload,
  extractCreatedVideoId,
  resolveVideoEditFormSetup,
  syncVideoTranscriptInBackground,
  uploadFileInChunks,
  validateVideoUploadInput
} from './videoFormHelpers';

const resolveRawItemSource = (itemObj, includeCourseFields = false) => {
  const candidates = [itemObj.video_source, itemObj.videoSource, itemObj.video_scope];
  if (includeCourseFields) {
    candidates.push(itemObj.course_source, itemObj.courseSource);
  }
  const found = candidates.find((val) => val !== undefined && val !== null && String(val).trim() !== '');
  return String(found ?? '').trim();
};

const resolveInitialAssignedAdminId = (itemObj, assignedAdminName) => {
  const direct =
    itemObj?.assigned_admin ||
    itemObj?.admin_id ||
    itemObj?.assignedAdminId ||
    itemObj?.assigned_admin_id ||
    itemObj?.assigned_admin_name ||
    itemObj?.assignedAdminName ||
    assignedAdminName;
  if (direct) return String(direct).trim();
  if (Array.isArray(itemObj?.assignedAdmins) && itemObj.assignedAdmins.length > 0) {
    return String(itemObj.assignedAdmins[0]);
  }
  return '';
};

const resolveAssignVideoSource = (itemObj) => {
  const direct = [itemObj.video_source, itemObj.videoSource, itemObj.course_source, itemObj.courseSource].find(
    (val) => val !== undefined && val !== null && String(val).trim() !== ''
  );
  if (direct !== undefined) return String(direct).trim();
  if (itemObj.upload_type !== undefined) {
    return itemObj.upload_type ? '2' : '1';
  }
  return '1';
};

export const openAssignModalWorkflow = async ({
  item,
  itemType = 'video',
  api,
  toast,
  setAssignSearchQuery,
  setAssignForm,
  setShowAssignModal,
  setLoadingAuthorAdmins,
  setAuthorAdminsList
}) => {
  let itemObj = item || {};
  if (itemObj.json) {
    try {
      const parsed = typeof itemObj.json === 'string' ? JSON.parse(itemObj.json) : itemObj.json;
      if (parsed && typeof parsed === 'object') {
        itemObj = { ...itemObj, ...parsed };
      }
    } catch (error) {
      logger.error('Failed to parse item JSON payload for assign modal:', error);
      toast.error('Some item metadata could not be loaded.');
    }
  }

  const videoId = String(
    itemObj?.id || itemObj?.video_id || itemObj?.videoId || itemObj?.id_video || itemObj?._id || itemObj?.course_id || itemObj?.courseId || ''
  );
  const assignedAdminName = getAssignedAdminName(itemObj);
  const initialAdminId = resolveInitialAssignedAdminId(itemObj, assignedAdminName);
  const rawVideoSource = resolveAssignVideoSource(itemObj);

  setAssignSearchQuery('');
  setAssignForm({
    itemType,
    itemId: videoId,
    title: itemObj?.title || itemObj?.course_title || itemObj?.name || 'Item',
    assignedAdminId: initialAdminId,
    videoSource: rawVideoSource,
    rawItem: itemObj
  });
  setShowAssignModal(true);
  setLoadingAuthorAdmins(true);

  try {
    const res = await api.vdadmins.getAuthorAdmin({ formstep: 'getAuthorAdmin' });
    const mappedAdmins = normalizeAuthorAdminsResponse(res);
    setAuthorAdminsList(mappedAdmins);
    if (!initialAdminId && mappedAdmins.length > 0) {
      setAssignForm((prev) => ({ ...prev, assignedAdminId: mappedAdmins[0].id }));
    }
  } catch (err) {
    logger.error('Failed to fetch author admins via getAuthorAdmin API:', err);
    setAuthorAdminsList([]);
  } finally {
    setLoadingAuthorAdmins(false);
  }
};

const applyOptimisticCourseAdmin = (items, itemId, targetAdminName) =>
  items.map((c) => {
    if (String(c.id || c.course_id) !== String(itemId)) return c;
    return {
      ...c,
      assigned_admin: targetAdminName,
      assigned_admin_name: targetAdminName,
      assignedAdmin: targetAdminName,
      assignedAdminName: targetAdminName,
      instructor: targetAdminName
    };
  });

const applyOptimisticVideoAdmin = (items, itemId, targetAdminName) =>
  items.map((v) => {
    if (String(v.id || v.video_id) !== String(itemId)) return v;
    return {
      ...v,
      assigned_admin: targetAdminName,
      assigned_admin_name: targetAdminName,
      assignedAdmin: targetAdminName,
      assignedAdminName: targetAdminName
    };
  });

const resolveAssignTargetName = (assignedAdminId, authorAdminsList, adminsList) => {
  const targetAdmin =
    (authorAdminsList || []).find((a) => String(a.id) === String(assignedAdminId)) ||
    (adminsList || []).find((a) => String(a.id) === String(assignedAdminId));
  return targetAdmin ? (targetAdmin.name || targetAdmin.username || targetAdmin.label) : '';
};

const resolveAssignVideoSourceParam = (videoSource) => {
  const trimmed = String(videoSource ?? '').trim();
  return trimmed || '1';
};

export const submitAssignWorkflow = async ({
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
}) => {
  try {
    const targetAdminName = resolveAssignTargetName(assignForm.assignedAdminId, authorAdminsList, adminsList);
    const resolvedVideoSource = resolveAssignVideoSourceParam(assignForm.videoSource);

    if (assignForm.itemType === 'course') {
      await api.vdadmins.assignCourse({
        formstep: 'assignCourse',
        formStep: 'assignCourse',
        course_id: assignForm.itemId,
        admin_id: assignForm.assignedAdminId,
        message: 'course as assigned to you',
        msg: 'course as assigned to you',
        notificationMessage: 'course as assigned to you',
        video_source: resolvedVideoSource
      });
      if (targetAdminName) {
        setCourses((prev) => applyOptimisticCourseAdmin(prev, assignForm.itemId, targetAdminName));
        setAssignedCourses((prev) => applyOptimisticCourseAdmin(prev, assignForm.itemId, targetAdminName));
        setMyPersonalCourses((prev) => applyOptimisticCourseAdmin(prev, assignForm.itemId, targetAdminName));
      }
    } else {
      await api.vdadmins.assignVideo({
        formstep: 'AssignVideo',
        formStep: 'AssignVideo',
        video_id: assignForm.itemId,
        admin_id: assignForm.assignedAdminId,
        message: 'video as assigned to you',
        msg: 'video as assigned to you',
        notificationMessage: 'video as assigned to you',
        video_source: resolvedVideoSource
      });
      if (targetAdminName) {
        setMyVideos((prev) => applyOptimisticVideoAdmin(prev, assignForm.itemId, targetAdminName));
      }
    }

    setShowAssignModal(false);
    showSuccess(`Assigned successfully for ${assignForm.title}`);
    void fetchCourses(selectedAdminId);
    void fetchVideos(selectedAdminId);
    fetchDashboardData?.(activeTab);
  } catch (err) {
    showError(err.message || 'Failed to assign authors');
  }
};

const resolveDropdownClientId = (selectedAdminId, currentUser) => {
  if (selectedAdminId && String(selectedAdminId).trim() !== '' && String(selectedAdminId).trim() !== '0') {
    return String(selectedAdminId).trim();
  }
  const userClient = currentUser?.client_id || currentUser?.clientId || currentUser?.admin_id || currentUser?.adminId;
  return userClient ? String(userClient).trim() : '0';
};

const resolveEntityObject = (itemOrId, lists, idKeys) => {
  if (typeof itemOrId === 'object') {
    return mergeItemJson(itemOrId, 'delete entity');
  }
  const merged = lists.flat();
  return merged.find((item) => idKeys.some((k) => String(item[k]) === String(itemOrId))) || { id: itemOrId };
};

export const executeDeleteCourseWorkflow = ({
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
}) => {
  if (!courseOrId) return;
  const courseObj = resolveEntityObject(courseOrId, [courses || [], assignedCourses || [], myPersonalCourses || []], ['id', 'course_id']);
  const courseId = courseObj.id || courseObj.course_id || courseObj.courseId;
  if (!courseId) return;

  if (!isSuperAdminView && resolveRawItemSource(courseObj, true) === '1') {
    setCustomAlert({
      show: true,
      title: 'Action Not Allowed',
      message: 'This course is a platform course (Course Source: 1). Admins and authors can only view this course; deletion is not permitted.',
      type: 'warning',
      buttonText: 'OK'
    });
    return;
  }

  const courseTitle = courseObj.course_title || courseObj.title || 'Course';
  const courseScope = courseObj.video_scope ?? courseObj.videoSource ?? courseObj.video_source ?? 2;

  showConfirmDelete(`Are you sure you want to delete course "${courseTitle}"?`, async () => {
    try {
      setLoading(true);
      const payload = {
        formstep: 'deleteCourse',
        id: String(courseId),
        course_id: String(courseId),
        video_scope: courseScope,
        client_id: resolveDropdownClientId(selectedAdminId, currentUser),
        isSuperAdmin: Boolean(isSuperAdminView)
      };
      const deleteFn = api.courses?.deleteCourse || api.videos?.deleteCourse;
      await deleteFn(payload);
      showSuccess('Course deleted successfully');
      lastFetchedCoursesRef.current = null;
      void fetchCourses(selectedAdminId);
    } catch (err) {
      logger.error('Failed to delete course:', err);
      showError(err.message || 'Failed to delete course');
    } finally {
      setLoading(false);
    }
  });
};

export const executeDeleteVideoWorkflow = ({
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
}) => {
  if (!videoOrId) return;
  const videoObj = resolveEntityObject(videoOrId, [myVideos || [], assignedVideos || [], myPersonalVideos || []], ['id', 'video_id']);
  const videoId = videoObj.id || videoObj.video_id || videoObj.videoId;
  if (!videoId) return;

  if (!isSuperAdminView && resolveRawItemSource(videoObj, false) === '1') {
    setCustomAlert({
      show: true,
      title: 'Action Not Allowed',
      message: 'This video is a platform video (Video Source: 1). Admins and authors can only view this video; deletion is not permitted.',
      type: 'warning',
      buttonText: 'OK'
    });
    return;
  }

  const videoTitle = videoObj.title || videoObj.video_title || 'Video';
  const videoScope = videoObj.video_scope ?? videoObj.videoSource ?? videoObj.video_source ?? 2;

  showConfirmDelete(`Are you sure you want to delete "${videoTitle}"?`, async () => {
    try {
      setLoading(true);
      const payload = {
        formstep: 'deleteVideo',
        id: String(videoId),
        video_id: String(videoId),
        video_scope: videoScope,
        client_id: resolveDropdownClientId(selectedAdminId, currentUser),
        isSuperAdmin: Boolean(isSuperAdminView)
      };
      await api.videos.deleteVideo(payload);
      showSuccess('Video deleted successfully');
      lastFetchedVideosRef.current = null;
      void fetchVideos(selectedAdminId);
    } catch (err) {
      logger.error('Failed to delete video:', err);
      showError(err.message || 'Failed to delete video');
    } finally {
      setLoading(false);
    }
  });
};

const hydrateCourseSubCategoryAfterFetch = async ({
  resolvedCatId,
  subCatRaw,
  subCatClientId,
  effectiveUploadForClient,
  resolvedVideoSource,
  fetchSubCategories,
  setCourseForm
}) => {
  if (!resolvedCatId) return;
  const subList = await fetchSubCategories(resolvedCatId, subCatClientId, effectiveUploadForClient, resolvedVideoSource, 'course');
  if (Array.isArray(subList) && subList.length > 0) {
    const foundSub = findMatchingOption(
      subList,
      subCatRaw,
      ['id', 'subcategory_id', 'sub_category_id'],
      ['name', 'sub_category_name', 'subcategory', 'subcategory_name', 'title', 'label']
    );
    const resolvedSubId = foundSub
      ? String(foundSub.id || foundSub.subcategory_id || foundSub.sub_category_id || '')
      : String(subCatRaw || subList[0]?.id || '');
    setCourseForm((prev) => ({ ...prev, subCategory: resolvedSubId }));
  } else if (subCatRaw) {
    setCourseForm((prev) => ({ ...prev, subCategory: String(subCatRaw) }));
  }
};

const parseEntityForEdit = (item, contextLabel, fallbackToast, toast) => {
  if (!item.json) return item;
  try {
    return mergeItemJson(item, contextLabel);
  } catch (error) {
    logger.error('Failed to parse item JSON payload:', error);
    toast.error(fallbackToast);
    return item;
  }
};

const showPlatformEditBlockedAlert = (setCustomAlert, entityLabel, scopeLabel) => {
  setCustomAlert({
    show: true,
    title: 'Action Not Allowed',
    message: `This ${entityLabel} is a platform ${entityLabel} (${scopeLabel}: 1). Admins and authors can only view this ${entityLabel}; editing is not permitted.`,
    type: 'warning',
    buttonText: 'OK'
  });
};

const resetDropdownFetchGuards = (ctx) => {
  ctx.isFetchingDropdownDataRef.current = false;
  ctx.lastFetchedSubCatIdRef.current = null;
  ctx.lastFetchedDropdownRef.current = null;
  ctx.dropdownPromiseRef.current = null;
};

const applyCourseImagesForEdit = (itemObj, isDraftMode, setCourseThumbnailUrl, setCourseBannerUrl) => {
  const thumb = itemObj.thumbnail_image || itemObj.thumbnail_url || itemObj.thumbnailUrl || itemObj.thumbnail || itemObj.image || '';
  const bnr = itemObj.banner_image || itemObj.banner_url || itemObj.bannerUrl || itemObj.banner || itemObj.banner_img || '';
  setCourseThumbnailUrl(thumb && isDraftMode ? decryptUrl(thumb) : String(thumb || ''));
  setCourseBannerUrl(bnr && isDraftMode ? decryptUrl(bnr) : String(bnr || ''));
};

const applyCourseEditModeState = ({ item, itemObj, isDraftMode, isViewOnly, ctx }) => {
  if (isDraftMode) {
    ctx.isNavigatingFromDraftRef.current = true;
    ctx.uploadingDraftIdRef.current = itemObj.id || item.id || null;
    ctx.setIsCourseViewOnly(false);
    ctx.setEditingCourse(null);
  } else {
    ctx.setIsCourseViewOnly(isViewOnly);
    ctx.setEditingCourse(itemObj);
  }
  ctx.lastFetchedSubCatIdRef.current = null;
};

const fetchAndBindEditedCourseCategories = async ({ setup, ctx }) => {
  const data = await ctx.fetchDropdownDataWithClient(
    setup.targetClientId,
    'course',
    true,
    true,
    setup.uploadForClient,
    setup.videoSource
  );
  const resolvedDataCats = Array.isArray(data?.categories) ? data.categories : extractArrayPayload(data);
  const catsList = resolvedDataCats.length > 0 ? resolvedDataCats : ctx.categories;
  let resolvedCatId = String(setup.catRaw || '');
  if (catsList?.length > 0) {
    const foundCat = findMatchingOption(catsList, setup.catRaw, ['id'], ['name', 'category', 'title']);
    resolvedCatId = foundCat ? String(foundCat.id) : String(setup.catRaw || catsList[0]?.id || '');
  }
  ctx.setCourseForm((prev) => ({ ...prev, category: resolvedCatId }));
  ctx.lastFetchedSubCatIdRef.current = null;
  await hydrateCourseSubCategoryAfterFetch({
    resolvedCatId,
    subCatRaw: setup.subCatRaw,
    subCatClientId: setup.targetClientId,
    effectiveUploadForClient: setup.uploadForClient,
    resolvedVideoSource: setup.videoSource,
    fetchSubCategories: ctx.fetchSubCategories,
    setCourseForm: ctx.setCourseForm
  });
};

export const loadCourseOrDraftForEdit = async ({ item, isDraftMode = false, isViewOnly = false, ctx }) => {
  if (!item) return;
  const fallbackToast = isDraftMode ? 'Unable to load some draft details.' : 'Some course details could not be loaded.';
  const itemObj = parseEntityForEdit(item, isDraftMode ? 'draft edit' : 'course edit', fallbackToast, ctx.toast);

  if (!isDraftMode && !isViewOnly && !ctx.isSuperAdminView && resolveRawItemSource(itemObj, true) === '1') {
    showPlatformEditBlockedAlert(ctx.setCustomAlert, 'course', 'Course Source');
    return;
  }

  applyCourseEditModeState({ item, itemObj, isDraftMode, isViewOnly, ctx });

  const setup = resolveCourseFormSetup(itemObj, {
    categories: ctx.categories,
    languages: ctx.languages,
    levels: ctx.levels,
    visibilities: ctx.visibilities,
    combinedAdmins: [...ctx.authorAdminsList, ...ctx.adminsList],
    isSuperAdmin: ctx.isSuperAdmin,
    isSuperAdminView: ctx.isSuperAdminView,
    currentUser: ctx.currentUser,
    selectedAdminId: ctx.selectedAdminId,
    requireRawVisForPrivateOverride: isDraftMode
  });
  ctx.setCourseForm(setup.formState);
  applyCourseImagesForEdit(itemObj, isDraftMode, ctx.setCourseThumbnailUrl, ctx.setCourseBannerUrl);

  try {
    const hydrated = hydrateCourseChapters(itemObj.chapters, ctx.visibilities, setup.visVal, { decryptVideoUrls: isDraftMode });
    ctx.setChapters(hydrated);
  } catch (err) {
    const fallbackErr = isDraftMode ? 'Draft quiz parsing error: no valid correct option' : 'Quiz parsing error: no valid correct option';
    ctx.showError(err.message || fallbackErr);
    return;
  }

  ctx.setActiveTab('course_upload');
  resetDropdownFetchGuards(ctx);
  await fetchAndBindEditedCourseCategories({ setup, ctx });
};

const fetchDirectFallbackCategories = async ({ api, clientId, uploadType, videoSource, setCategories }) => {
  try {
    const directCats = await api.vdcategories.getCategories(clientId, uploadType, videoSource);
    const rawCats = extractArrayPayload(directCats);
    if (rawCats.length > 0) {
      const normalized = rawCats.map((item) => normalizeCategoryItem(item));
      setCategories(normalized);
      return normalized;
    }
  } catch (catErr) {
    logger.warn('Failed to fetch direct categories for edit video:', catErr);
  }
  return [];
};

const resolveCategoryIdFromList = (catsList, catRawId) => {
  if (catsList?.length > 0) {
    const foundCat = findMatchingOption(catsList, catRawId, ['id'], ['name', 'category_name', 'category', 'title']);
    return foundCat ? String(foundCat.id) : String(catRawId || catsList[0]?.id || '');
  }
  return catRawId ? String(catRawId) : '';
};

const applyMatchedMetaSelection = ({ list, rawVal, nameKeys, valueKeys, targetKey, fallbackToRaw, setUploadForm }) => {
  if (!list || list.length === 0) return;
  const found = findMatchingOption(list, rawVal, ['id'], nameKeys);
  let resolved = fallbackToRaw ? String(rawVal || '') : '';
  if (found) {
    const picked = valueKeys.map((k) => found[k]).find((v) => v !== undefined && v !== null && v !== '');
    if (picked !== undefined) resolved = String(picked);
  }
  if (resolved) {
    setUploadForm((prev) => ({ ...prev, [targetKey]: resolved }));
  }
};

const resolveEditVideoCategoryAndMeta = async ({ catsList, langsList, plansList, setup, setUploadForm }) => {
  const resolvedCatId = resolveCategoryIdFromList(catsList, setup.catRawId);
  if (resolvedCatId) setUploadForm((prev) => ({ ...prev, category: resolvedCatId }));

  applyMatchedMetaSelection({
    list: langsList,
    rawVal: setup.langVal,
    nameKeys: ['name', 'title', 'language_name'],
    valueKeys: ['id', 'language_id', 'code'],
    targetKey: 'languageId',
    fallbackToRaw: false,
    setUploadForm
  });
  applyMatchedMetaSelection({
    list: plansList,
    rawVal: setup.planRaw || '',
    nameKeys: ['name', 'plan_name', 'title'],
    valueKeys: ['id', 'plan_id', 'name'],
    targetKey: 'planId',
    fallbackToRaw: true,
    setUploadForm
  });
  return resolvedCatId;
};

const resolveEditVideoSubCategory = async ({ resolvedCatId, targetClientId, setup, ctx }) => {
  if (!resolvedCatId) return;
  ctx.lastFetchedSubCatIdRef.current = null;
  const subList = await ctx.fetchSubCategories(
    resolvedCatId,
    targetClientId,
    setup.effectiveUploadForClient,
    setup.resolvedVideoSource,
    'video'
  );
  if (Array.isArray(subList) && subList.length > 0) {
    const foundSub = findMatchingOption(subList, setup.subCatRaw, ['id', 'subcategory_id', 'sub_category_id'], ['name', 'subcategory', 'subcategory_name', 'title']);
    const resolvedSubId = foundSub
      ? String(foundSub.id || foundSub.subcategory_id || foundSub.sub_category_id || '')
      : String(setup.subCatRaw || subList[0]?.id || '');
    if (resolvedSubId) ctx.setUploadForm((prev) => ({ ...prev, subCategory: resolvedSubId }));
  } else if (setup.subCatRaw) {
    ctx.setUploadForm((prev) => ({ ...prev, subCategory: String(setup.subCatRaw) }));
  }
};

export const loadVideoForEditing = async ({ video, ctx }) => {
  if (!video) return;
  const videoObj = parseEntityForEdit(video, 'video edit', 'Some video details could not be loaded.', ctx.toast);
  if (!ctx.isSuperAdminView && resolveRawItemSource(videoObj, false) === '1') {
    showPlatformEditBlockedAlert(ctx.setCustomAlert, 'video', 'Video Source');
    return;
  }

  ctx.setEditingVideo(videoObj);
  const setup = resolveVideoEditFormSetup(videoObj, { categories: ctx.categories, selectedAdminId: ctx.selectedAdminId });
  ctx.setUploadForm(setup.formState);
  ctx.setThumbPreviewUrl(resolveThumbnailUrl(videoObj) || null);
  ctx.setVideoPreviewUrl(resolveVideoUrl(videoObj) || null);
  ctx.changeTab('video_edit');

  const isPrivate = Boolean(setup.clientVal) || ['private', '2'].includes(String(setup.visVal || '').toLowerCase());
  if (isPrivate) void ctx.fetchAdminsList();

  const targetClientId = setup.effectiveUploadForClient ? setup.clientVal : null;
  resetDropdownFetchGuards(ctx);

  const data = await ctx.fetchDropdownDataWithClient(
    targetClientId,
    'video',
    true,
    true,
    setup.effectiveUploadForClient,
    setup.resolvedVideoSource
  );
  const extractedDataCats = Array.isArray(data?.categories) ? data.categories : extractArrayPayload(data);
  let catsList = extractedDataCats.length > 0 ? extractedDataCats : ctx.categories;
  if (!catsList || catsList.length === 0) {
    catsList = await fetchDirectFallbackCategories({
      api: ctx.api,
      clientId: targetClientId,
      uploadType: setup.effectiveUploadForClient,
      videoSource: setup.resolvedVideoSource,
      setCategories: ctx.setCategories
    });
  }

  const langsList = Array.isArray(data?.languages) ? data.languages : ctx.languages;
  const plansList = Array.isArray(data?.plans) ? data.plans : ctx.plans;
  const resolvedCatId = await resolveEditVideoCategoryAndMeta({ catsList, langsList, plansList, setup, setUploadForm: ctx.setUploadForm });
  await resolveEditVideoSubCategory({ resolvedCatId, targetClientId, setup, ctx });
};

const syncExistingCourseTranscriptImmediate = async ({ ctx, existingCourseId, chapterId, videoId, targetFileId, subRes, tracks }) => {
  if (!existingCourseId) return;
  try {
    await ctx.api.videos.updateTranscriptCourse({
      formstep: 'transcriptCourse',
      course_id: String(existingCourseId),
      courseId: String(existingCourseId),
      video_scope: ctx.isSuperAdminView ? '0' : '2',
      client_id: String(ctx.selectedAdminId || '0'),
      isSuperAdmin: Boolean(ctx.isSuperAdminView),
      chapters: [
        {
          chapter_id: String(chapterId),
          chapterId: String(chapterId),
          videos: [
            {
              video_id: String(targetFileId || videoId),
              videoId: String(targetFileId || videoId),
              vd_id: String(targetFileId || videoId),
              subtitles: subRes.subtitles,
              subtitleTracks: tracks || [],
              subtitle_tracks: tracks || [],
              transcripts: subRes.transcripts || {},
              transcript: subRes.transcript || subRes.transcripts?.en || []
            }
          ]
        }
      ]
    });
  } catch (immedSyncErr) {
    logger.warn('[Course Transcription Background] Immediate transcriptCourse sync warning:', immedSyncErr.message);
  }
};

const triggerChapterVideoTranscriptSync = async ({ chapterId, videoId, targetFileId, fileName, ctx }) => {
  try {
    const subRes = await ctx.api.videos.generateSubtitles(targetFileId, fileName);
    if (!subRes?.subtitles || !subRes?.transcripts) return null;

    const currentEntry = ctx.courseTranscriptsRef.current[`${chapterId}_${videoId}`];
    if (currentEntry) currentEntry.data = subRes;

    const tracks = subRes.subtitleTracks || subRes.subtitle_tracks;
    ctx.updateVideoProp(chapterId, videoId, 'subtitles', subRes.subtitles);
    if (tracks) ctx.updateVideoProp(chapterId, videoId, 'subtitleTracks', tracks);
    ctx.updateVideoProp(chapterId, videoId, 'transcripts', subRes.transcripts);
    if (subRes.transcript) ctx.updateVideoProp(chapterId, videoId, 'transcript', subRes.transcript);

    const existingCourseId = ctx.editingCourse?.id || ctx.editingCourse?.course_id || ctx.courseForm?.id || ctx.courseForm?.course_id;
    await syncExistingCourseTranscriptImmediate({ ctx, existingCourseId, chapterId, videoId, targetFileId, subRes, tracks });
    return subRes;
  } catch (subErr) {
    logger.warn(`[Course Transcription Background] Subtitle generation warning for chapter ${chapterId}, video ${videoId}:`, subErr.message);
    return null;
  }
};

const applyUploadedVideoProps = (chapterId, videoId, completeRes, targetFileId, updateVideoProp) => {
  updateVideoProp(chapterId, videoId, 'uploadStatus', 'success');
  updateVideoProp(chapterId, videoId, 'videoUrl', completeRes.minioUrl);
  if (targetFileId) updateVideoProp(chapterId, videoId, 'videoId', targetFileId);
  if (completeRes.subtitles) updateVideoProp(chapterId, videoId, 'subtitles', completeRes.subtitles);
  const tracks = completeRes.subtitleTracks || completeRes.subtitle_tracks;
  if (tracks) updateVideoProp(chapterId, videoId, 'subtitleTracks', tracks);
  if (completeRes.transcripts) updateVideoProp(chapterId, videoId, 'transcripts', completeRes.transcripts);
  if (completeRes.transcript) updateVideoProp(chapterId, videoId, 'transcript', completeRes.transcript);
  updateVideoProp(chapterId, videoId, 'isNewlyUploaded', true);
  updateVideoProp(chapterId, videoId, 'hasChanged', true);
};

export const uploadChapterVideoWithTranscript = async ({ chapterId, videoId, file, ctx }) => {
  if (!file) return;
  if (file.size === 0) return ctx.showError('The selected video file is empty (0 bytes). Please select a valid video file.');
  if (!isMp4File(file)) return ctx.showError('Unsupported file format. Please select an MP4 video file (.mp4).');

  const capturedDuration = await ctx.getVideoDuration(file);
  if (capturedDuration > 0) ctx.updateVideoProp(chapterId, videoId, 'duration', ctx.formatSecondsToTime(capturedDuration));
  if (await ctx.verifyFileContent(file)) return;

  ctx.updateVideoProp(chapterId, videoId, 'uploadStatus', 'uploading');
  ctx.updateVideoProp(chapterId, videoId, 'fileName', file.name);

  try {
    const completeRes = await uploadFileInChunks(file, {
      duration: capturedDuration || 480,
      onProgress: (percent) => ctx.updateVideoProp(chapterId, videoId, 'uploadProgress', percent)
    });
    const targetFileId = completeRes.fileId || completeRes.videoId;
    applyUploadedVideoProps(chapterId, videoId, completeRes, targetFileId, ctx.updateVideoProp);

    const transcriptPromise = triggerChapterVideoTranscriptSync({ chapterId, videoId, targetFileId, fileName: file.name, ctx });
    const transcriptEntry = {
      chapterId,
      videoId,
      fileId: targetFileId,
      fileName: file.name,
      videoUrl: completeRes.minioUrl,
      promise: transcriptPromise,
      data: completeRes.subtitles ? completeRes : null
    };
    ctx.courseTranscriptsRef.current[`${chapterId}_${videoId}`] = transcriptEntry;
    if (completeRes.minioUrl) ctx.courseTranscriptsRef.current[completeRes.minioUrl] = transcriptEntry;
    if (targetFileId) ctx.courseTranscriptsRef.current[String(targetFileId)] = transcriptEntry;
  } catch (err) {
    logger.error('Failed to upload chapter video:', err);
    ctx.updateVideoProp(chapterId, videoId, 'uploadStatus', 'error');
    ctx.showError(`Failed to upload video: ${err.message}`);
  }
};

const cleanupPublishedDraftIfNeeded = async (ctx, isDraft) => {
  if (!ctx.uploadingDraftIdRef.current || isDraft) return;
  try {
    const deleteFn = ctx.api.drafts?.deleteCourseDraft || ctx.api.videos?.deleteCourseDraft;
    await deleteFn?.(ctx.uploadingDraftIdRef.current);
  } catch (dErr) {
    logger.warn('Could not delete draft after publishing:', dErr);
  }
  ctx.uploadingDraftIdRef.current = null;
  ctx.lastFetchedCourseDraftRef.current = null;
  void ctx.fetchCourseDrafts(ctx.selectedAdminId);
};

const resetCourseAfterSubmit = (ctx, isDraft) => {
  ctx.setUploadProgress('');
  ctx.setEditingCourse(null);
  ctx.setCourseForm({
    title: '',
    description: '',
    category: ctx.categories[0]?.id || '',
    subCategory: '',
    languageId: ctx.languages[0]?.id || ctx.languages[0]?.language_id || '',
    instructor: '',
    level: ctx.levels[0]?.id || ctx.levels[0]?.level || 'Beginner',
    tags: '',
    totalChapters: '',
    visibility: '',
    adminId: ''
  });
  ctx.setChapters([]);
  ctx.setCourseThumbnailUrl('');
  ctx.setCourseBannerUrl('');
  void ctx.fetchCourses(ctx.selectedAdminId);
  ctx.changeTab(isDraft ? 'course_draft' : 'course_all');
};

export const executeCourseSubmitWorkflow = async ({ isDraft, ctx }) => {
  const validationError = validateCourseFormSubmission({
    courseForm: ctx.courseForm,
    chapters: ctx.chapters,
    visibilities: ctx.visibilities,
    courseThumbnailUrl: ctx.courseThumbnailUrl,
    isSuperAdmin: ctx.isSuperAdmin,
    isAuthorAdminUser: ctx.isAuthorAdminUser,
    isSuperAdminView: ctx.isSuperAdminView
  });
  if (validationError) return ctx.showError(validationError);

  let progressMsg = 'Publishing course...';
  if (isDraft) progressMsg = 'Saving course draft...';
  else if (ctx.editingCourse) progressMsg = 'Updating course...';
  ctx.setUploadProgress(progressMsg);

  try {
    const payload = await buildCourseSubmissionPayload({
      courseForm: ctx.courseForm,
      chapters: ctx.chapters,
      courseThumbnailUrl: ctx.courseThumbnailUrl,
      courseBannerUrl: ctx.courseBannerUrl,
      editingCourse: ctx.editingCourse,
      isDraft,
      categories: ctx.categories,
      subCategories: ctx.subCategories,
      languages: ctx.languages,
      levels: ctx.levels,
      visibilities: ctx.visibilities,
      authorAdminsList: ctx.authorAdminsList,
      adminsList: ctx.adminsList,
      isAuthorAdminUser: ctx.isAuthorAdminUser,
      isSuperAdminView: ctx.isSuperAdminView,
      isSuperAdmin: ctx.isSuperAdmin,
      currentUser: ctx.currentUser,
      selectedAdminId: ctx.selectedAdminId
    });

    const submittedChapters = [...ctx.chapters];
    const storedTranscripts = { ...ctx.courseTranscriptsRef.current };
    const courseRes = await ctx.api.videos.uploadCourse(payload);

    if (!ctx.editingCourse && !isDraft) {
      try {
        await ctx.api.notifications.sendCampaign('all', 'New Course Published', `"${payload.title || 'A new course'}" has been published. Check it out now!`);
      } catch (notifErr) {
        logger.warn('Course notification call warning:', notifErr);
      }
    }

    void syncCourseTranscriptsInBackground({
      courseRes,
      payload,
      submittedChapters,
      storedTranscripts,
      isEditMode: Boolean(ctx.editingCourse),
      isSuperAdminView: ctx.isSuperAdminView,
      selectedAdminId: ctx.selectedAdminId
    });

    await cleanupPublishedDraftIfNeeded(ctx, isDraft);

    let succMsg = 'Course created successfully! Subtitles and transcripts are syncing in the background.';
    if (isDraft) succMsg = 'Course saved as draft!';
    else if (ctx.editingCourse) succMsg = 'Course updated successfully! Subtitles and transcripts are syncing in the background.';
    ctx.showSuccess(succMsg);
    resetCourseAfterSubmit(ctx, isDraft);
  } catch (err) {
    logger.error('Failed to submit course:', err);
    ctx.setUploadProgress('');
    ctx.showError(`Failed to submit course: ${err.message}`);
  }
};

const readDurationSafe = async (getVideoDuration, videoFile) => {
  try {
    const dur = await getVideoDuration(videoFile);
    return dur > 0 ? dur : 480;
  } catch (durErr) {
    logger.warn('Failed to determine uploaded video duration, using fallback:', durErr);
    return 480;
  }
};

const uploadVideoAssetsIfProvided = async (ctx) => {
  let videoUrl = ctx.editingVideo ? (ctx.editingVideo.videoUrl || ctx.editingVideo.video_url || ctx.editingVideo.url || '') : '';
  let extractedSubtitles = null;
  let extractedSubtitleTracks = null;
  let extractedTranscripts = null;
  let extractedVideoId = null;

  if (ctx.videoFile) {
    const fileDuration = await readDurationSafe(ctx.getVideoDuration, ctx.videoFile);
    ctx.setUploadProgress('Initiating chunked upload for Video...');
    const completeRes = await uploadFileInChunks(ctx.videoFile, {
      duration: fileDuration,
      onProgress: (percent, idx, total) => ctx.setUploadProgress(`Uploading Video: ${percent}% (${idx + 1}/${total} chunks)`)
    });
    videoUrl = completeRes.minioUrl;
    extractedSubtitles = completeRes.subtitles || null;
    extractedSubtitleTracks = completeRes.subtitleTracks || completeRes.subtitle_tracks || null;
    extractedTranscripts = completeRes.transcripts || null;
    extractedVideoId = completeRes.fileId || completeRes.videoId || null;
  }

  let thumbnailUrl = ctx.editingVideo ? (ctx.editingVideo.thumbnailUrl || ctx.editingVideo.thumbnail || ctx.editingVideo.thumbnail_image || '') : '';
  if (ctx.thumbnailFile) {
    ctx.setUploadProgress('Initiating chunked upload for Thumbnail...');
    const thumbRes = await uploadFileInChunks(ctx.thumbnailFile, {
      duration: 480,
      onProgress: (percent, idx, total) => ctx.setUploadProgress(`Uploading Thumbnail: ${percent}% (${idx + 1}/${total} chunks)`)
    });
    thumbnailUrl = thumbRes.minioUrl;
  }

  return { videoUrl, thumbnailUrl, extractedSubtitles, extractedSubtitleTracks, extractedTranscripts, extractedVideoId };
};

const finalizeVideoUploadSuccess = async ({ ctx, registerPayload, registerRes, assets }) => {
  const createdVideoId = extractCreatedVideoId(registerRes, ctx.editingVideo, assets.extractedVideoId);

  if (!ctx.editingVideo) {
    try {
      await ctx.api.notifications.sendCampaign('all', 'New Video Added', `"${registerPayload.title || 'A new video'}" has been uploaded. Watch it now!`);
    } catch (notifErr) {
      logger.warn('Video notification call warning:', notifErr);
    }
  }

  const succMsg = ctx.editingVideo
    ? 'Video updated successfully!'
    : 'Video uploaded successfully! Subtitles and transcripts are being synced in the background.';
  ctx.showSuccess(succMsg);
  ctx.resetVideoFormToDefault();
  ctx.lastFetchedVideosRef.current = null;
  void ctx.fetchVideos(ctx.selectedAdminId);
  ctx.changeTab('video_all');

  const targetVidId = createdVideoId || assets.extractedVideoId;
  const targetFileId = assets.extractedVideoId || createdVideoId;
  if (ctx.videoFile && targetVidId) {
    void syncVideoTranscriptInBackground(targetVidId, targetFileId, ctx.videoFile.name);
  }
};

export const executeVideoUploadWorkflow = async ({ ctx }) => {
  ctx.setError('');
  ctx.setUploadProgress('');

  const isPrivate = ctx.isVisibilityPrivate(ctx.uploadForm.visibility);
  const validationError = validateVideoUploadInput({
    uploadForm: ctx.uploadForm,
    editingVideo: ctx.editingVideo,
    videoFile: ctx.videoFile,
    thumbnailFile: ctx.thumbnailFile,
    thumbPreviewUrl: ctx.thumbPreviewUrl,
    isSuperAdmin: ctx.isSuperAdmin,
    isPrivate
  });
  if (validationError) return ctx.showError(validationError);
  if (ctx.videoFile && (await ctx.verifyFileContent(ctx.videoFile))) return;
  if (ctx.thumbnailFile && (await ctx.verifyFileContent(ctx.thumbnailFile))) return;

  try {
    const assets = await uploadVideoAssetsIfProvided(ctx);
    ctx.setUploadProgress(ctx.editingVideo ? 'Updating video metadata...' : 'Registering video metadata with database...');
    const registerPayload = await buildRegisterVideoPayload({
      uploadForm: ctx.uploadForm,
      editingVideo: ctx.editingVideo,
      ...assets,
      subCategories: ctx.subCategories,
      visibilities: ctx.visibilities,
      languages: ctx.languages,
      isSuperAdmin: ctx.isSuperAdmin,
      isPrivate,
      selectedAdminId: ctx.selectedAdminId
    });

    const registerRes = await ctx.api.videos.registerVideo(registerPayload);
    await finalizeVideoUploadSuccess({ ctx, registerPayload, registerRes, assets });
  } catch (err) {
    logger.error('Failed to register/upload video:', err);
    ctx.showError(`Video ${ctx.editingVideo ? 'update' : 'upload'} failed: ${err.message || 'Server error'}`);
  } finally {
    ctx.setUploadProgress('');
  }
};
