import { decryptUrl, encryptUrl } from '../../utils/crypto';
import { api, getCurrentUser } from '../../services/api';
import logger from '../../utils/logger';
import {
  extractVal,
  findMatchingOption,
  formatResourceSize,
  getResourceFileType,
  parseQuizFromApi,
  resolveSourceMeta
} from './adminHelpers';

const hasNonZeroClientRef = (obj, admVal) => {
  const fields = [obj.client_id, obj.assigned_admin, obj.admin_id, obj.adminId, admVal];
  if (fields.some((val) => val && String(val) !== '0')) {
    return true;
  }
  return Boolean(obj.client_name && String(obj.client_name).trim() !== '');
};

const resolveCourseAuthorFields = (courseObj, combinedAdmins) => {
  const rawAuthor = extractVal(
    courseObj.author_id || courseObj.instructor_id || courseObj.assigned_admin || courseObj.admin_id || courseObj.author || courseObj.instructor
  );
  const foundAuthor = findMatchingOption(combinedAdmins, rawAuthor, ['id', 'admin_id', 'user_id'], ['name', 'username', 'email']);
  const authorIdVal = foundAuthor ? String(foundAuthor.id || foundAuthor.admin_id || foundAuthor.user_id) : String(rawAuthor);
  const instructorName = foundAuthor ? foundAuthor.name : (courseObj.instructor || courseObj.assigned_admin || rawAuthor);
  return { authorIdVal, instructorName };
};

const resolveCourseClientId = (courseObj, combinedAdmins, isSuperAdminMode, selectedAdminId) => {
  const hasSelectedAdmin = Boolean(isSuperAdminMode && selectedAdminId && selectedAdminId !== '0');
  const fallbackClient = courseObj.client_id || courseObj.client_name || courseObj.assigned_admin || courseObj.admin_id || courseObj.adminId || selectedAdminId || '';
  const rawClient = extractVal(hasSelectedAdmin ? selectedAdminId : fallbackClient);
  const foundClient = findMatchingOption(combinedAdmins, rawClient, ['id', 'admin_id', 'user_id'], ['name', 'username', 'email']);
  let admVal = foundClient ? String(foundClient.id || foundClient.admin_id || foundClient.user_id) : String(rawClient || '');
  const parsedAdm = Number.parseInt(admVal, 10);
  if ((!admVal || admVal === '0' || Number.isNaN(parsedAdm)) && selectedAdminId && selectedAdminId !== '0') {
    admVal = String(selectedAdminId);
  }
  return admVal;
};

const resolveCourseVisibilityId = (courseObj, visibilities, isSuperAdminMode, admVal, requireRawVisForPrivateOverride) => {
  const rawVis = extractVal(courseObj.visibility_id || courseObj.visibility || courseObj.visibility_name);
  const foundVis = findMatchingOption(visibilities, rawVis, ['id'], ['name', 'visibility', 'title']);
  let visVal = foundVis ? String(foundVis.id) : String(rawVis || visibilities[0]?.id || '');

  const shouldOverrideToPrivate = isSuperAdminMode && hasNonZeroClientRef(courseObj, admVal) && (!requireRawVisForPrivateOverride || !rawVis);
  if (shouldOverrideToPrivate) {
    const privateVisObj = findMatchingOption(visibilities, 'private', ['id'], ['name', 'visibility', 'title']);
    if (privateVisObj) {
      visVal = String(privateVisObj.id);
    }
  }
  return visVal;
};

const resolveTargetClientId = (uploadForClient, isSuperAdminMode, admVal, selectedAdminId) => {
  if (!uploadForClient) return null;
  if (isSuperAdminMode && admVal && admVal !== '0') return admVal;
  return selectedAdminId !== '0' ? selectedAdminId : null;
};

const pickFirstField = (obj, keys, fallback = '') => {
  if (!obj) return fallback;
  for (const key of keys) {
    const val = obj[key];
    if (val !== undefined && val !== null && val !== '') return val;
  }
  return fallback;
};

