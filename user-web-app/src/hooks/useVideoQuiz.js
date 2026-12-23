import { useState, useRef, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import logger from '../utils/logger';

export const QUIZ_UNAVAILABLE_MESSAGE = 'Quiz unavailable. Please try again.';

const INITIAL_QUIZ_MODAL_STATE = {
  show: false,
  title: '',
  quizId: 0,
  chapterId: 0,
  courseId: 0,
  questions: [],
  currentIdx: 0,
  userAnswers: {},
  loading: false,
  error: null,
  isRetake: false,
  isSubmitting: false,
  completed: false,
  results: null
};

const createQuizModalState = (overrides = {}) => ({
  ...INITIAL_QUIZ_MODAL_STATE,
  ...overrides
});

const extractQuizFromChapter = (chap, chapId, fallbackId) => {
  if (chap.quiz && typeof chap.quiz === 'object') return chap.quiz;
  if (Array.isArray(chap.quizzes) && chap.quizzes.length > 0) return chap.quizzes[0];
  const quizRefId = chap.quiz_id || chap.quizId;
  if (!quizRefId) return null;
  return {
    id: quizRefId,
    chapter_id: chapId || fallbackId,
    title: chap.title || 'Chapter Quiz'
  };
};

const findQuizInChapterList = (chapters, chapId) => {
  if (!Array.isArray(chapters) || chapters.length === 0) return null;
  for (const chap of chapters) {
    const cId = chap.id || chap.chapter_id || chap.chapterId;
    const isTarget = String(cId) === String(chapId) || (chapters.length === 1 && !cId);
    if (!isTarget) continue;
    const found = extractQuizFromChapter(chap, chapId, cId);
    if (found) return found;
  }
  return null;
};

const matchesCourseLevelQuiz = (q, chapId, courseObj) => {
  if (!q) return false;
  const qChapId = q.chapter_id || q.chapterId || q.chapter;
  if (qChapId !== undefined && qChapId !== null && qChapId !== '') {
    return String(qChapId) === String(chapId);
  }
  return String(q.course_id || q.courseId || '') === String(courseObj.id || courseObj.course_id || '');
};

const findExactChapterQuizInArray = (quizzes, chapId) => {
  if (!Array.isArray(quizzes) || quizzes.length === 0) return null;
  return quizzes.find((q) => q && String(q.chapter_id || q.chapterId || q.chapter || '') === String(chapId)) || null;
};

const findCourseLevelQuiz = (courseObj, chapId) => {
  if (courseObj.quiz && typeof courseObj.quiz === 'object') return courseObj.quiz;
  if (courseObj.quizzes && !Array.isArray(courseObj.quizzes) && typeof courseObj.quizzes === 'object') {
    return courseObj.quizzes;
  }
  if (Array.isArray(courseObj.quizzes) && courseObj.quizzes.length > 0) {
    const match = courseObj.quizzes.find((q) => matchesCourseLevelQuiz(q, chapId, courseObj));
    if (match) return match;
  }
  const fallbackId = courseObj.quiz_id || courseObj.quizId;
  return fallbackId ? { id: fallbackId, chapter_id: chapId || 1, title: 'Chapter Quiz' } : null;
};

export const findQuizForChapter = (chapId, courseObj) => {
  if (!courseObj) return null;

  return (
    findExactChapterQuizInArray(courseObj.quizzes, chapId) ||
    findQuizInChapterList(courseObj.chapters, chapId) ||
    findCourseLevelQuiz(courseObj, chapId)
  );
};

const pickQuizFromContainer = (container) => {
  if (!container || typeof container !== 'object') return null;
  if (container.json?.quiz) return container.json.quiz;
  if (container.json?.questions) return container.json;
  if (Array.isArray(container.json?.quizzes) && container.json.quizzes.length > 0) {
    return container.json.quizzes[0];
  }
  if (container.quiz) return container.quiz;
  if (container.questions) return container;
  if (Array.isArray(container.quizzes) && container.quizzes.length > 0) {
    return container.quizzes[0];
  }
  return null;
};

export const extractQuizFromResponse = (res, quizInfo, chapId) => {
  const sourceItem = Array.isArray(res) && res.length > 0 ? res[0] : res;
  const actualQuiz = pickQuizFromContainer(sourceItem);

  const questions = Array.isArray(actualQuiz?.questions) && actualQuiz.questions.length > 0
    ? actualQuiz.questions
    : [];
  const title = actualQuiz?.title || quizInfo?.title || `Chapter ${chapId} Quiz`;

  return {
    questions,
    title,
    quizId: actualQuiz?.quiz_id || actualQuiz?.id || quizInfo?.id || chapId
  };
};

const hasCompletedWatchableLesson = (chapId, effectiveCourse, { getCourseChapters, isChapterLocked, isLessonCompleted }) => {
  if (!getCourseChapters || !isChapterLocked || !isLessonCompleted) return true;
  const allChaps = getCourseChapters(effectiveCourse);
  const targetChap = allChaps.find((c) => String(c.id || '') === String(chapId));
  if (!targetChap?.lessons?.length) return true;

  const watchable = targetChap.lessons.filter((l) => !isChapterLocked(l, effectiveCourse));
  if (watchable.length === 0) return true;
  return watchable.some((l) => isLessonCompleted(l));
};

const resolveType3OptionId = (q) => {
  const explicitId = q.option_id ?? q.optionId ?? q.blank_option_id;
  if (explicitId !== undefined && explicitId !== null) return explicitId;
  const firstOpt = Array.isArray(q.options) ? q.options[0] : null;
  if (firstOpt && typeof firstOpt === 'object') {
    return firstOpt.option_id ?? firstOpt.id ?? null;
  }
  return null;
};

const resolveOptionIdFromCollections = (q, qType, selectedIdx) => {
  if (Array.isArray(q.option_ids) && q.option_ids[selectedIdx] !== undefined) {
    return q.option_ids[selectedIdx];
  }
  if (Array.isArray(q.optionIds) && q.optionIds[selectedIdx] !== undefined) {
    return q.optionIds[selectedIdx];
  }
  const optData = Array.isArray(q.options_data) ? q.options_data[selectedIdx] : null;
  if (optData && typeof optData === 'object') {
    return optData.option_id ?? optData.id ?? null;
  }
  if (qType === '2') {
    if (selectedIdx === 0) return q.true_option_id ?? q.trueOptionId ?? null;
    if (selectedIdx === 1) return q.false_option_id ?? q.falseOptionId ?? null;
  }
  return null;
};

const extractOptionTextAndId = (chosenOpt, selectedIdx) => {
  if (chosenOpt && typeof chosenOpt === 'object') {
    return {
      optionId: chosenOpt.option_id ?? chosenOpt.id ?? chosenOpt.optionId ?? null,
      selectedDisplay: chosenOpt.text || chosenOpt.option_text || chosenOpt.label || chosenOpt.name || JSON.stringify(chosenOpt)
    };
  }
  return {
    optionId: null,
    selectedDisplay: chosenOpt !== null && chosenOpt !== undefined ? chosenOpt : selectedIdx
  };
};

const resolveEffectiveOptions = (q, qType) => {
  if (qType === '2' && (!q.options || q.options.length < 2)) {
    return ['True', 'False'];
  }
  return q.options || [];
};

const resolveFallbackOptionId = (userAns, selectedIdx) => {
  if (typeof userAns === 'number') return userAns;
  if (!Number.isNaN(selectedIdx) && selectedIdx >= 0) return selectedIdx;
  return null;
};

const buildQuizAnswerPayload = (q, userAnswers) => {
  const qType = String(q.question_type || q.questionType || 1);
  const userAns = userAnswers[q.id];
  const questionId = q.id || q.question_id || q.questionId;

  if (qType === '3') {
    const blankOptionId = resolveType3OptionId(q);
    return {
      question_id: questionId,
      question_type: qType,
      selected_option: userAns,
      selected_option_id: blankOptionId,
      option_id: blankOptionId,
      selected_text: String(userAns || '').trim(),
      user_answer: userAns
    };
  }

  const selectedIdx = typeof userAns === 'number' ? userAns : Number.parseInt(userAns, 10);
  const effectiveOptions = resolveEffectiveOptions(q, qType);
  const inBounds = Array.isArray(effectiveOptions) && selectedIdx >= 0 && selectedIdx < effectiveOptions.length;
  const chosenOpt = inBounds ? effectiveOptions[selectedIdx] : null;
  const extracted = extractOptionTextAndId(chosenOpt, selectedIdx);
  const resolvedId = extracted.optionId ?? resolveOptionIdFromCollections(q, qType, selectedIdx);
  const optionId = resolvedId ?? resolveFallbackOptionId(userAns, selectedIdx);

  return {
    question_id: questionId,
    question_type: qType,
    selected_option: userAns,
    selected_option_id: optionId,
    option_id: optionId,
    selected_text: extracted.selectedDisplay,
    user_answer: userAns
  };
};

const extractApiResultObject = (apiRes) => {
  if (Array.isArray(apiRes) && apiRes.length > 0) return apiRes[0];
  if (Array.isArray(apiRes?.data) && apiRes.data.length > 0) return apiRes.data[0];
  return apiRes?.data || apiRes || {};
};

let certSequenceCounter = 0;

const generateFourDigitCode = () => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return 1000 + (buf[0] % 9000);
    }
  } catch (e) {
    logger.warn('crypto.getRandomValues unavailable for certificate code:', e);
  }
  certSequenceCounter = (certSequenceCounter + 1) % 9000;
  return 1000 + ((Date.now() + certSequenceCounter) % 9000);
};

