import logger from '../../utils/logger';
import { resolveInitialCountry } from '../../components/InternationalPhoneInput';
import {
  buildAdminSubmissionPayload,
  buildAuthorAdminSubmissionPayload,
  deduplicateSubCategories,
  extractArrayFromResponse,
  formatDateToYYYYMMDD,
  isDuplicateError410,
  matchOptionRecord,
  resolveDeleteErrorMessage,
  safeParseJsonField,
  sortGenders,
  unwrapJsonRecord,
  validateAdminPersonForm,
  validateClientRecordForm
} from './superAdminHelpers';

const pickFirstVal = (obj, keys, fallback = '') => {
  for (const key of keys) {
    const v = obj?.[key];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return fallback;
};

const resolveOptionLabelAndId = (list, rawVal) => {
  const matched = matchOptionRecord(list, rawVal, ['id'], ['name']);
  return {
    id: matched ? String(matched.id) : String(rawVal),
    name: matched ? matched.name : String(rawVal)
  };
};

const matchAssignedAdminId = (fetchedClientAdmins, rawRecord) => {
  const rawAdmin = String(
    pickFirstVal(rawRecord, ['admin_id', 'adminId', 'admin', 'admin_name', 'assigned_admin_id', 'assigned_admin'])
  ).trim();
  const rawLower = rawAdmin.toLowerCase();
  const matchedAdmin = (fetchedClientAdmins || []).find((a) => {
    const aNameLower = a.name ? String(a.name).toLowerCase() : '';
    return String(a.id) === rawAdmin || (aNameLower && rawLower && (rawLower.includes(aNameLower) || aNameLower.includes(rawLower)));
  });
  return matchedAdmin ? String(matchedAdmin.id) : rawAdmin;
};

export const loadAuthorAdminForEditWorkflow = async ({ admin, ctx }) => {
  const rawRecord = unwrapJsonRecord(admin);
  ctx.setEditingAuthorAdmin(rawRecord);

  const states = ctx.statesList.length > 0 ? ctx.statesList : (await ctx.fetchStates() || []);
  const genderOpts = ctx.genders.length > 0 ? ctx.genders : (await ctx.fetchGenders() || []);

  const stateRes = resolveOptionLabelAndId(states, pickFirstVal(rawRecord, ['state_id', 'state']));
  const fetchedCities = stateRes.id ? await ctx.fetchCities(stateRes.id) : [];
  const cityRes = resolveOptionLabelAndId(fetchedCities, pickFirstVal(rawRecord, ['city_id', 'city']));
  const genderRes = resolveOptionLabelAndId(genderOpts, pickFirstVal(rawRecord, ['gender_id', 'gender']));

  const fallbackClient = ctx.selectedClientId !== '0' ? ctx.selectedClientId : '';
  const initialClientId = String(pickFirstVal(rawRecord, ['client_id', 'clientId', 'client'], fallbackClient));

  let fetchedClientAdmins = [];
  if (initialClientId) {
    fetchedClientAdmins = await ctx.fetchClientAdmins(initialClientId);
  } else {
    ctx.setClientAdminsList([]);
  }

  const rawDob = pickFirstVal(rawRecord, ['date_of_birth', 'dob'], '');
  const phoneVal = pickFirstVal(rawRecord, ['phonenumber', 'mobile']);
  ctx.setAuthorAdminForm({
    firstName: rawRecord.first_name || '',
    lastName: rawRecord.last_name || '',
    email: rawRecord.email || '',
    mobile: phoneVal,
    gender: genderRes.id,
    dob: rawDob ? String(rawDob).slice(0, 10) : '',
    address: rawRecord.address || '',
    state: stateRes.name,
    state_id: stateRes.id,
    city: cityRes.name,
    city_id: cityRes.id,
    zipcode: rawRecord.zipcode || '',
    client_id: initialClientId,
    admin_id: matchAssignedAdminId(fetchedClientAdmins, rawRecord)
  });

  ctx.setAuthorAdminCountry(resolveInitialCountry(pickFirstVal(rawRecord, ['country_iso', 'country_code']), phoneVal));
  ctx.setShowAuthorAdminModal(true);
  void ctx.fetchDropdownClients();
};

export const fetchAuthorAdminsWorkflow = async ({ clientId, api, setAuthorAdmins, setLoading }) => {
  setAuthorAdmins([]);
  setLoading(true);
  try {
    const res = await api.vdadmins.getAuthorAdmin({ client_id: clientId ?? '0' });
    let list = [];
    if (Array.isArray(res) || Array.isArray(res?.data) || Array.isArray(res?.authorAdmins)) {
      list = extractArrayFromResponse(res, ['data', 'authorAdmins']).map(unwrapJsonRecord);
    } else if (res && typeof res === 'object' && res.json) {
      list = [res.json];
    } else if (res && typeof res === 'object' && (res.name || res.email || res.first_name || res.id)) {
      list = [res];
    } else {
      list = extractArrayFromResponse(res).map(unwrapJsonRecord);
    }
    setAuthorAdmins(list);
  } catch (err) {
    logger.error('Failed to fetch author admins:', err);
    setAuthorAdmins([]);
  } finally {
    setLoading(false);
  }
};

const handlePersonSubmitConflictError = (err, defaultMsg, showError) => {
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
  showError(err?.message || defaultMsg);
};

export const submitAuthorAdminWorkflow = async ({ ctx }) => {
  const validation = validateAdminPersonForm({
    form: ctx.authorAdminForm,
    country: ctx.authorAdminCountry,
    requireEmail: false,
    requireClient: true,
    requireAdmin: true
  });
  if (validation.error) {
    ctx.showError(validation.error);
    return;
  }

  ctx.setAuthorAdminFormLoading(true);
  try {
    const isEditing = Boolean(ctx.editingAuthorAdmin);
    const payload = buildAuthorAdminSubmissionPayload({
      form: ctx.authorAdminForm,
      country: ctx.authorAdminCountry,
      phoneValidation: validation.phoneValidation,
      postalValidation: validation.postalValidation,
      editingAuthorAdmin: ctx.editingAuthorAdmin,
      selectedClientId: ctx.selectedClientId
    });

    if (isEditing) {
      await ctx.api.vdadmins.editAuthorAdmin(payload);
      ctx.showSuccess('Author Admin updated successfully!');
    } else {
      await ctx.api.vdadmins.addAuthorAdmin(payload);
      ctx.showSuccess('Author Admin added successfully!');
    }

    ctx.setShowAuthorAdminModal(false);
    ctx.setAuthorAdminForm({
      firstName: '', lastName: '', email: '', mobile: '', gender: '', dob: '',
      address: '', state: '', state_id: '', city: '', city_id: '', zipcode: '', client_id: '', admin_id: ''
    });
    void ctx.fetchAuthorAdmins();
  } catch (err) {
    logger.error('Failed to submit author admin:', err);
    handlePersonSubmitConflictError(err, 'Failed to save author admin', ctx.showError);
  } finally {
    ctx.setAuthorAdminFormLoading(false);
  }
};

const applyDashboardNonCategoryData = ({ data, formStep, ctx }) => {
  if (formStep === 'users_all' || formStep === 'users_blocked') {
    ctx.setUsers(Array.isArray(data) ? data : []);
    return;
  }
  if (formStep === 'users_logs') {
    ctx.setActivities(Array.isArray(data) ? data : []);
    return;
  }
  if (formStep === 'analytics') {
    const watchHistoryList = Array.isArray(data) ? data : [];
    ctx.setStats((prev) => ({ ...prev, watchHistoryDetails: watchHistoryList }));
    return;
  }
  const dashboardStats = Array.isArray(data) ? data[0] : data;
  ctx.setStats(dashboardStats);
  ctx.setActivities(dashboardStats?.recentActivities || []);
};

const normalizeCategoryRecord = (item) => {
  const jsonObj = safeParseJsonField(item?.json);
  return {
    ...item,
    ...jsonObj,
    id: String(pickFirstVal(item, ['id', 'category_id']) || pickFirstVal(jsonObj, ['id', 'category_id'])),
    name: pickFirstVal(item, ['name', 'category_name']) || pickFirstVal(jsonObj, ['name', 'category_name']),
    description: pickFirstVal(item, ['description']) || pickFirstVal(jsonObj, ['description'])
  };
};

const dispatchDashboardStepLoad = async ({ formStep, payload, ctx }) => {
  if (formStep === 'content_videos') {
    const data = await ctx.api.dashboard.getSuperAdmin('getAllVidoes', payload);
    ctx.setVideos(Array.isArray(data) ? data : []);
    return;
  }
  if (formStep === 'categories') {
    const data = await ctx.api.vdcategories.getCategories();
    const rawList = Array.isArray(data) ? data : [];
    ctx.setCategories(rawList.map(normalizeCategoryRecord));
    return;
  }
  const data = await ctx.api.dashboard.getSuperAdmin(formStep, payload);
  applyDashboardNonCategoryData({ data, formStep, ctx });
};

export const fetchDashboardDataWorkflow = async ({ formStep, clientId, ctx }) => {
  const key = `${formStep}_${clientId || '0'}`;
  if (ctx.isFetchingDashboardRef.current) return;
  if (ctx.lastFetchedDashboardRef.current === key && formStep === 'overview' && ctx.stats) return;

  ctx.isFetchingDashboardRef.current = true;
  ctx.lastFetchedDashboardRef.current = key;
  ctx.setLoading(true);

  try {
    const payload = clientId ? { client_id: clientId } : {};
    await dispatchDashboardStepLoad({ formStep, payload, ctx });
  } catch (err) {
    const status = err.status ?? err.statusCode ?? err.response?.status;
    if (status === 403 || err.isForbidden) {
      ctx.navigate('/unauthorized', { replace: true });
      return;
    }
    ctx.setError('Failed to load dashboard data');
  } finally {
    ctx.isFetchingDashboardRef.current = false;
    ctx.setLoading(false);
  }
};

export const submitAdminWorkflow = async ({ ctx }) => {
  const validation = validateAdminPersonForm({
    form: ctx.adminForm,
    country: ctx.adminCountry,
    requireEmail: true,
    requireClient: true,
    requireAdmin: false
  });
  if (validation.error) {
    ctx.showError(validation.error);
    return;
  }

  ctx.setAdminFormLoading(true);
  try {
    const resolvedClientId = ctx.adminForm.client_id || ctx.editingAdmin?.client_id || ctx.editingAdmin?.clientId || ctx.selectedClientId || null;
    const dataToSave = buildAdminSubmissionPayload({
      form: ctx.adminForm,
      country: ctx.adminCountry,
      phoneValidation: validation.phoneValidation,
      postalValidation: validation.postalValidation,
      resolvedClientId
    });

    if (ctx.editingAdmin) {
      await ctx.api.admins.update(ctx.editingAdmin.id, dataToSave);
      ctx.showSuccess('Admin updated successfully');
    } else {
      await ctx.api.admins.create(dataToSave);
      ctx.showSuccess('Admin added successfully');
    }
    ctx.setShowAdminModal(false);
    ctx.setAdminForm({ firstName: '', lastName: '', email: '', mobile: '', gender: '', dob: '', city: '', state: '', state_id: '', city_id: '', zipcode: '', address: '' });
    ctx.setEditingAdmin(null);
    void ctx.fetchAdmins();
    void ctx.fetchDashboardData();
    ctx.setActiveTab('admins_all');
  } catch (err) {
    handlePersonSubmitConflictError(err, 'Failed to save admin', ctx.showError);
  } finally {
    ctx.setAdminFormLoading(false);
  }
};

const loadStatesForAdminEdit = async (ctx) => {
  if (ctx.statesList?.length > 0) return ctx.statesList;
  try {
    const res = await ctx.api.vdcategories.getStates();
    const list = extractArrayFromResponse(res, ['data', 'result']);
    const formatted = list.map((item) => ({
      id: String(item.state_id || item.id || item.stat_id || item.name),
      name: item.name || item.state_name || item.title || item.state
    }));
    ctx.setStatesList(formatted);
    return formatted;
  } catch (err) {
    logger.error('Failed to fetch states:', err);
    return [];
  }
};

const loadCitiesForAdminEdit = async (stateIdVal, ctx) => {
  if (!stateIdVal) return [];
  try {
    const res = await ctx.api.vdcategories.getCity(stateIdVal);
    const list = extractArrayFromResponse(res, ['data', 'result']);
    const formatted = list.map((item) => ({
      id: String(item.city_id || item.id || item.name),
      name: item.name || item.city_name || item.title || item.city
    }));
    ctx.setCitiesList(formatted);
    return formatted;
  } catch (err) {
    logger.error('Failed to fetch cities:', err);
    return [];
  }
};

export const loadAdminForEditWorkflow = async ({ admin, ctx }) => {
  ctx.setEditingAdmin(admin);
  let adminData = admin;
  try {
    const res = await ctx.api.admins.get(admin.id);
    if (res && (res.id || res.email)) adminData = res;
  } catch (e) {
    logger.warn('Failed to fetch admin details, using local data', e);
  }

  const genderRes = resolveOptionLabelAndId(ctx.genders, pickFirstVal(adminData, ['gender_id', 'gender']));
  const currentStates = await loadStatesForAdminEdit(ctx);
  const stateRes = resolveOptionLabelAndId(currentStates, pickFirstVal(adminData, ['stat_id', 'state_id', 'state']));
  const currentCities = await loadCitiesForAdminEdit(stateRes.id, ctx);
  const cityRes = resolveOptionLabelAndId(currentCities, pickFirstVal(adminData, ['city_id', 'city']));
  const phoneVal = pickFirstVal(adminData, ['phonenumber', 'mobile']);

  ctx.setAdminForm({
    firstName: pickFirstVal(adminData, ['first_name', 'firstName']),
    lastName: pickFirstVal(adminData, ['last_name', 'lastName']),
    email: adminData.email || '',
    client_id: pickFirstVal(adminData, ['client_id', 'clientId']) || pickFirstVal(admin, ['client_id', 'clientId'], ctx.selectedClientId),
    mobile: phoneVal,
    gender: genderRes.id,
    dob: formatDateToYYYYMMDD(pickFirstVal(adminData, ['date_of_birth', 'dob'])),
    city: cityRes.name,
    city_id: cityRes.id,
    state: stateRes.name,
    state_id: stateRes.id,
    zipcode: adminData.zipcode || '',
    address: adminData.address || ''
  });

  ctx.setAdminCountry(resolveInitialCountry(pickFirstVal(adminData, ['country_iso', 'country_code']), phoneVal));
  ctx.setShowAdminModal(true);
};

export const submitCategoryWorkflow = async ({ ctx }) => {
  const cleanName = String(ctx.categoryForm.name || '').trim();
  if (!cleanName) {
    ctx.showError('Please fill out category name');
    return;
  }

  try {
    const cleanDesc = ctx.categoryForm.description ? ctx.categoryForm.description.trim() : '';
    if (ctx.editingCategory) {
      await ctx.api.categories.update(ctx.editingCategory.id, cleanName, cleanDesc);
      ctx.showSuccess('Category updated successfully!');
    } else {
      await ctx.api.categories.create(cleanName, cleanDesc);
      ctx.showSuccess('Category created successfully!');
    }
    ctx.setShowCategoryModal(false);
    ctx.setCategoryForm({ name: '', description: '' });
    ctx.setEditingCategory(null);
    void ctx.fetchCategories();
    void ctx.fetchDashboardData();
  } catch (err) {
    logger.error('Category error:', err);
    ctx.showError(isDuplicateError410(err) ? 'Category already exist' : (err?.message || 'Failed to save category'));
  }
};

export const submitSubCategoryWorkflow = async ({ ctx }) => {
  if (!ctx.subCategoryForm.cat_id) {
    ctx.showError('Please select a parent Category');
    return;
  }
  const cleanName = String(ctx.subCategoryForm.name || '').trim();
  if (!cleanName) {
    ctx.showError('Please fill out sub category name');
    return;
  }

  try {
    const savedDesc = ctx.subCategoryForm.description ? ctx.subCategoryForm.description.trim() : '';
    const savedCatId = ctx.subCategoryForm.cat_id;
    if (ctx.editingSubCategory) {
      const subCatId = ctx.editingSubCategory.id || ctx.editingSubCategory.sub_category_id;
      await ctx.api.vdcategories.editSubCategory(subCatId, savedCatId, cleanName, savedDesc);
      ctx.showSuccess('Sub category updated successfully!');
    } else {
      await ctx.api.vdcategories.addSubCategory(savedCatId, cleanName, savedDesc);
      ctx.showSuccess('Sub category created successfully!');
    }

    ctx.setShowSubCategoryModal(false);
    ctx.setSubCategoryForm({ id: '', cat_id: '', name: '', description: '' });
    ctx.setEditingSubCategory(null);
    const updatedList = await ctx.fetchSubCategories();
    if (!ctx.editingSubCategory && Array.isArray(updatedList)) {
      const exists = updatedList.some(
        (s) =>
          String(s.name || '').trim().toLowerCase() === cleanName.toLowerCase() &&
          String(s.cat_id || s.category_id || '').toLowerCase() === String(savedCatId).toLowerCase()
      );
      if (!exists) {
        const newItem = {
          id: `subcat-${Date.now()}`,
          name: cleanName,
          sub_category_name: cleanName,
          cat_id: String(savedCatId),
          category_id: String(savedCatId),
          description: savedDesc
        };
        ctx.setSubCategories((prev) => deduplicateSubCategories([newItem, ...(prev || [])]));
      }
    }
  } catch (err) {
    logger.error('SubCategory submission error:', err);
    ctx.showError(isDuplicateError410(err) ? 'Sub category already exist' : (err?.message || 'Failed to save sub category'));
  }
};

const buildClientPayload = (clientForm, clientCountry, validation) => ({
  name: clientForm.name.trim(),
  phonenumber: validation.phoneValidation.nationalNumber || clientForm.mobile.trim(),
  mobile: validation.phoneValidation.nationalNumber || clientForm.mobile.trim(),
  country_code: clientCountry.dialCode,
  country_iso: clientCountry.code,
  dial_code: clientCountry.dialCode,
  address_line1: clientForm.address_line1.trim(),
  address_line2: clientForm.address_line2 ? clientForm.address_line2.trim() : '',
  state_id: clientForm.state_id || null,
  state: clientForm.state ? clientForm.state.trim() : '',
  city_id: clientForm.city_id || null,
  city: clientForm.city ? clientForm.city.trim() : '',
  zipcode: validation.postalValidation.postalCode || clientForm.zipcode.trim()
});

const handleClientSubmitError = (err, showError) => {
  const status = err?.status ?? err?.statusCode ?? err?.response?.status;
  const msgLower = String(err?.message || '').toLowerCase();
  const isPhoneDup = status === 433 || status === '433' || msgLower.includes('433') || msgLower.includes('phone') || msgLower.includes('mobile');
  if (isDuplicateError410(err)) {
    showError('Client already exist');
  } else if (isPhoneDup) {
    showError('Phone number already exist');
  } else {
    showError(err?.message || 'Failed to save client');
  }
};

export const submitClientWorkflow = async ({ ctx }) => {
  const validation = validateClientRecordForm(ctx.clientForm, ctx.clientCountry);
  if (validation.error) {
    ctx.showError(validation.error);
    return;
  }

  ctx.setClientFormLoading(true);
  try {
    const payload = buildClientPayload(ctx.clientForm, ctx.clientCountry, validation);
    if (ctx.editingClient) {
      await ctx.api.vdclients.editClient(ctx.editingClient.id, payload);
      ctx.showSuccess('Client updated successfully!');
    } else {
      await ctx.api.vdclients.addClient(payload);
      ctx.showSuccess('Client added successfully!');
    }

    ctx.setShowClientModal(false);
    ctx.setClientForm({ name: '', mobile: '', address_line1: '', address_line2: '', state_id: '', state: '', city_id: '', city: '', zipcode: '' });
    ctx.setEditingClient(null);
    void ctx.fetchClients();
  } catch (err) {
    logger.error('Failed to submit client:', err);
    handleClientSubmitError(err, ctx.showError);
  } finally {
    ctx.setClientFormLoading(false);
  }
};

export const loadClientForEditWorkflow = async ({ client, ctx }) => {
  ctx.setEditingClient(client);
  const curStatesList = ctx.statesList.length > 0 ? ctx.statesList : await ctx.fetchStates();
  const stateRes = resolveOptionLabelAndId(curStatesList, pickFirstVal(client, ['state_id', 'state']));
  const curCitiesList = stateRes.id ? await ctx.fetchCities(stateRes.id) : [];
  const cityRes = resolveOptionLabelAndId(curCitiesList, pickFirstVal(client, ['city_id', 'city']));
  const phoneVal = pickFirstVal(client, ['phonenumber', 'mobile', 'phone_number']);

  ctx.setClientForm({
    name: pickFirstVal(client, ['name', 'client_name']),
    mobile: phoneVal,
    address_line1: pickFirstVal(client, ['address_line1', 'address1']),
    address_line2: pickFirstVal(client, ['address_line2', 'address2']),
    state_id: stateRes.id,
    state: stateRes.name,
    city_id: cityRes.id,
    city: cityRes.name,
    zipcode: client.zipcode || ''
  });

  ctx.setClientCountry(resolveInitialCountry(pickFirstVal(client, ['country_iso', 'country_code']), phoneVal));
  ctx.setShowClientModal(true);
};

export const fetchStatesWorkflow = async ({ api, setStatesList, setLoadingStates }) => {
  setLoadingStates(true);
  try {
    const res = await api.vdcategories.getStates();
    const list = extractArrayFromResponse(res, ['data', 'result']);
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
    setLoadingStates(false);
  }
};

export const fetchCitiesWorkflow = async ({ stateId, api, setCitiesList, setLoadingCities }) => {
  if (!stateId) {
    setCitiesList([]);
    return [];
  }
  setLoadingCities(true);
  try {
    const res = await api.vdcategories.getCity(stateId);
    const list = extractArrayFromResponse(res, ['data', 'result']);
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

export const fetchClientAdminsWorkflow = async ({ clientId, api, setClientAdminsList, setLoadingClientAdmins }) => {
  setLoadingClientAdmins(true);
  try {
    const res = await api.vdadmins.getClientAdmin({ formstep: 'getClientAdmin', client_id: clientId || '0' });
    let list = [];
    if (Array.isArray(res)) {
      list = res.flat ? res.flat(Infinity) : res;
    } else if (res && typeof res === 'object') {
      const rawList = res.data || res.admins || res.clientAdmins || res.result || res.json;
      list = Array.isArray(rawList) ? rawList : [res];
    }

    const mapped = list
      .map((rawItem) => {
        const itemObj = rawItem && typeof rawItem === 'object' && rawItem.json ? rawItem.json : rawItem;
        const adminId = itemObj?.id ?? itemObj?.admin_id ?? itemObj?.user_id ?? itemObj?.value ?? rawItem?.id ?? '';
        const fullNameFromParts = itemObj?.firstName ? `${itemObj.firstName} ${itemObj.lastName || ''}`.trim() : '';
        const fallbackIdName = adminId ? `Admin ${adminId}` : '';
        const adminName = itemObj?.name || itemObj?.username || fullNameFromParts || itemObj?.title || itemObj?.label || itemObj?.email || rawItem?.name || fallbackIdName;
        return { id: String(adminId), name: adminName, client_id: String(itemObj?.client_id || itemObj?.clientId || '') };
      })
      .filter((a) => a.id !== '' && a.name !== '');
    setClientAdminsList(mapped);
    return mapped;
  } catch (err) {
    logger.error('Failed to fetch client admins via getClientAdmin API:', err);
    setClientAdminsList([]);
    return [];
  } finally {
    setLoadingClientAdmins(false);
  }
};

export const fetchGendersWorkflow = async ({ api, setGenders }) => {
  try {
    const res = await api.dashboard.getSuperAdmin('getGender');
    logger.debug('Fetched genders:', res);
    const raw = extractArrayFromResponse(res, ['data']).map(unwrapJsonRecord);
    const sorted = sortGenders(raw);
    setGenders(sorted);
    return sorted;
  } catch (e) {
    logger.error('Failed to fetch user genders', e);
    setGenders([]);
    return [];
  }
};

export const deletePersonEntityWorkflow = ({ confirmMessage, deleteFn, onSuccessRefresh, successMessage, defaultFailMsg, showConfirmDelete, showSuccess, showError, t }) => {
  showConfirmDelete(confirmMessage, async () => {
    try {
      await deleteFn();
      void onSuccessRefresh();
      showSuccess(successMessage);
    } catch (err) {
      logger.error(defaultFailMsg, err);
      showError(resolveDeleteErrorMessage(err, defaultFailMsg, t));
    }
  });
};
