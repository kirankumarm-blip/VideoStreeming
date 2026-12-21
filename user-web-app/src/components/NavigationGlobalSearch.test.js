import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Navigation from './Navigation';
import { api } from '../services/api';

jest.mock('./AppearanceCustomizer', () => ({
  AppearancePopover: () => null
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Learner One', email: 'learner@example.com' },
    logout: jest.fn()
  })
}));

jest.mock('../context/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en',
    setLanguage: jest.fn(),
    t: (_key, fallback) => fallback || ''
  })
}));

jest.mock('../context/ThemeCustomizerContext', () => ({
  useThemeCustomizer: () => ({
    isPopoverOpen: false,
    setIsPopoverOpen: jest.fn(),
    settings: { mode: 'dark' },
    updateSetting: jest.fn()
  })
}));

jest.mock('../services/api', () => ({
  api: {
    notifications: {
      list: jest.fn().mockResolvedValue([]),
      saveNotification: jest.fn().mockResolvedValue({})
    },
    videos: {
      list: jest.fn(),
      getAllCourses: jest.fn()
    },
    dashboard: {
      getUser: jest.fn()
    },
    search: {
      global: jest.fn()
    }
  }
}));

describe('Navigation Debounced Backend Global Search', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    localStorage.clear();
    api.notifications.list.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('does not download full catalogue on focus and debounces rapid typing before calling api.search.global', async () => {
    api.search.global.mockResolvedValueOnce({
      courses: [{ id: 'c1', title: 'React Fundamentals', instructor: 'Jane', category: 'Frontend' }],
      videos: [{ id: 'v1', title: 'React Hooks Deep Dive', category: 'Frontend', duration: '12:00' }],
      resources: [],
      categories: [{ id: 'cat1', name: 'React' }],
      total: 3,
      hasMore: false
    });

    render(
      <MemoryRouter>
        <Navigation toggleSidebar={jest.fn()} theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText('Search courses, lessons, documents...');

    // Focusing search must NOT load full courses/videos/categories lists
    fireEvent.focus(searchInput);
    expect(api.videos.list).not.toHaveBeenCalled();
    expect(api.videos.getAllCourses).not.toHaveBeenCalled();
    expect(api.dashboard.getUser).not.toHaveBeenCalled();
    expect(api.search.global).not.toHaveBeenCalled();

    // Rapid typing should debounce into one backend search call
    fireEvent.change(searchInput, { target: { value: 'r' } });
    act(() => {
      jest.advanceTimersByTime(100);
    });
    fireEvent.change(searchInput, { target: { value: 're' } });
    act(() => {
      jest.advanceTimersByTime(100);
    });
    fireEvent.change(searchInput, { target: { value: 'react' } });

    expect(api.search.global).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(api.search.global).toHaveBeenCalledTimes(1);
    });
    expect(api.search.global).toHaveBeenCalledWith(
      'react',
      expect.objectContaining({ limit: 5, page: 1 })
    );

    expect(await screen.findByText(/Fundamentals/i)).toBeInTheDocument();
    expect(screen.getByText(/Hooks Deep Dive/i)).toBeInTheDocument();
    expect(api.videos.list).not.toHaveBeenCalled();
    expect(api.dashboard.getUser).not.toHaveBeenCalled();
  });

  test('supports pagination (Load more) and refreshes results on catalog-updated event', async () => {
    api.search.global
      .mockResolvedValueOnce({
        courses: [{ id: 'c1', title: 'Docker Basics', category: 'DevOps' }],
        videos: [],
        resources: [],
        categories: [],
        total: 2,
        hasMore: true
      })
      .mockResolvedValueOnce({
        courses: [{ id: 'c2', title: 'Docker Compose Mastery', category: 'DevOps' }],
        videos: [],
        resources: [],
        categories: [],
        total: 2,
        hasMore: false
      })
      .mockResolvedValueOnce({
        courses: [{ id: 'c3', title: 'Docker Swarm Updated', category: 'DevOps' }],
        videos: [],
        resources: [],
        categories: [],
        total: 1,
        hasMore: false
      });

    render(
      <MemoryRouter>
        <Navigation toggleSidebar={jest.fn()} theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText('Search courses, lessons, documents...');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'docker' } });

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    expect(await screen.findByText(/Basics/i)).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole('button', { name: 'Load more' });
    fireEvent.click(loadMoreBtn);

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(api.search.global).toHaveBeenCalledWith(
        'docker',
        expect.objectContaining({ limit: 5, page: 2 })
      );
    });
    expect(await screen.findByText(/Compose Mastery/i)).toBeInTheDocument();

    // Catalogue update event refreshes search from page 1
    await act(async () => {
      window.dispatchEvent(new Event('catalog-updated'));
    });
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(api.search.global).toHaveBeenCalledTimes(3);
    });
    expect(await screen.findByText(/Swarm Updated/i)).toBeInTheDocument();
  });

  test('displays search error and allows retry when backend search fails', async () => {
    api.search.global
      .mockRejectedValueOnce(new Error('Search service unavailable'))
      .mockResolvedValueOnce({
        courses: [{ id: 'c9', title: 'Python Essentials', category: 'Programming' }],
        videos: [],
        resources: [],
        categories: [],
        total: 1,
        hasMore: false
      });

    render(
      <MemoryRouter>
        <Navigation toggleSidebar={jest.fn()} theme="dark" setTheme={jest.fn()} />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText('Search courses, lessons, documents...');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'python' } });

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    expect(await screen.findByTestId('search-error')).toBeInTheDocument();
    expect(screen.getByText('Search service unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    expect(await screen.findByText(/Essentials/i)).toBeInTheDocument();
  });
});
