import logger from '../../utils/logger';
import {
  buildPersonPayload,
  deduplicateSubCategories,
  extractListFromResponse,
  findMatchingOption,
  formatDateToYYYYMMDD,
  mergeItemJson,
  normalizeCategoryItem,
  validatePersonForm
} from './adminHelpers';
import {
  createNormalizedExcelFile,
  extractConflictItems,
  parseAndValidateExcelFile
} from './excelBulkHelpers';

export const printReportTable = (adminReportType, exportList) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;

  const reportTitle = adminReportType.replaceAll('_', ' ').toUpperCase();
  const doc = printWindow.document;
  doc.title = `${reportTitle} - Report`;

  const styleEl = doc.createElement('style');
  styleEl.textContent = [
    'body { font-family: Arial, sans-serif; margin: 30px; color: #333; }',
    'h1 { color: #6366f1; margin-bottom: 5px; }',
    'p { color: #666; font-size: 13px; margin-bottom: 20px; }',
    'table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }',
    'th { border: 1px solid #ddd; padding: 8px; background: #f2f2f2; text-align: left; }',
    'td { border: 1px solid #ddd; padding: 8px; }',
    '@media print { body { margin: 0; } }'
  ].join('\n');
  doc.head.replaceChildren(styleEl);

  const heading = doc.createElement('h1');
  heading.textContent = `${reportTitle} REPORT`;

  const subtitle = doc.createElement('p');
  subtitle.textContent = `Generated on ${new Date().toLocaleString()}`;

  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const headRow = doc.createElement('tr');
  const columnKeys = Object.keys(exportList[0] || {});
  columnKeys.forEach((key) => {
    const th = doc.createElement('th');
    th.textContent = key.replaceAll('_', ' ').toUpperCase();
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = doc.createElement('tbody');
  exportList.forEach((row) => {
    const tr = doc.createElement('tr');
    Object.values(row).forEach((val) => {
      const td = doc.createElement('td');
      td.textContent = String(val ?? '');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  doc.body.replaceChildren(heading, subtitle, table);
  printWindow.focus();
  printWindow.print();
  return true;
};

const matchPrefixSubCategory = (subCategories, rawSub) => {
  if (!subCategories.length || !rawSub) return null;
  const target = String(rawSub).trim().toLowerCase();
  return subCategories.find((s) => {
    const sId = String(s.id || s.subcategory_id || s.sub_category_id || '');
    const sName = String(s.name || s.subcategory || s.subcategory_name || s.title || '').trim().toLowerCase();
    if (sId === target || sName === target) return true;
    return Boolean(sName && target && (sName.startsWith(target.slice(0, 8)) || target.startsWith(sName.slice(0, 8))));
  });
};

export const extractArrayPayload = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  return [];
};

export const resolveSourceSettings = (formObj, isSuperAdmin, isVisibilityPrivate, uploadType, videoSource) => {
  const isPrivate = isVisibilityPrivate(formObj.visibility);
  const effectiveUploadType = uploadType ?? (isSuperAdmin && isPrivate ? Boolean(formObj.uploadForClient) : null);
  let effectiveVideoSource = videoSource ?? formObj.videoSource ?? null;
  if (effectiveVideoSource === null && effectiveUploadType !== null) {
    effectiveVideoSource = effectiveUploadType ? 2 : 1;
  }
  return { effectiveUploadType, effectiveVideoSource };
};

export const extractValidCoursesFromResponse = (data) =>
  extractArrayPayload(data).filter(
    (c) => c && typeof c === 'object' && Object.keys(c).length > 0 && (c.id || c.title || c.course_title || c.name)
  );

export const matchCourseFormSelections = ({
  courseCat,
  courseSubCat,
  courseVis,
  categories,
  subCategories,
  visibilities
}) => {
  const updates = {};
  const nextCat = matchFieldOptionId(categories, courseCat, ['id'], ['name', 'category', 'title']);
  if (nextCat) updates.category = nextCat;

  const foundSub = matchPrefixSubCategory(subCategories, courseSubCat);
  if (foundSub && String(courseSubCat) !== String(foundSub.id)) updates.subCategory = String(foundSub.id);

  if (visibilities.length > 0) {
    const nextVis = matchFieldOptionId(visibilities, courseVis || '', ['id'], ['name', 'visibility', 'title']);
    if (nextVis) updates.visibility = nextVis;
    else if (!courseVis) updates.visibility = String(visibilities[0].id);
  }
  return Object.keys(updates).length > 0 ? updates : null;
};

const matchFieldOptionId = (list, rawVal, idKeys, nameKeys, fallbackNameAsId = false) => {
  if (!list.length || !rawVal) return null;
  const found = findMatchingOption(list, rawVal, idKeys, nameKeys);
  if (!found) return null;
  const resolvedId = idKeys.map((k) => found[k]).find((v) => v !== undefined && v !== null && v !== '');
  const finalId = resolvedId ?? (fallbackNameAsId ? found.name : '');
  return finalId && String(rawVal) !== String(finalId) ? String(finalId) : null;
};

export const matchVideoFormSelections = ({
  uploadCat,
  uploadSubCat,
  uploadPlanId,
  categories,
  subCategories,
  plans
}) => {
  const updates = {};
  const nextCat = matchFieldOptionId(categories, uploadCat, ['id'], ['name', 'category', 'title']);
  if (nextCat) updates.category = nextCat;

  const foundSub = matchPrefixSubCategory(subCategories, uploadSubCat);
  const nextSub = String(foundSub?.id || foundSub?.subcategory_id || foundSub?.sub_category_id || '');
  if (nextSub && String(uploadSubCat) !== nextSub) updates.subCategory = nextSub;

  const nextPlan = matchFieldOptionId(plans, uploadPlanId, ['id', 'plan_id'], ['name', 'plan_name', 'title'], true);
  if (nextPlan) updates.planId = nextPlan;

  return Object.keys(updates).length > 0 ? updates : null;
};

const extractFlatArray = (res) => {
  if (Array.isArray(res)) {
    return res.flat ? res.flat(Infinity) : res.reduce((acc, val) => acc.concat(val), []);
  }
  if (!res || typeof res !== 'object') return [];
  const rawList = res.data || res.admins || res.authorAdmins || res.result || res.json || res.author_admins;
  if (Array.isArray(rawList)) {
    return rawList.flat ? rawList.flat(Infinity) : rawList;
  }
  return [res];
};

export const normalizeAuthorAdminsResponse = (res) =>
  extractFlatArray(res)
    .map((rawItem) => {
      const itemObj = rawItem && typeof rawItem === 'object' && rawItem.json ? rawItem.json : rawItem;
      const adminId = itemObj?.id ?? itemObj?.admin_id ?? itemObj?.user_id ?? itemObj?.value ?? rawItem?.id ?? '';
      const fullName = itemObj?.firstName ? `${itemObj.firstName} ${itemObj.lastName || ''}`.trim() : '';
      const fallbackName = adminId ? `Admin ${adminId}` : '';
      const adminName =
        itemObj?.name || itemObj?.username || fullName || itemObj?.title || itemObj?.label || itemObj?.email || rawItem?.name || fallbackName;
      return {
        id: String(adminId),
        name: adminName,
        email: itemObj?.email || itemObj?.userEmail || rawItem?.email || ''
      };
    })
    .filter((a) => a.id !== '' && a.name !== '');

const extractPrimaryAuthorAdminList = async (api) => {
  try {
    const resAuthor = await api.vdadmins.getAuthorAdmin();
    const list = extractListFromResponse(resAuthor, ['data', 'authorAdmins']);
    if (list.length > 0) return list;
    if (resAuthor && typeof resAuthor === 'object' && (resAuthor.id || resAuthor.first_name || resAuthor.name)) {
      return [resAuthor];
    }
  } catch (e) {
    logger.warn('getAuthorAdmin failed, trying fallback:', e);
  }
  return [];
};

const extractSecondaryAuthorAdminList = async (api) => {
  try {
    const fetchAdminsFn = api.videos?.getAuthorAdmins || api.videos?.getAthorAdmins || api.vdadminVideos?.getAuthorAdmins || api.vdadminVideos?.getAthorAdmins;
    if (typeof fetchAdminsFn !== 'function') return [];
    const resOther = await fetchAdminsFn();
    return extractListFromResponse(resOther, ['data', 'result']);
  } catch (e) {
    logger.warn('getAuthorAdmins fallback failed:', e);
    return [];
  }
};

const extractTertiaryAdminsList = async (api) => {
  try {
    const resAdmins = await api.videos.getAdmins();
    const list = extractListFromResponse(resAdmins, ['admins', 'data', 'result']);
    if (list.length > 0) return list;
    if (resAdmins && typeof resAdmins === 'object' && (resAdmins.id || resAdmins.alpha_id || resAdmins.name)) {
      return [resAdmins];
    }
  } catch (e) {
    logger.warn('getAdmins fallback failed:', e);
  }
  return [];
};

export const fetchMergedAuthorAdminOptions = async (api) => {
  let list = await extractPrimaryAuthorAdminList(api);
  if (list.length === 0) {
    list = await extractSecondaryAuthorAdminList(api);
  }
  if (list.length === 0) {
    list = await extractTertiaryAdminsList(api);
  }

  return list
    .map((item) => {
      const combined = mergeItemJson(item, 'author admin item');
      const idVal = String(combined.id || combined.user_id || combined.admin_id || item.id || item.user_id || item.admin_id || '');
      const fullName = `${combined.first_name || ''} ${combined.last_name || ''}`.trim();
      const nameVal =
        combined.name || fullName || combined.username || combined.email || item.name || item.author_name || combined.author_name || `Author ${idVal}`;
      return { id: idVal, name: nameVal };
    })
    .filter((a) => a.id && a.name);
};

export const fetchMergedAdminsList = async (api) => {
  const res = await api.videos.getAdmins();
  const extracted = extractListFromResponse(res, ['admins', 'data']);
  if (extracted.length > 0) {
    return extracted.map((item) => item.json || item);
  }
  if (res && typeof res === 'object' && (res.id || res.alpha_id || res.name || res.username)) {
    return [(res.json || res)];
  }
  return [];
};

export const fetchAuthorAdminsTableData = async (api) => {
  const res = await api.vdadmins.getAuthorAdmin();
  if (Array.isArray(res)) return res.map((item) => item?.json || item);
  if (Array.isArray(res?.data)) return res.data.map((item) => item?.json || item);
  if (Array.isArray(res?.authorAdmins)) return res.authorAdmins.map((item) => item?.json || item);
  if (res && typeof res === 'object') {
    if (res.json) return [res.json];
    if (res.name || res.email || res.first_name || res.id) return [res];
    const arrayProp = Object.values(res).find((val) => Array.isArray(val));
    if (arrayProp) return arrayProp.map((item) => item?.json || item);
  }
  return [];
};

const parseDropdownRootObj = (res) => {
  if (Array.isArray(res) && res.length > 0) {
    const first = res[0];
    return first?.json ? mergeItemJson(first, 'dropdown root') : first;
  }
  return res?.data || res;
};

const normalizeDropdownPlans = (obj) => {
  const rawPlans = obj.plans || obj.plan || obj.plan_types || [];
  if (!Array.isArray(rawPlans) || rawPlans.length === 0) return [];
  return rawPlans.map((item) => {
    const itemObj = item && typeof item === 'object' ? (item.json || item) : { name: String(item), id: String(item) };
    const rawId = itemObj.id ?? itemObj.plan_id ?? itemObj.name ?? itemObj.plan ?? '';
    const planId = String(rawId);
    const planName = itemObj.name || itemObj.title || itemObj.plan_name || itemObj.plan || planId;
    return { id: planId, name: planName };
  });
};

const normalizeDropdownCategoriesWithFallback = async ({ obj, api, clientId, effectiveUploadType, effectiveVideoSource, showError }) => {
  const rawCats = obj.categories || obj.category || [];
  let normalizedCats = Array.isArray(rawCats) ? rawCats.map((item) => normalizeCategoryItem(item)) : [];
  if (normalizedCats.length > 0) return normalizedCats;
  try {
    const fb = await api.vdcategories.getCategories(clientId, effectiveUploadType, effectiveVideoSource);
    const fbRaw = extractArrayPayload(fb);
    if (fbRaw.length > 0) {
      normalizedCats = fbRaw.map((item) => normalizeCategoryItem(item));
    }
  } catch (fbErr) {
    logger.error('Fallback categories fetch failed:', fbErr);
    showError?.(fbErr.message || 'Failed to load categories. Please try again.');
  }
  return normalizedCats;
};

const normalizeAuthorAdminEntries = (rawAuthors) => {
  if (!Array.isArray(rawAuthors) || rawAuthors.length === 0) return null;
  return rawAuthors
    .map((item) => {
      const combined = { ...item, ...(item.json || {}) };
      const idVal = String(combined.id || combined.user_id || combined.admin_id || '');
      const fullName = combined.first_name ? `${combined.first_name} ${combined.last_name || ''}`.trim() : '';
      const nameVal = combined.name || fullName || combined.author_name || `Author ${idVal}`;
      return { id: idVal, name: nameVal };
    })
    .filter((a) => a.id && a.name);
};

export const fetchDropdownBundleFromApi = async ({ api, clientId, type, effectiveUploadType, effectiveVideoSource, showError }) => {
  const res = await api.vdcategories.getDropdownData(clientId, type, effectiveUploadType, effectiveVideoSource);
  const obj = parseDropdownRootObj(res);
  if (!obj || typeof obj !== 'object') return null;

  const normalizedCats = await normalizeDropdownCategoriesWithFallback({ obj, api, clientId, effectiveUploadType, effectiveVideoSource, showError });
  const rawLangs = obj.languages || obj.language || [];
  const normalizedLangs = (Array.isArray(rawLangs) ? rawLangs : []).map((item) => ({
    ...item,
    id: String(item.id || item.language_id || item.code || item.name || ''),
    name: item.name || item.language_name || item.title || String(item.id || '')
  }));

  const rawVis = obj.visibility || obj.visibilities || [];
  const normalizedVis = (Array.isArray(rawVis) ? rawVis : []).map((item) => ({
    ...item,
    id: String(item.id ?? item.visibility_id ?? item.vis_id ?? item.name ?? item.visibility ?? ''),
    name: String(item.name || item.visibility || item.label || item.id || '')
  }));

  const rawLevels = obj.course_levels || obj.levels || obj.course_level || [];
  const normalizedLevels =
    Array.isArray(rawLevels) && rawLevels.length > 0
      ? rawLevels.map((item) => ({ id: String(item.id ?? item.level_id ?? item.level ?? item.name ?? ''), name: item.name || item.level || item.title || String(item.id || '') }))
      : null;

  const normalizedPlans = normalizeDropdownPlans(obj);
  const rawQuizTypes = obj.quiz_types || obj.question_types || obj.question_type || [];
  const normalizedQuizTypes =
    Array.isArray(rawQuizTypes) && rawQuizTypes.length > 0
      ? rawQuizTypes.map((item) => ({ id: String(item.id ?? item.type_id ?? item.code ?? item.name ?? ''), name: item.name || item.label || item.type || item.title || String(item.id || '') }))
      : null;

  return {
    rawObj: obj,
    normalizedCats,
    normalizedLangs,
    normalizedVis,
    normalizedLevels,
    normalizedPlans,
    normalizedQuizTypes,
    admins: Array.isArray(obj.admins) && obj.admins.length > 0 ? obj.admins.map((item) => item.json || item) : null,
    mappedAuthors: normalizeAuthorAdminEntries(obj.author_admins)
  };
};

export const extractValidVideosFromResponse = (data) => {
  const rawList = extractListFromResponse(data, ['data', 'videos']);
  return rawList
    .map((item) => (item?.json && typeof item.json === 'object' ? item.json : item))
    .filter((v) => v && typeof v === 'object' && Object.keys(v).length > 0 && (v.id || v.video_id || v.title || v.video_title || v.videoUrl || v.video_url || v.fileName || v.name));
};

const resolveMatchedEntityField = (list, rawVal) => {
  const matched = (list || []).find((item) => String(item.id) === String(rawVal) || String(item.name).toLowerCase() === String(rawVal).toLowerCase());
  return {
    id: matched ? matched.id : rawVal,
    name: matched ? matched.name : String(rawVal)
  };
};

const resolveDobValue = (rawRecord, formatDob) => {
  const rawDob = rawRecord.date_of_birth || rawRecord.dob;
  if (!rawDob) return '';
  return formatDob ? formatDateToYYYYMMDD(rawDob) : String(rawDob).slice(0, 10);
};

export const preparePersonEditFormData = async ({
  rawRecord,
  statesList,
  genders,
  fetchStates,
  fetchGenders,
  fetchCities,
  resolveInitialCountry,
  formatDob = false
}) => {
  const states = statesList.length > 0 ? statesList : ((await fetchStates()) || []);
  const genderOpts = genders.length > 0 ? genders : ((await fetchGenders()) || []);

  const stateMatch = resolveMatchedEntityField(states, rawRecord.state_id || rawRecord.state || '');
  const resolvedStateId = String(stateMatch.id);
  const fetchedCities = resolvedStateId ? await fetchCities(resolvedStateId) : [];
  const cityMatch = resolveMatchedEntityField(fetchedCities, rawRecord.city_id || rawRecord.city || '');
  const genderMatch = resolveMatchedEntityField(genderOpts, rawRecord.gender_id || rawRecord.gender || '');
  const phoneVal = rawRecord.phonenumber || rawRecord.mobile || '';

  return {
    form: {
      firstName: rawRecord.first_name || rawRecord.firstName || '',
      lastName: rawRecord.last_name || rawRecord.lastName || '',
      email: rawRecord.email || '',
      mobile: phoneVal,
      gender: String(genderMatch.id),
      dob: resolveDobValue(rawRecord, formatDob),
      address: rawRecord.address || '',
      state: stateMatch.name,
      state_id: resolvedStateId,
      city: cityMatch.name,
      city_id: cityMatch.id,
      zipcode: rawRecord.zipcode || ''
    },
    country: resolveInitialCountry(rawRecord.country_iso || rawRecord.country_code, phoneVal)
  };
};

const showDuplicateOrServerError = (err, fallbackMessage, showError) => {
  const status = err?.status || err?.statusCode || err?.response?.status;
  const errMsg = String(err?.message || err || '');
  if (status === 422 || status === '422' || errMsg.includes('422')) {
    showError('Phone number already exist');
    return;
  }
  if (status === 433 || status === '433' || errMsg.includes('433')) {
    showError('Email Already exist');
    return;
  }
  showError(err?.message || fallbackMessage);
};

export const submitAuthorAdminWorkflow = async ({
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
}) => {
  const validation = validatePersonForm(authorAdminForm, authorAdminCountry);
  if (validation.error) {
    showError(validation.error);
    return;
  }

  setAuthorAdminFormLoading(true);
  try {
    const isEditing = Boolean(editingAuthorAdmin);
    const basePayload = buildPersonPayload(authorAdminForm, authorAdminCountry, validation.phoneValidation, validation.postalValidation);
    const payload = {
      ...basePayload,
      formstep: isEditing ? 'editAuthor' : 'addAuthorAdmin',
      id: isEditing ? (editingAuthorAdmin.id || editingAuthorAdmin.user_id || editingAuthorAdmin.admin_id || editingAuthorAdmin._id) : undefined,
      state_id: authorAdminForm.state_id || authorAdminForm.state,
      state: String(authorAdminForm.state || authorAdminForm.state_id).trim(),
      city_id: authorAdminForm.city_id || authorAdminForm.city,
      city: String(authorAdminForm.city || authorAdminForm.city_id).trim()
    };

    if (isEditing) {
      await api.vdadmins.editAuthorAdmin(payload);
      showSuccess('Author Admin updated successfully!');
    } else {
      await api.vdadmins.addAuthorAdmin(payload);
      showSuccess('Author Admin added successfully!');
    }

    setShowAuthorAdminModal(false);
    setAuthorAdminForm({
      firstName: '',
      lastName: '',
      email: '',
      mobile: '',
      gender: '',
      dob: '',
      address: '',
      state: '',
      state_id: '',
      city: '',
      city_id: '',
      zipcode: ''
    });
    void fetchAuthorAdmins();
  } catch (err) {
    logger.error('Failed to submit author admin:', err);
    showDuplicateOrServerError(err, 'Failed to save author admin', showError);
  } finally {
    setAuthorAdminFormLoading(false);
  }
};

export const submitUserWorkflow = async ({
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
}) => {
  const validation = validatePersonForm(userForm, userCountry, { requireValidEmail: true, requireCityStateNames: true });
  if (validation.error) {
    showError(validation.error);
    return;
  }

  setUserFormLoading(true);
  try {
    const basePayload = buildPersonPayload(userForm, userCountry, validation.phoneValidation, validation.postalValidation);
    const dataToSave = {
      ...basePayload,
      state_id: userForm.state_id || null,
      state: userForm.state ? userForm.state.trim() : '',
      city_id: userForm.city_id || null,
      city: userForm.city ? userForm.city.trim() : ''
    };

    if (editingUser) {
      await api.users.update(editingUser.id, dataToSave);
      showSuccess('User updated successfully');
    } else {
      await api.users.create(dataToSave);
      showSuccess('User added successfully');
    }
    setShowUserModal(false);
    setUserForm({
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
    });
    setEditingUser(null);
    void fetchUsers();
    void fetchDashboardData();
  } catch (err) {
    showDuplicateOrServerError(err, 'Failed to save user', showError);
  } finally {
    setUserFormLoading(false);
  }
};

export const submitBulkUserWorkflow = async ({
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
}) => {
  if (!bulkFile) {
    setBulkFileError('Please select an Excel file to upload');
    return;
  }
  setBulkFileError('');
  setBulkUploading(true);

  try {
    const { missingHeaders, dataErrors, colIndices } = await parseAndValidateExcelFile(bulkFile);
    if (missingHeaders?.length > 0) {
      setMissingColumnsList(missingHeaders);
      setShowMissingColumnsModal(true);
      return;
    }
    if (dataErrors?.length > 0) {
      setExcelDataErrorsList(dataErrors);
      setShowExcelValidationErrorModal(true);
      return;
    }

    const fileToUpload = await createNormalizedExcelFile(bulkFile, colIndices);
    const formData = new FormData();
    formData.append('formstep', 'bulk_upload');
    formData.append('formStep', 'bulk_upload');
    formData.append('file', fileToUpload);
    formData.append('excel_file', fileToUpload);

    const bulkFn = api.users?.bulkUploadUsers || api.users?.bulkUpload || api.bulkUploadUsers;
    const res = await bulkFn(formData);

    showSuccess(res?.message || 'Bulk users uploaded successfully!');
    setShowBulkUserModal(false);
    setBulkFile(null);
    void fetchUsers();
  } catch (err) {
    logger.error('Failed to upload bulk users:', err);
    const statusCode = String(err.status || err.statusCode || err.response?.status || '');
    const errorPayload = err.data || err.response?.data;

    if (statusCode === '410') {
      const emails = extractConflictItems(errorPayload, ['emails', 'email', 'existing_emails', 'duplicate_emails']);
      setDuplicateConflictModal({
        show: true,
        type: 'email',
        title: 'Duplicate Email Addresses Found',
        message: 'Some of the provided email addresses already exist in the system.',
        items: emails
      });
      return;
    }
    if (statusCode === '420') {
      const phones = extractConflictItems(errorPayload, ['phone_numbers', 'phone_number', 'phones', 'phone', 'mobile_numbers', 'mobiles', 'duplicate_phones']);
      setDuplicateConflictModal({
        show: true,
        type: 'phone',
        title: 'Duplicate Phone Numbers Found',
        message: 'Some of the provided Phone Numbers already exist in the system.',
        items: phones
      });
      return;
    }
    showError(err.message || 'Failed to upload bulk users');
  } finally {
    setBulkUploading(false);
  }
};

const appendOptimisticSubCategory = ({ updatedList, savedName, savedCatId, savedDesc, addRes, categories, setSubCategories }) => {
  if (!Array.isArray(updatedList)) return;
  const exists = updatedList.some((s) => String(s.name || s.sub_category_name || '').trim().toLowerCase() === savedName.toLowerCase());
  if (exists) return;

  const parentCategory = categories.find((c) => String(c.id || c.category_id) === String(savedCatId));
  const parentName = parentCategory ? (parentCategory.name || parentCategory.category_name) : '';
  const newItem = {
    id: String(addRes?.id || addRes?.sub_category_id || addRes?.data?.id || `subcat-${Date.now()}`),
    name: savedName,
    sub_category_name: savedName,
    cat_id: String(savedCatId),
    category_id: String(savedCatId),
    category: parentName,
    category_name: parentName,
    description: savedDesc
  };
  setSubCategories((prev) => deduplicateSubCategories([newItem, ...(prev || [])]));
};

export const submitSubCategoryWorkflow = async ({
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
}) => {
  if (!subCategoryForm.cat_id) {
    showError('Please select a parent Category');
    return;
  }
  const savedName = String(subCategoryForm.name || '').trim();
  if (!savedName) {
    showError('Please fill out sub category name');
    return;
  }
  const savedDesc = String(subCategoryForm.description || '').trim();
  const savedCatId = subCategoryForm.cat_id;

  try {
    let addRes = null;
    if (editingSubCategory) {
      const subCatId = editingSubCategory.id || editingSubCategory.sub_category_id || editingSubCategory.json?.id;
      await api.vdcategories.editSubCategory(subCatId, savedCatId, savedName, savedDesc);
      showSuccess('Sub category updated successfully!');
    } else {
      addRes = await api.vdcategories.addSubCategory(savedCatId, savedName, savedDesc);
      showSuccess('Sub category created successfully!');
    }

    setShowSubCategoryModal(false);
    setSubCategoryForm({ id: '', cat_id: '', name: '', description: '' });
    setEditingSubCategory(null);

    const updatedList = await fetchAllSubCategories();
    if (!editingSubCategory) {
      appendOptimisticSubCategory({ updatedList, savedName, savedCatId, savedDesc, addRes, categories, setSubCategories });
    }
  } catch (err) {
    logger.error('SubCategory submission error:', err);
    const errMsg = String(err?.message || '');
    const status = err?.status ?? err?.response?.status;
    const is410 = status === 410 || errMsg.includes('410') || errMsg.toLowerCase().includes('already exist');
    showError(is410 ? 'Sub category already exist' : (err?.message || 'Failed to save sub category'));
  }
};
