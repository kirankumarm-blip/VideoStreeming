import React from 'react';
import { getAssetUrl } from '../../utils/assetUrl';
import { formatDate } from '../../utils/dateFormatter';
import {
  formatRecentFilterLabel,
  formatVideoTime,
  resolveUserRoleLabel
} from './navigationHelpers';

const RECENT_FILTER_OPTIONS = ['Last 7 days', 'last 1 month', 'more than 1 month'];

export const RecentlyViewedDropdown = ({
  recentlyViewedRef,
  showRecentlyViewed,
  setShowRecentlyViewed,
  activeFilter,
  setActiveFilter,
  loadingHistory,
  recentlyViewed,
  fetchRecentlyViewedByFilter,
  setPreviewRecentVideo,
  t
}) => {
  const renderHistoryList = () => {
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
                setPreviewRecentVideo(item);
                setShowRecentlyViewed(false);
              }}
              style={{
                width: '100%',
                border: 'none',
                background: 'transparent',
                textAlign: 'left',
                font: 'inherit',
                display: 'flex',
                gap: '10px',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '6px',
                transition: 'background 0.2s'
              }}
              className="recently-viewed-item"
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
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
                  <div style={{ fontSize: '10px', color: 'var(--text-secondary)', opacity: 0.8 }}>
                    📅 {item.startedAt}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div ref={recentlyViewedRef} style={{ position: 'relative' }} className="nav-recently-played">
      <button
        type="button"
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
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent-primary)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; }}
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

          <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
            {RECENT_FILTER_OPTIONS.map((filter) => (
              <button
                type="button"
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
                {formatRecentFilterLabel(filter, t)}
              </button>
            ))}
          </div>

          {renderHistoryList()}
        </div>
      )}
    </div>
  );
};

const NotificationListItem = ({ n, handleNotificationClick }) => {
  const itemBg = n.read ? 'transparent' : 'rgba(124, 58, 237, 0.08)';
  const itemBorder = n.read ? 'none' : '3px solid #7c3aed';
  const msgText = typeof n.message === 'object' ? (n.message?.text || JSON.stringify(n.message)) : String(n.message || '');

  return (
    <button
      type="button"
      onClick={() => handleNotificationClick(n)}
      className={`notification-item ${n.read ? '' : 'unread'}`}
      style={{
        width: '100%',
        borderTop: 'none',
        borderRight: 'none',
        borderBottom: 'none',
        textAlign: 'left',
        font: 'inherit',
        padding: '12px 14px',
        borderRadius: '8px',
        marginBottom: '6px',
        backgroundColor: itemBg,
        borderLeft: itemBorder,
        cursor: 'pointer'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <span className="notification-title" style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>{n.title}</span>
        {!n.read && <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#7c3aed' }}></span>}
      </div>
      <div className="notification-msg" style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
        {msgText}
      </div>
      <div className="notification-date" style={{ fontSize: '11px', color: 'var(--text-tertiary, #a1a1aa)', marginTop: '4px' }}>
        {formatDate(n.date)}
      </div>
    </button>
  );
};

export const NotificationsMenu = ({
  notifRef,
  showNotifDropdown,
  setShowNotifDropdown,
  unreadCount,
  notifications,
  handleMarkAllRead,
  handleNotificationClick
}) => (
  <div ref={notifRef} style={{ position: 'relative' }} className="nav-notifications">
    <button
      type="button"
      aria-label="Notifications"
      onClick={() => setShowNotifDropdown(!showNotifDropdown)}
      className="notification-bell"
      style={{
        position: 'relative',
        cursor: 'pointer',
        padding: '6px',
        background: 'transparent',
        border: 'none'
      }}
    >
      <span style={{ fontSize: '20px' }}>🔔</span>
      {unreadCount > 0 && <span className="bell-badge">{unreadCount}</span>}
    </button>

    {showNotifDropdown && (
      <div className="notification-dropdown glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '8px' }}>
          <span style={{ fontWeight: 700, fontSize: '15px' }}>Notifications</span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              style={{ background: 'none', border: 'none', color: '#7c3aed', fontSize: '12px', cursor: 'pointer', fontWeight: 600 }}
            >
              Mark all as read
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '20px 0', textAlign: 'center' }}>
            No notifications yet
          </div>
        ) : (
          notifications.map((n) => (
            <NotificationListItem key={n.id} n={n} handleNotificationClick={handleNotificationClick} />
          ))
        )}
      </div>
    )}
  </div>
);