const createAndStoreEarnedCertificate = ({ authUser, video, quizModal, scorePct }) => {
  const u = authUser || {};
  const learnerName = u.name || u.fullname || u.username || (u.email ? u.email.split('@')[0] : 'Alex Graham');
  const courseName = video?.courseTitle || video?.course_title || video?.title || 'TypeScript Basics & Architecture';
  const acronym = (courseName.replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'TSB').toUpperCase();
  const generatedCredentialId = `CERT-${acronym}-${new Date().getFullYear()}-${generateFourDigitCode()}`;
  const issueDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  const newCertificate = {
    id: `cert_${Date.now()}`,
    title: courseName,
    chapterTitle: quizModal.title || 'Chapter Assessment',
    issuer: 'XLurn Learning Academy',
    issueDate,
    credentialId: generatedCredentialId,
    score: `${scorePct}%`,
    badge: scorePct >= 90 ? '🏆' : '🎓',
    learnerName,
    verified: true,
    courseId: quizModal.courseId || video?.id || 1,
    chapterId: quizModal.chapterId || 1
  };

  const existingCerts = JSON.parse(localStorage.getItem('earned_certificates') || '[]');
  const filtered = existingCerts.filter((c) => c.courseId !== newCertificate.courseId || c.title !== newCertificate.title);
  localStorage.setItem('earned_certificates', JSON.stringify([newCertificate, ...filtered]));
  window.dispatchEvent(new CustomEvent('certificate_earned', { detail: newCertificate }));

  return { newCertificate, generatedCredentialId, learnerName };
};