export const resolveCourseFormSetup = (
  courseObj,
  { categories, languages, levels, visibilities, combinedAdmins, isSuperAdmin, isSuperAdminView, currentUser, selectedAdminId, requireRawVisForPrivateOverride = false }
) => {
  const catRaw = extractVal(pickFirstField(courseObj, ['category_id', 'cat_id', 'category', 'category_name']));
  const foundCat = findMatchingOption(categories, catRaw, ['id'], ['name', 'category', 'title']);
  const catId = foundCat ? String(foundCat.id) : String(catRaw);

  const subCatRaw = extractVal(pickFirstField(courseObj, [
    'subcategory_id',
    'sub_category_id',
    'sub_category',
    'subcategory',
    'subCategory',
    'subcategory_name',
    'sub_category_name',
    'subcategoryId',
    'subCategoryId'
  ]));

  const rawLang = extractVal(pickFirstField(courseObj, ['language_id', 'languageId', 'language', 'language_name']));
  const foundLang = findMatchingOption(languages, rawLang, ['id', 'language_id'], ['name', 'title', 'language_name']);
  const langVal = foundLang ? String(foundLang.id || foundLang.language_id) : String(rawLang || languages[0]?.id || '1');

  const rawLevel = extractVal(pickFirstField(courseObj, ['level_id', 'level', 'level_name']));
  const foundLevel = findMatchingOption(levels, rawLevel, ['id', 'level'], ['level', 'level_name', 'name']);
  const lvlVal = foundLevel ? String(foundLevel.id || foundLevel.level) : String(rawLevel || '1');

  const { authorIdVal, instructorName } = resolveCourseAuthorFields(courseObj, combinedAdmins);
  const isSuperAdminMode = isSuperAdmin || isSuperAdminView || currentUser?.role === 'super_admin';
  const admVal = resolveCourseClientId(courseObj, combinedAdmins, isSuperAdminMode, selectedAdminId);
  const visVal = resolveCourseVisibilityId(courseObj, visibilities, isSuperAdminMode, admVal, requireRawVisForPrivateOverride);

  const hasClient = Boolean(admVal && admVal !== '0');
  const { uploadForClient, videoSource } = resolveSourceMeta(courseObj, hasClient);

  const defaultTotalChapters = Array.isArray(courseObj.chapters) ? courseObj.chapters.length : 1;
  const formState = {
    title: pickFirstField(courseObj, ['course_title', 'title']),
    description: pickFirstField(courseObj, ['description', 'desc']),
    category: catId,
    subCategory: String(subCatRaw),
    languageId: String(langVal),
    instructor: instructorName,
    author_id: authorIdVal,
    level: String(lvlVal),
    tags: courseObj.tags || '',
    totalChapters: String(courseObj.totalChapters || defaultTotalChapters),
    visibility: visVal,
    adminId: admVal,
    uploadForClient,
    videoSource
  };

  return {
    catRaw,
    subCatRaw,
    visVal,
    targetClientId: resolveTargetClientId(uploadForClient, isSuperAdminMode, admVal, selectedAdminId),
    uploadForClient,
    videoSource,
    formState
  };
};

const hydrateChapterVideo = (v, vIdx, { decryptUrls }) => {
  const exVidId = pickFirstField(v, ['id', 'video_id'], null);
  const rawVidUrl = pickFirstField(v, ['video_url', 'videoUrl', 'url']);
  const rawThumbUrl = pickFirstField(v, ['thumbnail', 'thumbnailUrl', 'thumbnail_image', 'thumbnail_url']);
  const videoUrl = decryptUrls ? decryptUrl(rawVidUrl) : rawVidUrl;
  const thumbnailUrl = decryptUrls ? decryptUrl(rawThumbUrl) : rawThumbUrl;
  const defaultFileName = videoUrl ? videoUrl.split('/').pop() : 'video.mp4';
  const tracks = pickFirstField(v, ['subtitleTracks', 'subtitle_tracks'], null);

  return {
    id: exVidId || vIdx + 1,
    existingId: exVidId,
    title: v.title || `Lesson ${vIdx + 1}`,
    videoUrl,
    thumbnailUrl,
    fileName: pickFirstField(v, ['fileName', 'video_name', 'name', 'title'], defaultFileName),
    thumbName: v.thumbName || 'thumb.png',
    duration: v.duration || (decryptUrls ? '05:00' : '0'),
    isPreview: Boolean(v.isPreview) || v.type === 1,
    uploadStatus: videoUrl ? 'success' : null,
    thumbStatus: thumbnailUrl ? 'success' : null,
    subtitles: v.subtitles || null,
    subtitleTracks: tracks,
    subtitle_tracks: tracks,
    transcripts: v.transcripts || null,
    transcript: v.transcript || null
  };
};

const hydrateChapterResource = (r, rIdx) => {
  const exResId = r.id || r.resource_id || null;
  const rUrl = decryptUrl(r.file_url || r.fileUrl || r.url || '');
  const fallbackName = rUrl ? rUrl.split('/').pop() : 'document.pdf';
  const fileName = r.file_name || r.fileName || r.name || fallbackName;
  return {
    id: exResId || `res-${rIdx + 1}`,
    existingId: exResId,
    title: r.title || r.name || `Resource ${rIdx + 1}`,
    fileName,
    fileUrl: rUrl,
    fileSize: formatResourceSize(r.file_size || r.fileSize || 0),
    type: r.type || r.file_type || getResourceFileType(fileName, ''),
    uploadStatus: rUrl ? 'success' : null,
    uploadProgress: 100
  };
};

const getChapterVideosList = (ch) => {
  if (Array.isArray(ch.videos)) return ch.videos;
  if (Array.isArray(ch.lessons)) return ch.lessons;
  return [];
};

const getChapterResourcesList = (ch) => {
  if (Array.isArray(ch.resources)) return ch.resources;
  if (Array.isArray(ch.learning_aids)) return ch.learning_aids;
  if (Array.isArray(ch.attachments)) return ch.attachments;
  return [];
};

export const hydrateCourseChapters = (rawChapters, visibilities, fallbackVisibility, { decryptVideoUrls = false } = {}) => {
  if (!Array.isArray(rawChapters) || rawChapters.length === 0) {
    return [
      {
        id: 1,
        title: 'Chapter 1',
        description: 'Course Chapter',
        visibility: fallbackVisibility || visibilities[0]?.id || '',
        order: 1,
        videos: [],
        resources: []
      }
    ];
  }

  return rawChapters.map((ch, idx) => {
    const exChId = ch.chapter_id || ch.id || null;
    const rawChVis = ch.visibility_id || ch.visibility || '';
    const foundChVis = findMatchingOption(visibilities, rawChVis, ['id'], ['name', 'visibility', 'title']);
    const chVisVal = foundChVis ? String(foundChVis.id) : String(rawChVis || fallbackVisibility || visibilities[0]?.id || '');
    const chTitle = ch.chapter_title || ch.title || `Chapter ${idx + 1}`;

    return {
      id: exChId || idx + 1,
      existingId: exChId,
      title: chTitle,
      description: ch.chapter_description || ch.description || '',
      visibility: chVisVal,
      order: ch.chapter_order || ch.order || idx + 1,
      quiz: parseQuizFromApi(ch.quiz, chTitle),
      videos: getChapterVideosList(ch).map((v, vIdx) => hydrateChapterVideo(v, vIdx, { decryptUrls: decryptVideoUrls })),
      resources: getChapterResourcesList(ch).map((r, rIdx) => hydrateChapterResource(r, rIdx))
    };
  });
};

