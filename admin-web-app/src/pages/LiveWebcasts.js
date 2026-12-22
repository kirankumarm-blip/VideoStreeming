import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { getCurrentUser } from '../services/api';
import { FALLBACK_LIVE_CLASSES } from '../services/liveClassMock';
import { getAssetUrl, getAssetBaseUrl } from '../utils/assetUrl';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

let pollOptSeq = 0;
const createPollOptionItem = (text = '') => {
  pollOptSeq += 1;
  return { id: `poll-opt-${pollOptSeq}`, text };
};
const createInitialPollOptions = () => [createPollOptionItem(), createPollOptionItem()];

const sanitizeChatSender = (rawM) => {
  if (typeof rawM.sender === 'string') return rawM.sender;
  return rawM.user?.name || rawM.sender?.name || 'User';
};

const sanitizeChatText = (rawM) => {
  if (typeof rawM.text === 'string') return rawM.text;
  if (rawM.text?.text) return rawM.text.text;
  return typeof rawM.message === 'string' ? rawM.message : '';
};

const normalizeIncomingChatMsg = (rawM) => ({
  ...rawM,
  id: rawM.id || Date.now(),
  sender: sanitizeChatSender(rawM),
  text: sanitizeChatText(rawM),
  timeStr: typeof rawM.timeStr === 'string' ? rawM.timeStr : ''
});

const getChatBubbleColors = (role) => {
  if (role === 'instructor') {
    return { background: 'rgba(99, 102, 241, 0.12)', borderLeft: '3px solid #6366f1' };
  }
  if (role === 'system') {
    return { background: 'rgba(245, 158, 11, 0.12)', borderLeft: '3px solid #f59e0b' };
  }
  return { background: 'var(--bg-primary)', borderLeft: 'none' };
};

const formatChatSenderName = (msg) => {
  if (typeof msg.sender === 'object') {
    return msg.sender?.name || 'User';
  }
  return String(msg.sender || msg.user?.name || 'User');
};

const formatChatBodyText = (msg) => {
  if (typeof msg.text === 'object') {
    return msg.text?.text || msg.text?.message || JSON.stringify(msg.text);
  }
  return String(msg.text || '');
};

const getSessionStatusBadgeColor = (status) => {
  if (status === 'live') return '#ef4444';
  if (status === 'upcoming') return '#3b82f6';
  return '#64748b';
};

const WebcastTopHeader = ({ selectedClass, copySuccess, onOpenSchedule, onCopyStudentLink, t }) => (
  <div className="webcast-header">
    <div>
      <div className="flex-align-center" style={{ gap: '10px' }}>
        <span style={{ fontSize: '26px' }}>📡</span>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
          {t('liveClass.adminTitle', 'Live Webcast Studio & Virtual Classroom')}
        </h1>
        {selectedClass?.status === 'live' && (
          <span style={{
            background: '#ef4444',
            color: '#fff',
            padding: '4px 10px',
            borderRadius: '12px',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.8px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#fff', animation: 'pulse 1.5s infinite' }} />
            <span>ON AIR</span>
          </span>
        )}
      </div>
      <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '14px' }}>
        {t('liveClass.adminSubtitle', 'Broadcast high-definition interactive lectures, moderate student hand-raise doubts, and launch real-time polls.')}
      </p>
    </div>

    <div className="flex-align-center gap-md">
      <button
        type="button"
        onClick={onOpenSchedule}
        className="btn btn-secondary flex-align-center gap-sm"
      >
        <span>📅</span>
        {t('liveClass.scheduleNew', 'Schedule Webcast')}
      </button>

      <button
        type="button"
        onClick={onCopyStudentLink}
        style={{
          padding: '10px 18px',
          borderRadius: '8px',
          background: copySuccess ? '#10b981' : '#6366f1',
          color: '#fff',
          border: 'none',
          fontWeight: 600,
          fontSize: '14px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          transition: 'all 0.2s'
        }}
      >
        <span>🔗</span>
        {copySuccess || t('liveClass.shareStudentLink', 'Copy Student Join Link')}
      </button>
    </div>
  </div>
);

