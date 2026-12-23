import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useThemeCustomizer } from '../context/ThemeCustomizerContext';
import { AppearancePopover } from './AppearanceCustomizer';
import PremiumSelect from './PremiumSelect';
import logoImg from '../assets/logo.png';
import logger from '../utils/logger';
import NavigationSearchDropdown from './navigation/NavigationSearchDropdown';
import {
  NotificationsMenu,
  ProfileDropdownMenu,
  RecentlyViewedDropdown,
  RecentVideoPreviewModal
} from './navigation/NavigationMenus';
import {
  buildNormalizedNotifications,
  EMPTY_SEARCH_RESULTS,
  formatRecentlyViewedList,
  mergeSearchResultsPage,
  SEARCH_DEBOUNCE_MS,
  SEARCH_PAGE_LIMIT
} from './navigation/navigationHelpers';

const Navigation = ({ toggleSidebar }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { language, setLanguage, t } = useLanguage();
  const [searchParams] = useSearchParams();
  const headerSearch = searchParams.get('search') || '';
  const [notifications, setNotifications] = useState([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [showRecentlyViewed, setShowRecentlyViewed] = useState(false);
  const [activeFilter, setActiveFilter] = useState('Last 7 days');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [previewRecentVideo, setPreviewRecentVideo] = useState(null);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);

  const [searchQuery, setSearchQuery] = useState(headerSearch);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [searchResults, setSearchResults] = useState(EMPTY_SEARCH_RESULTS);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [searchRefreshNonce, setSearchRefreshNonce] = useState(0);
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('recentSearches') || '[]');
    } catch (e) {
      logger.warn('Failed to parse recentSearches from storage:', e);
      return [];
    }
  });

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const recentlyViewedRef = useRef(null);
  const previewVideoRef = useRef(null);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const paletteBtnRef = useRef(null);
  const activeSearchControllerRef = useRef(null);
  const { isPopoverOpen, setIsPopoverOpen, settings, updateSetting } = useThemeCustomizer();

  useEffect(() => {
    setSearchQuery(headerSearch);
    setSearchPage(1);
  }, [headerSearch]);

  const refreshSearch = useCallback(() => {
    setSearchPage(1);
    setSearchRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const handleCatalogUpdated = () => {
      refreshSearch();
    };
    window.addEventListener('catalog-updated', handleCatalogUpdated);
    return () => window.removeEventListener('catalog-updated', handleCatalogUpdated);
  }, [refreshSearch]);

  const runGlobalSearchRequest = useCallback(async (trimmed, pageNum, isActiveCheck) => {
    if (activeSearchControllerRef.current) {
      activeSearchControllerRef.current.abort();
    }
    const controller = new AbortController();
    activeSearchControllerRef.current = controller;

    try {
      const res = await api.search.global(trimmed, {
        limit: SEARCH_PAGE_LIMIT,
        page: pageNum,
        signal: controller.signal
      });
      if (!isActiveCheck() || controller.signal.aborted) return;

      const payload = res?.data && !Array.isArray(res.data) ? res.data : (res || {});
      setSearchResults((prev) => mergeSearchResultsPage(prev, payload, pageNum));
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || !isActiveCheck()) {
        return;
      }
      logger.warn('Failed to execute global search:', err);
      setSearchError(err?.message || 'Unable to load search results. Please try again.');
    } finally {
      if (isActiveCheck() && !controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      if (activeSearchControllerRef.current) {
        activeSearchControllerRef.current.abort();
      }
      setSearchResults(EMPTY_SEARCH_RESULTS);
      setSearchError('');
      setIsSearching(false);
      return;
    }

    let isActive = true;
    setIsSearching(true);
    setSearchError('');

    const timerId = setTimeout(() => {
      void runGlobalSearchRequest(trimmed, searchPage, () => isActive);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      isActive = false;
      clearTimeout(timerId);
      if (activeSearchControllerRef.current) {
        activeSearchControllerRef.current.abort();
      }
    };
  }, [searchQuery, searchPage, searchRefreshNonce, runGlobalSearchRequest]);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await api.notifications.list();
      setNotifications(buildNormalizedNotifications(data));
    } catch (e) {
      logger.error('Failed to load notifications', e);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if ((e.key === '/' && !isTyping) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchDropdownOpen(true);
      }
      if (e.key === 'Escape' && isSearchDropdownOpen) {
        setIsSearchDropdownOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchDropdownOpen]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifDropdown(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setShowProfileDropdown(false);
      if (recentlyViewedRef.current && !recentlyViewedRef.current.contains(e.target)) setShowRecentlyViewed(false);
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) setIsSearchDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchRecentlyViewedByFilter = async (filterValue) => {
    try {
      setLoadingHistory(true);
      const response = await api.dashboard.getUser('recently_palyed', { filter: filterValue });
      setRecentlyViewed(formatRecentlyViewedList(response));
    } catch (e) {
      logger.error('Failed to load recently viewed with filter', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handlePreviewSeek = (e) => {
    const time = Number.parseFloat(e.target.value);
    setPreviewCurrentTime(time);
    if (previewVideoRef.current) {
      previewVideoRef.current.currentTime = time;
    }
  };

  const saveRecentSearch = (term) => {
    if (!term?.trim()) return;
    const cleanTerm = term.trim();
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== cleanTerm.toLowerCase());
      const updated = [cleanTerm, ...filtered].slice(0, 6);
      try {
        localStorage.setItem('recentSearches', JSON.stringify(updated));
      } catch (error) {
        logger.warn('Failed to save recent searches to storage:', error);
      }
      return updated;
    });
  };

  const removeRecentSearch = (e, termToRemove) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((item) => item !== termToRemove);
      try {
        localStorage.setItem('recentSearches', JSON.stringify(updated));
      } catch (error) {
        logger.warn('Failed to update recent searches in storage:', error);
      }
      return updated;
    });
  };

  const clearAllRecentSearches = (e) => {
    e.stopPropagation();
    setRecentSearches([]);
    try {
      localStorage.removeItem('recentSearches');
    } catch (error) {
      logger.warn('Failed to clear recent searches from storage:', error);
    }
  };

  const handleExecuteSearch = (term) => {
    const finalTerm = term !== undefined ? term : searchQuery;
    if (finalTerm) saveRecentSearch(finalTerm);
    setIsSearchDropdownOpen(false);
    navigate(`/?search=${encodeURIComponent(finalTerm || '')}`);
  };

  const handleSelectVideo = (video) => {
    saveRecentSearch(video.title || video.video_title || 'Video');
    setIsSearchDropdownOpen(false);
    navigate(`/watch/${video.id || video.video_id}`, { state: { video } });
  };

  const handleSelectCourse = (course) => {
    saveRecentSearch(course.title || course.name || 'Course');
    setIsSearchDropdownOpen(false);
    const firstLesson = course.chapters?.[0]?.lessons?.[0] || course.videos?.[0] || null;
    const firstVid = firstLesson?.id || course.first_video_id || course.id;
    navigate(`/watch/${firstVid}`, { state: { video: firstLesson, course } });
  };

  const handleSelectResource = (res) => {
    saveRecentSearch(res.fileName);
    setIsSearchDropdownOpen(false);
    if (res.videoId) navigate(`/watch/${res.videoId}`);
  };

  const handleSelectCategory = (cat) => {
    const catName = typeof cat === 'object' ? (cat.name || cat.title || cat.category_name) : cat;
    saveRecentSearch(catName);
    setIsSearchDropdownOpen(false);
    navigate(`/?category=${encodeURIComponent(catName)}`);
  };

  const handleNotificationClick = async (notif) => {
    setNotifications((prev) => prev.map((n) => (String(n.id) === String(notif.id) ? { ...n, read: true } : n)));
    setShowNotifDropdown(false);
    try {
      await api.notifications.saveNotification(notif.id, 'read');
    } catch (e) {
      logger.error('Failed to save notification read status', e);
    }
  };

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (unreadIds.length > 0) {
      try {
        await api.notifications.saveAllNotifications(unreadIds, 'read');
      } catch (e) {
        logger.error('Failed to save all notifications read status', e);
      }
    }
  };

  const handleLogout = async () => {
    await logout(1);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!user) return null;

  return (
    <>
      <nav className="global-navbar" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: '60px',
        padding: '0 24px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky',
        top: 0,
        zIndex: 90
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={toggleSidebar}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-primary)',
              fontSize: '22px',
              cursor: 'pointer',
              display: 'none'
            }}
            className="mobile-burger-btn"
          >
            ☰
          </button>
          <button
            type="button"
            aria-label="Go to home"
            onClick={() => navigate('/')}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
          >
            <img
              src={logoImg}
              alt="XLurn"
              width={140}
              height={42}
              decoding="async"
              className="nav-brand-logo"
              style={{
                height: '42px',
                width: 'auto',
                maxWidth: '140px',
                objectFit: 'contain',
                objectPosition: 'left',
                margin: '0',
                zIndex: 110,
                position: 'relative',
                imageRendering: '-webkit-optimize-contrast'
              }}
            />
          </button>
        </div>

        {/* Global Responsive Search Bar */}
        <div
          ref={searchContainerRef}
          className="nav-global-search"
          style={{
            flex: '1',
            maxWidth: '560px',
            margin: '0 20px',
            position: 'relative'
          }}
        >
          <div className="header-search-box">
            <svg aria-hidden="true" className="header-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              className="header-search-input"
              placeholder={t('nav.searchPlaceholder') || 'Search courses, lessons, documents...'}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchPage(1);
                setIsSearchDropdownOpen(true);
              }}
              onFocus={() => setIsSearchDropdownOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleExecuteSearch();
                }
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="header-search-clear"
                onClick={() => {
                  setSearchQuery('');
                  setSearchPage(1);
                  setSearchResults(EMPTY_SEARCH_RESULTS);
                  setSearchError('');
                  searchInputRef.current?.focus();
                }}
                title={t('nav.clearSearch') || 'Clear search'}
              >
                ✕
              </button>
            )}
            <span className="header-search-kbd">/</span>
          </div>

          {isSearchDropdownOpen && (
            <NavigationSearchDropdown
              searchQuery={searchQuery}
              isSearching={isSearching}
              searchError={searchError}
              searchResults={searchResults}
              recentSearches={recentSearches}
              refreshSearch={refreshSearch}
              setSearchPage={setSearchPage}
              setSearchQuery={setSearchQuery}
              clearAllRecentSearches={clearAllRecentSearches}
              removeRecentSearch={removeRecentSearch}
              handleExecuteSearch={handleExecuteSearch}
              handleSelectCourse={handleSelectCourse}
              handleSelectVideo={handleSelectVideo}
              handleSelectResource={handleSelectResource}
              handleSelectCategory={handleSelectCategory}
              t={t}
            />
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
          {user.role === 'user' && (
            <RecentlyViewedDropdown
              recentlyViewedRef={recentlyViewedRef}
              showRecentlyViewed={showRecentlyViewed}
              setShowRecentlyViewed={setShowRecentlyViewed}
              activeFilter={activeFilter}
              setActiveFilter={setActiveFilter}
              loadingHistory={loadingHistory}
              recentlyViewed={recentlyViewed}
              fetchRecentlyViewedByFilter={fetchRecentlyViewedByFilter}
              setPreviewRecentVideo={setPreviewRecentVideo}
              t={t}
            />
          )}

          <div style={{ display: 'flex', alignItems: 'center', width: '135px', minWidth: '135px' }} className="nav-lang-switcher">
            <PremiumSelect
              options={[
                { id: 'en', name: 'English' },
                { id: 'hi', name: 'हिंदी' },
                { id: 'kn', name: 'ಕನ್ನಡ' }
              ]}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              searchable={false}
              size="small"
              icon="fa-solid fa-globe"
              style={{ width: '135px', minWidth: '135px' }}
              buttonStyle={{
                height: '34px',
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '12.5px',
                fontWeight: 600
              }}
            />
          </div>

          <div style={{ position: 'relative' }} className="nav-appearance-wrapper">
            <button
              type="button"
              ref={paletteBtnRef}
              className="nav-palette-btn"
              onClick={() => setIsPopoverOpen(!isPopoverOpen)}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: isPopoverOpen ? 'var(--bg-secondary)' : 'var(--bg-tertiary)',
                border: isPopoverOpen ? '2px solid var(--accent-primary, #2563eb)' : '1px solid var(--border-color)',
                cursor: 'pointer',
                color: 'var(--text-primary)',
                fontSize: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                boxShadow: isPopoverOpen ? '0 0 12px rgba(37, 99, 235, 0.25)' : 'none',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
              title={t('nav.theme', 'Appearance Settings')}
              aria-label="Appearance Settings"
            >
              🎨
            </button>
            <AppearancePopover anchorRef={paletteBtnRef} />
          </div>

          <button
            type="button"
            className="nav-theme-switcher"
            onClick={() => {
              const nextMode = settings?.mode === 'dark' ? 'light' : 'dark';
              updateSetting('mode', nextMode);
            }}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
              color: 'var(--text-primary)',
              fontSize: '17px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            title={settings?.mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Dark and Light Mode"
          >
            {settings?.mode === 'dark' ? '☀️' : '🌙'}
          </button>

          <NotificationsMenu
            notifRef={notifRef}
            showNotifDropdown={showNotifDropdown}
            setShowNotifDropdown={setShowNotifDropdown}
            unreadCount={unreadCount}
            notifications={notifications}
            handleMarkAllRead={handleMarkAllRead}
            handleNotificationClick={handleNotificationClick}
          />

          <ProfileDropdownMenu
            profileRef={profileRef}
            user={user}
            showProfileDropdown={showProfileDropdown}
            setShowProfileDropdown={setShowProfileDropdown}
            navigate={navigate}
            handleLogout={handleLogout}
            t={t}
          />
        </div>
      </nav>

      <RecentVideoPreviewModal
        previewRecentVideo={previewRecentVideo}
        setPreviewRecentVideo={setPreviewRecentVideo}
        previewVideoRef={previewVideoRef}
        previewCurrentTime={previewCurrentTime}
        setPreviewCurrentTime={setPreviewCurrentTime}
        previewDuration={previewDuration}
        setPreviewDuration={setPreviewDuration}
        handlePreviewSeek={handlePreviewSeek}
      />
    </>
  );
};

export default Navigation;