export const isPrivateVisibilitySelection = (visibilityVal, visibilities = []) => {
  const selectedVisObj = visibilities.find((v) => v.id?.toString() === visibilityVal?.toString());
  if (selectedVisObj) {
    const matchesSelected =
      selectedVisObj.name?.toLowerCase() === 'private' ||
      selectedVisObj.visibility?.toString().toLowerCase() === 'private' ||
      selectedVisObj.id?.toString().toLowerCase() === 'private';
    if (matchesSelected) return true;
  }
  return visibilityVal?.toString().toLowerCase() === 'private';
};

const getOptionText = (opt) => {
  if (typeof opt === 'object' && opt !== null) {
    return opt.text || opt.option_text || '';
  }
  return String(opt || '');
};

const validateSingleQuizQuestion = (q, chapterIndex, qIdx) => {
  if (!q.question?.trim()) {
    return `Chapter ${chapterIndex + 1} Quiz (Question ${qIdx + 1}): Question statement is required`;
  }
  const qTypeStr = String(q.type || q.questionType || '1').toLowerCase().trim();
  const isTF = qTypeStr === '2' || qTypeStr.includes('true') || qTypeStr.includes('tf');
  const isBlank = qTypeStr === '3' || qTypeStr.includes('blank') || qTypeStr.includes('fill');

  if (isTF) return null;

  if (isBlank) {
    const blankAns = q.blankAnswer || q.correct_answer || q.answer || '';
    if (!blankAns.trim()) {
      return `Chapter ${chapterIndex + 1} Quiz (Question ${qIdx + 1}): Fill in the blank correct answer is required`;
    }
    return null;
  }

  if (!q.options || q.options.length < 2 || q.options.some((opt) => !getOptionText(opt).trim())) {
    return `Chapter ${chapterIndex + 1} Quiz (Question ${qIdx + 1}): All option choices must be filled`;
  }
  if (q.correctAnswer === undefined || q.correctAnswer === null || q.correctAnswer < 0 || q.correctAnswer >= q.options.length) {
    return `Chapter ${chapterIndex + 1}: Question ${qIdx + 1}: no valid correct option`;
  }
  return null;
};

const validateChapterQuiz = (ch, chapterIndex) => {
  if (!ch.quiz && !ch.hasQuiz) return null;
  const qz = ch.quiz;
  if (!qz || !qz.title?.trim()) {
    return `Chapter ${chapterIndex + 1} Quiz: Quiz title is required`;
  }
  if (!qz.questions || qz.questions.length === 0) {
    return `Chapter ${chapterIndex + 1} Quiz: At least one question is required`;
  }

  for (let qIdx = 0; qIdx < qz.questions.length; qIdx++) {
    const questionError = validateSingleQuizQuestion(qz.questions[qIdx], chapterIndex, qIdx);
    if (questionError) return questionError;
  }
  return null;
};

const validateChapterOrders = (chapters, expectedChaptersCount) => {
  const firstOrder = Number.parseInt(chapters[0].order, 10);
  if (Number.isNaN(firstOrder) || firstOrder !== 1) {
    return 'First chapter order must start from 1';
  }

  const seenOrders = new Set();
  for (let i = 0; i < chapters.length; i++) {
    const orderVal = Number.parseInt(chapters[i].order, 10);
    if (Number.isNaN(orderVal) || orderVal < 1) {
      return `Chapter ${i + 1}: Chapter order must be a valid positive number starting from 1`;
    }
    if (seenOrders.has(orderVal)) {
      return `Duplicate chapter order found for Chapter ${i + 1}: Order ${orderVal} is already assigned. Chapter orders must be unique.`;
    }
    seenOrders.add(orderVal);
  }

  if (!Number.isNaN(expectedChaptersCount) && expectedChaptersCount > 0) {
    if (chapters.length < expectedChaptersCount) {
      return `Please add all ${expectedChaptersCount} chapters specified in Total Chapters field (Currently added: ${chapters.length})`;
    }
    if (chapters.length > expectedChaptersCount) {
      return `Total chapters specified is ${expectedChaptersCount}, but ${chapters.length} chapters have been added. Please match Total Chapters count or remove extra chapters.`;
    }
  }
  return null;
};

const validateSingleChapter = (ch, i) => {
  if (!ch.title?.trim()) return `Chapter ${i + 1}: Chapter title is required`;
  if (!ch.description?.trim()) return `Chapter ${i + 1}: Chapter description is required`;
  if (!ch.videos || ch.videos.length === 0) {
    return `Chapter ${i + 1} (${ch.title || 'Untitled'}): At least one video/lesson is required`;
  }
  for (let j = 0; j < ch.videos.length; j++) {
    const v = ch.videos[j];
    if (!v.title?.trim()) return `Chapter ${i + 1} Lesson ${j + 1}: Lesson title is required`;
    if (!v.videoUrl?.trim()) {
      return `Chapter ${i + 1} Lesson ${j + 1} ("${v.title || 'Lesson'}"): Video file or Video URL is required`;
    }
  }
  return validateChapterQuiz(ch, i);
};