const formatDetailedQuizAnswers = (resData, answersPayload, questions) => {
  if (Array.isArray(resData?.answers) && resData.answers.length > 0) {
    return resData.answers.map((ans) => {
      const origQ = questions.find((q) => String(q.id || q.question_id || q.questionId) === String(ans.question_id));
      const resolvedQuestion = ans.question_text || ans.question || origQ?.question || '';
      const resolvedCorrect = ans.correct_answer || ans.correct_text || '';
      const resolvedSelected = ans.selected_text || ans.user_answer || '';
      return {
        question_id: ans.question_id,
        question: resolvedQuestion,
        question_text: resolvedQuestion,
        question_type: String(ans.question_type || origQ?.question_type || origQ?.questionType || '1'),
        selected_option: ans.selected_option,
        selected_option_id: ans.selected_option_id,
        selected_text: resolvedSelected,
        user_answer: resolvedSelected,
        correct_option: ans.correct_option,
        correct_option_id: ans.correct_option_id,
        correct_answer: resolvedCorrect,
        correct_text: resolvedCorrect,
        is_correct: ans.is_correct === true || String(ans.status).toLowerCase() === 'correct',
        status: ans.status || (ans.is_correct ? 'Correct' : 'Wrong'),
        options: Array.isArray(ans.options) && ans.options.length > 0 ? ans.options : (origQ?.options || [])
      };
    });
  }

  return answersPayload.map((a) => {
    const origQ = questions.find((q) => String(q.id || q.question_id || q.questionId) === String(a.question_id));
    return {
      ...a,
      question: origQ?.question || '',
      question_text: origQ?.question || '',
      options: origQ?.options || [],
      is_correct: false
    };
  });
};

