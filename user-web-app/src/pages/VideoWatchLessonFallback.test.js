import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import VideoWatch from './VideoWatch';
import { api } from '../services/api';

jest.mock('react-router-dom', () => ({
  useParams: () => ({ id: '999' }),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ state: null }),
  useSearchParams: () => [new URLSearchParams()]
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', email: 'learner@example.com' },
    plan: '2'
  })
}));

jest.mock('../context/LanguageContext', () => ({
  useLanguage: () => ({
    t: (_key, fallback) => fallback || _key
  })
}));

jest.mock('../utils/offlineStorage', () => ({
  offlineStorage: {
    isVideoDownloaded: jest.fn().mockResolvedValue(false),
    getVideo: jest.fn().mockResolvedValue(null)
  }
}));

jest.mock('../hooks/useStudyRoom', () => ({
  useStudyRoom: () => ({
    activeStudyRoom: null,
    studyRoomMembers: [],
    studyRoomMessages: [],
    studyChatInput: '',
    setStudyChatInput: jest.fn(),
    showStudyRoomDrawer: false,
    setShowStudyRoomDrawer: jest.fn(),
    showCreateRoomModal: false,
    setShowCreateRoomModal: jest.fn(),
    joinRoomInput: '',
    setJoinRoomInput: jest.fn(),
    studySyncBanner: '',
    studyChatEndRef: { current: null },
    handleCreateStudyRoom: jest.fn(),
    handleJoinStudyRoom: jest.fn(),
    handleLeaveStudyRoom: jest.fn(),
    handleSendStudyMessage: jest.fn(),
    broadcastStudySync: jest.fn()
  })
}));

jest.mock('../services/api', () => ({
  api: {
    dashboard: {
      getUser: jest.fn().mockResolvedValue([])
    },
    videos: {
      get: jest.fn(),
      getHistory: jest.fn().mockResolvedValue([]),
      list: jest.fn().mockResolvedValue([])
    }
  },
  decryptUrl: jest.fn((v) => v),
  decryptIfNeeded: jest.fn((v) => v)
}));

describe('VideoWatch Lesson Error State & No Synthetic Fallback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.dashboard.getUser.mockResolvedValue([]);
    api.videos.getHistory.mockResolvedValue([]);
    api.videos.list.mockResolvedValue([]);
    global.fetch = jest.fn().mockResolvedValue({
      json: async () => ({ ip: '127.0.0.1' })
    });
    window.HTMLMediaElement.prototype.load = jest.fn();
    window.HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.pause = jest.fn();
  });

  test('renders error state with Retry and never renders synthetic lesson when API fails', async () => {
    api.videos.get.mockRejectedValueOnce(new Error('500 Internal Server Error'));

    render(<VideoWatch />);

    await waitFor(() => {
      expect(screen.getByTestId('video-error-state')).toBeInTheDocument();
    });

    expect(screen.getByText('Unable to Load Lesson')).toBeInTheDocument();
    expect(screen.getByText('Failed to load lesson details. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByText('Course Lesson 999')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lesson-video-player')).not.toBeInTheDocument();
  });

  test('renders error state with Retry when API returns null or empty object, and recovers on Retry', async () => {
    api.videos.get
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: '999',
        title: 'Kubernetes Architecture',
        video_url: 'https://cdn.example.com/k8s.mp4',
        description: 'Cluster control plane'
      });

    render(<VideoWatch />);

    await waitFor(() => {
      expect(screen.getByTestId('video-error-state')).toBeInTheDocument();
    });
    expect(screen.queryByText('Course Lesson 999')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lesson-video-player')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByText('Kubernetes Architecture')).toBeInTheDocument();
    });
    const videoEl = screen.getByTestId('lesson-video-player');
    expect(videoEl).toBeInTheDocument();
    expect(videoEl).toHaveAttribute('src', 'https://cdn.example.com/k8s.mp4');
  });

  test('renders MediaUnavailable instead of video player when lesson exists but has no video URL', async () => {
    api.videos.get.mockResolvedValueOnce({
      id: '999',
      title: 'Lesson Missing Stream',
      video_url: '',
      description: 'No video uploaded yet'
    });

    render(<VideoWatch />);

    await waitFor(() => {
      expect(screen.getByTestId('media-unavailable')).toBeInTheDocument();
    });
    expect(screen.getByText('Lesson Missing Stream')).toBeInTheDocument();
    expect(screen.queryByTestId('lesson-video-player')).not.toBeInTheDocument();
  });
});