const validateBasicCourseFields = ({
  courseForm,
  visibilities,
  courseThumbnailUrl,
  isSuperAdmin,
  isAuthorAdminUser,
  isSuperAdminView
}) => {
  if (!courseForm.title?.trim()) return 'Please fill out course title';
  if (!courseForm.description?.trim()) return 'Please fill out course description';
  if (!courseForm.category) return 'Please select a Category';
  if (!courseForm.subCategory) return 'Please select a Sub Category';
  if (!courseForm.languageId) return 'Please select a Language';
  if (isSuperAdmin && !courseForm.visibility) return 'Please select Visibility';

  const isPrivateVis = isPrivateVisibilitySelection(courseForm.visibility, visibilities);
  if (isSuperAdmin && isPrivateVis && !courseForm.adminId) return 'Please select client';
  if (!isAuthorAdminUser && !isSuperAdminView && !courseForm.author_id && !courseForm.instructor?.trim()) {
    return 'Please select Instructor / Author';
  }
  if (!courseForm.level?.toString().trim()) return 'Course Level selection is required';
  if (!courseThumbnailUrl?.trim()) return 'Course Thumbnail is required';
  return null;
};

export const validateCourseFormSubmission = ({
  courseForm,
  chapters,
  visibilities,
  courseThumbnailUrl,
  isSuperAdmin,
  isAuthorAdminUser,
  isSuperAdminView
}) => {
  const fieldError = validateBasicCourseFields({
    courseForm,
    visibilities,
    courseThumbnailUrl,
    isSuperAdmin,
    isAuthorAdminUser,
    isSuperAdminView
  });
  if (fieldError) return fieldError;

  const parsedTotalChapters = Number.parseInt(courseForm.totalChapters, 10);
  if (!courseForm.totalChapters?.toString().trim() || Number.isNaN(parsedTotalChapters) || parsedTotalChapters <= 0) {
    return 'Please fill out total chapters';
  }
  if (!chapters || chapters.length === 0) return 'Chapters required';

  const orderError = validateChapterOrders(chapters, parsedTotalChapters);
  if (orderError) return orderError;

  for (let i = 0; i < chapters.length; i++) {
    const chError = validateSingleChapter(chapters[i], i);
    if (chError) return chError;
  }
  return null;
};

const findOptionId = (opts, candidateId) => (!opts.isNew && candidateId) ? candidateId : null;

const resolveTFOptionId = (q, optsList, targetLabel, fallbackIdx) => {
  const matched = optsList.find(
    (opt) => typeof opt === 'object' && opt !== null && String(opt.text || opt.option_text || '').toLowerCase() === targetLabel
  );
  const fallback = typeof optsList[fallbackIdx] === 'object' && optsList[fallbackIdx] !== null ? optsList[fallbackIdx] : null;
  return findOptionId(q, matched?.option_id || matched?.id) || findOptionId(q, fallback?.option_id || fallback?.id);
};

const buildTFOptionPayload = (order, text, isCorrect, optId) => {
  const payload = { option_order: order, option_text: text, is_correct: isCorrect };
  if (optId) {
    payload.option_id = optId;
    payload.id = optId;
  }
  return payload;
};

const buildTrueFalseQuestionPayload = (q) => {
  const isTrue = (q.tfAnswer || q.correct_answer || 'true').toLowerCase() === 'true';
  const optsList = Array.isArray(q.options) ? q.options : [];
  const finalTrueId = resolveTFOptionId(q, optsList, 'true', 0);
  const finalFalseId = resolveTFOptionId(q, optsList, 'false', 1);

  return {
    options: [
      buildTFOptionPayload(1, 'True', isTrue, finalTrueId),
      buildTFOptionPayload(2, 'False', !isTrue, finalFalseId)
    ],
    correctAnswer: isTrue ? 0 : 1,
    answerText: isTrue ? 'True' : 'False'
  };
};

const buildBlankQuestionPayload = (q) => {
  const answerText = q.blankAnswer || q.correct_answer || q.answer || '';
  const firstOpt = Array.isArray(q.options) && typeof q.options[0] === 'object' ? q.options[0] : null;
  const existingOptBlank = (!q.isNew && firstOpt) ? (firstOpt.option_id || firstOpt.id || null) : null;
  const blankPayload = { option_order: 1, option_text: answerText, is_correct: true };
  if (existingOptBlank) {
    blankPayload.option_id = existingOptBlank;
    blankPayload.id = existingOptBlank;
  }
  return { options: [blankPayload], correctAnswer: 0, answerText };
};

const buildMcqQuestionPayload = (q) => {
  const rawOptions = q.options || [];
  const options = rawOptions
    .slice(0, 4)
    .map((optItem, optIdx) => {
      const isObj = typeof optItem === 'object' && optItem !== null;
      const optText = isObj ? (optItem.text || optItem.option_text || '') : String(optItem || '');
      const optId = (!q.isNew && isObj) ? (optItem.option_id || optItem.id || null) : null;
      const optPayload = {
        option_order: optIdx + 1,
        option_text: optText,
        is_correct: q.correctAnswer === optIdx
      };
      if (optId) {
        optPayload.option_id = optId;
        optPayload.id = optId;
      }
      return optPayload;
    })
    .filter((opt) => opt.option_text?.trim() !== '' || opt.option_id);

  const selectedOpt = rawOptions[q.correctAnswer];
  const answerText =
    typeof selectedOpt === 'object' && selectedOpt !== null
      ? (selectedOpt.text || selectedOpt.option_text || '')
      : String(selectedOpt || '');

  return { options, correctAnswer: q.correctAnswer, answerText };
};

