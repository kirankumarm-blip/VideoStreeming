import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Player from './Player';
import QuizPanel from './QuizPanel';
import CertificatePanel from './CertificatePanel';
import StudyRoomChat from './StudyRoomChat';
import { formatTime } from '../../hooks/useVideoPlayer';
import {
  findQuizForChapter,
  extractQuizFromResponse,
  useVideoQuiz,
  QUIZ_UNAVAILABLE_MESSAGE
} from '../../hooks/useVideoQuiz';
import { api } from '../../services/api';
import {
  extractVideoMultilingualData,
  resolveTranscriptCues,
  parseWebVTT
} from '../../utils/transcriptUtils';

// Mock LanguageContext
jest.mock('../../context/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key, fallback) => fallback || key,
    language: 'en'
  })
}));

describe('Video Components & Features Suite', () => {
  describe('formatTime helper', () => {
    test('formats seconds into MM:SS correctly', () => {
      expect(formatTime(0)).toBe('0:00');
      expect(formatTime(9)).toBe('0:09');
      expect(formatTime(65)).toBe('1:05');
      expect(formatTime(300)).toBe('5:00');
      expect(formatTime(3665)).toBe('61:05');
      expect(formatTime(-1)).toBe('0:00');
      expect(formatTime(NaN)).toBe('0:00');
    });
  });

  describe('findQuizForChapter helper', () => {
    test('finds quiz matching chapter_id in courseObj.quizzes', () => {
      const course = {
        id: 10,
        quizzes: [
          { id: 101, chapter_id: 1, title: 'Chapter 1 Quiz' },
          { id: 102, chapter_id: 2, title: 'Chapter 2 Quiz' }
        ]
      };
      const found = findQuizForChapter(2, course);
      expect(found.id).toBe(102);
      expect(found.title).toBe('Chapter 2 Quiz');
    });

    test('finds quiz inside courseObj.chapters', () => {
      const course = {
        id: 10,
        chapters: [
          { id: 1, title: 'Intro', quiz: { id: 201, title: 'Intro Quiz' } },
          { id: 2, title: 'Advanced', quiz: { id: 202, title: 'Advanced Quiz' } }
        ]
      };
      const found = findQuizForChapter(1, course);
      expect(found.id).toBe(201);
      expect(found.title).toBe('Intro Quiz');
    });

    test('returns null if no quiz matches or courseObj is missing', () => {
      expect(findQuizForChapter(99, null)).toBeNull();
      expect(findQuizForChapter(1, { id: 10, quizzes: [] })).toBeNull();
      expect(
        findQuizForChapter(1, {
          id: 10,
          chapters: [{ id: 1, title: 'Intro Without Quiz' }],
          quizzes: [{ id: 102, chapter_id: 2, title: 'Chapter 2 Quiz' }]
        })
      ).toBeNull();
    });
  });

  describe('Player Component', () => {
    const defaultProps = {
      srcUrl: 'https://example.com/test-video.mp4',
      isPlaying: false,
      currentTime: 15,
      duration: 120,
      volume: 0.8,
      isMuted: false,
      playbackSpeed: 1.0,
      quality: 'Auto',
      isQualitySwitching: false,
      savedPositionText: '',
      subtitlesEnabled: false,
      subtitleLang: 'en',
      showCcMenu: false,
      activeCue: null,
      handlePlayPause: jest.fn(),
      handleMuteToggle: jest.fn(),
      handleSeek: jest.fn(),
      handleFullscreen: jest.fn(),
      userEmail: 'student@example.com'
    };

    test('renders video element and watermark', () => {
      render(<Player {...defaultProps} />);
      const video = screen.getByTestId('lesson-video-player');
      expect(video).toBeInTheDocument();
      expect(video).toHaveAttribute('src', 'https://example.com/test-video.mp4');
      expect(screen.getByText('student@example.com')).toBeInTheDocument();
    });

    test('triggers handlePlayPause on play button click', () => {
      render(<Player {...defaultProps} isPlaying={false} />);
      const playBtn = screen.getByText('▶');
      fireEvent.click(playBtn);
      expect(defaultProps.handlePlayPause).toHaveBeenCalledTimes(1);
    });

    test('triggers handleSeek on 10s back and forward buttons', () => {
      render(<Player {...defaultProps} />);
      const backBtn = screen.getByText('⏪ 10s');
      fireEvent.click(backBtn);
      expect(defaultProps.handleSeek).toHaveBeenCalledWith(-10);

      const fwdBtn = screen.getByText('10s ⏩');
      fireEvent.click(fwdBtn);
      expect(defaultProps.handleSeek).toHaveBeenCalledWith(10);
    });

    test('renders active study room pill when activeStudyRoom is set', () => {
      render(<Player {...defaultProps} activeStudyRoom={{ roomId: 'ROOM-44' }} studyRoomMembers={['u1', 'u2']} />);
      expect(screen.getByText('ROOM-44')).toBeInTheDocument();
      expect(screen.getByText('(2 online)')).toBeInTheDocument();
    });

    test('shows "No subtitles available" in CC menu when server provides no caption tracks', () => {
      render(<Player {...defaultProps} showCcMenu={true} availableLanguages={[]} />);
      expect(screen.getByText('No subtitles available')).toBeInTheDocument();
    });

    test('renders caption overlay only when subtitlesEnabled and activeCue are present', () => {
      const cue = { id: 1, start: 0, end: 5, speaker: 'Instructor', text: 'Real server caption' };
      const { rerender } = render(<Player {...defaultProps} subtitlesEnabled={true} activeCue={cue} />);
      expect(screen.getByText('Real server caption')).toBeInTheDocument();

      rerender(<Player {...defaultProps} subtitlesEnabled={true} activeCue={null} />);
      expect(screen.queryByText('Real server caption')).not.toBeInTheDocument();
    });

    test('renders MediaUnavailable instead of video element when srcUrl is missing', () => {
      const onRetryMedia = jest.fn();
      render(
        <Player
          {...defaultProps}
          srcUrl=""
          video={{ id: 7, title: 'Docker Basics' }}
          onRetryMedia={onRetryMedia}
        />
      );
      expect(screen.queryByTestId('lesson-video-player')).not.toBeInTheDocument();
      expect(screen.getByTestId('media-unavailable')).toBeInTheDocument();
      expect(screen.getByText('Media Unavailable')).toBeInTheDocument();
      expect(screen.getByText(/Docker Basics/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(onRetryMedia).toHaveBeenCalledTimes(1);
    });

    test('renders MediaUnavailable when video playback fails with an error event', () => {
      const onRetryMedia = jest.fn();
      render(
        <Player
          {...defaultProps}
          video={{ id: 8, title: 'Broken Stream' }}
          onRetryMedia={onRetryMedia}
        />
      );
      const videoEl = screen.getByTestId('lesson-video-player');
      expect(videoEl).toBeInTheDocument();

      fireEvent.error(videoEl);

      expect(screen.queryByTestId('lesson-video-player')).not.toBeInTheDocument();
      expect(screen.getByTestId('media-unavailable')).toBeInTheDocument();
      expect(screen.getByText(/Broken Stream/)).toBeInTheDocument();
    });
  });

  describe('Server-Only Transcript & Subtitle Resolution (No Synthetic Fallback)', () => {
    test('returns empty cues and empty availableLanguages when video has no server transcript or subtitles', () => {
      const videoWithoutTranscript = {
        id: 42,
        title: 'Java Classes and Objects Demo',
        category: 'Java',
        description: 'OOP tutorial'
      };
      const multi = extractVideoMultilingualData(videoWithoutTranscript);
      expect(multi.availableLanguages).toEqual([]);
      expect(multi.transcripts).toEqual({});
      expect(resolveTranscriptCues(multi, {}, 'en')).toEqual([]);
      expect(resolveTranscriptCues(multi, {}, 'hi')).toEqual([]);
    });

    test('resolves cues exclusively from server transcript or parsed WebVTT tracks', () => {
      const videoWithServerTranscript = {
        id: 43,
        title: 'API Security',
        transcripts: {
          en: [{ id: 1, start: 0, end: 4, text: 'Welcome from server API.' }]
        },
        subtitles: {
          hi: 'https://cdn.example.com/subs/hi.vtt'
        }
      };

      const multi = extractVideoMultilingualData(videoWithServerTranscript);
      expect(multi.availableLanguages.map(l => l.code)).toEqual(['en', 'hi']);
      expect(resolveTranscriptCues(multi, {}, 'en')).toEqual([
        { id: 1, start: 0, end: 4, speaker: 'Instructor', text: 'Welcome from server API.' }
      ]);

      // Before WebVTT loads for Hindi, returns empty array (no generated filler text)
      expect(resolveTranscriptCues(multi, {}, 'hi')).toEqual([]);

      // After WebVTT loads, parses actual cues cleanly
      const parsedVtt = parseWebVTT('WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nServer VTT line\n');
      expect(resolveTranscriptCues(multi, { hi: parsedVtt }, 'hi')).toEqual([
        { id: 1, start: 1, end: 4, speaker: 'Instructor', text: 'Server VTT line' }
      ]);
    });
  });

  describe('QuizPanel Component & Server-Only Quiz Loading', () => {
    test('extractQuizFromResponse returns empty questions array when API returns empty or missing data (no TypeScript fallback)', () => {
      expect(extractQuizFromResponse([], { title: 'Chapter 1 Quiz' }, 1).questions).toEqual([]);
      expect(extractQuizFromResponse({}, { title: 'Data Types' }, 1).questions).toEqual([]);
      expect(extractQuizFromResponse([{ json: { quiz: { title: 'Empty', questions: [] } } }], null, 2).questions).toEqual([]);
    });

    test('renders nothing when quizModal.show is false', () => {
      const { container } = render(<QuizPanel quizModal={{ show: false }} />);
      expect(container).toBeEmptyDOMElement();
    });

    test('renders unavailable message with Retry and Close buttons when quiz fails or has no questions, and blocks Submit', () => {
      const handleRetryQuiz = jest.fn();
      const handleCloseQuizModal = jest.fn();
      const handleSubmitQuiz = jest.fn();

      render(
        <QuizPanel
          quizModal={{
            show: true,
            title: 'Java Basics Quiz',
            chapterId: 1,
            questions: [],
            currentIdx: 0,
            userAnswers: {},
            loading: false,
            error: QUIZ_UNAVAILABLE_MESSAGE,
            completed: false
          }}
          isCurrentQuestionAnswered={() => false}
          handleSelectOption={jest.fn()}
          handleTextAnswer={jest.fn()}
          handleNextQuizQuestion={jest.fn()}
          handleSubmitQuiz={handleSubmitQuiz}
          handleCloseQuizModal={handleCloseQuizModal}
          handleRetakeQuiz={jest.fn()}
          handleRetryQuiz={handleRetryQuiz}
        />
      );

      expect(screen.getByText('Quiz unavailable. Please try again.')).toBeInTheDocument();
      expect(screen.queryByText(/Submit Quiz/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Next/i)).not.toBeInTheDocument();

      const retryButtons = screen.getAllByRole('button', { name: /Retry/i });
      expect(retryButtons.length).toBeGreaterThan(0);
      fireEvent.click(retryButtons[0]);
      expect(handleRetryQuiz).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(handleCloseQuizModal).toHaveBeenCalledTimes(1);
    });

    test('useVideoQuiz sets unavailable error state on API failure, blocks submit, and recovers on retry', async () => {
      const getUserSpy = jest.spyOn(api.dashboard, 'getUser')
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          quiz: {
            id: 55,
            title: 'Server Networking Quiz',
            questions: [{ id: 10, question: 'What is TCP?', options: ['Protocol', 'Browser'] }]
          }
        });

      const HookHarness = () => {
        const hook = useVideoQuiz({
          authUser: { id: 'u1', name: 'Learner' },
          video: { id: 1, title: 'Networking Lesson' },
          activeCourse: {
            id: 10,
            chapters: [{ id: 1, title: 'Networking', quiz: { id: 55, title: 'Server Networking Quiz' } }]
          },
          loading: false
        });
        return (
          <div>
            <button onClick={() => hook.triggerQuizForChapter(1, 10, null, true)}>Open</button>
            <button onClick={() => hook.handleRetryQuiz()}>Retry</button>
            <button onClick={() => hook.handleSubmitQuiz()}>Submit</button>
            <span data-testid="error">{hook.quizModal.error || ''}</span>
            <span data-testid="count">{hook.quizModal.questions.length}</span>
            <span data-testid="first-q">{hook.quizModal.questions[0]?.question || ''}</span>
          </div>
        );
      };

      render(<HookHarness />);

      fireEvent.click(screen.getByText('Open'));
      await screen.findByText('Open');
      await new Promise(r => setTimeout(r, 0));

      expect(screen.getByTestId('error').textContent).toBe(QUIZ_UNAVAILABLE_MESSAGE);
      expect(screen.getByTestId('count').textContent).toBe('0');

      // Submitting while unavailable must be blocked
      fireEvent.click(screen.getByText('Submit'));
      expect(getUserSpy).toHaveBeenCalledTimes(1);

      // Retrying fetches real server quiz questions cleanly
      fireEvent.click(screen.getByText('Retry'));
      await new Promise(r => setTimeout(r, 0));

      expect(getUserSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('error').textContent).toBe('');
      expect(screen.getByTestId('count').textContent).toBe('1');
      expect(screen.getByTestId('first-q').textContent).toBe('What is TCP?');
    });

    test('skips quiz modal and advances directly when chapter has no configured quiz', async () => {
      const getUserSpy = jest.spyOn(api.dashboard, 'getUser');
      const onNavigateToNextLesson = jest.fn();

      const SkipHarness = () => {
        const hook = useVideoQuiz({
          authUser: { id: 'u1', name: 'Learner' },
          video: { id: 1, title: 'Intro Lesson' },
          activeCourse: {
            id: 10,
            chapters: [{ id: 1, title: 'Intro Without Quiz' }],
            quizzes: []
          },
          loading: false,
          onNavigateToNextLesson
        });
        return (
          <div>
            <button onClick={() => hook.triggerQuizForChapter(1, 10, null, false)}>Trigger</button>
            <span data-testid="modal-open">{String(hook.quizModal.show)}</span>
          </div>
        );
      };

      render(<SkipHarness />);
      fireEvent.click(screen.getByText('Trigger'));
      await new Promise(r => setTimeout(r, 0));

      expect(getUserSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId('modal-open').textContent).toBe('false');
      expect(onNavigateToNextLesson).toHaveBeenCalledWith(1);
    });

    test('renders questions and handles answer selection', () => {
      const handleSelectOption = jest.fn();
      const quizModal = {
        show: true,
        title: 'Web Fundamentals',
        chapterId: 1,
        questions: [
          {
            id: 1,
            question: 'What does HTTP stand for?',
            question_type: '1',
            options: ['HyperText Transfer Protocol', 'High Text Transport', 'Home Tool Protocol', 'None']
          }
        ],
        currentIdx: 0,
        userAnswers: {},
        completed: false
      };

      render(
        <QuizPanel
          quizModal={quizModal}
          isCurrentQuestionAnswered={() => false}
          handleSelectOption={handleSelectOption}
          handleTextAnswer={jest.fn()}
          handleNextQuizQuestion={jest.fn()}
          handleSubmitQuiz={jest.fn()}
          handleCloseQuizModal={jest.fn()}
          handleRetakeQuiz={jest.fn()}
        />
      );

      expect(screen.getByText('Web Fundamentals')).toBeInTheDocument();
      expect(screen.getByText('What does HTTP stand for?')).toBeInTheDocument();

      const option1 = screen.getByText(/HyperText Transfer Protocol/);
      fireEvent.click(option1);
      expect(handleSelectOption).toHaveBeenCalledWith(0);
    });

    test('renders completed results and provides view certificate button for passing score', () => {
      const onViewCert = jest.fn();
      const quizModal = {
        show: true,
        title: 'Typescript Fundamentals',
        chapterId: 1,
        questions: [{ id: 1, question: 'What is TS?' }],
        currentIdx: 0,
        userAnswers: { 1: 0 },
        completed: true,
        results: {
          score: 1,
          totalQuestions: 1,
          percentage: 100,
          isPassed: true,
          status: 'Passed',
          correctCount: 1,
          wrongCount: 0,
          answers: []
        }
      };

      render(
        <QuizPanel
          quizModal={quizModal}
          isCurrentQuestionAnswered={() => true}
          handleSelectOption={jest.fn()}
          handleTextAnswer={jest.fn()}
          handleNextQuizQuestion={jest.fn()}
          handleSubmitQuiz={jest.fn()}
          handleCloseQuizModal={jest.fn()}
          handleRetakeQuiz={jest.fn()}
          onViewCertificate={onViewCert}
        />
      );

      expect(screen.getByText(/You passed the chapter quiz/i)).toBeInTheDocument();
      expect(screen.getByText(/100%/)).toBeInTheDocument();
      const certBtn = screen.getByText(/View Certificate ➔/);
      expect(certBtn).toBeInTheDocument();
      fireEvent.click(certBtn);
      expect(onViewCert).toHaveBeenCalledTimes(1);
    });
  });

  describe('CertificatePanel Component', () => {
    const certificate = {
      id: 'cert_1',
      title: 'Full Stack Web Development',
      issuer: 'XLurn Learning Academy',
      issueDate: '24 Nov 2026',
      credentialId: 'CERT-FSW-2026-9876',
      score: '95%',
      badge: '🏆',
      learnerName: 'Alex Doe',
      verified: true
    };

    test('returns null when isOpen is false', () => {
      const { container } = render(
        <CertificatePanel certificate={certificate} isOpen={false} onClose={jest.fn()} />
      );
      expect(container).toBeEmptyDOMElement();
    });

    test('renders certificate details when isOpen is true', () => {
      const onClose = jest.fn();
      const onViewAll = jest.fn();

      render(
        <CertificatePanel
          certificate={certificate}
          isOpen={true}
          onClose={onClose}
          onViewAllCertificates={onViewAll}
        />
      );

      expect(screen.getByText('Official Course Certificate')).toBeInTheDocument();
      expect(screen.getByText('Alex Doe')).toBeInTheDocument();
      expect(screen.getByText('Full Stack Web Development')).toBeInTheDocument();
      expect(screen.getByText('CERT-FSW-2026-9876')).toBeInTheDocument();

      const closeBtn = screen.getByText('Close');
      fireEvent.click(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);

      const viewAllBtn = screen.getByText('Go to My Certificates ➔');
      fireEvent.click(viewAllBtn);
      expect(onViewAll).toHaveBeenCalledTimes(1);
    });
  });

  describe('StudyRoomChat Component', () => {
    test('renders drawer when showStudyRoomDrawer is true and room exists', () => {
      const activeStudyRoom = {
        roomId: 'SYNC-88',
        title: 'Math Study Group'
      };
      const messages = [
        { id: '1', sender: 'Alice', text: 'Hey everyone!', timestamp: '12:00 PM' }
      ];

      render(
        <StudyRoomChat
          activeStudyRoom={activeStudyRoom}
          showStudyRoomDrawer={true}
          setShowStudyRoomDrawer={jest.fn()}
          showStudyRoomModal={false}
          setShowStudyRoomModal={jest.fn()}
          studyRoomMessages={messages}
          studyRoomMembers={[{ id: '1', username: 'Alice' }]}
          studyInputMessage=""
          setStudyInputMessage={jest.fn()}
          studyJoinCodeInput=""
          setStudyJoinCodeInput={jest.fn()}
          studyCreatingRoom={false}
          studyInviteCopied={false}
          handleSendStudyMessage={jest.fn()}
          handleLeaveStudyRoom={jest.fn()}
          handleCreateWatchPartyNow={jest.fn()}
          handleJoinWatchPartyByCode={jest.fn()}
          handleCopyStudyInvite={jest.fn()}
        />
      );

      expect(screen.getByText('Math Study Group')).toBeInTheDocument();
      expect(screen.getByText('SYNC-88')).toBeInTheDocument();
      expect(screen.getByText('Hey everyone!')).toBeInTheDocument();
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });
  });
});
