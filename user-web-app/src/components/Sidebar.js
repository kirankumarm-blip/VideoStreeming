import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import PremiumSelect from './PremiumSelect';

const PATH_TO_VIEW = {
  '/study-rooms': 'study_rooms',
  '/quizzes': 'quiz',
  '/certificates': 'certificates',
  '/plans': 'plans',
  '/faq': 'faq'
};

const resolveActiveSidebarView = (pathname, search) => {
  if (pathname === '/live-classes' || pathname.startsWith('/live/')) {
    return 'live_classes';
  }
  if (PATH_TO_VIEW[pathname]) {
    return PATH_TO_VIEW[pathname];
  }
  if (pathname === '/') {
    return new URLSearchParams(search).get('view') || 'home';
  }
  return '';
};

const HomeIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
    <polyline points="9 22 9 12 15 12 15 22"></polyline>
  </svg>
);

const ExploreIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
  </svg>
);

const CategoriesIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="8" rx="2"></rect>
    <rect x="2" y="14" width="20" height="8" rx="2"></rect>
    <line x1="6" y1="6" x2="6.01" y2="6"></line>
    <line x1="6" y1="18" x2="6.01" y2="18"></line>
  </svg>
);

const QuizIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
    <path d="M4 22h16"></path>
    <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-2.34"></path>
    <path d="M14 14.66V17c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-2.34"></path>
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2z"></path>
  </svg>
);

const CertificatesIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
  </svg>
);

const PlansIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path>
  </svg>
);

const StudyRoomsIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
    <circle cx="9" cy="7" r="4"></circle>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
  </svg>
);

const LiveClassesIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"></path>
    <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"></path>
    <circle cx="12" cy="12" r="2"></circle>
    <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"></path>
    <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"></path>
  </svg>
);

const CommunityIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
  </svg>
);

const WatchLaterIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
  </svg>
);

const PlaylistIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="8" y1="6" x2="21" y2="6"></line>
    <line x1="8" y1="12" x2="21" y2="12"></line>
    <line x1="8" y1="18" x2="21" y2="18"></line>
    <polygon points="3 6 3 18 6 12 3 6" fill="currentColor"></polygon>
  </svg>
);

const WatchHistoryIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <polyline points="12 6 12 12 16 14"></polyline>
  </svg>
);

const DownloadsIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
    <polyline points="7 10 12 15 17 10"></polyline>
    <line x1="12" y1="15" x2="12" y2="3"></line>
  </svg>
);

const SettingsIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"></circle>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
  </svg>
);

const FaqIcon = () => (
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
    <line x1="12" y1="17" x2="12.01" y2="17"></line>
  </svg>
);

const SIDEBAR_MENU_DEFS = [
  { id: 'home', labelKey: 'nav.home', defaultLabel: 'Home', subKey: 'sidebar.subHome', defaultSub: 'Discover stories', path: '/', Icon: HomeIcon },
  { id: 'explore', labelKey: 'sidebar.explore', defaultLabel: 'Explore', subKey: 'sidebar.subExplore', defaultSub: 'Find new content', path: '/?view=explore', Icon: ExploreIcon },
  { id: 'categories', labelKey: 'sidebar.categories', defaultLabel: 'Categories', subKey: 'sidebar.subCategories', defaultSub: 'Browse by genre', path: '/?view=categories', Icon: CategoriesIcon },
  { id: 'quiz', labelKey: 'sidebar.quiz', defaultLabel: 'Quiz', subKey: 'sidebar.subQuiz', defaultSub: 'Test your knowledge', path: '/quizzes', Icon: QuizIcon },
  { id: 'certificates', labelKey: 'sidebar.certificates', defaultLabel: 'Certificates', subKey: 'sidebar.subCertificates', defaultSub: 'Your achievements', path: '/certificates', Icon: CertificatesIcon },
  { id: 'plans', labelKey: 'sidebar.plans', defaultLabel: 'Subscription Plans', subKey: 'sidebar.subPlans', defaultSub: 'Upgrade to Premium', path: '/plans', badge: 'PRO', badgeColor: '#f59e0b', Icon: PlansIcon },
  { id: 'study_rooms', labelKey: 'sidebar.studyRooms', defaultLabel: 'Study Rooms', subKey: 'sidebar.subStudyRooms', defaultSub: 'Watch party & learn together', path: '/study-rooms', badge: 'LIVE', Icon: StudyRoomsIcon },
  { id: 'live_classes', labelKey: 'sidebar.liveClasses', defaultLabel: 'Virtual Classroom', subKey: 'sidebar.subLiveClasses', defaultSub: 'Live webcasts & interactive lectures', path: '/live-classes', badge: 'LIVE', badgeColor: '#ef4444', Icon: LiveClassesIcon },
  { id: 'community', labelKey: 'sidebar.community', defaultLabel: 'Community', subKey: 'sidebar.subCommunity', defaultSub: 'Discussion boards & forums', path: '/?view=community', Icon: CommunityIcon },
  { id: 'watch_later', labelKey: 'sidebar.watchLater', defaultLabel: 'Watch Later', subKey: 'sidebar.subWatchLater', defaultSub: 'Save to watch later', path: '/?view=watch_later', Icon: WatchLaterIcon },
  { id: 'playlist', labelKey: 'sidebar.playlist', defaultLabel: 'Playlist', subKey: 'sidebar.subPlaylist', defaultSub: 'Curated & custom playlists', path: '/?view=playlist', Icon: PlaylistIcon },
  { id: 'watch_history', labelKey: 'sidebar.watchHistory', defaultLabel: 'Watch History', subKey: 'sidebar.subWatchHistory', defaultSub: 'Videos you watched', path: '/?view=watch_history', Icon: WatchHistoryIcon },
  { id: 'downloads', labelKey: 'sidebar.downloads', defaultLabel: 'Downloads', subKey: 'sidebar.subDownloads', defaultSub: 'Offline viewing', path: '/?view=downloads', Icon: DownloadsIcon },
  { id: 'settings', labelKey: 'sidebar.settings', defaultLabel: 'Settings', subKey: 'sidebar.subSettings', defaultSub: 'App preferences', path: '/?view=settings', Icon: SettingsIcon },
  { id: 'faq', labelKey: 'sidebar.faq', defaultLabel: 'Help & FAQ', subKey: 'sidebar.subFaq', defaultSub: 'Guides & Answers', path: '/faq', Icon: FaqIcon }
];