const BroadcastVideoStage = ({
  videoPreviewRef,
  isCameraOn,
  isScreenSharing,
  isAudioActive,
  isBroadcasting,
  attendeesCount,
  attendeesLoading,
  attendeesUnavailable,
  handRaisesCount,
  onSelectHandsTab,
  t
}) => (
  <div style={{
    position: 'relative',
    background: '#0a0a0a',
    width: '100%',
    aspectRatio: '16 / 9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  }}>
    <video
      ref={videoPreviewRef}
      autoPlay
      playsInline
      muted={isCameraOn || isScreenSharing ? true : !isAudioActive}
      controls={!isCameraOn && !isScreenSharing}
      loop={!isCameraOn && !isScreenSharing}
      style={{
        width: '100%',
        height: '100%',
        objectFit: (isCameraOn || isScreenSharing) ? 'cover' : 'contain',
        transform: isCameraOn ? 'scaleX(-1)' : 'none'
      }}
    >
      <track kind="captions" label="Live captions" />
    </video>

    <div style={{
      position: 'absolute',
      top: '16px',
      left: '16px',
      display: 'flex',
      gap: '10px',
      alignItems: 'center',
      zIndex: 10
    }}>
      <span style={{
        background: isBroadcasting ? 'rgba(239, 68, 68, 0.9)' : 'rgba(100, 116, 139, 0.8)',
        color: '#fff',
        padding: '6px 14px',
        borderRadius: '8px',
        fontSize: '12px',
        fontWeight: 700,
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        gap: '6px'
      }}>
        <span style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: '#fff',
          animation: isBroadcasting ? 'pulse 1.2s infinite' : 'none'
        }} />
        {isBroadcasting ? t('liveClass.liveBadge', 'LIVE BROADCAST') : t('liveClass.readyBadge', 'STUDIO PREVIEW')}
      </span>

      <span
        data-testid="live-mic-badge"
        style={{
          background: isAudioActive ? 'rgba(16, 185, 129, 0.85)' : 'rgba(239, 68, 68, 0.85)',
          color: '#fff',
          padding: '6px 12px',
          borderRadius: '8px',
          fontSize: '12px',
          fontWeight: 600,
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>{isAudioActive ? '🎙️' : '🔇'}</span>
        {isAudioActive ? t('liveClass.micLive', 'Mic Live') : t('liveClass.micMuted', 'Mic Muted')}
      </span>

      <span style={{
        background: 'rgba(0, 0, 0, 0.7)',
        color: '#fff',
        padding: '6px 12px',
        borderRadius: '8px',
        fontSize: '12px',
        fontWeight: 600,
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        gap: '6px'
      }}>
        <span>👥</span>
        {formatAttendeeDisplay(attendeesCount, attendeesLoading, attendeesUnavailable)} {t('liveClass.viewers', 'Learners')}
      </span>
    </div>

    {handRaisesCount > 0 && (
      <button
        type="button"
        onClick={onSelectHandsTab}
        style={{
          position: 'absolute',
          top: '16px',
          right: '16px',
          background: 'rgba(245, 158, 11, 0.95)',
          color: '#000',
          border: 'none',
          padding: '8px 14px',
          borderRadius: '10px',
          fontSize: '13px',
          fontWeight: 700,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          animation: 'bounce 2s infinite',
          cursor: 'pointer'
        }}
      >
        <span>✋</span>
        <span>{handRaisesCount} {t('liveClass.handsRaisedNotice', 'Doubt Hand Raised')}</span>
      </button>
    )}
  </div>
);

const BroadcastControlsToolbar = ({
  isCameraOn,
  isAudioActive,
  isScreenSharing,
  isBroadcasting,
  toggleCamera,
  toggleMic,
  toggleScreenShare,
  onOpenPollModal,
  toggleBroadcast,
  t
}) => (
  <div style={{
    padding: '16px 20px',
    background: 'var(--bg-secondary)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    borderBottom: '1px solid var(--border-color)'
  }}>
    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
      <button
        type="button"
        onClick={toggleCamera}
        style={{
          padding: '10px 16px',
          borderRadius: '8px',
          background: isCameraOn ? '#10b981' : 'var(--bg-primary)',
          color: isCameraOn ? '#fff' : 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          fontWeight: 600,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>{isCameraOn ? '📹' : '📷'}</span>
        {isCameraOn ? t('liveClass.camOn', 'Camera ON') : t('liveClass.camOff', 'Webcam Off')}
      </button>

      <button
        type="button"
        data-testid="mic-toggle-btn"
        onClick={toggleMic}
        style={{
          padding: '10px 16px',
          borderRadius: '8px',
          background: isAudioActive ? 'var(--bg-primary)' : '#ef4444',
          color: isAudioActive ? 'var(--text-primary)' : '#fff',
          border: '1px solid var(--border-color)',
          fontWeight: 600,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>{isAudioActive ? '🎙️' : '🔇'}</span>
        {isAudioActive ? t('liveClass.micLive', 'Mic Live') : t('liveClass.micMuted', 'Mic Muted')}
      </button>

      <button
        type="button"
        onClick={toggleScreenShare}
        style={{
          padding: '10px 16px',
          borderRadius: '8px',
          background: isScreenSharing ? '#6366f1' : 'var(--bg-primary)',
          color: isScreenSharing ? '#fff' : 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          fontWeight: 600,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>🖥️</span>
        {isScreenSharing ? t('liveClass.stopSharing', 'Stop Screen') : t('liveClass.shareScreen', 'Share Screen')}
      </button>
    </div>

    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
      <button
        type="button"
        onClick={onOpenPollModal}
        style={{
          padding: '10px 16px',
          borderRadius: '8px',
          background: 'var(--bg-primary)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          fontWeight: 600,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>📊</span>
        {t('liveClass.createPoll', 'Launch Poll')}
      </button>

      <button
        type="button"
        onClick={toggleBroadcast}
        style={{
          padding: '10px 22px',
          borderRadius: '8px',
          background: isBroadcasting ? '#ef4444' : '#10b981',
          color: '#fff',
          border: 'none',
          fontWeight: 700,
          fontSize: '14px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: isBroadcasting ? '0 4px 14px rgba(239, 68, 68, 0.4)' : '0 4px 14px rgba(16, 185, 129, 0.4)'
        }}
      >
        <span>{isBroadcasting ? '⏹️' : '🔴'}</span>
        {isBroadcasting ? t('liveClass.stopBroadcast', 'End Broadcast') : t('liveClass.startBroadcast', 'Go Live Now')}
      </button>
    </div>
  </div>
);

const LiveChatMessageBubble = ({ msg }) => {
  const { background, borderLeft } = getChatBubbleColors(msg.role);
  const senderLabel = formatChatSenderName(msg);
  const isHost = msg.role === 'instructor' || msg.user?.role === 'instructor';
  const timeLabel = typeof msg.timeStr === 'string' ? msg.timeStr : '';
  const bodyLabel = formatChatBodyText(msg);

  return (
    <div style={{ padding: '10px 14px', borderRadius: '10px', background, borderLeft }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
            {senderLabel}
          </span>
          {isHost && (
            <span style={{ background: '#6366f1', color: '#fff', fontSize: '10px', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              HOST
            </span>
          )}
        </div>
        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{timeLabel}</span>
      </div>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
        {bodyLabel}
      </p>
    </div>
  );
};

const LiveChatTabPanel = ({ chatMessages, chatInput, setChatInput, sendChatMessage, chatEndRef, t }) => (
  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
    <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {chatMessages.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)', marginTop: '40px', fontSize: '13px' }}>
          {t('liveClass.emptyChat', 'Chat messages from students will appear here in real time.')}
        </div>
      ) : (
        chatMessages.map((msg) => {
          const stableKey = msg.id || msg.timestamp || `${formatChatSenderName(msg)}-${formatChatBodyText(msg)}`;
          return <LiveChatMessageBubble key={stableKey} msg={msg} />;
        })
      )}
      <div ref={chatEndRef} />
    </div>

    <form
      onSubmit={sendChatMessage}
      style={{
        padding: '12px',
        borderTop: '1px solid var(--border-color)',
        background: 'var(--bg-primary)',
        display: 'flex',
        gap: '8px'
      }}
    >
      <input
        type="text"
        value={chatInput}
        onChange={(e) => setChatInput(e.target.value)}
        placeholder={t('liveClass.chatInputPlaceholder', 'Send broadcast announcement or reply...')}
        style={{
          flex: 1,
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          color: 'var(--text-primary)',
          fontSize: '13px',
          outline: 'none'
        }}
      />
      <button
        type="submit"
        style={{
          padding: '10px 18px',
          borderRadius: '8px',
          background: '#6366f1',
          color: '#fff',
          border: 'none',
          fontWeight: 600,
          cursor: 'pointer',
          fontSize: '13px'
        }}
      >
        Send
      </button>
    </form>
  </div>
);

const HandRaisesTabPanel = ({ handRaises, allowStudentToSpeak, lowerHand, t }) => (
  <div style={{ flex: 1, padding: '16px', overflowY: 'auto' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
        ✋ {t('liveClass.handRaiseQueue', 'Student Doubt Queue')}
      </h3>
      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
        {handRaises.length} {t('liveClass.waiting', 'waiting')}
      </span>
    </div>

    {handRaises.length === 0 ? (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
        <div style={{ fontSize: '32px', marginBottom: '8px' }}>✋</div>
        <p style={{ margin: 0 }}>{t('liveClass.noHands', 'No raised hands at the moment.')}</p>
        <p style={{ margin: '6px 0 0', fontSize: '12px' }}>
          {t('liveClass.noHandsSub', 'When students click "Raise Hand" to ask a question, they will appear here.')}
        </p>
      </div>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {handRaises.map((student) => (
          <div
            key={student.id || student.studentId}
            style={{
              padding: '12px 14px',
              background: 'var(--bg-primary)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '20px' }}>{student.avatar || '🧑‍🎓'}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                  {student.studentName}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  Raised at {student.time}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => allowStudentToSpeak(student)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: '#10b981',
                  color: '#fff',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                🎤 {t('liveClass.allowSpeak', 'Invite')}
              </button>

              <button
                type="button"
                onClick={() => lowerHand(student.studentId)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {t('liveClass.dismiss', 'Dismiss')}
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

const ActivePollCard = ({ activePoll, closeActivePoll, t }) => {
  const isPollActive = activePoll.status === 'active';
  const statusBg = isPollActive ? '#10b981' : '#64748b';
  const statusText = isPollActive ? 'LIVE POLL' : 'CLOSED';

  return (
    <div style={{
      padding: '16px',
      background: 'var(--bg-primary)',
      borderRadius: '12px',
      border: '1px solid var(--border-color)'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
        <span style={{
          background: statusBg,
          color: '#fff',
          fontSize: '11px',
          padding: '2px 8px',
          borderRadius: '6px',
          fontWeight: 700
        }}>
          {statusText}
        </span>

        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          {activePoll.totalVotes || 0} {t('liveClass.votesCast', 'votes')}
        </span>
      </div>

      <h4 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
        {activePoll.question}
      </h4>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {activePoll.options?.map((opt) => {
          const total = activePoll.totalVotes || 1;
          const pct = Math.round(((opt.votes || 0) / total) * 100);
          return (
            <div key={opt.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{opt.text}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{opt.votes || 0} ({pct}%)</span>
              </div>
              <div style={{ height: '8px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${pct}%`,
                  background: '#6366f1',
                  borderRadius: '4px',
                  transition: 'width 0.4s ease'
                }} />
              </div>
            </div>
          );
        })}
      </div>

      {isPollActive && (
        <button
          type="button"
          onClick={closeActivePoll}
          style={{
            marginTop: '16px',
            width: '100%',
            padding: '8px',
            borderRadius: '6px',
            background: 'none',
            border: '1px solid var(--border-color)',
            color: 'var(--text-secondary)',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          {t('liveClass.closePoll', 'End Poll & Show Final Result')}
        </button>
      )}
    </div>
  );
};

const LivePollsTabPanel = ({ activePoll, onOpenPollModal, closeActivePoll, t }) => (
  <div style={{ flex: 1, padding: '16px', overflowY: 'auto' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
        📊 {t('liveClass.pollsHeading', 'Interactive Live Polls')}
      </h3>
      <button
        type="button"
        onClick={onOpenPollModal}
        style={{
          padding: '6px 12px',
          borderRadius: '6px',
          background: '#6366f1',
          color: '#fff',
          border: 'none',
          fontSize: '12px',
          fontWeight: 600,
          cursor: 'pointer'
        }}
      >
        + {t('liveClass.newPoll', 'New Poll')}
      </button>
    </div>

    {!activePoll ? (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
        <div style={{ fontSize: '32px', marginBottom: '8px' }}>📊</div>
        <p style={{ margin: 0 }}>{t('liveClass.noActivePoll', 'No active poll right now.')}</p>
        <p style={{ margin: '6px 0 0', fontSize: '12px' }}>
          {t('liveClass.launchToEngage', 'Launch a quick multi-choice question to assess learner comprehension.')}
        </p>
      </div>
    ) : (
      <ActivePollCard activePoll={activePoll} closeActivePoll={closeActivePoll} t={t} />
    )}
  </div>
);

const WebcastSessionCard = ({ cls, isCurrent, onSelect, t }) => {
  const statusBadgeBg = getSessionStatusBadgeColor(cls.status);
  const attendeesText = isValidAttendeeCount(cls.attendeesCount) ? cls.attendeesCount : '—';

  return (
    <button
      type="button"
      onClick={() => onSelect(cls.id)}
      style={{
        background: isCurrent ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-primary)',
        borderRadius: '12px',
        border: isCurrent ? '2px solid #6366f1' : '1px solid var(--border-color)',
        padding: '16px',
        cursor: 'pointer',
        transition: 'transform 0.15s, border-color 0.15s',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        textAlign: 'left',
        width: '100%'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
        <span style={{
          background: statusBadgeBg,
          color: '#fff',
          padding: '2px 8px',
          borderRadius: '6px',
          fontSize: '11px',
          fontWeight: 700,
          textTransform: 'uppercase'
        }}>
          {cls.status}
        </span>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          👥 {attendeesText}
        </span>
      </div>

      <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
        {cls.title}
      </h4>

      <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
        {cls.instructor} • {cls.category}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px', width: '100%' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          ⏱️ {cls.durationMinutes || 60} min
        </span>
        <span style={{
          padding: '6px 12px',
          borderRadius: '6px',
          background: isCurrent ? '#6366f1' : 'var(--bg-secondary)',
          color: isCurrent ? '#fff' : 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          fontSize: '12px',
          fontWeight: 600
        }}>
          {isCurrent ? t('liveClass.activeInStudio', 'Active In Studio') : t('liveClass.openStudio', 'Open Studio')}
        </span>
      </div>
    </button>
  );
};

const WebcastMetadataBanner = ({ selectedClass }) => (
  <div style={{ padding: '20px' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
      <div>
        <span style={{
          background: 'rgba(99, 102, 241, 0.15)',
          color: '#6366f1',
          padding: '3px 10px',
          borderRadius: '6px',
          fontSize: '12px',
          fontWeight: 700
        }}>
          {selectedClass?.category || 'Technology'}
        </span>
        <h2 style={{ margin: '8px 0 4px', fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>
          {selectedClass?.title || 'Masterclass Webcast'}
        </h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
          Instructor: <strong>{selectedClass?.instructor || 'Instructor'}</strong> ({selectedClass?.instructorRole || 'Lead'})
        </p>
      </div>

      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Duration: <strong>{selectedClass?.durationMinutes || 60} mins</strong>
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
          Session ID: <code style={{ background: 'var(--bg-primary)', padding: '2px 6px', borderRadius: '4px' }}>{selectedClass?.id}</code>
        </div>
      </div>
    </div>

    <p style={{ margin: '14px 0 0', color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.6 }}>
      {selectedClass?.description || 'Deep dive into collaborative state and live interactive lecture streams.'}
    </p>
  </div>
);

const SidebarTabsHeader = ({ activeTab, setActiveTab, handRaisesCount, hasActivePoll, t }) => {
  const tabs = [
    { id: 'chat', icon: '💬', label: t('liveClass.tabChat', 'Live Chat'), accent: '#6366f1' },
    { id: 'hands', icon: '✋', label: t('liveClass.tabHands', 'Raised Hands'), accent: '#f59e0b', count: handRaisesCount },
    { id: 'polls', icon: '📊', label: t('liveClass.tabPolls', 'Live Polls'), accent: '#10b981', dot: hasActivePoll }
  ];

  return (
    <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-primary)' }}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1,
              padding: '14px 8px',
              background: isActive ? 'var(--bg-secondary)' : 'none',
              border: 'none',
              borderBottom: isActive ? `2px solid ${tab.accent}` : 'none',
              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span>{tab.icon}</span>
            {tab.label}
            {tab.count > 0 && (
              <span style={{
                background: '#f59e0b',
                color: '#000',
                borderRadius: '10px',
                padding: '2px 6px',
                fontSize: '11px',
                fontWeight: 800
              }}>
                {tab.count}
              </span>
            )}
            {tab.dot && (
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
            )}
          </button>
        );
      })}
    </div>
  );
};

const LaunchPollModal = ({
  show,
  pollQuestion,
  setPollQuestion,
  pollOptions,
  setPollOptions,
  onSubmit,
  onClose,
  t
}) => {
  if (!show) return null;
  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in">
        <h3 className="admin-modal-title">
          📊 {t('liveClass.createPollTitle', 'Launch Live Poll to Learners')}
        </h3>

        <form onSubmit={onSubmit}>
          <div style={{ marginBottom: '14px' }}>
            <label htmlFor="live-poll-question" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              {t('liveClass.pollQuestionLabel', 'Poll Question')}
            </label>
            <input
              id="live-poll-question"
              type="text"
              required
              placeholder={t('liveClass.pollQuestionPlaceholder', 'e.g. Which architectural pattern do you prefer?')}
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <span style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              {t('liveClass.pollOptionsLabel', 'Options')}
            </span>
            {pollOptions.map((optItem, optIdx) => (
              <div key={optItem.id} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                <input
                  type="text"
                  required
                  aria-label={`Option ${optIdx + 1}`}
                  placeholder={`Option ${optIdx + 1}`}
                  value={optItem.text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPollOptions((prev) => prev.map((item) => (item.id === optItem.id ? { ...item, text: val } : item)));
                  }}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '6px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)'
                  }}
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove option ${optIdx + 1}`}
                    onClick={() => setPollOptions((prev) => prev.filter((item) => item.id !== optItem.id))}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#ef4444',
                      cursor: 'pointer',
                      fontSize: '16px'
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}

            {pollOptions.length < 4 && (
              <button
                type="button"
                onClick={() => setPollOptions((prev) => [...prev, createPollOptionItem()])}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#6366f1',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                + {t('liveClass.addOption', 'Add another option')}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                background: '#6366f1',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {t('liveClass.broadcastPollBtn', 'Broadcast to Classroom')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ScheduleWebcastModal = ({ show, scheduleForm, setScheduleForm, onSubmit, onClose, t }) => {
  if (!show) return null;
  const fieldStyle = {
    width: '100%',
    padding: '8px 12px',
    borderRadius: '6px',
    background: 'var(--bg-primary)',
    border: '1px solid var(--border-color)',
    color: 'var(--text-primary)',
    boxSizing: 'border-box'
  };

  return (
    <div className="admin-modal-overlay">
      <div className="admin-modal-card animate-fade-in" style={{ maxWidth: '520px' }}>
        <h3 className="admin-modal-title">
          📅 {t('liveClass.scheduleWebcastTitle', 'Schedule New Virtual Webcast')}
        </h3>

        <form onSubmit={onSubmit}>
          <div style={{ marginBottom: '12px' }}>
            <label htmlFor="schedule-webcast-title" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              {t('liveClass.webcastTitleLabel', 'Webcast Title')}
            </label>
            <input
              id="schedule-webcast-title"
              type="text"
              required
              placeholder="e.g. Next.js 14 Server Actions & Real-Time Sync"
              value={scheduleForm.title}
              onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
              style={fieldStyle}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label htmlFor="schedule-webcast-instructor" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                {t('liveClass.instructorLabel', 'Instructor')}
              </label>
              <input
                id="schedule-webcast-instructor"
                type="text"
                required
                value={scheduleForm.instructor}
                onChange={(e) => setScheduleForm({ ...scheduleForm, instructor: e.target.value })}
                style={fieldStyle}
              />
            </div>

            <div>
              <label htmlFor="schedule-webcast-category" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                {t('liveClass.categoryLabel', 'Category')}
              </label>
              <select
                id="schedule-webcast-category"
                value={scheduleForm.category}
                onChange={(e) => setScheduleForm({ ...scheduleForm, category: e.target.value })}
                style={fieldStyle}
              >
                <option value="Technology">Technology</option>
                <option value="Science">Science</option>
                <option value="Design">Design</option>
                <option value="Business">Business</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label htmlFor="schedule-webcast-datetime" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                {t('liveClass.dateTimeLabel', 'Date & Time')}
              </label>
              <input
                id="schedule-webcast-datetime"
                type="datetime-local"
                value={scheduleForm.scheduledAt}
                onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledAt: e.target.value })}
                style={fieldStyle}
              />
            </div>

            <div>
              <label htmlFor="schedule-webcast-duration" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                {t('liveClass.durationLabel', 'Duration (mins)')}
              </label>
              <input
                id="schedule-webcast-duration"
                type="number"
                min="15"
                max="180"
                value={scheduleForm.durationMinutes}
                onChange={(e) => setScheduleForm({ ...scheduleForm, durationMinutes: e.target.value })}
                style={fieldStyle}
              />
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label htmlFor="schedule-webcast-description" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              {t('liveClass.descriptionLabel', 'Description')}
            </label>
            <textarea
              id="schedule-webcast-description"
              rows="3"
              placeholder="Outline topics covered, prerequisites, and learning objectives..."
              value={scheduleForm.description}
              onChange={(e) => setScheduleForm({ ...scheduleForm, description: e.target.value })}
              style={fieldStyle}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                background: '#6366f1',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {t('liveClass.saveScheduleBtn', 'Save & Publish Webcast')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const isValidAttendeeCount = (val) => {
  return typeof val === 'number' && !Number.isNaN(val) && Number.isFinite(val) && val >= 0;
};

export const formatAttendeeDisplay = (count, isLoading, isUnavailable) => {
  if (isLoading) return '—';
  if (isUnavailable || !isValidAttendeeCount(count)) return '—';
  return String(count);
};

export const toggleStreamAudioTracks = (stream, nextEnabledState) => {
  if (!stream || typeof stream.getAudioTracks !== 'function') {
    return nextEnabledState;
  }
  const audioTracks = stream.getAudioTracks();
  audioTracks.forEach(t => {
    t.enabled = Boolean(nextEnabledState);
  });
  return audioTracks.length > 0 ? audioTracks.some(t => t.enabled) : Boolean(nextEnabledState);
};

export const getAudioTrackActiveState = (stream, fallbackState = true) => {
  if (!stream || typeof stream.getAudioTracks !== 'function') {
    return Boolean(fallbackState);
  }
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    return Boolean(fallbackState);
  }
  return audioTracks.some(t => t.enabled);
};

const LiveWebcasts = ({ theme }) => {
  const { t } = useLanguage();
  const currentUser = getCurrentUser() || {};

  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [loading, setLoading] = useState(true);

  // Studio controls
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeTab, setActiveTab] = useState('chat'); // 'chat', 'hands', 'polls'
  const [copySuccess, setCopySuccess] = useState('');

  // Live state
  const [attendeesCount, setAttendeesCount] = useState(0);
  const [attendeesLoading, setAttendeesLoading] = useState(true);
  const [attendeesUnavailable, setAttendeesUnavailable] = useState(false);
  const [handRaises, setHandRaises] = useState([]);
  const [activePoll, setActivePoll] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Create Poll Modal
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(createInitialPollOptions);

  // Schedule Class Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    instructor: currentUser.name || 'Admin Instructor',
    instructorRole: 'Lead Instructor',
    category: 'Technology',
    scheduledAt: '',
    durationMinutes: 60,
    description: '',
    streamUrl: '/uploads/video-1783335443739-730573726.mp4'
  });

  const videoPreviewRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const peerConnectionsRef = useRef(new Map());
  const wsRef = useRef(null);
  const chatEndRef = useRef(null);
  const broadcastChannelRef = useRef(null);

  // Derive mic active state directly from active MediaStream audio tracks, fallback to isMicOn state
  const isAudioActive = getAudioTrackActiveState(mediaStreamRef.current, isMicOn);

  // Synchronize mic state from the physical audio tracks
  const syncMicTrackState = (stream) => {
    const s = stream || mediaStreamRef.current;
    if (s && typeof s.getAudioTracks === 'function') {
      const tracks = s.getAudioTracks();
      if (tracks.length > 0) {
        const anyActive = tracks.some(t => t.enabled);
        setIsMicOn(anyActive);
        return anyActive;
      }
    }
    return isMicOn;
  };

  // Listen to track state changes (hardware mute, browser mute, end)
  const attachAudioTrackListeners = (stream) => {
    if (!stream || typeof stream.getAudioTracks !== 'function') return;
    stream.getAudioTracks().forEach(track => {
      track.onmute = () => syncMicTrackState(stream);
      track.onunmute = () => syncMicTrackState(stream);
      track.onended = () => syncMicTrackState(stream);
    });
  };

  // Toggle microphone muting on MediaStream audio tracks directly
  const toggleMic = () => {
    const nextMicState = !isMicOn;
    if (mediaStreamRef.current) {
      // Mute or unmute outgoing audio tracks so learners do not hear instructor when muted
      mediaStreamRef.current.getAudioTracks().forEach(t => {
        t.enabled = nextMicState;
      });
      syncMicTrackState();
    } else {
      setIsMicOn(nextMicState);
    }
  };

  // Broadcast to WebSocket and cross-tab BroadcastChannel
  const sendSocketMessage = (payload) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(payload));
      } catch (e) {
        logger.warn('WS send failed:', e);
      }
    }
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage(payload);
      } catch (e) {
        logger.warn('BroadcastChannel postMessage failed:', e);
      }
    }
  };

  const applyAttendeeMetric = (rawCount) => {
    if (isValidAttendeeCount(rawCount)) {
      setAttendeesCount(rawCount);
      setAttendeesUnavailable(false);
    } else if (rawCount === null || rawCount === undefined) {
      setAttendeesUnavailable(true);
    }
    setAttendeesLoading(false);
  };

  const appendIncomingChatMessage = (rawM) => {
    if (!rawM) return;
    const safeM = normalizeIncomingChatMsg(rawM);
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === safeM.id || (m.timestamp && m.timestamp === safeM.timestamp))) return prev;
      return [...prev, safeM];
    });
  };

  const handleIncomingWebRtcMessage = (msg) => {
    if (msg.type === 'REQUEST_STREAM') {
      const studentId = msg.studentId || msg.from;
      if (studentId && mediaStreamRef.current) {
        void handleStudentStreamRequest(studentId);
      }
      return true;
    }
    const pc = peerConnectionsRef.current.get(msg.from);
    if (msg.type === 'WEBRTC_ANSWER' && pc && msg.answer) {
      pc.setRemoteDescription(new RTCSessionDescription(msg.answer)).catch((err) => {
        logger.warn('Set remote description error:', err);
      });
      return true;
    }
    if (msg.type === 'WEBRTC_ICE_CANDIDATE' && pc && msg.candidate) {
      pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch((err) => {
        logger.warn('Add ice candidate error:', err);
      });
      return true;
    }
    return false;
  };

  const dispatchStateMessage = (msg) => {
    if (msg.type === 'LIVE_CLASS_STATE') {
      applyAttendeeMetric(msg.liveClass?.attendeesCount);
      setHandRaises(msg.liveClass?.handRaises || []);
      setActivePoll(msg.liveClass?.activePoll || null);
      setChatMessages(msg.liveClass?.chatMessages || []);
      return true;
    }
    if (msg.type === 'ATTENDEE_UPDATE') {
      applyAttendeeMetric(msg.attendeesCount);
      return true;
    }
    if (msg.type === 'LIVE_CHAT_MESSAGE') {
      appendIncomingChatMessage(msg.message || msg);
      return true;
    }
    if (msg.type === 'CLASS_STATUS_CHANGED') {
      setSelectedClass((prev) => (prev ? { ...prev, status: msg.status } : prev));
      setIsBroadcasting(msg.status === 'live');
      return true;
    }
    return false;
  };

  const dispatchInteractionMessage = (msg) => {
    if (msg.type === 'RAISE_HAND') {
      setHandRaises((prev) => (prev.some((h) => h.studentId === msg.student.studentId) ? prev : [...prev, msg.student]));
      return;
    }
    if (msg.type === 'LOWER_HAND') {
      setHandRaises((prev) => prev.filter((h) => h.studentId !== msg.studentId));
      return;
    }
    if (msg.type === 'HAND_QUEUE_UPDATED') {
      setHandRaises(msg.handRaises || []);
      return;
    }
    if (msg.type === 'POLL_LAUNCHED' || msg.type === 'POLL_CLOSED') {
      setActivePoll(msg.poll);
      return;
    }
    if ((msg.type === 'POLL_UPDATED' || msg.type === 'VOTE_POLL') && msg.poll) {
      setActivePoll(msg.poll);
    }
  };

  // Central handler for incoming socket / broadcast messages
  const handleIncomingMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    try {
      if (dispatchStateMessage(msg) || handleIncomingWebRtcMessage(msg)) {
        return;
      }
      dispatchInteractionMessage(msg);
    } catch (err) {
      console.error('Incoming message handle error', err);
    }
  };

  const handleIncomingMessageRef = useRef(null);
  handleIncomingMessageRef.current = handleIncomingMessage;

  // Cross-tab BroadcastChannel listener
  useEffect(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('virtual_classroom_channel');
        broadcastChannelRef.current = bc;
        bc.onmessage = (event) => {
          handleIncomingMessageRef.current?.(event.data);
        };
      }
    } catch (e) {
      logger.warn('BroadcastChannel not supported in this browser:', e);
    }
    return () => {
      try {
        broadcastChannelRef.current?.close();
      } catch (error) {
        logger.warn('Failed to close webcast BroadcastChannel:', error);
      }
    };
  }, []);

  // Fetch classes from backend with automatic fallback
  const fetchClasses = async () => {
    try {
      setLoading(true);
      const apiBase = getAssetBaseUrl();
      const res = await fetch(`${apiBase}/api/live-classes`, {
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setClasses(data);
          if (!selectedClass) {
            const liveOne = data.find(c => c.status === 'live') || data[0];
            await loadClassDetails(liveOne.id);
          }
          return;
        }
      }
    } catch (err) {
      logger.warn('Backend live classes unavailable, activating fallback session list:', err);
    } finally {
      setLoading(false);
    }

    // Fallback: Use built-in interactive demo classes
    setClasses(FALLBACK_LIVE_CLASSES);
    if (!selectedClass && FALLBACK_LIVE_CLASSES.length > 0) {
      const defaultCls = FALLBACK_LIVE_CLASSES[0];
      setSelectedClass(defaultCls);
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
      setHandRaises(defaultCls.handRaises || []);
      setActivePoll(defaultCls.activePoll || null);
      setChatMessages(defaultCls.chatMessages || []);
      setIsBroadcasting(defaultCls.status === 'live');
    }
  };

  const loadClassDetails = async (classId) => {
    try {
      setAttendeesLoading(true);
      setAttendeesUnavailable(false);
      const apiBase = getAssetBaseUrl();
      const res = await fetch(`${apiBase}/api/live-classes/${classId}`, {
        credentials: 'include'
      });
      if (res.ok) {
        const cls = await res.json();
        setSelectedClass(cls);
        const count = cls?.attendeesCount;
        if (isValidAttendeeCount(count)) {
          setAttendeesCount(count);
          setAttendeesUnavailable(false);
        } else {
          setAttendeesUnavailable(true);
        }
        setAttendeesLoading(false);
        setHandRaises(cls.handRaises || []);
        setActivePoll(cls.activePoll || null);
        setChatMessages(cls.chatMessages || []);
        setIsBroadcasting(cls.status === 'live');
        return;
      } else {
        setAttendeesUnavailable(true);
        setAttendeesLoading(false);
      }
    } catch (err) {
      logger.warn('Backend class detail unreachable, using local session:', err);
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
    }

    const fallbackFound = FALLBACK_LIVE_CLASSES.find(c => c.id === classId) || FALLBACK_LIVE_CLASSES[0];
    if (fallbackFound) {
      setSelectedClass(fallbackFound);
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
      setHandRaises(fallbackFound.handRaises || []);
      setActivePoll(fallbackFound.activePoll || null);
      setChatMessages(fallbackFound.chatMessages || []);
      setIsBroadcasting(fallbackFound.status === 'live');
    }
  };

  const fetchClassesRef = useRef(null);
  fetchClassesRef.current = fetchClasses;

  useEffect(() => {
    fetchClassesRef.current?.();
  }, []);

  const selectedClassId = selectedClass?.id;
  const hostId = currentUser.id || 'admin-host';
  const hostName = currentUser.name || 'Instructor';

  // WebSocket Connection (guarded against SecurityErrors on HTTPS)
  useEffect(() => {
    if (!selectedClassId) return;

    const isHttps = window.location.protocol === 'https:';
    // Do not attempt unencrypted ws:// on https page to prevent Mixed Content security error
    if (isHttps && window.location.hostname !== 'localhost') {
      return;
    }

    try {
      const wsUrl = `ws://${window.location.hostname || 'localhost'}:5000`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        sendSocketMessage({
          type: 'JOIN_LIVE_CLASS',
          classId: selectedClassId,
          user: {
            id: hostId,
            name: hostName,
            role: 'instructor',
            avatar: '👨‍🏫'
          }
        });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          handleIncomingMessageRef.current?.(msg);
        } catch (err) {
          console.error('WS parse error', err);
        }
      };

      return () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      };
    } catch (wsErr) {
      logger.warn('WebSocket could not be established:', wsErr);
    }
  }, [selectedClassId, hostId, hostName]);

  useEffect(() => {
    if (chatEndRef.current && typeof chatEndRef.current.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // Camera, Screen Share & Video Preview sync
  useEffect(() => {
    const videoEl = videoPreviewRef.current;
    if (!videoEl) return;

    if (isCameraOn || isScreenSharing) {
      if (mediaStreamRef.current) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.srcObject = mediaStreamRef.current;
        videoEl.muted = true;
        videoEl.play().catch(err => {
          logger.warn('Camera preview play error:', err);
        });
      }
    } else {
      if (videoEl.srcObject) {
        videoEl.srcObject = null;
      }
      const streamSource = getAssetUrl(
        selectedClass?.streamUrl || '',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
      );
      videoEl.src = streamSource;
      videoEl.muted = !isAudioActive;
      videoEl.play().catch(err => {
        logger.warn('Lecture video play error:', err);
      });
    }
  }, [isCameraOn, isScreenSharing, selectedClass?.streamUrl, isAudioActive]);

  // Clean up media tracks on component unmount
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
        mediaStreamRef.current = null;
      }
    };
  }, []);

  // WebRTC Peer Connection handling for student live viewing
  const handleStudentStreamRequest = async (studentId) => {
    if (!mediaStreamRef.current || !selectedClass) return;

    try {
      if (peerConnectionsRef.current.has(studentId)) {
        try {
          peerConnectionsRef.current.get(studentId).close();
        } catch (error) {
          logger.warn('Failed to close existing student WebRTC peer connection:', error);
        }
      }

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      });

      peerConnectionsRef.current.set(studentId, pc);

      mediaStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, mediaStreamRef.current);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate && selectedClass) {
          sendSocketMessage({
            type: 'WEBRTC_ICE_CANDIDATE',
            classId: selectedClass.id,
            to: studentId,
            from: currentUser.id || 'admin-host',
            candidate: event.candidate
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      sendSocketMessage({
        type: 'WEBRTC_OFFER',
        classId: selectedClass.id,
        to: studentId,
        from: currentUser.id || 'admin-host',
        offer
      });
    } catch (err) {
      console.error('Error handling student WebRTC stream request:', err);
    }
  };

  // Camera & Mic toggles
  const toggleCamera = async () => {
    if (isCameraOn) {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
        mediaStreamRef.current = null;
      }
      peerConnectionsRef.current.forEach(pc => pc.close());
      peerConnectionsRef.current.clear();
      setIsCameraOn(false);
      if (selectedClass) {
        sendSocketMessage({
          type: 'BROADCASTER_STOPPED',
          classId: selectedClass.id
        });
      }
    } else {
      try {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach(t => t.stop());
        }
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: true
          });
        } catch (mediaErr) {
          logger.warn('Audio track unavailable, falling back to video-only camera capture:', mediaErr);
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          });
        }
        // Ensure outgoing audio tracks match the desired mic state
        stream.getAudioTracks().forEach(t => {
          t.enabled = isMicOn;
        });
        attachAudioTrackListeners(stream);
        mediaStreamRef.current = stream;
        syncMicTrackState(stream);
        setIsCameraOn(true);
        setIsScreenSharing(false);
        if (selectedClass) {
          sendSocketMessage({
            type: 'BROADCASTER_READY',
            classId: selectedClass.id
          });
        }
      } catch (err) {
        logger.warn('Camera access denied or unavailable', err);
        toast.error(t('liveClass.cameraNotice', 'Webcam access was not granted or no camera is connected. Check browser camera permissions.'));
        setIsCameraOn(false);
      }
    }
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
        mediaStreamRef.current = null;
      }
      peerConnectionsRef.current.forEach(pc => pc.close());
      peerConnectionsRef.current.clear();
      setIsScreenSharing(false);
      if (selectedClass) {
        sendSocketMessage({
          type: 'BROADCASTER_STOPPED',
          classId: selectedClass.id
        });
      }
    } else {
      try {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach(t => t.stop());
        }
        let stream;
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        } catch (displayErr) {
          logger.warn('Display audio unavailable, falling back to video-only screen share:', displayErr);
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        }
        stream.getAudioTracks().forEach(t => {
          t.enabled = isMicOn;
        });
        attachAudioTrackListeners(stream);
        mediaStreamRef.current = stream;
        syncMicTrackState(stream);
        stream.getVideoTracks()[0].onended = () => {
          setIsScreenSharing(false);
          peerConnectionsRef.current.forEach(pc => pc.close());
          peerConnectionsRef.current.clear();
          if (selectedClass) {
            sendSocketMessage({
              type: 'BROADCASTER_STOPPED',
              classId: selectedClass.id
            });
          }
        };
        setIsScreenSharing(true);
        setIsCameraOn(false);
        if (selectedClass) {
          sendSocketMessage({
            type: 'BROADCASTER_READY',
            classId: selectedClass.id
          });
        }
      } catch (err) {
        logger.warn('Screen share cancelled', err);
        setIsScreenSharing(false);
      }
    }
  };

  // Broadcast toggle
  const toggleBroadcast = async () => {
    if (!selectedClass) return;
    const nextStatus = isBroadcasting ? 'completed' : 'live';

    // If starting live broadcast and camera or screen is not yet active, activate camera automatically
    if (nextStatus === 'live' && !mediaStreamRef.current && !isCameraOn && !isScreenSharing) {
      try {
        await toggleCamera();
      } catch (e) {
        logger.warn('Auto-camera start notice:', e);
      }
    }

    setIsBroadcasting(nextStatus === 'live');
    setSelectedClass(prev => ({ ...prev, status: nextStatus }));
    sendSocketMessage({
      type: 'CLASS_STATUS_CHANGED',
      classId: selectedClass.id,
      status: nextStatus
    });

    if (nextStatus === 'live') {
      sendSocketMessage({
        type: 'BROADCASTER_READY',
        classId: selectedClass.id
      });
    }

    try {
      const apiBase = getAssetBaseUrl();
      await fetch(`${apiBase}/api/live-classes/${selectedClass.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus })
      });
    } catch (err) {
      logger.warn('Backend broadcast status update skipped:', err);
    }
  };

  // Chat message send
  const sendChatMessage = (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedClass) return;

    const newMsg = {
      id: Date.now(),
      sender: currentUser.name || 'Dr. Alice Carter',
      role: 'instructor',
      text: chatInput.trim(),
      timestamp: Date.now(),
      timeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, newMsg]);
    sendSocketMessage({
      type: 'LIVE_CHAT_MESSAGE',
      classId: selectedClass.id,
      message: newMsg
    });
    setChatInput('');
  };

  // Hand raise moderation
  const lowerHand = (studentId) => {
    if (!selectedClass) return;
    setHandRaises(prev => prev.filter(h => h.studentId !== studentId));
    sendSocketMessage({
      type: 'LOWER_HAND',
      classId: selectedClass.id,
      studentId
    });
  };

  const allowStudentToSpeak = (student) => {
    if (!selectedClass) return;
    const announcement = {
      id: Date.now(),
      sender: 'Virtual Classroom System',
      role: 'system',
      text: `🎤 Instructor Dr. Alice Carter invited ${student.studentName} to speak!`,
      timestamp: Date.now(),
      timeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setChatMessages(prev => [...prev, announcement]);
    sendSocketMessage({
      type: 'LIVE_CHAT_MESSAGE',
      classId: selectedClass.id,
      message: announcement
    });
    lowerHand(student.studentId);
  };

  // Poll creation & launch
  const launchPoll = async (e) => {
    e.preventDefault();
    if (!pollQuestion.trim() || !selectedClass) return;
    const cleanOptions = pollOptions.map((o) => o.text.trim()).filter((txt) => txt.length > 0);
    if (cleanOptions.length < 2) {
      toast.warn(t('liveClass.minOptionsAlert', 'Please provide at least 2 options for the poll.'));
      return;
    }

    const newPoll = {
      id: `poll-${Date.now()}`,
      question: pollQuestion.trim(),
      options: cleanOptions.map((opt, idx) => ({
        id: `opt-${idx + 1}`,
        text: opt,
        votes: 0
      })),
      totalVotes: 0,
      status: 'active'
    };

    setActivePoll(newPoll);
    setShowPollModal(false);
    setPollQuestion('');
    setPollOptions(createInitialPollOptions());
    setActiveTab('polls');

    sendSocketMessage({
      type: 'POLL_LAUNCHED',
      classId: selectedClass.id,
      poll: newPoll
    });

    try {
      const apiBase = getAssetBaseUrl();
      await fetch(`${apiBase}/api/live-classes/${selectedClass.id}/poll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ question: pollQuestion.trim(), options: cleanOptions })
      });
    } catch (err) {
      logger.warn('Backend poll sync skipped:', err);
    }
  };

  const closeActivePoll = () => {
    if (!selectedClass || !activePoll) return;
    const closed = { ...activePoll, status: 'closed' };
    setActivePoll(closed);
    sendSocketMessage({
      type: 'POLL_CLOSED',
      classId: selectedClass.id,
      poll: closed
    });
  };

  // Schedule Webcast
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    const newSession = {
      id: `LIVE-${Math.floor(100 + Math.random() * 900)}`,
      ...scheduleForm,
      status: 'upcoming',
      attendeesCount: 0,
      attendees: [],
      handRaises: [],
      activePoll: null,
      chatMessages: []
    };
    setClasses(prev => [newSession, ...prev]);
    setShowScheduleModal(false);

    try {
      const apiBase = getAssetBaseUrl();
      await fetch(`${apiBase}/api/live-classes/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(scheduleForm)
      });
    } catch (err) {
      logger.warn('Backend schedule save skipped:', err);
    }
  };

  const copyStudentLink = () => {
    if (!selectedClass) return;
    const isLiveHosted = window.location.hostname.includes('github.io');
    const url = isLiveHosted
      ? `${window.location.origin}/VideoStreeming/#/live/${selectedClass.id}`
      : `http://localhost:3001/#/live/${selectedClass.id}`;
    void navigator.clipboard?.writeText(url);
    setCopySuccess(t('liveClass.linkCopied', 'Copied Student Link!'));
    setTimeout(() => setCopySuccess(''), 3000);
  };

  return (
    <div className="webcast-container" aria-busy={loading}>
      <WebcastTopHeader
        selectedClass={selectedClass}
        copySuccess={copySuccess}
        onOpenSchedule={() => setShowScheduleModal(true)}
        onCopyStudentLink={copyStudentLink}
        t={t}
      />

      {/* Main Studio Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.8fr) minmax(360px, 1fr)',
        gap: '24px',
        marginBottom: '32px'
      }}>
        {/* Left: Broadcast Stage */}
        <div style={{
          background: 'var(--bg-secondary)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <BroadcastVideoStage
            videoPreviewRef={videoPreviewRef}
            isCameraOn={isCameraOn}
            isScreenSharing={isScreenSharing}
            isAudioActive={isAudioActive}
            isBroadcasting={isBroadcasting}
            attendeesCount={attendeesCount}
            attendeesLoading={attendeesLoading}
            attendeesUnavailable={attendeesUnavailable}
            handRaisesCount={handRaises.length}
            onSelectHandsTab={() => setActiveTab('hands')}
            t={t}
          />

          <BroadcastControlsToolbar
            isCameraOn={isCameraOn}
            isAudioActive={isAudioActive}
            isScreenSharing={isScreenSharing}
            isBroadcasting={isBroadcasting}
            toggleCamera={toggleCamera}
            toggleMic={toggleMic}
            toggleScreenShare={toggleScreenShare}
            onOpenPollModal={() => setShowPollModal(true)}
            toggleBroadcast={toggleBroadcast}
            t={t}
          />

          <WebcastMetadataBanner selectedClass={selectedClass} />
        </div>

        {/* Right: Live Interactive Sidebar (Tabs: Chat, Hand-Raises, Polls) */}
        <div style={{
          background: 'var(--bg-secondary)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          height: '700px',
          overflow: 'hidden'
        }}>
          <SidebarTabsHeader
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            handRaisesCount={handRaises.length}
            hasActivePoll={Boolean(activePoll)}
            t={t}
          />

          {activeTab === 'chat' && (
            <LiveChatTabPanel
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              sendChatMessage={sendChatMessage}
              chatEndRef={chatEndRef}
              t={t}
            />
          )}

          {activeTab === 'hands' && (
            <HandRaisesTabPanel
              handRaises={handRaises}
              allowStudentToSpeak={allowStudentToSpeak}
              lowerHand={lowerHand}
              t={t}
            />
          )}

          {activeTab === 'polls' && (
            <LivePollsTabPanel
              activePoll={activePoll}
              onOpenPollModal={() => setShowPollModal(true)}
              closeActivePoll={closeActivePoll}
              t={t}
            />
          )}
        </div>
      </div>

      {/* Webcast Sessions Schedule Table / Cards */}
      <div style={{
        background: 'var(--bg-secondary)',
        borderRadius: '16px',
        border: '1px solid var(--border-color)',
        padding: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            📋 {t('liveClass.allSessions', 'All Live Webcasts & Recorded Sessions')}
          </h3>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            {classes.length} {t('liveClass.classesScheduled', 'sessions listed')}
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
          gap: '16px'
        }}>
          {classes.map((cls) => (
            <WebcastSessionCard
              key={cls.id}
              cls={cls}
              isCurrent={selectedClass?.id === cls.id}
              onSelect={(id) => { void loadClassDetails(id); }}
              t={t}
            />
          ))}
        </div>
      </div>

      <LaunchPollModal
        show={showPollModal}
        pollQuestion={pollQuestion}
        setPollQuestion={setPollQuestion}
        pollOptions={pollOptions}
        setPollOptions={setPollOptions}
        onSubmit={launchPoll}
        onClose={() => setShowPollModal(false)}
        t={t}
      />

      <ScheduleWebcastModal
        show={showScheduleModal}
        scheduleForm={scheduleForm}
        setScheduleForm={setScheduleForm}
        onSubmit={handleScheduleSubmit}
        onClose={() => setShowScheduleModal(false)}
        t={t}
      />
    </div>
  );
};

export default LiveWebcasts;