export const ProfileDropdownMenu = ({
  profileRef,
  user,
  showProfileDropdown,
  setShowProfileDropdown,
  navigate,
  handleLogout,
  t
}) => (
  <div ref={profileRef} style={{ position: 'relative' }} className="nav-profile-avatar">
    <button
      type="button"
      aria-label="User profile menu"
      onClick={() => setShowProfileDropdown(!showProfileDropdown)}
      style={{ background: 'none', border: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', color: 'inherit', font: 'inherit' }}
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
          {t('nav.role')}: {resolveUserRoleLabel(user.role, t)}
        </div>
        <button
          type="button"
          onClick={() => { navigate('/profile'); setShowProfileDropdown(false); }}
          style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left', padding: '8px 16px', cursor: 'pointer', fontSize: '14px', color: 'inherit', font: 'inherit' }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {t('nav.profile')}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left', padding: '8px 16px', cursor: 'pointer', fontSize: '14px', color: 'var(--accent-primary)', fontWeight: 600, font: 'inherit' }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {t('nav.logout')}
        </button>
      </div>
    )}
  </div>
);

export const RecentVideoPreviewModal = ({
  previewRecentVideo,
  setPreviewRecentVideo,
  previewVideoRef,
  previewCurrentTime,
  setPreviewCurrentTime,
  previewDuration,
  setPreviewDuration,
  handlePreviewSeek
}) => {
  if (!previewRecentVideo) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 3000,
        padding: '20px'
      }}
    >
      <button
        type="button"
        aria-label="Close video preview"
        onClick={() => setPreviewRecentVideo(null)}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          border: 'none',
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          cursor: 'default'
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: '560px',
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '20px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          animation: 'modalZoomIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          background: 'var(--bg-tertiary)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <span style={{ fontSize: '18px' }}>🎬</span>
            <h3 style={{
              margin: 0,
              fontSize: '15px',
              fontWeight: 700,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {previewRecentVideo.video?.title || 'Recently Played Video'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setPreviewRecentVideo(null)}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              transition: 'all 0.2s'
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ position: 'relative', width: '100%', backgroundColor: '#000' }}>
          <video
            ref={previewVideoRef}
            src={getAssetUrl(previewRecentVideo.video?.video_url || '')}
            poster={getAssetUrl(previewRecentVideo.video?.thumbnail || '')}
            controls
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
            autoPlay
            playsInline
            onTimeUpdate={() => {
              if (previewVideoRef.current) {
                setPreviewCurrentTime(previewVideoRef.current.currentTime);
              }
            }}
            onLoadedMetadata={() => {
              if (previewVideoRef.current) {
                setPreviewDuration(previewVideoRef.current.duration);
              }
            }}
            style={{
              width: '100%',
              maxHeight: '320px',
              display: 'block',
              outline: 'none'
            }}
          >
            <track kind="captions" label="Captions" />
          </video>
        </div>

        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '12px',
                backgroundColor: previewRecentVideo.watchStatus === 'Completed' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(139, 92, 246, 0.15)',
                color: previewRecentVideo.watchStatus === 'Completed' ? '#10b981' : '#8b5cf6'
              }}>
                {previewRecentVideo.watchStatus || 'Watched'} • {previewRecentVideo.completionPercentage || 0}%
              </span>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {formatVideoTime(previewCurrentTime)} / {formatVideoTime(previewDuration)}
              </span>
            </div>

            {previewRecentVideo.startedAt && (
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                📅 {previewRecentVideo.startedAt}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={() => {
                if (previewVideoRef.current) {
                  previewVideoRef.current.currentTime = Math.max(0, previewVideoRef.current.currentTime - 10);
                }
              }}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '8px',
                padding: '5px 9px',
                fontSize: '11px',
                cursor: 'pointer',
                fontWeight: 600,
                whiteSpace: 'nowrap'
              }}
              title="Rewind 10 seconds"
            >
              ⏪ 10s
            </button>

            <input
              type="range"
              min={0}
              max={previewDuration || 100}
              step={0.1}
              value={previewCurrentTime}
              onChange={handlePreviewSeek}
              style={{
                flex: 1,
                cursor: 'pointer',
                accentColor: '#8b5cf6',
                height: '6px'
              }}
            />

            <button
              type="button"
              onClick={() => {
                if (previewVideoRef.current) {
                  previewVideoRef.current.currentTime = Math.min(previewDuration || 1000, previewVideoRef.current.currentTime + 10);
                }
              }}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '8px',
                padding: '5px 9px',
                fontSize: '11px',
                cursor: 'pointer',
                fontWeight: 600,
                whiteSpace: 'nowrap'
              }}
              title="Forward 10 seconds"
            >
              10s ⏩
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