const buildQuizQuestionPayload = (q) => {
  const qTypeRaw = String(q.type || q.questionType || '1').toLowerCase().trim();
  const isTF = qTypeRaw === '2' || qTypeRaw.includes('true') || qTypeRaw.includes('tf');
  const isBlank = qTypeRaw === '3' || qTypeRaw.includes('blank') || qTypeRaw.includes('fill');
  let defaultTypeId = '1';
  if (isTF) defaultTypeId = '2';
  else if (isBlank) defaultTypeId = '3';
  const finalTypeId = q.type || defaultTypeId;

  let built;
  if (isTF) built = buildTrueFalseQuestionPayload(q);
  else if (isBlank) built = buildBlankQuestionPayload(q);
  else built = buildMcqQuestionPayload(q);

  const qObj = {
    type: finalTypeId,
    question_type: finalTypeId,
    question: q.question,
    options: built.options,
    correctAnswer: built.correctAnswer,
    answer: built.answerText
  };

  if (!q.isNew && q.existingId) {
    qObj.id = q.existingId;
    qObj.question_id = q.existingId;
  }
  return qObj;
};

const buildEncryptedChapterPayload = async (ch, visibilities) => {
  const encryptedVideos = await Promise.all(
    (ch.videos || []).map(async (v) => {
      const videoObj = {
        title: v.title,
        fileName: v.fileName || 'video.mp4',
        videoUrl: await encryptUrl(v.videoUrl || ''),
        thumbName: v.thumbName || 'thumbnail.png',
        thumbnailUrl: await encryptUrl(v.thumbnailUrl || ''),
        duration: v.duration,
        isPreview: v.isPreview
      };
      const vidId = !v.isNew ? (v.existingId || v.video_id || v.id) : null;
      if (vidId) videoObj.id = vidId;
      return videoObj;
    })
  );

  const encryptedResources = await Promise.all(
    (ch.resources || []).map(async (r, rIdx) => {
      const fileType = r.type || getResourceFileType(r.fileName || '', '');
      const resObj = {
        title: r.title || r.fileName || `Resource ${rIdx + 1}`,
        file_name: r.fileName || r.file_name || 'document.pdf',
        file_url: await encryptUrl(r.fileUrl || r.file_url || ''),
        file_size: formatResourceSize(r.fileSize || r.file_size) || '0 B',
        type: fileType,
        file_type: fileType,
        order: rIdx + 1
      };
      const resId = !r.isNew ? (r.existingId || r.resource_id || r.id) : null;
      if (resId) {
        resObj.id = resId;
        resObj.resource_id = resId;
      }
      return resObj;
    })
  );

  const foundChVisObj = findMatchingOption(visibilities, ch.visibility, ['id'], ['name', 'visibility', 'title']);
  const chVisId = foundChVisObj ? String(foundChVisObj.id) : String(ch.visibility || visibilities[0]?.id || '1');

  const chapterObj = {
    title: ch.title,
    description: ch.description,
    visibility: chVisId,
    visibility_id: chVisId,
    order: ch.order,
    videos: encryptedVideos,
    resources: encryptedResources,
    learning_aids: encryptedResources
  };

  const chapId = !ch.isNew ? (ch.existingId || ch.chapter_id || ch.id) : null;
  if (chapId) {
    chapterObj.id = chapId;
    chapterObj.chapter_id = chapId;
  }

  if (ch.quiz && Array.isArray(ch.quiz.questions) && ch.quiz.questions.length > 0) {
    const quizPayloadObj = {
      title: ch.quiz.title || `${ch.title || 'Chapter'} Quiz`,
      questions: ch.quiz.questions.map(buildQuizQuestionPayload)
    };
    const qzId = ch.quiz.existingId || ch.quiz.id || ch.quiz.quiz_id;
    if (qzId) {
      quizPayloadObj.id = qzId;
      quizPayloadObj.quiz_id = qzId;
    }
    chapterObj.quiz = quizPayloadObj;
  }

  return chapterObj;
};

const calculateChapterTotals = (chapters) => {
  const calculatedLessons = chapters.reduce((sum, ch) => sum + (ch.videos ? ch.videos.length : 0), 0);
  const calculatedDuration = chapters.reduce((sum, ch) => {
    if (!ch.videos) return sum;
    return sum + ch.videos.reduce((chSum, v) => {
      const d = Number.parseFloat(v.duration);
      return chSum + (Number.isNaN(d) ? 0 : d);
    }, 0);
  }, 0);
  return { calculatedLessons, calculatedDuration };
};

const resolveAuthorAndInstructor = ({ courseForm, authorAdminsList, adminsList, isAuthorAdminUser, isSuperAdminView, currentUser }) => {
  const allAdmins = authorAdminsList.length > 0 ? authorAdminsList : adminsList;
  const foundAuthor =
    findMatchingOption(allAdmins, courseForm.author_id, ['id', 'admin_id', 'user_id'], ['name', 'username', 'email']) ||
    findMatchingOption(allAdmins, courseForm.instructor, ['id', 'admin_id', 'user_id'], ['name', 'username', 'email']);

  const useSelfAuthor = isAuthorAdminUser || isSuperAdminView;
  if (useSelfAuthor) {
    return {
      finalAuthorId: String(courseForm.author_id || currentUser?.id || currentUser?.user_id || currentUser?.admin_id || '1'),
      finalInstructorName: courseForm.instructor || currentUser?.name || currentUser?.username || currentUser?.email || 'Admin'
    };
  }
  const finalAuthorId = foundAuthor
    ? String(foundAuthor.id || foundAuthor.admin_id || foundAuthor.user_id)
    : String(courseForm.author_id || courseForm.instructor || '1');
  const finalInstructorName = foundAuthor ? foundAuthor.name : (courseForm.instructor || finalAuthorId);
  return { finalAuthorId, finalInstructorName };
};

