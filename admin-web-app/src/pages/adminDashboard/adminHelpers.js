import { decryptUrl } from '../../utils/crypto';
import { getAssetUrl } from '../../utils/assetUrl';
import { isValidDob, formatDobForSubmission } from '../../utils/dateFormatter';
import { validateInternationalPhoneNumber } from '../../components/InternationalPhoneInput';
import { validatePostalCode } from '../../utils/postalCodeValidator';
import logger from '../../utils/logger';

export const parseJsonPayload = (raw, contextLabel = 'JSON payload') => {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    logger.warn(`Failed to parse ${contextLabel}:`, err);
    return null;
  }
};

export const mergeItemJson = (item, contextLabel = 'item JSON') => {
  if (!item || typeof item !== 'object') return item;
  if (!item.json) return item;
  const parsed = parseJsonPayload(item.json, contextLabel);
  return parsed ? { ...item, ...parsed } : item;
};

export const extractVal = (field) => {
  if (field === null || field === undefined || field === '') return '';
  if (typeof field === 'object') {
    return String(
      field.id ||
      field.category_id ||
      field.sub_category_id ||
      field.subcategory_id ||
      field.name ||
      field.title ||
      field.label ||
      ''
    );
  }
  return String(field);
};

export const extractListFromResponse = (res, preferredKeys = ['data', 'result']) => {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  for (const key of preferredKeys) {
    if (Array.isArray(res[key])) {
      return res[key];
    }
  }
  const firstArray = Object.values(res).find((val) => Array.isArray(val));
  if (firstArray) return firstArray;
  return [];
};

export const resolveSourceMeta = (itemObj = {}, fallbackUploadType = null) => {
  const candidates = [
    itemObj.video_source,
    itemObj.videoSource,
    itemObj.video_scope,
    itemObj.course_source,
    itemObj.courseSource
  ];
  const found = candidates.find((v) => v !== undefined && v !== null && String(v).trim() !== '');
  const rawSource = found !== undefined ? String(found).trim() : null;

  let uploadForClient = false;
  if (rawSource === '1') {
    uploadForClient = false;
  } else if (rawSource === '2') {
    uploadForClient = true;
  } else if (itemObj.upload_type !== undefined) {
    uploadForClient = Boolean(itemObj.upload_type);
  } else if (fallbackUploadType !== null) {
    uploadForClient = Boolean(fallbackUploadType);
  }

  let videoSource = uploadForClient ? 2 : 1;
  if (rawSource === '1') videoSource = 1;
  else if (rawSource === '2') videoSource = 2;

  return { rawSource, uploadForClient, videoSource };
};

export const findMatchingOption = (list, rawVal, idKeys = ['id'], nameKeys = ['name']) => {
  if (!Array.isArray(list) || list.length === 0) return null;
  const targetStr = String(rawVal ?? '').trim();
  const targetLower = targetStr.toLowerCase();
  if (!targetLower) return null;

  return list.find((item) => {
    if (!item || typeof item !== 'object') return false;
    const idMatch = idKeys.some((k) => {
      const val = item[k];
      return val !== undefined && val !== null && String(val).trim().toLowerCase() === targetLower;
    });
    if (idMatch) return true;
    return nameKeys.some((k) => {
      const val = item[k];
      return val !== undefined && val !== null && String(val).trim().toLowerCase() === targetLower;
    });
  }) || null;
};

export const normalizeCategoryItem = (item) => {
  const j = parseJsonPayload(item?.json, 'category JSON') || {};
  return {
    ...item,
    ...j,
    id: String(item?.id || j.id || item?.category_id || j.category_id || ''),
    name: item?.name || j.name || item?.category_name || j.category_name || item?.title || j.title || '',
    description: item?.description || j.description || item?.desc || j.desc || ''
  };
};

export const normalizeSubCategoryItem = (item) => {
  const jsonObj = parseJsonPayload(item?.json, 'sub-category JSON') || {};
  return {
    ...item,
    ...jsonObj,
    id: String(item?.id || jsonObj.id || item?.sub_category_id || jsonObj.sub_category_id || ''),
    name: item?.name || jsonObj.name || item?.sub_category_name || jsonObj.sub_category_name || '',
    cat_id: String(
      item?.cat_id || jsonObj.cat_id || item?.category_id || jsonObj.category_id || item?.catId || jsonObj.catId || ''
    ),
    description:
      item?.description ||
      jsonObj.description ||
      item?.desc ||
      jsonObj.desc ||
      item?.details ||
      jsonObj.details ||
      item?.sub_category_description ||
      jsonObj.sub_category_description ||
      ''
  };
};