export const useVideoQuiz = ({
  authUser,
  video,
  activeCourse,
  locationState,
  retakeParam,
  chapterParam,
  courseParam,
  videoId,
  loading,
  isLessonCompleted,
  isChapterLocked,
  getCourseChapters,
  setCustomAlert,
  onNavigateToNextLesson
}) => {
  const [quizModal, setQuizModal] = useState(INITIAL_QUIZ_MODAL_STATE);
  const [earnedCertificate, setEarnedCertificate] = useState(null);

  const autoRetakeHandledRef = useRef(false);
  const onNavigateToNextLessonRef = useRef(onNavigateToNextLesson);
  onNavigateToNextLessonRef.current = onNavigateToNextLesson;

  const triggerQuizForChapter = useCallback(async (chapId, cId, courseObj, isRetake = false) => {
    const effectiveCourse = courseObj || activeCourse || locationState?.course;
    if (!isRetake && !hasCompletedWatchableLesson(chapId, effectiveCourse, { getCourseChapters, isChapterLocked, isLessonCompleted })) {
      setCustomAlert?.({
        show: true,
        title: 'Quiz Locked',
        message: 'Please watch the video lesson first to unlock this Chapter Quiz Assessment!',
        buttonText: 'OK'
      });
      return;
    }

    const quizInfo = findQuizForChapter(chapId, effectiveCourse);
    if (!quizInfo) {
      if (typeof onNavigateToNextLessonRef.current === 'function') {
        onNavigateToNextLessonRef.current(chapId);
      }
      return;
    }

    const resolvedCourseId = cId || effectiveCourse?.id || effectiveCourse?.course_id || locationState?.courseId || videoId || 1;
    const baseTitle = quizInfo.title || `Chapter ${chapId} Quiz`;
    const resolvedQuizId = quizInfo.id || quizInfo.quiz_id || chapId;

    setQuizModal(createQuizModalState({
      show: true,
      title: baseTitle,
      quizId: resolvedQuizId,
      chapterId: chapId,
      courseId: resolvedCourseId,
      loading: true,
      isRetake: Boolean(isRetake)
    }));

    try {
      const res = await api.dashboard.getUser('getQuizDetails', {
        formstep: 'getQuizDetails',
        course_id: resolvedCourseId,
        chapter_id: chapId,
        quiz_id: resolvedQuizId,
        id: quizInfo.id || chapId
      });

      const { questions, title, quizId } = extractQuizFromResponse(res, quizInfo, chapId);
      const validQuestions = Array.isArray(questions) ? questions : [];

      setQuizModal(createQuizModalState({
        show: true,
        title,
        quizId,
        chapterId: chapId,
        courseId: resolvedCourseId,
        questions: validQuestions,
        loading: false,
        error: validQuestions.length === 0 ? QUIZ_UNAVAILABLE_MESSAGE : null,
        isRetake: Boolean(isRetake)
      }));
    } catch (err) {
      logger.error('Failed to fetch quiz details via API:', err);
      setQuizModal(createQuizModalState({
        show: true,
        title: baseTitle,
        quizId: resolvedQuizId,
        chapterId: chapId,
        courseId: resolvedCourseId,
        loading: false,
        error: QUIZ_UNAVAILABLE_MESSAGE,
        isRetake: Boolean(isRetake)
      }));
    }
  }, [activeCourse, locationState, videoId, getCourseChapters, isChapterLocked, isLessonCompleted, setCustomAlert]);

  useEffect(() => {
    if (!retakeParam || !chapterParam || autoRetakeHandledRef.current || loading) return;
    autoRetakeHandledRef.current = true;
    const effectiveCourse = activeCourse || locationState?.course;
    const resolvedCourseId = effectiveCourse?.id || effectiveCourse?.course_id || courseParam || videoId || 1;
    void triggerQuizForChapter(chapterParam, resolvedCourseId, effectiveCourse, true);
  }, [retakeParam, chapterParam, loading, activeCourse, locationState, courseParam, videoId, triggerQuizForChapter]);

  const handleSelectOption = useCallback((optIdx) => {
    const q = quizModal.questions[quizModal.currentIdx];
    if (!q) return;
    setQuizModal((prev) => ({
      ...prev,
      userAnswers: { ...prev.userAnswers, [q.id]: optIdx }
    }));
  }, [quizModal.questions, quizModal.currentIdx]);

  const handleTextAnswer = useCallback((textVal) => {
    const q = quizModal.questions[quizModal.currentIdx];
    if (!q) return;
    const sanitized = (textVal || '').replace(/^\s+/, '');
    setQuizModal((prev) => ({
      ...prev,
      userAnswers: { ...prev.userAnswers, [q.id]: sanitized }
    }));
  }, [quizModal.questions, quizModal.currentIdx]);

  const isCurrentQuestionAnswered = useCallback(() => {
    const currentQ = quizModal.questions[quizModal.currentIdx];
    if (!currentQ) return false;
    const ans = quizModal.userAnswers[currentQ.id];
    if (ans === undefined || ans === null) return false;
    const qType = String(currentQ.question_type || currentQ.questionType || 1);
    return qType === '3' ? String(ans).trim().length > 0 : true;
  }, [quizModal.questions, quizModal.currentIdx, quizModal.userAnswers]);

  const handleNextQuizQuestion = useCallback(() => {
    if (quizModal.currentIdx < quizModal.questions.length - 1) {
      setQuizModal((prev) => ({ ...prev, currentIdx: prev.currentIdx + 1 }));
    }
  }, [quizModal.currentIdx, quizModal.questions.length]);

  const handleCloseQuizModal = useCallback(() => {
    const wasCompleted = quizModal.completed;
    const completedChapId = quizModal.chapterId;
    setQuizModal(INITIAL_QUIZ_MODAL_STATE);

    if (wasCompleted && onNavigateToNextLesson) {
      onNavigateToNextLesson(completedChapId);
    }
  }, [quizModal.completed, quizModal.chapterId, onNavigateToNextLesson]);

  const handleRetakeQuiz = useCallback(() => {
    if (!Array.isArray(quizModal.questions) || quizModal.questions.length === 0) return;
    setQuizModal((prev) => ({ ...prev, completed: false, currentIdx: 0, userAnswers: {} }));
  }, [quizModal.questions]);

  const handleRetryQuiz = useCallback(() => {
    if (!quizModal.chapterId) return;
    void triggerQuizForChapter(quizModal.chapterId, quizModal.courseId, activeCourse, true);
  }, [quizModal.chapterId, quizModal.courseId, activeCourse, triggerQuizForChapter]);

  const handleSubmitQuiz = useCallback(async () => {
    if (!Array.isArray(quizModal.questions) || quizModal.questions.length === 0 || quizModal.error) {
      logger.warn('Blocked quiz submission: no server quiz questions available.');
      return;
    }

    setQuizModal((prev) => ({ ...prev, isSubmitting: true }));
    const answersPayload = quizModal.questions.map((q) => buildQuizAnswerPayload(q, quizModal.userAnswers));
    const payload = {
      formstep: 'submitQuiz',
      formStep: 'submitQuiz',
      course_id: quizModal.courseId,
      chapter_id: quizModal.chapterId,
      quiz_id: quizModal.quizId,
      answers: answersPayload
    };

    let apiRes = null;
    try {
      apiRes = await api.dashboard.getUser('submitQuiz', payload);
    } catch (err) {
      logger.error('Quiz submission API error:', err);
      setQuizModal((prev) => ({ ...prev, isSubmitting: false, error: 'Unable to submit quiz. Please try again.' }));
      return;
    }

    if (!apiRes) {
      setQuizModal((prev) => ({ ...prev, isSubmitting: false, error: 'Unable to submit quiz. Please try again.' }));
      return;
    }

    const resData = extractApiResultObject(apiRes);
    const scoreVal = resData?.score ?? resData?.correct_count ?? 0;
    const totalQs = resData?.total_questions ?? quizModal.questions.length;
    const computedPct = totalQs > 0 ? Math.round((scoreVal / totalQs) * 100) : 0;
    const scorePct = resData?.percentage ?? computedPct;
    const passingPct = resData?.passing_percentage ?? 70;
    const isPassedBool = Boolean(
      resData?.result === true ||
      String(resData?.result_str).toLowerCase() === 'passed' ||
      String(resData?.status).toLowerCase() === 'passed'
    );

    let generatedCredentialId = null;
    let learnerName = 'Learner';
    if (isPassedBool) {
      try {
        const certResult = createAndStoreEarnedCertificate({ authUser, video, quizModal, scorePct });
        generatedCredentialId = certResult.generatedCredentialId;
        learnerName = certResult.learnerName;
        setEarnedCertificate(certResult.newCertificate);
      } catch (e) {
        logger.error('Error generating certificate:', e);
      }
    }

    const detailedAnswers = formatDetailedQuizAnswers(resData, answersPayload, quizModal.questions);

    setQuizModal((prev) => ({
      ...prev,
      isSubmitting: false,
      completed: true,
      results: {
        score: scoreVal,
        totalQuestions: totalQs,
        percentage: scorePct,
        answers: detailedAnswers,
        isPassed: isPassedBool,
        resultStr: resData?.result_str || (isPassedBool ? 'Passed' : 'Failed'),
        status: resData?.status || (isPassedBool ? 'Passed' : 'Failed'),
        passingPercentage: passingPct,
        correctCount: resData?.correct_count ?? scoreVal,
        wrongCount: resData?.wrong_count ?? (totalQs - scoreVal),
        credentialId: generatedCredentialId,
        learnerName
      }
    }));
  }, [quizModal, authUser, video]);

  return {
    quizModal,
    setQuizModal,
    earnedCertificate,
    setEarnedCertificate,
    triggerQuizForChapter,
    handleSelectOption,
    handleTextAnswer,
    isCurrentQuestionAnswered,
    handleNextQuizQuestion,
    handleCloseQuizModal,
    handleRetakeQuiz,
    handleRetryQuiz,
    handleSubmitQuiz
  };
};

export default useVideoQuiz;