const resolveEffectiveClientId = ({
  courseForm,
  editingCourse,
  authorAdminsList,
  adminsList,
  isSuperAdmin,
  isPrivate,
  selectedAdminId,
  finalAuthorId
}) => {
  if (isSuperAdmin && !isPrivate && !editingCourse && selectedAdminId === '0') {
    return '0';
  }
  const editingClient = editingCourse?.client_id || editingCourse?.assigned_admin || editingCourse?.admin_id || editingCourse?.adminId;
  const rawClientSource = courseForm.adminId || courseForm.assigned_admin || editingClient || (selectedAdminId !== '0' ? selectedAdminId : '') || '';
  const rawClientInput = String(rawClientSource).trim();
  const foundClient = findMatchingOption(authorAdminsList.concat(adminsList), rawClientInput, ['id', 'admin_id', 'user_id'], ['name', 'username', 'email']);
  let effectiveClientId = foundClient ? String(foundClient.id || foundClient.admin_id || foundClient.user_id) : rawClientInput;

  const parsedClientInt = Number.parseInt(effectiveClientId, 10);
  if (effectiveClientId && effectiveClientId !== '0' && !Number.isNaN(parsedClientInt)) {
    return effectiveClientId;
  }
  const rawEdClient = String(editingClient || '').trim();
  if (rawEdClient && rawEdClient !== '0') return rawEdClient;
  if (!Number.isNaN(Number.parseInt(finalAuthorId, 10))) return String(finalAuthorId);
  return effectiveClientId;
};

const resolveCourseFormStep = (isDraft, editingCourse) => {
  if (isDraft) return 'saveDraft';
  if (editingCourse) return 'editCourse';
  const currentUserObj = getCurrentUser();
  return currentUserObj?.role === 'super_admin' ? 'uploadCourse' : 'UploadCouse';
};

const resolveMatchedOptionId = (list, rawVal, idKeys, nameKeys, fallbackVal) => {
  const matched = findMatchingOption(list, rawVal, idKeys, nameKeys);
  if (matched) {
    return String(pickFirstField(matched, idKeys, fallbackVal));
  }
  return String(rawVal || fallbackVal);
};

const resolveCourseOptionIds = ({ courseForm, categories, subCategories, languages, levels, visibilities }) => ({
  rootVisId: resolveMatchedOptionId(visibilities, courseForm.visibility, ['id'], ['name', 'visibility', 'title'], visibilities[0]?.id || '1'),
  finalCatId: resolveMatchedOptionId(categories, courseForm.category, ['id'], ['name', 'category', 'title'], '1'),
  finalSubCatId: resolveMatchedOptionId(subCategories, courseForm.subCategory, ['id'], ['name', 'sub_category_name'], '1'),
  finalLangId: resolveMatchedOptionId(languages, courseForm.languageId, ['id', 'language_id'], ['name', 'title', 'language_name'], '1'),
  finalLevelId: resolveMatchedOptionId(levels, courseForm.level, ['id', 'level'], ['level', 'level_name', 'name'], '1')
});

export const buildCourseSubmissionPayload = async ({
  courseForm,
  chapters,
  courseThumbnailUrl,
  courseBannerUrl,
  editingCourse,
  isDraft,
  categories,
  subCategories,
  languages,
  levels,
  visibilities,
  authorAdminsList,
  adminsList,
  isAuthorAdminUser,
  isSuperAdminView,
  isSuperAdmin,
  currentUser,
  selectedAdminId
}) => {
  const { calculatedLessons, calculatedDuration } = calculateChapterTotals(chapters);
  const isPrivate = isPrivateVisibilitySelection(courseForm.visibility, visibilities);
  const [encryptedThumbnail, encryptedBanner, encryptedChapters] = await Promise.all([
    encryptUrl(courseThumbnailUrl),
    encryptUrl(courseBannerUrl),
    Promise.all(chapters.map((ch) => buildEncryptedChapterPayload(ch, visibilities)))
  ]);

  const { rootVisId, finalCatId, finalSubCatId, finalLangId, finalLevelId } = resolveCourseOptionIds({
    courseForm,
    categories,
    subCategories,
    languages,
    levels,
    visibilities
  });

  const { finalAuthorId, finalInstructorName } = resolveAuthorAndInstructor({
    courseForm,
    authorAdminsList,
    adminsList,
    isAuthorAdminUser,
    isSuperAdminView,
    currentUser
  });
  const effectiveClientId = resolveEffectiveClientId({
    courseForm,
    editingCourse,
    authorAdminsList,
    adminsList,
    isSuperAdmin,
    isPrivate,
    selectedAdminId,
    finalAuthorId
  });
  const defaultVideoSource = courseForm.uploadForClient ? 2 : 1;
  const resolvedVideoSource = courseForm.videoSource !== undefined ? courseForm.videoSource : defaultVideoSource;

  const payload = {
    title: courseForm.title,
    description: courseForm.description,
    notification_message: `"${courseForm.title}" course has been published. Check it out now!`,
    category: finalCatId,
    subcategory_id: finalSubCatId,
    visibility_id: rootVisId,
    language_id: finalLangId,
    author_id: finalAuthorId,
    instructor_id: finalAuthorId,
    instructor: finalInstructorName,
    level: finalLevelId,
    tags: courseForm.tags,
    totalChapters: courseForm.totalChapters || chapters.length.toString(),
    totalLessons: calculatedLessons.toString(),
    totalDuration: calculatedDuration.toString(),
    thumbnail: encryptedThumbnail,
    banner: encryptedBanner,
    chapters: encryptedChapters,
    client_id: effectiveClientId,
    assigned_admin: effectiveClientId,
    upload_type: Boolean(courseForm.uploadForClient),
    video_source: resolvedVideoSource,
    formstep: resolveCourseFormStep(isDraft, editingCourse)
  };

  if (editingCourse && !isDraft) {
    payload.id = editingCourse.id;
    payload.course_id = editingCourse.id;
  }

  return payload;
};