export const normalizeAuthorAdminOption = (item) => {
  const jsonObj = parseJsonPayload(item?.json, 'author admin JSON') || {};
  const combined = { ...item, ...jsonObj };
  const idVal = String(
    combined.id || combined.user_id || combined.admin_id || item?.id || item?.user_id || item?.admin_id || ''
  );
  const fullName = `${combined.first_name || ''} ${combined.last_name || ''}`.trim();
  const nameVal =
    combined.name ||
    fullName ||
    combined.username ||
    combined.email ||
    item?.name ||
    item?.author_name ||
    combined.author_name ||
    (idVal ? `Author ${idVal}` : '');
  return { id: idVal, name: nameVal };
};

export const getFormattedSeconds = (sec) => {
  if (sec === undefined || sec === null) return '';
  const s = Number.parseFloat(sec);
  if (Number.isNaN(s)) return sec;
  if (s >= 3600) return `${(s / 3600).toFixed(1)} hrs`;
  if (s >= 60) return `${Math.round(s / 60)} min`;
  return `${Math.round(s)} sec`;
};

export const getResourceFileType = (filename = '', mimeType = '') => {
  const ext = (filename || '').split('.').pop().toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'wma'].includes(ext) || mime.startsWith('audio/')) {
    return 'audio';
  }
  if (ext === 'pdf' || mime.includes('pdf')) {
    return 'pdf';
  }
  if (['doc', 'docx', 'odt', 'rtf', 'txt'].includes(ext) || mime.includes('word') || mime.includes('document')) {
    return 'document';
  }
  if (['ppt', 'pptx', 'odp', 'key'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) {
    return 'presentation';
  }
  if (['xls', 'xlsx', 'ods', 'csv'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'spreadsheet';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
    return 'archive';
  }
  return 'document';
};

const buildSubCatDedupKeys = (item) => {
  const idKey = String(item.id || item.sub_category_id || item.subcategory_id || '').trim();
  const nameKey = String(item.name || item.sub_category_name || item.title || '').trim().toLowerCase();
  const catKey = String(item.cat_id || item.category_id || item.catId || item.category || '').trim().toLowerCase();
  return {
    idKey,
    nameKey,
    combinedKey: catKey ? `${catKey}:::${nameKey}` : nameKey
  };
};

export const deduplicateSubCategories = (items) => {
  if (!Array.isArray(items)) return [];
  const seenIds = new Set();
  const seenNames = new Set();
  const result = [];
  for (const item of items) {
    if (!item) continue;
    const { idKey, nameKey, combinedKey } = buildSubCatDedupKeys(item);
    if ((idKey && seenIds.has(idKey)) || (nameKey && seenNames.has(combinedKey))) continue;
    if (idKey) seenIds.add(idKey);
    if (nameKey) seenNames.add(combinedKey);
    result.push(item);
  }
  return result;
};

export const isMp4File = (file) => {
  if (!file) return false;
  const fileName = (file.name || '').toLowerCase().trim();
  const fileType = (file.type || '').toLowerCase().trim();
  return fileName.endsWith('.mp4') || fileType === 'video/mp4';
};

export const isImageFile = (file) => {
  if (!file) return false;
  const fileName = (file.name || '').toLowerCase().trim();
  const fileType = (file.type || '').toLowerCase().trim();
  const imageExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.bmp'];
  return fileType.startsWith('image/') || imageExtensions.some((ext) => fileName.endsWith(ext));
};

export const getResourceIcon = (type) => {
  switch (type) {
    case 'audio': return '🎵';
    case 'pdf': return '📄';
    case 'document': return '📝';
    case 'presentation': return '📊';
    case 'spreadsheet': return '📈';
    case 'archive': return '📦';
    default: return '📁';
  }
};

export const formatResourceSize = (bytes) => {
  if (bytes === undefined || bytes === null || bytes === '') return '';
  if (typeof bytes === 'string' && (bytes.includes('KB') || bytes.includes('MB') || bytes.includes('GB') || bytes.includes('B'))) {
    return bytes;
  }
  const num = Number(bytes);
  if (Number.isNaN(num) || num <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(num) / Math.log(k));
  return `${Number.parseFloat((num / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const resolveMediaUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const url = decryptUrl(rawUrl).trim();
  if (!url) return '';
  return getAssetUrl(url);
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

const getRawQuestionOptions = (q) => {
  if (Array.isArray(q.options)) return q.options;
  if (Array.isArray(q.choices)) return q.choices;
  if (Array.isArray(q.answers)) return q.answers;
  return [];
};

const isOptionCorrectFlag = (opt) =>
  Boolean(opt && (opt.is_correct === true || opt.is_correct === 1 || opt.is_correct === 'true' || opt.isCorrect === true));

const normalizeQuizOptions = (rawOpts, correctOptionId) => {
  if (rawOpts.length === 0) {
    return { optionsArray: [], correctIdx: -1 };
  }
  const firstOpt = rawOpts[0];
  if (typeof firstOpt === 'object' && firstOpt !== null) {
    const sortedOpts = [...rawOpts].sort((a, b) => (a.option_order || 0) - (b.option_order || 0)).slice(0, 4);
    const optionsArray = sortedOpts.map((opt) => ({
      id: opt.option_id || opt.id || null,
      option_id: opt.option_id || opt.id || null,
      text: String(opt.option_text || opt.text || opt.label || opt.option || '')
    }));
    let correctIdx = sortedOpts.findIndex(isOptionCorrectFlag);
    if (correctIdx === -1 && correctOptionId !== undefined) {
      correctIdx = sortedOpts.findIndex((opt) => String(opt.option_id || opt.id) === String(correctOptionId));
    }
    return { optionsArray, correctIdx };
  }
  return {
    optionsArray: rawOpts.slice(0, 4).map(String),
    correctIdx: -1
  };
};

const getOptionText = (opt) => {
  if (typeof opt === 'object' && opt !== null) {
    return String(opt.text || '');
  }
  return String(opt);
};

const resolveCorrectOptionIndex = (q, optionsArray, initialIdx) => {
  if (initialIdx !== -1) return initialIdx;
  const cAns = q.correctAnswer ?? q.correct_answer ?? q.answer;
  if (typeof cAns === 'number' && cAns >= 0 && cAns < optionsArray.length) {
    return cAns;
  }
  if (cAns === undefined || cAns === null || String(cAns).trim() === '') {
    return -1;
  }
  const targetAnswer = String(cAns).trim().toLowerCase();
  const foundIndex = optionsArray.findIndex((opt) => getOptionText(opt).trim().toLowerCase() === targetAnswer);
  if (foundIndex !== -1) {
    return foundIndex;
  }
  const parsedInt = Number.parseInt(cAns, 10);
  if (!Number.isNaN(parsedInt) && parsedInt >= 0 && parsedInt < optionsArray.length) {
    return parsedInt;
  }
  return -1;
};

const pickNonEmptyValue = (...candidates) => {
  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return '1';
};

export const resolveQuestionTypeCode = (q) => {
  const rawQType = String(
    pickNonEmptyValue(q.question_type, q.type, q.questionType, q.question_type_name)
  )
    .toLowerCase()
    .trim();

  if (rawQType === '2' || rawQType.includes('true') || rawQType.includes('tf') || rawQType.includes('false')) {
    return '2';
  }
  if (rawQType === '3' || rawQType.includes('blank') || rawQType.includes('fill')) {
    return '3';
  }
  if (rawQType === '1' || rawQType.includes('mcq') || rawQType.includes('choice')) {
    return '1';
  }
  const parsed = Number.parseInt(rawQType, 10);
  if (!Number.isNaN(parsed) && parsed > 0) {
    return String(parsed);
  }
  return '1';
};

const getDefaultQuestionTypeName = (typeVal) => {
  if (typeVal === '2') return 'True or False';
  if (typeVal === '3') return 'Fill in the Blank';
  return 'Multiple Choice(MCQ)';
};

const normalizeValidatedCorrectIndex = (q, initialOpts, initialIdx, idx, defaultChapterTitle) => {
  let correctIdx = resolveCorrectOptionIndex(q, initialOpts, initialIdx);
  const typeVal = resolveQuestionTypeCode(q);
  const isMCQ = typeVal !== '2' && typeVal !== '3';
  if (isMCQ) {
    if (correctIdx < 0 || correctIdx >= initialOpts.length) {
      const chapterPrefix = defaultChapterTitle ? `${defaultChapterTitle}: ` : 'Chapter: ';
      throw new Error(`${chapterPrefix}Question ${idx + 1}: no valid correct option`);
    }
    return { correctIdx, typeVal };
  }
  if (correctIdx === -1 || correctIdx >= 4) correctIdx = 0;
  return { correctIdx, typeVal };
};

const parseQuizQuestion = (q, idx, defaultChapterTitle) => {
  const qId = q.question_id || q.id || idx + 1;
  const qText = q.question || q.question_text || q.statement || q.title || '';
  const rawOpts = getRawQuestionOptions(q);
  const { optionsArray: initialOpts, correctIdx: initialIdx } = normalizeQuizOptions(rawOpts, q.correct_option_id);
  const { correctIdx, typeVal } = normalizeValidatedCorrectIndex(q, initialOpts, initialIdx, idx, defaultChapterTitle);

  const optionsArray = initialOpts.slice(0, 4);
  while (optionsArray.length < 4) optionsArray.push('');

  const qTypeName = q.question_type_name || getDefaultQuestionTypeName(typeVal);
  const tfFallback = correctIdx === 0 ? 'true' : 'false';
  const tfSource = q.tfAnswer || q.tf_answer || q.correct_answer || q.answer || tfFallback;
  const tfVal = String(tfSource).toLowerCase().includes('false') ? 'false' : 'true';
  const firstOptText = optionsArray[0] ? getOptionText(optionsArray[0]) : '';
  const blankVal = String(q.blankAnswer || q.blank_answer || q.correct_answer || q.answer || firstOptText || '');

  return {
    id: qId,
    existingId: q.question_id || q.id || null,
    type: typeVal,
    question_type: typeVal,
    question_type_name: qTypeName,
    question: qText,
    options: optionsArray,
    correctAnswer: correctIdx,
    tfAnswer: tfVal,
    blankAnswer: blankVal
  };
};

const extractQuizQuestionsList = (quizObj) => {
  if (Array.isArray(quizObj.questions)) return quizObj.questions;
  if (Array.isArray(quizObj.question_list)) return quizObj.question_list;
  return [];
};

export const parseQuizFromApi = (rawQuiz, defaultChapterTitle) => {
  if (!rawQuiz) return null;

  let quizObj = null;
  if (Array.isArray(rawQuiz)) {
    if (rawQuiz.length === 0) return null;
    quizObj = rawQuiz[0];
  } else if (typeof rawQuiz === 'object') {
    quizObj = rawQuiz;
  }

  if (!quizObj || typeof quizObj !== 'object') return null;

  const rawQuestions = extractQuizQuestionsList(quizObj);
  if (rawQuestions.length === 0) return null;

  const quizId = quizObj.quiz_id || quizObj.id || null;
  const quizTitle = quizObj.title || quizObj.quiz_title || quizObj.name || `${defaultChapterTitle || 'Chapter'} Quiz`;

  return {
    id: quizId,
    existingId: quizId,
    title: quizTitle,
    questions: rawQuestions.map((q, idx) => parseQuizQuestion(q, idx, defaultChapterTitle))
  };
};

const extractDirectAdminString = (item) => {
  const fields = [item.assigned_admin_name, item.assignedAdminName, item.assigned_admin, item.assignedAdmin, item.author_admin];
  for (const f of fields) {
    if (typeof f === 'string' && f.trim() !== '') {
      return f.trim();
    }
  }
  return '';
};

const extractAdminObjName = (candidate) => {
  if (!candidate || typeof candidate !== 'object') return '';
  const obj = candidate.json || candidate;
  const name = obj.name || obj.username || obj.title || obj.email;
  return name ? String(name).trim() : '';
};

export const getAssignedAdminName = (item) => {
  if (!item || typeof item !== 'object') return '';

  const direct = extractDirectAdminString(item);
  if (direct) return direct;

  const fromAssignedObj = extractAdminObjName(item.assigned_admin) || extractAdminObjName(item.assignedAdmin);
  if (fromAssignedObj) return fromAssignedObj;

  const list = item.assigned_admins || item.assignedAdmins;
  if (Array.isArray(list) && list.length > 0) {
    const names = list
      .map((a) => (typeof a === 'object' && a ? extractAdminObjName(a) : String(a).trim()))
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }

  const rawId = item.assigned_admin_id || item.assignedAdminId;
  if (rawId) {
    const idVal = String(rawId).trim();
    if (idVal && idVal !== '0' && idVal !== 'null' && idVal !== 'undefined') {
      return `Admin ${idVal}`;
    }
  }
  return '';
};

const MODERATION_KEYWORDS = [
  'explicit',
  'minor',
  'nudity',
  'sex',
  'pornography',
  'porn',
  'illegal',
  'inappropriate',
  'adult'
];

const analyzeCanvasPixels = (ctx, width, height) => {
  const { data } = ctx.getImageData(0, 0, width, height);
  let skinPixels = 0;
  const totalPixels = width * height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const diff = Math.max(r, g, b) - Math.min(r, g, b);
    const isSkin = r > 95 && g > 40 && b > 20 && diff > 15 && Math.abs(r - g) > 15 && r > g && r > b;
    if (isSkin) {
      skinPixels++;
    }
  }

  return (skinPixels / totalPixels) * 100 > 18;
};

const scanImageForExplicitContent = (file) =>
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
          resolve(analyzeCanvasPixels(ctx, 80, 80));
        } catch (err) {
          logger.warn('Image canvas moderation scan failed, allowing upload:', err);
          resolve(false);
        }
      };
      img.onerror = () => resolve(false);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(false);
    reader.readAsDataURL(file);
  });

const scanVideoForExplicitContent = (file) =>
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
        resolve(analyzeCanvasPixels(ctx, 80, 80));
      } catch (err) {
        logger.warn('Video frame moderation scan failed, allowing upload:', err);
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

export const scanFileForModeration = async (file) => {
  if (!file) return false;
  const name = (file.name || '').toLowerCase();
  if (MODERATION_KEYWORDS.some((keyword) => name.includes(keyword))) {
    return true;
  }
  if (file.type?.startsWith('image/')) {
    return scanImageForExplicitContent(file);
  }
  if (file.type?.startsWith('video/')) {
    return scanVideoForExplicitContent(file);
  }
  return false;
};

export const triggerFileDownload = (href, filename) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

const renderReportPrintWindow = (printWindow, reportTitle, exportList) => {
  const doc = printWindow.document;
  doc.title = `${reportTitle} - Report`;

  const style = doc.createElement('style');
  style.textContent = [
    'body { font-family: Arial, sans-serif; margin: 30px; color: #333; }',
    'h1 { color: #6366f1; margin-bottom: 5px; }',
    'p { color: #666; font-size: 13px; margin-bottom: 20px; }',
    'table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }',
    'th { border: 1px solid #ddd; padding: 8px; background: #f2f2f2; text-align: left; }',
    'td { border: 1px solid #ddd; padding: 8px; }',
    '@media print { body { margin: 0; } }'
  ].join('\n');
  doc.head.replaceChildren(style);

  const heading = doc.createElement('h1');
  heading.textContent = `${reportTitle} REPORT`;

  const timestamp = doc.createElement('p');
  timestamp.textContent = `Generated on ${new Date().toLocaleString()}`;

  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const headerRow = doc.createElement('tr');
  for (const key of Object.keys(exportList[0] || {})) {
    const th = doc.createElement('th');
    th.textContent = key.replaceAll('_', ' ').toUpperCase();
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);

  const tbody = doc.createElement('tbody');
  for (const row of exportList) {
    const tr = doc.createElement('tr');
    for (const val of Object.values(row)) {
      const td = doc.createElement('td');
      td.textContent = String(val ?? '');
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  table.append(thead, tbody);
  doc.body.replaceChildren(heading, timestamp, table);
  printWindow.focus();
  printWindow.print();
};

const resolveDirectExportHref = (res) => {
  if (typeof res === 'string' && /^(https?:\/\/|data:)/i.test(res)) return res;
  if (res && typeof res === 'object' && !Array.isArray(res)) {
    return res.file_url || res.url || res.download_url || res.file || res.data_url || null;
  }
  return null;
};

const downloadBlobContent = (content, mimeType, filename) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  triggerFileDownload(url, filename);
  URL.revokeObjectURL(url);
};

const resolveStringExportMimeType = (format) => {
  if (format === 'excel') return 'application/vnd.ms-excel;charset=utf-8;';
  if (format === 'pdf') return 'application/pdf;';
  return 'text/csv;charset=utf-8;';
};

const resolveExportListFromResponse = (res, fallbackData) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  return fallbackData;
};

export const exportAdminReportResponse = (res, format, adminReportType, fallbackData) => {
  const dateStr = new Date().toISOString().slice(0, 10);
  const ext = format === 'pdf' ? 'pdf' : 'csv';
  const filename = `${adminReportType}_report_${dateStr}.${ext}`;

  const directHref = resolveDirectExportHref(res);
  if (directHref) {
    triggerFileDownload(directHref, filename);
    return true;
  }

  if (typeof res === 'string' && res.trim().length > 0) {
    downloadBlobContent(res, resolveStringExportMimeType(format), filename);
    return true;
  }

  const exportList = resolveExportListFromResponse(res, fallbackData);
  if (!exportList || exportList.length === 0) return false;

  if (format === 'pdf') {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      renderReportPrintWindow(printWindow, adminReportType.replaceAll('_', ' ').toUpperCase(), exportList);
      return true;
    }
  }

  const headers = Object.keys(exportList[0] || {}).join(',');
  const rows = exportList
    .map((row) => Object.values(row).map((val) => `"${String(val ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\n');

  const isExcel = format === 'excel';
  const csvContent = isExcel ? `\uFEFF${headers}\n${rows}` : `${headers}\n${rows}`;
  const mimeType = isExcel ? 'application/vnd.ms-excel;charset=utf-8;' : 'text/csv;charset=utf-8;';
  downloadBlobContent(csvContent, mimeType, filename);
  return true;
};

const parseSlashDateToYMD = (str) => {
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

  if (str.includes('-')) {
    const parts = str.split('T')[0].split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    }
  }

  if (str.includes('/')) {
    const slashYmd = parseSlashDateToYMD(str);
    if (slashYmd) return slashYmd;
  }

  try {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${month}-${day}`;
    }
  } catch (err) {
    logger.warn('Failed to parse date string:', err);
  }
  return str;
};

const validateLocationFields = (form, requireCityStateNames) => {
  if (requireCityStateNames) {
    if (!form.city?.trim()) return 'Please fill out city';
    if (!form.state?.trim()) return 'Please fill out state';
    return null;
  }
  if (!form.state_id && !form.state) return 'Please select state';
  if (!form.city_id && !form.city) return 'Please select city';
  return null;
};

export const validatePersonForm = (form, country, { requireValidEmail = false, requireCityStateNames = false } = {}) => {
  if (!form.firstName?.trim()) return { error: 'Please fill out first name' };
  if (!form.lastName?.trim()) return { error: 'Please fill out last name' };
  if (!form.email?.trim()) return { error: 'Please fill out email address' };

  if (requireValidEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(form.email)) {
    return { error: 'Please enter a valid email address with a valid domain suffix (e.g. name@domain.com)' };
  }

  const phoneValidation = validateInternationalPhoneNumber(form.mobile, country.code, country.name);
  if (!phoneValidation.isValid) return { error: phoneValidation.error };
  if (!form.gender) return { error: 'Please select gender' };
  if (!form.dob) return { error: 'Please select date of birth' };
  if (!isValidDob(form.dob)) return { error: 'Please enter a valid date of birth' };
  if (!form.address?.trim()) return { error: 'Please fill out address' };

  const locationErr = validateLocationFields(form, requireCityStateNames);
  if (locationErr) return { error: locationErr };

  const postalValidation = validatePostalCode(form.zipcode, country.code, country.name);
  if (!postalValidation.isValid) return { error: postalValidation.error };
  return { error: null, phoneValidation, postalValidation };
};

export const buildPersonPayload = (form, country, phoneValidation, postalValidation) => {
  const parsedGender = Number.parseInt(form.gender, 10);
  const genderId = form.gender ? (parsedGender || form.gender) : null;
  const mobileValue = phoneValidation.nationalNumber || form.mobile.trim();

  return {
    first_name: form.firstName.trim(),
    last_name: form.lastName.trim(),
    email: form.email.trim(),
    phonenumber: mobileValue,
    mobile: mobileValue,
    country_code: country.dialCode,
    country_iso: country.code,
    dial_code: country.dialCode,
    gender_id: genderId,
    date_of_birth: formatDobForSubmission(form.dob),
    address: form.address.trim(),
    zipcode: postalValidation.postalCode || form.zipcode.trim()
  };
};
