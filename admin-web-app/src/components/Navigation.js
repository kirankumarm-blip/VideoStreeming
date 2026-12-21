import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROLES, normalizeRole } from '@xlurn/shared/roles';
import { api, getCurrentUser } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useThemeCustomizer } from '../context/ThemeCustomizerContext';
import { AppearancePopover } from './AppearanceCustomizer';
import PremiumSelect from './PremiumSelect';
import { getAssetUrl } from '../utils/assetUrl';
import { formatDate } from '../utils/dateFormatter';
import logoImg from '../assets/logo.png';

const extractNotificationList = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.notifications)) return data.notifications;
  if (Array.isArray(data.result)) return data.result;
  return Object.values(data).find((val) => Array.isArray(val)) || [];
};

const normalizeNotificationItem = (item, idx) => {
  const jsonObj = item?.json || item || {};
  const titleVal = item.title || jsonObj.title || item.heading || jsonObj.heading || '';
  const msgVal =
    item.message ||
    jsonObj.message ||
    item.msg ||
    jsonObj.msg ||
    item.notificationMessage ||
    jsonObj.notificationMessage ||
    item.notification_message ||
    jsonObj.notification_message ||
    '';
  const dateVal = item.date || jsonObj.date || item.created_at || jsonObj.created_at || '';
  const readVal = Boolean(item.read ?? jsonObj.read ?? false);

  return {
    id: String(item.id || jsonObj.id || item.pairedItem?.item || idx),
    title: titleVal,
    message: msgVal,
    date: dateVal,
    read: readVal
  };
};

const extractRecentlyViewedList = (response) => {
  if (Array.isArray(response)) return response;
  if (response?.data && Array.isArray(response.data)) return response.data;
  return [];
};

const getFilterLabel = (filter, t) => {
  if (filter === 'Last 7 days') return t('filter.7days', 'Last 7 days');
  if (filter === 'last 1 month') return t('filter.1month', 'Last 1 month');
  return t('filter.more1month', 'More than 1 month');
};

const getRoleDisplayLabel = (role, t) => {
  const canonical = normalizeRole(role);
  if (canonical === ROLES.SUPER_ADMIN) return t('admin.superTitle');
  if (canonical === ROLES.ADMIN) return t('admin.title');
  return t('nav.brand');
};