const awaitTranscriptMatchPromise = async (matchEntry) => {
  if (!matchEntry?.promise) return;
  try {
    const pData = await matchEntry.promise;
    if (pData) matchEntry.data = pData;
  } catch (pErr) {
    logger.warn('[Course Transcription Sync] Promise await warning for video:', pErr.message);
  }
};

const awaitSubmittedVideoPromises = async (submittedChapters, storedTranscripts) => {
  for (const ch of submittedChapters) {
    for (const vid of ch.videos || []) {
      const matchEntry =
        storedTranscripts[`${ch.id}_${vid.id}`] ||
        storedTranscripts[vid.videoUrl] ||
        (vid.videoId ? storedTranscripts[String(vid.videoId)] : null);
      await awaitTranscriptMatchPromise(matchEntry);
    }
  }
};

const extractCourseIdFromItem = (item) => {
  if (!item || typeof item !== 'object') return null;
  const innerJson = typeof item.json === 'object' && item.json ? item.json : {};
  const innerData = typeof item.data === 'object' && item.data ? item.data : {};
  return (
    item.id ||
    item.course_id ||
    item.courseId ||
    innerJson.id ||
    innerJson.course_id ||
    innerJson.courseId ||
    innerData.id ||
    innerData.course_id ||
    innerData.courseId ||
    item.course?.id ||
    null
  );
};

const findCourseIdInReturnedChapters = (returnedChapters) => {
  for (const ch of returnedChapters) {
    const vidMatch = ch?.videos?.find((v) => v?.course_id || v?.courseId || v?.id);
    const id = ch?.course_id || ch?.courseId || ch?.id || vidMatch?.course_id;
    if (id) return id;
  }
  return null;
};

const lookupCourseIdByTitle = async (title, selectedAdminId) => {
  if (!title) return null;
  try {
    const freshCourses = await api.videos.listCourses(selectedAdminId);
    const listArr = Array.isArray(freshCourses) ? freshCourses : (freshCourses?.data || freshCourses?.json || []);
    const targetTitle = title.trim().toLowerCase();
    const matchingCourse = listArr.find((c) => (c.course_title || c.title || c.name || '').trim().toLowerCase() === targetTitle);
    return matchingCourse ? (matchingCourse.id || matchingCourse.course_id || matchingCourse.courseId) : null;
  } catch (fetchIdErr) {
    logger.warn('[Course Transcription Sync] listCourses fetch ID warning:', fetchIdErr.message);
    return null;
  }
};

const resolveCreatedCourseId = async ({ payload, courseRes, returnedChapters, selectedAdminId }) => {
  const initialId = payload.course_id || payload.id;
  if (initialId) return initialId;

  if (Array.isArray(courseRes) && courseRes.length > 0) {
    const arrayId = extractCourseIdFromItem(courseRes[0]);
    if (arrayId) return arrayId;
  } else if (courseRes && typeof courseRes === 'object') {
    const objectId = extractCourseIdFromItem(courseRes);
    if (objectId) return objectId;
  }

  return (await findCourseIdInReturnedChapters(returnedChapters)) || lookupCourseIdByTitle(payload.title, selectedAdminId);
};

const findTranscriptMatchEntry = (origChapter, origVideo, vItem, storedTranscripts) => {
  const candidates = [
    origChapter && origVideo && storedTranscripts[`${origChapter.id}_${origVideo.id}`],
    vItem.video_url && storedTranscripts[vItem.video_url],
    origVideo?.videoUrl && storedTranscripts[origVideo.videoUrl],
    origVideo?.videoId && storedTranscripts[String(origVideo.videoId)]
  ];
  const direct = candidates.find(Boolean);
  if (direct) return direct;
  if (!origChapter || !origVideo) return null;
  return Object.values(storedTranscripts).find(
    (entry) => String(entry.chapterId) === String(origChapter.id) && String(entry.videoId) === String(origVideo.id)
  ) || null;
};

const hasTranscriptPayload = (obj) => Boolean(obj && (obj.subtitles || obj.transcripts || obj.transcript));