const Sidebar = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language, setLanguage } = useLanguage();

  const activeView = resolveActiveSidebarView(location.pathname, location.search);

  const menuItems = SIDEBAR_MENU_DEFS.map((def) => ({
    ...def,
    label: t(def.labelKey, def.defaultLabel),
    subLabel: t(def.subKey, def.defaultSub)
  }));

  const handleItemClick = (item) => {
    navigate(item.path);
    if (onClose) onClose(); // Close mobile drawer on item click
  };

  return (
    <>
      {/* Mobile Drawer Backdrop Overlay */}
      {isOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={onClose} 
          style={{
            position: 'fixed',
            top: '56px',
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.45)',
            zIndex: 990,
            backdropFilter: 'blur(3px)',
            border: 'none',
            padding: 0
          }}
          className="mobile-sidebar-backdrop"
        />
      )}

      {/* Sidebar Navigation Drawer */}
      <div 
        className={`youtube-sidebar ${isOpen ? 'open' : ''} premium-sidebar-container`}
        style={{
          width: '265px',
          minWidth: '265px',
          background: 'var(--bg-secondary)',
          borderRight: '1px solid var(--border-color)',
          paddingLeft: '12px',
          paddingRight: '12px',
          paddingTop: '16px',
          paddingBottom: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          position: 'relative',
          height: '100%',
          maxHeight: '100%',
          overflowY: 'auto',
          scrollbarWidth: 'thin',
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          zIndex: 995,
          boxSizing: 'border-box'
        }}
      >
        {/* Menu Items List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {menuItems.map((item) => {
            const isSelected = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleItemClick(item)}
                className={`premium-sidebar-item ${isSelected ? 'active' : ''}`}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  width: '100%',
                  padding: '9px 10px',
                  background: isSelected 
                    ? 'var(--sidebar-active-bg, linear-gradient(90deg, rgba(236, 72, 153, 0.12) 0%, rgba(139, 92, 246, 0.16) 100%))' 
                    : 'transparent',
                  border: isSelected ? '1px solid var(--sidebar-active-border, rgba(139, 92, 246, 0.3))' : '1px solid transparent',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  outline: 'none',
                  boxShadow: isSelected ? '0 4px 14px rgba(139, 92, 246, 0.08)' : 'none'
                }}
              >
                {/* Left Neon Indicator Pill for Active Item */}
                {isSelected && (
                  <div style={{
                    position: 'absolute',
                    left: '-2px',
                    top: '12%',
                    height: '76%',
                    width: '3.5px',
                    borderRadius: '4px',
                    background: 'linear-gradient(180deg, #ec4899 0%, #8b5cf6 100%)',
                    boxShadow: '0 0 8px rgba(236, 72, 153, 0.8)'
                  }} />
                )}

                {/* Icon Container */}
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  background: isSelected 
                    ? 'rgba(234, 179, 8, 0.14)' 
                    : 'var(--bg-tertiary, rgba(255,255,255,0.04))',
                  border: isSelected 
                    ? '1.5px solid #eab308' 
                    : '1px solid var(--border-color)',
                  color: isSelected 
                    ? '#eab308' 
                    : 'var(--accent-secondary, #8b5cf6)',
                  transition: 'all 0.2s ease'
                }}>
                  {(() => {
                    const IconComp = item.Icon;
                    return <IconComp />;
                  })()}
                </div>

                {/* Text (Title + SubLabel) */}
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, gap: '2px' }}>
                  <span style={{ 
                    fontSize: '13px', 
                    fontWeight: isSelected ? 700 : 600, 
                    color: 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {item.label}
                  </span>
                  <span style={{ 
                    fontSize: '11px', 
                    color: isSelected ? 'var(--text-secondary)' : 'var(--text-tertiary, #94a3b8)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    fontWeight: 400
                  }}>
                    {item.subLabel}
                  </span>
                </div>

                {/* Right Arrow Chevron */}
                <svg 
                  aria-hidden="true"
                  width="14" 
                  height="14" 
                  viewBox="0 0 24 24" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth="2.5" 
                  strokeLinecap="round" 
                  strokeLinejoin="round"
                  style={{
                    color: isSelected ? '#a855f7' : 'var(--text-secondary)',
                    opacity: isSelected ? 1 : 0.4,
                    flexShrink: 0,
                    transition: 'transform 0.2s ease, color 0.2s ease'
                  }}
                >
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            );
          })}
        </div>

        {/* "Go Premium" Banner Card */}
        <button
          type="button"
          onClick={() => {
            navigate('/plans');
            if (onClose) onClose();
          }}
          style={{
            marginTop: '16px',
            marginBottom: '4px',
            padding: '16px 14px',
            borderRadius: '16px',
            background: 'var(--premium-card-bg, linear-gradient(135deg, rgba(30, 27, 75, 0.75) 0%, rgba(15, 23, 42, 0.9) 100%))',
            border: '1.5px solid var(--premium-card-border, rgba(234, 179, 8, 0.4))',
            boxShadow: '0 6px 20px rgba(234, 179, 8, 0.12)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0,
            cursor: 'pointer',
            textAlign: 'left',
            width: '100%',
            transition: 'all 0.2s ease'
          }}
          onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(234, 179, 8, 0.7)'}
          onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--premium-card-border, rgba(234, 179, 8, 0.4))'}
        >
          {/* Top Row: Crown + Text + Badge */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.25) 0%, rgba(217, 119, 6, 0.15) 100%)',
                border: '1.5px solid rgba(245, 158, 11, 0.5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                flexShrink: 0
              }}>
                👑
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.2px' }}>
                  Go Premium
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Unlock all features
                </span>
              </div>
            </div>
            <span style={{
              fontSize: '10px',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: '20px',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#000000',
              letterSpacing: '0.5px'
            }}>
              PRO
            </span>
          </div>

          <span
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#000000',
              fontSize: '13px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
              boxSizing: 'border-box',
              transition: 'all 0.15s ease'
            }}
          >
            <span>Upgrade to Premium</span>
            <span style={{ fontSize: '14px', fontWeight: 900 }}>➔</span>
          </span>
        </button>

        {/* Sidebar Footer Legal Links */}
        <div style={{
          marginTop: '12px',
          flexShrink: 0,
          padding: '12px 6px 0',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px 10px',
            fontSize: '11px',
            color: 'var(--text-secondary)'
          }}>
            <button
              type="button"
              onClick={() => handleItemClick({ path: '/faq' })}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', fontSize: '11px', fontWeight: 500 }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--accent-primary)'}
              onMouseLeave={e => e.currentTarget.style.color = 'inherit'}
            >
              FAQ
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => handleItemClick({ path: '/privacy' })}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', fontSize: '11px', fontWeight: 500 }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--accent-primary)'}
              onMouseLeave={e => e.currentTarget.style.color = 'inherit'}
            >
              Privacy
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => handleItemClick({ path: '/terms' })}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', fontSize: '11px', fontWeight: 500 }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--accent-primary)'}
              onMouseLeave={e => e.currentTarget.style.color = 'inherit'}
            >
              Terms
            </button>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--text-secondary)', opacity: 0.7 }}>
            © 2026 XLURN Stream & Learn
          </div>
        </div>

        {/* Bottom Language Selector Card (Mobile Only) */}
        <div className="sidebar-mobile-only-lang" style={{
          marginTop: 'auto',
          paddingTop: '14px'
        }}>
          <div style={{
            padding: '10px 12px',
            borderRadius: '14px',
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <div style={{ 
              fontSize: '11px', 
              fontWeight: 600, 
              color: 'var(--text-secondary)', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '6px' 
            }}>
              <span style={{ fontSize: '14px' }}>🌐</span> {t('nav.language', 'Language')}
            </div>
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
              style={{ width: '100%' }}
              buttonStyle={{
                height: '34px',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: 'var(--bg-secondary)'
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