const Navigation = ({ toggleSidebar, theme, setTheme }) => {
  const { user: authUser, logout } = useAuth();
  const user = authUser || getCurrentUser();
  const navigate = useNavigate();
  const { language, setLanguage, t } = useLanguage();
  const [notifications, setNotifications] = useState([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [showRecentlyViewed, setShowRecentlyViewed] = useState(false);
  const [activeFilter, setActiveFilter] = useState('Last 7 days');
  const [loadingHistory, setLoadingHistory] = useState(false);
  
  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const recentlyViewedRef = useRef(null);
  const paletteBtnRef = useRef(null);
  const { isPopoverOpen, setIsPopoverOpen, settings, updateSetting } = useThemeCustomizer();

  const normalizedNavRole = user ? normalizeRole(user) : null;
  const isAdminUser = normalizedNavRole === ROLES.ADMIN || normalizedNavRole === ROLES.SUPER_ADMIN;

  const fetchNavDataRef = useRef({});
  const userRole = user?.role;
  const hasUser = Boolean(user);

  useEffect(() => {
    if (hasUser && !isAdminUser) {
      fetchNavDataRef.current.fetchNotifications?.();
      if (userRole === 'user') {
        fetchNavDataRef.current.fetchRecentlyViewedByFilter?.(activeFilter);
      }
    }
  }, [hasUser, isAdminUser, userRole, activeFilter]);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifDropdown(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfileDropdown(false);
      }
      if (recentlyViewedRef.current && !recentlyViewedRef.current.contains(e.target)) {
        setShowRecentlyViewed(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchNotifications = async () => {
    if (isAdminUser) return;
    try {
      const data = await api.notifications.list();
      const rawList = extractNotificationList(data);
      const normalized = rawList.map(normalizeNotificationItem).filter((n) => {
        if (!n) return false;
        const tStr = String(n.title || '').trim();
        const mStr = String(n.message || '').trim();
        return tStr.length > 0 || mStr.length > 0;
      });

      setNotifications(normalized);
    } catch (e) {
      console.error("Failed to load notifications", e);
      setNotifications([]);
    }
  };

  const fetchRecentlyViewedByFilter = async (filterValue) => {
    try {
      setLoadingHistory(true);
      const response = await api.dashboard.getUser('recently_palyed', { 
        filter: filterValue 
      });
      
      const list = extractRecentlyViewedList(response);
      
      const formatted = list.map((item, idx) => {
        const data = item?.json || item || {};
        return {
          id: data.id || item.id || idx,
          video: {
            id: data.video_id || data.id || idx,
            title: data.title || '',
            thumbnail: data.thumbnail || '',
          },
          completionPercentage: Number.parseFloat(data.completion_percentage || 0),
          watchDuration: data.watch_duration || '',
          watchStatus: data.watch_status || '',
          startedAt: data.started_at || ''
        };
      });
      
      setRecentlyViewed(formatted);
    } catch (e) {
      console.error("Failed to load recently viewed with filter", e);
    } finally {
      setLoadingHistory(false);
    }
  };
  fetchNavDataRef.current = { fetchNotifications, fetchRecentlyViewedByFilter };

  const handleNotificationClick = async (notif) => {
    if (notif && !notif.read && !notif.is_read) {
      try {
        if (notif.id || notif.notification_id) {
          await api.notifications.markAsRead(notif.id || notif.notification_id);
        }
        // Update local state
        setNotifications(prev => (Array.isArray(prev) ? prev.map(n => (n.id === notif.id ? { ...n, read: true } : n)) : []));
      } catch (e) {
        console.error(e);
      }
    }
    // Perform any navigation if required
    setShowNotifDropdown(false);
  };

  const handleLogout = async () => {
    setShowProfileDropdown(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const unreadCount = Array.isArray(notifications) ? notifications.filter(n => n && !n.read && !n.is_read).length : 0;

  if (!user) return null;

  return (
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
        {/* Burger menu for tablet/mobile */}
        <button 
          onClick={toggleSidebar} 
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-primary)',
            fontSize: '22px',
            cursor: 'pointer',
            display: 'none' // Controlled in CSS or dynamically based on resize, but hidden on desktop
          }}
          className="mobile-burger-btn"
        >
          ☰
        </button>
        <button
          type="button"
          aria-label="Go to dashboard"
          onClick={() => navigate('/')}
          style={{
            display: 'flex',
            alignItems: 'center',
            cursor: 'pointer',
            background: 'transparent',
            border: 'none',
            padding: 0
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

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>


        {/* Recently Viewed Dropdown */}
        {user.role === 'user' && (
          <div ref={recentlyViewedRef} style={{ position: 'relative' }} className="nav-recently-played">
            <button 
              onClick={() => {
                const newShow = !showRecentlyViewed;
                setShowRecentlyViewed(newShow);
                if (newShow) {
                  void fetchRecentlyViewedByFilter(activeFilter);
                }
              }}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent-primary)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
            >
              {t('user.recentlyPlayed')}
            </button>

            {showRecentlyViewed && (
              <div style={{
                position: 'absolute',
                top: '45px',
                right: 0,
                width: '320px',
                zIndex: 1000,
                padding: '12px'
              }} className="glass-card">
                <div style={{ fontWeight: 700, paddingBottom: '8px', borderBottom: '1px solid var(--border-color)', marginBottom: '8px', fontSize: '14px' }}>
                  {t('user.recentlyPlayed')}
                </div>
                
                {/* Filter Selector Row */}
                <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
                  {['Last 7 days', 'last 1 month', 'more than 1 month'].map(filter => (
                    <button
                      key={filter}
                      onClick={() => {
                        setActiveFilter(filter);
                        void fetchRecentlyViewedByFilter(filter);
                      }}
                      style={{
                        flex: 1,
                        fontSize: '10px',
                        padding: '4px 2px',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        border: '1px solid',
                        borderColor: activeFilter === filter ? 'var(--accent-primary)' : 'var(--border-color)',
                        background: activeFilter === filter ? 'var(--accent-primary)' : 'transparent',
                        color: activeFilter === filter ? '#ffffff' : 'var(--text-secondary)',
                        fontWeight: activeFilter === filter ? 600 : 400,
                        transition: 'all 0.2s',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {getFilterLabel(filter, t)}
                    </button>
                  ))}
                </div>

                {(() => {
                  if (loadingHistory) {
                    return (
                      <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '24px 0', textAlign: 'center' }}>
                        <div style={{ 
                          display: 'inline-block', 
                          width: '18px', 
                          height: '18px', 
                          border: '2px solid var(--accent-primary)', 
                          borderTopColor: 'transparent', 
                          borderRadius: '50%', 
                          animation: 'spin 0.8s linear infinite',
                          marginBottom: '6px'
                        }} />
                        <div>Loading...</div>
                      </div>
                    );
                  }
                  if (recentlyViewed.length === 0) {
                    return (
                      <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '12px 0', textAlign: 'center' }}>
                        {t('user.noVideosWatched')}
                      </div>
                    );
                  }
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '250px', overflowY: 'auto' }}>
                      {recentlyViewed.map((item) => {
                        const video = item.video;
                        if (!video) return null;
                        return (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => {
                              navigate(`/watch/${video.id}`);
                              setShowRecentlyViewed(false);
                            }}
                            style={{
                              width: '100%',
                              background: 'transparent',
                              border: 'none',
                              textAlign: 'left',
                              color: 'inherit',
                              display: 'flex',
                              gap: '10px',
                              cursor: 'pointer',
                              padding: '6px',
                              borderRadius: '6px',
                              transition: 'background 0.2s'
                            }}
                            className="recently-viewed-item"
                            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'}
                            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            <img 
                              src={getAssetUrl(video.thumbnail, 'https://placehold.co/180x101?text=No+Thumbnail')} 
                              alt={video.title} 
                              width={70}
                              height={40}
                              loading="lazy"
                              decoding="async"
                              style={{ width: '70px', height: '40px', objectFit: 'cover', borderRadius: '4px', aspectRatio: '16 / 9' }}
                            />
                            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, gap: '2px' }}>
                              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {video.title}
                              </div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                                <span style={{ 
                                  color: item.watchStatus === 'Completed' ? '#10b981' : 'var(--accent-primary)', 
                                  fontWeight: 600 
                                }}>
                                  {item.watchStatus || 'Watched'} ({item.completionPercentage}%)
                                </span>
                                {item.watchDuration && (
                                  <>
                                    <span>•</span>
                                    <span>{item.watchDuration}</span>
                                  </>
                                )}
                              </div>
                              {item.startedAt && (
                                <span style={{ display: 'block', fontSize: '10px', color: 'var(--text-secondary)', opacity: 0.8 }}>
                                  📅 {item.startedAt}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Language Switcher */}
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

        {/* Appearance Settings Popover */}
        <div style={{ position: 'relative' }} className="nav-appearance-wrapper">
          <button 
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

          {/* Appearance Dropdown Popover */}
          <AppearancePopover anchorRef={paletteBtnRef} />
        </div>

        {/* Quick Dark & Light Mode Switcher in Header */}
        <button 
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

        {/* Notifications (Users & Authors) */}
        {user && !isAdminUser && (
          <div ref={notifRef} style={{ position: 'relative' }} className="nav-notifications">
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => {
                const nextShow = !showNotifDropdown;
                setShowNotifDropdown(nextShow);
                void fetchNotifications();
              }}
              className="notification-bell"
              style={{ cursor: 'pointer', background: 'transparent', border: 'none', padding: 0 }}
            >
              <span style={{ fontSize: '20px' }}>🔔</span>
              {unreadCount > 0 && <span className="bell-badge">{unreadCount}</span>}
            </button>

            {showNotifDropdown && (
              <div className="notification-dropdown glass-card">
                <div style={{ fontWeight: 700, paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '8px' }}>
                  Notifications
                </div>
                {!Array.isArray(notifications) || notifications.length === 0 ? (
                  <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '16px 0', textAlign: 'center' }}>
                    No notifications yet
                  </div>
                ) : (
                  notifications.map((n, idx) => (
                    <button
                      type="button"
                      key={n?.id || n?.notification_id || idx}
                      onClick={() => { void handleNotificationClick(n); }}
                      className={`notification-item ${n?.read || n?.is_read ? '' : 'unread'}`}
                      style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', color: 'inherit' }}
                    >
                      <div className="notification-title">{n?.title || n?.heading || 'Notification'}</div>
                      <div className="notification-msg">{n?.message || n?.msg || n?.notificationMessage || n?.notification_message || ''}</div>
                      <div className="notification-date">{formatDate(n?.date || n?.created_at)}</div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* User Profile */}
        <div ref={profileRef} style={{ position: 'relative' }} className="nav-profile-avatar">
          <button
            type="button"
            aria-label="Open profile menu"
            onClick={() => setShowProfileDropdown(!showProfileDropdown)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              background: 'transparent',
              border: 'none',
              padding: 0,
              color: 'inherit'
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'var(--accent-secondary)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              overflow: 'hidden'
            }}>
              {user.avatar ? (
                <img 
                  src={getAssetUrl(user.avatar)} 
                  alt="Avatar" 
                  width={36} 
                  height={36} 
                  loading="lazy" 
                  decoding="async" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />
              ) : (
                (user.name || user.email || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <span style={{ fontSize: '14px', fontWeight: 600, display: 'none' }} className="desktop-username">
              {user.name || user.email}
            </span>
          </button>

          {showProfileDropdown && (
            <div style={{
              position: 'absolute',
              top: '50px',
              right: 0,
              width: '180px',
              zIndex: 1000,
              padding: '8px 0'
            }} className="glass-card">
              <div style={{ padding: '8px 16px', fontSize: '12px', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)', marginBottom: '8px' }}>
                {t('nav.role')}: {getRoleDisplayLabel(user.role, t)}
              </div>
              <button
                type="button"
                onClick={() => { navigate('/profile'); setShowProfileDropdown(false); }}
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', color: 'inherit', padding: '8px 16px', cursor: 'pointer', fontSize: '14px' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                {t('nav.profile')}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', padding: '8px 16px', cursor: 'pointer', fontSize: '14px', color: 'var(--accent-primary)', fontWeight: 600 }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                {t('nav.logout')}
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navigation;