const resolveSubDataFromMatchOrOriginal = async ({ matchEntry, origVideo, isVideoChangedOrNew }) => {
  if (matchEntry?.promise) {
    try {
      const promisedData = await matchEntry.promise;
      if (hasTranscriptPayload(promisedData)) return promisedData;
    } catch (pErr) {
      logger.warn('[Course Transcription Sync] Promise await warning:', pErr.message);
    }
  }
  if (hasTranscriptPayload(matchEntry?.data)) return matchEntry.data;
  if (hasTranscriptPayload(origVideo)) return origVideo;

  const targetFileId = matchEntry?.fileId || origVideo?.videoId || origVideo?.fileId;
  const targetFileName = matchEntry?.fileName || origVideo?.fileName;
  if (targetFileId && targetFileName && isVideoChangedOrNew) {
    try {
      return await api.videos.generateSubtitles(targetFileId, targetFileName);
    } catch (genErr) {
      logger.warn('[Course Transcription Sync] generateSubtitles fallback error:', genErr.message);
    }
  }
  return null;
};

const buildTranscriptVideoEntry = async ({ vItem, vIdx, origChapter, origVideo, storedTranscripts, isEditMode }) => {
  const rawVideoId = vItem.video_id || vItem.videoId || vItem.id || vItem.vd_id || origVideo?.videoId || origVideo?.video_id || origVideo?.id || String(vIdx + 1);
  const matchEntry = findTranscriptMatchEntry(origChapter, origVideo, vItem, storedTranscripts);

  const isVideoChangedOrNew = Boolean(
    matchEntry || origVideo?.isNewlyUploaded || origVideo?.hasChanged || (!origVideo?.existingId && origVideo?.uploadStatus === 'success')
  );
  const subData = await resolveSubDataFromMatchOrOriginal({ matchEntry, origVideo, isVideoChangedOrNew });

  if (isEditMode && !isVideoChangedOrNew && !subData && !matchEntry?.data && !matchEntry?.promise) {
    return null;
  }

  const finalSubtitles = typeof subData?.subtitles === 'object' ? subData.subtitles : {};
  const finalTracks = subData?.subtitleTracks || subData?.subtitle_tracks || [];
  let finalTranscripts = typeof subData?.transcripts === 'object' ? subData.transcripts : {};
  const finalTranscript = Array.isArray(subData?.transcript) ? subData.transcript : (finalTranscripts.en || []);
  if (Array.isArray(finalTranscript) && finalTranscript.length > 0 && Object.keys(finalTranscripts).length === 0) {
    finalTranscripts = { en: finalTranscript };
  }

  return {
    video_id: rawVideoId,
    videoId: rawVideoId,
    vd_id: rawVideoId,
    subtitles: finalSubtitles,
    subtitleTracks: finalTracks,
    subtitle_tracks: finalTracks,
    transcripts: finalTranscripts,
    transcript: finalTranscript
  };
};

const extractReturnedChapters = (courseRes) => {
  if (Array.isArray(courseRes)) return courseRes;
  if (Array.isArray(courseRes?.chapters)) return courseRes.chapters;
  if (Array.isArray(courseRes?.json)) return courseRes.json;
  if (Array.isArray(courseRes?.data)) return courseRes.data;
  if (courseRes && typeof courseRes === 'object') return [courseRes];
  return [];
};

const buildProcessedChapterEntry = async ({ chIdx, returnedChapters, submittedChapters, storedTranscripts, isEditMode }) => {
  const chItem = returnedChapters[chIdx] || {};
  const origChapter = submittedChapters[chIdx] || {};
  const rawChapterId = origChapter.id || origChapter.chapter_id || chItem.chapter_id || chItem.chapterId || String(chIdx + 1);
  const vList = (Array.isArray(chItem.videos) && chItem.videos.length > 0) ? chItem.videos : (origChapter.videos || []);
  const processedVideos = [];

  for (let vIdx = 0; vIdx < vList.length; vIdx++) {
    const entry = await buildTranscriptVideoEntry({
      vItem: vList[vIdx] || {},
      vIdx,
      origChapter,
      origVideo: origChapter.videos?.[vIdx] || null,
      storedTranscripts,
      isEditMode
    });
    if (entry) processedVideos.push(entry);
  }

  if (processedVideos.length === 0) return null;
  return {
    chapter_id: String(rawChapterId),
    chapterId: String(rawChapterId),
    videos: processedVideos
  };
};

export const syncCourseTranscriptsInBackground = async ({
  courseRes,
  payload,
  submittedChapters,
  storedTranscripts,
  isEditMode,
  isSuperAdminView,
  selectedAdminId
}) => {
  try {
    await awaitSubmittedVideoPromises(submittedChapters, storedTranscripts);
    const returnedChapters = extractReturnedChapters(courseRes);
    const overallCourseId = await resolveCreatedCourseId({ payload, courseRes, returnedChapters, selectedAdminId });
    const totalChaps = Math.max(returnedChapters.length, submittedChapters.length);
    const processedChapters = [];

    for (let chIdx = 0; chIdx < totalChaps; chIdx++) {
      const processedChapter = await buildProcessedChapterEntry({
        chIdx,
        returnedChapters,
        submittedChapters,
        storedTranscripts,
        isEditMode
      });
      if (processedChapter) processedChapters.push(processedChapter);
    }

    if (isEditMode && processedChapters.length === 0) return;

    await api.videos.updateTranscriptCourse({
      formstep: 'transcriptCourse',
      course_id: String(overallCourseId || ''),
      courseId: String(overallCourseId || ''),
      video_scope: isSuperAdminView ? '0' : '2',
      client_id: String(selectedAdminId || '0'),
      isSuperAdmin: Boolean(isSuperAdminView),
      chapters: processedChapters
    });
  } catch (syncAllErr) {
    logger.warn('[Course Transcription Sync] Error in course transcript sync flow:', syncAllErr.message);
  }
};
