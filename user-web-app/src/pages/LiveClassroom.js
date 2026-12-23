import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { getAccessToken, isValidToken } from '../services/api';
import { FALLBACK_LIVE_CLASSES } from '../services/liveClassMock';
import { getAssetUrl, getAssetBaseUrl } from '../utils/assetUrl';
import { getApiBaseUrl, isApiBaseUrlConfigured, getApiConfigurationError } from '../utils/apiUrl';
import logger from '../utils/logger';
import { toast } from '../context/ToastContext';

/**
 * Builds authenticated headers for poll voting.
 * Returns null if token is missing or invalid.
 */
export const buildPollVoteHeaders = (token) => {
  if (!isValidToken(token)) return null;
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token.trim()}`
  };
};

/**
 * Validates whether a value is a legitimate, non-negative attendee count number.
 * Preserves 0 as a valid count, rejecting null, undefined, NaN, negatives, and non-numbers.
 */
export const isValidAttendeeCount = (val) => {
  return typeof val === 'number' && !Number.isNaN(val) && Number.isFinite(val) && val >= 0;
};

/**
 * Returns formatted attendee count for user display.
 * Shows '—' while loading, '—' when count is invalid/unavailable, or the confirmed number.
 */
export const formatAttendeeDisplay = (count, isLoading, isUnavailable) => {
  if (isLoading) return '—';
  if (isUnavailable || !isValidAttendeeCount(count)) return '—';
  return String(count);
};

let fallbackTokenCounter = 0;

const createClientUniqueId = (prefix) => {
  const cryptoObj = typeof window !== 'undefined' ? window.crypto : null;
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint32Array(2);
    cryptoObj.getRandomValues(buf);
    return `${prefix}-${buf[0].toString(36)}${buf[1].toString(36)}`;
  }
  fallbackTokenCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackTokenCounter}`;
};

const extractMessageText = (m) => {
  if (typeof m.text === 'string') return m.text;
  if (m.text && typeof m.text === 'object') return m.text.text || m.text.message || '';
  if (typeof m.message === 'string') return m.message;
  if (m.message && typeof m.message === 'object') return m.message.text || m.message.message || '';
  return String(m.text || m.message || '');
};

const extractMessageSender = (m) => {
  if (typeof m.sender === 'string') return m.sender;
  if (m.sender && typeof m.sender === 'object') return m.sender.name || m.sender.username || 'Learner';
  if (m.user && typeof m.user === 'object') return m.user.name || m.user.username || 'Learner';
  return 'Learner';
};

const extractMessageTime = (m) => {
  if (typeof m.timeStr === 'string' && m.timeStr) return m.timeStr;
  if (typeof m.timestamp === 'string') return m.timestamp;
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const sanitizeMessage = (m) => {
  if (!m || typeof m !== 'object') return null;
  return {
    ...m,
    id: m.id || createClientUniqueId('msg'),
    sender: extractMessageSender(m),
    role: m.role || m.user?.role || 'student',
    text: extractMessageText(m),
    timeStr: extractMessageTime(m)
  };
};

const applyAttendeeCountState = (rawCount, setAttendeesCount, setAttendeesUnavailable, setAttendeesLoading) => {
  if (isValidAttendeeCount(rawCount)) {
    setAttendeesCount(rawCount);
    setAttendeesUnavailable(false);
  } else if (rawCount === null || rawCount === undefined) {
    setAttendeesUnavailable(true);
  }
  setAttendeesLoading(false);
};

const syncPollState = (poll, ctx) => {
  if (poll && poll.id !== ctx.currentPollIdRef.current) {
    ctx.currentPollIdRef.current = poll.id;
    ctx.setHasVoted(false);
    ctx.setSelectedOptionId(null);
    ctx.setPollError('');
    ctx.isVotingRef.current = false;
    ctx.setIsVoting(false);
  }
  ctx.setActivePoll(poll);
};

const handleBroadcasterStoppedMessage = (ctx) => {
  if (ctx.peerConnectionRef.current) {
    try {
      ctx.peerConnectionRef.current.close();
    } catch (error) {
      logger.warn('Failed to close WebRTC peer connection:', error);
    }
    ctx.peerConnectionRef.current = null;
  }
  if (ctx.videoRef.current) {
    ctx.videoRef.current.srcObject = null;
    const fallbackVideo = ctx.liveClass?.streamUrl?.startsWith('http')
      ? ctx.liveClass.streamUrl
      : 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
    ctx.videoRef.current.src = fallbackVideo;
    ctx.videoRef.current.play().catch((error) => {
      logger.warn('Fallback stream autoplay was prevented:', error);
    });
  }
  ctx.setIsLiveWebcamActive(false);
};

const handleIceCandidateMessage = (candidate, peerConnectionRef) => {
  if (!candidate || !peerConnectionRef.current) return;
  peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch((error) => {
    logger.warn('Failed to add WebRTC ICE candidate:', error);
  });
};

const dispatchLiveClassMessage = (msg, ctx) => {
  switch (msg.type) {
    case 'LIVE_CLASS_STATE': {
      applyAttendeeCountState(msg.liveClass?.attendeesCount, ctx.setAttendeesCount, ctx.setAttendeesUnavailable, ctx.setAttendeesLoading);
      ctx.setActivePoll(msg.liveClass?.activePoll || null);
      const cleanMsgs = (msg.liveClass?.chatMessages || []).map(sanitizeMessage).filter(Boolean);
      ctx.setChatMessages(cleanMsgs);
      return;
    }
    case 'ATTENDEE_UPDATE':
      applyAttendeeCountState(msg.attendeesCount, ctx.setAttendeesCount, ctx.setAttendeesUnavailable, ctx.setAttendeesLoading);
      return;
    case 'LIVE_CHAT_MESSAGE': {
      const cleanMsg = sanitizeMessage(msg.message || msg);
      if (cleanMsg) {
        ctx.setChatMessages((prev) => {
          const isDup = prev.some((m) => m.id === cleanMsg.id || (m.timestamp && m.timestamp === cleanMsg.timestamp));
          return isDup ? prev : [...prev, cleanMsg];
        });
      }
      return;
    }
    case 'HAND_QUEUE_UPDATED':
      if (ctx.currentUser.id) {
        const raised = (msg.handRaises || []).some((h) => String(h.studentId) === String(ctx.currentUser.id));
        ctx.setIsHandRaised(raised);
      }
      return;
    case 'POLL_LAUNCHED':
    case 'POLL_UPDATED':
      syncPollState(msg.poll, ctx);
      return;
    case 'POLL_CLOSED':
      ctx.setActivePoll(msg.poll);
      return;
    case 'CLASS_STATUS_CHANGED':
      ctx.setLiveClass((prev) => (prev ? { ...prev, status: msg.status } : prev));
      return;
    case 'BROADCASTER_READY':
      ctx.sendSocketMessage({ type: 'REQUEST_STREAM', classId: ctx.id, studentId: ctx.studentIdRef.current });
      return;
    case 'WEBRTC_OFFER':
      if (msg.offer) void ctx.handleReceiveOffer(msg.offer, msg.from);
      return;
    case 'WEBRTC_ICE_CANDIDATE':
      handleIceCandidateMessage(msg.candidate, ctx.peerConnectionRef);
      return;
    case 'BROADCASTER_STOPPED':
      handleBroadcasterStoppedMessage(ctx);
      return;
    default:
  }
};

const getAttendeeBadgeMeta = (attendeesLoading, attendeesUnavailable, attendeesCount, t) => {
  if (attendeesLoading) {
    return {
      status: 'loading',
      ariaLabel: 'Loading attendee count',
      title: 'Loading attendee count...'
    };
  }
  if (attendeesUnavailable) {
    return {
      status: 'unavailable',
      ariaLabel: 'Attendee count unavailable',
      title: 'Unavailable'
    };
  }
  const label = `${attendeesCount} ${t('liveClass.studentsInRoom', 'in class')}`;
  return {
    status: 'loaded',
    ariaLabel: label,
    title: label
  };
};

const getStreamWatermarkLabel = (isLiveWebcamActive, isLive) => {
  if (isLiveWebcamActive) return '🔴 LIVE INSTRUCTOR BROADCAST';
  if (isLive) return 'XLURN LIVE STREAM';
  return 'RECORDED CLASSROOM';
};

const getPollOptionBackground = (isSelected, hasVoted) => {
  if (isSelected) return 'rgba(99, 102, 241, 0.4)';
  if (hasVoted) return 'rgba(255, 255, 255, 0.08)';
  return 'rgba(255, 255, 255, 0.12)';
};

const getChatMessageStyle = (role) => {
  if (role === 'instructor') {
    return {
      background: 'rgba(99, 102, 241, 0.12)',
      borderLeft: '3px solid #6366f1'
    };
  }
  if (role === 'system') {
    return {
      background: 'rgba(245, 158, 11, 0.12)',
      borderLeft: '3px solid #f59e0b'
    };
  }
  return {
    background: 'var(--bg-primary)',
    borderLeft: 'none'
  };
};

const getPollVoteErrorMessage = async (res, t) => {
  if (res.status === 401) return t('liveClass.sessionExpired', 'Your session has expired. Please sign in again.');
  if (res.status === 403) return t('liveClass.voteForbidden', 'You do not have permission to vote in this poll.');
  if (res.status >= 500) return t('liveClass.pollServerError', 'Unable to record your vote right now. Please try again.');
  let errMsg = '';
  try {
    const errData = await res.json();
    errMsg = errData?.message || errData?.error || '';
  } catch (error) {
    logger.warn('Failed to parse poll vote error response:', error);
  }
  return errMsg || t('liveClass.voteFailed', 'Failed to submit vote. Please try again.');
};

const ClassroomPollOverlay = ({ activePoll, hasVoted, isVoting, selectedOptionId, pollError, onVote }) => {
  if (activePoll?.status !== 'active') return null;

  return (
    <div style={{
      position: 'absolute',
      bottom: '48px',
      right: '20px',
      width: '320px',
      background: 'rgba(15, 23, 42, 0.95)',
      border: '1px solid rgba(99, 102, 241, 0.5)',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.6)',
      borderRadius: '14px',
      padding: '16px',
      backdropFilter: 'blur(10px)',
      zIndex: 20,
      color: '#fff',
      animation: 'fadeIn 0.3s ease'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <span style={{
          background: '#10b981',
          color: '#fff',
          padding: '2px 8px',
          borderRadius: '6px',
          fontSize: '10px',
          fontWeight: 800
        }}>
          LIVE POLL
        </span>
        <span style={{ fontSize: '11px', color: '#94a3b8' }}>
          {activePoll.totalVotes || 0} votes
        </span>
      </div>

      <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '12px', lineHeight: 1.4 }}>
        {activePoll.question}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {activePoll.options?.map((opt) => {
          const total = activePoll.totalVotes || 1;
          const pct = Math.round(((opt.votes || 0) / total) * 100);
          const isSelected = selectedOptionId === opt.id;

          return (
            <button
              key={opt.id}
              data-testid={`poll-option-${opt.id}`}
              disabled={hasVoted || isVoting}
              onClick={() => onVote(opt.id)}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                background: getPollOptionBackground(isSelected, hasVoted),
                border: isSelected ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.1)',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 600,
                textAlign: 'left',
                cursor: (hasVoted || isVoting) ? 'not-allowed' : 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                position: 'relative',
                overflow: 'hidden',
                opacity: isVoting ? 0.7 : 1
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', zIndex: 2 }}>
                <span>{opt.text}</span>
                {hasVoted && <span>{pct}%</span>}
              </div>

              {hasVoted && (
                <div style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${pct}%`,
                  background: isSelected ? 'rgba(99, 102, 241, 0.35)' : 'rgba(255, 255, 255, 0.08)',
                  zIndex: 1,
                  transition: 'width 0.4s'
                }} />
              )}
            </button>
          );
        })}
      </div>

      {hasVoted && (
        <div
          data-testid="poll-success"
          style={{ fontSize: '11px', color: '#10b981', textAlign: 'center', marginTop: '8px', fontWeight: 600 }}
        >
          ✓ Vote recorded! Live results updating.
        </div>
      )}

      {pollError && (
        <div
          role="alert"
          data-testid="poll-error"
          style={{
            fontSize: '11px',
            color: '#f87171',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '6px',
            padding: '6px 8px',
            textAlign: 'center',
            marginTop: '8px',
            fontWeight: 600,
            lineHeight: 1.4
          }}
        >
          ⚠️ {pollError}
        </div>
      )}
    </div>
  );
};

const ClassroomLowerTabs = ({ bottomTab, setBottomTab, liveClass, t }) => (
  <>
    <div style={{
      display: 'flex',
      borderBottom: '1px solid var(--border-color)',
      background: 'var(--bg-secondary)',
      padding: '0 24px'
    }}>
      {[
        { id: 'notes', label: t('liveClass.tabNotes', 'Session Overview & Notes') },
        { id: 'resources', label: t('liveClass.tabResources', 'Lecture Slides & Files') },
        { id: 'bio', label: t('liveClass.tabInstructorBio', 'Instructor Profile') }
      ].map((tab) => (
        <button
          key={tab.id}
          onClick={() => setBottomTab(tab.id)}
          style={{
            padding: '14px 18px',
            background: 'none',
            border: 'none',
            borderBottom: bottomTab === tab.id ? '2px solid #6366f1' : '2px solid transparent',
            color: bottomTab === tab.id ? 'var(--text-primary)' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '14px',
            cursor: 'pointer'
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>

    <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
      {bottomTab === 'notes' && (
        <div>
          <h3 style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: 700 }}>
            {liveClass.title}
          </h3>
          <p style={{ margin: '0 0 20px', lineHeight: 1.6, color: 'var(--text-secondary)', fontSize: '14px' }}>
            {liveClass.description}
          </p>

          <h4 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: 700 }}>
            Key Topics & Curriculum
          </h4>
          <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.8 }}>
            <li>Real-time collaborative state architecture & WebSocket multiplexing</li>
            <li>React 19 Server Components, Actions, and optimistic dispatch</li>
            <li>Live doubt moderation with virtual hand-raise queueing</li>
            <li>Deploying high-throughput media pipelines with zero third-party lock-in</li>
          </ul>
        </div>
      )}

      {bottomTab === 'resources' && (
        <div>
          <h3 style={{ margin: '0 0 14px', fontSize: '18px', fontWeight: 700 }}>
            {t('liveClass.downloadableMaterials', 'Downloadable Lecture Materials')}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { name: 'Masterclass_Lecture_Slides.pdf', size: '4.8 MB', icon: '📄' },
              { name: 'WebSocket_Architecture_Diagram.png', size: '1.2 MB', icon: '🖼️' },
              { name: 'Interactive_Demo_Code_Repository.zip', size: '14.5 MB', icon: '📦' }
            ].map((res) => (
              <div
                key={res.name}
                style={{
                  padding: '12px 16px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '20px' }}>{res.icon}</span>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {res.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {res.size}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => toast.info(`Downloading ${res.name}...`)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    background: '#6366f1',
                    color: '#fff',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {bottomTab === 'bio' && (
        <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366f1, #ef4444)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '28px',
            flexShrink: 0
          }}>
            👨‍🏫
          </div>
          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 700 }}>
              {liveClass.instructor}
            </h3>
            <div style={{ color: '#6366f1', fontWeight: 600, fontSize: '13px', marginBottom: '12px' }}>
              {liveClass.instructorRole}
            </div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.6 }}>
              Over 12 years of industry engineering experience architecting distributed media pipelines, full-stack reactive applications, and mentoring engineering students globally.
            </p>
          </div>
        </div>
      )}
    </div>
  </>
);

const resolveChatSenderName = (msg) => {
  if (typeof msg.sender === 'object') return msg.sender?.name || 'User';
  return String(msg.sender || msg.user?.name || 'User');
};

const resolveChatMessageBody = (msg) => {
  if (typeof msg.text === 'object') {
    return msg.text?.text || msg.text?.message || JSON.stringify(msg.text);
  }
  return String(msg.text || '');
};

const ChatMessageRow = ({ msg }) => {
  const msgColors = getChatMessageStyle(msg.role);
  const senderName = resolveChatSenderName(msg);
  const messageBody = resolveChatMessageBody(msg);
  const timeText = typeof msg.timeStr === 'string' ? msg.timeStr : '';
  const isInstructor = msg.role === 'instructor' || msg.user?.role === 'instructor';

  return (
    <div
      style={{
        padding: '10px 14px',
        borderRadius: '10px',
        background: msgColors.background,
        borderLeft: msgColors.borderLeft
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
            {senderName}
          </span>
          {isInstructor && (
            <span style={{ background: '#6366f1', color: '#fff', fontSize: '10px', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              INSTRUCTOR
            </span>
          )}
        </div>
        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
          {timeText}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
        {messageBody}
      </p>
    </div>
  );
};

const ClassroomChatPanel = ({ chatMessages, chatEndRef, chatInput, setChatInput, onSendChat, t }) => (
  <div style={{
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    background: 'var(--bg-secondary)',
    overflow: 'hidden'
  }}>
    <div style={{
      padding: '14px 18px',
      borderBottom: '1px solid var(--border-color)',
      background: 'var(--bg-primary)',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '16px' }}>💬</span>
        <span style={{ fontWeight: 700, fontSize: '14px' }}>
          {t('liveClass.classroomChat', 'Live Classroom Chat')}
        </span>
      </div>
      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
        Real-Time Sync
      </span>
    </div>

    <div style={{
      flex: 1,
      padding: '16px',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px'
    }}>
      {chatMessages.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)', marginTop: '60px', fontSize: '13px' }}>
          {t('liveClass.welcomeChat', 'Welcome! Ask questions or share thoughts with classmates and the instructor.')}
        </div>
      ) : (
        chatMessages.map((msg) => (
          <ChatMessageRow
            key={msg.id || `${resolveChatSenderName(msg)}-${msg.timeStr || ''}-${resolveChatMessageBody(msg)}`}
            msg={msg}
          />
        ))
      )}
      <div ref={chatEndRef} />
    </div>

    <form onSubmit={onSendChat} style={{
      padding: '12px',
      borderTop: '1px solid var(--border-color)',
      background: 'var(--bg-primary)',
      display: 'flex',
      gap: '8px'
    }}>
      <input
        type="text"
        value={chatInput}
        onChange={(e) => setChatInput(e.target.value)}
        placeholder={t('liveClass.askDoubtPlaceholder', 'Ask a question or share doubt...')}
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

const applyLoadedLiveClassDetails = (data, currentUserId, ctx) => {
  ctx.setLiveClass(data);
  applyAttendeeCountState(
    data?.attendeesCount,
    ctx.setAttendeesCount,
    ctx.setAttendeesUnavailable,
    ctx.setAttendeesLoading
  );
  ctx.setActivePoll(data.activePoll || null);
  const cleanMsgs = (data.chatMessages || []).map(sanitizeMessage).filter(Boolean);
  ctx.setChatMessages(cleanMsgs);

  if (data.handRaises && currentUserId) {
    const raised = data.handRaises.some((h) => String(h.studentId) === String(currentUserId));
    ctx.setIsHandRaised(raised);
  }
};

const applyFallbackLiveClassDetails = (id, t, ctx) => {
  const fallback = FALLBACK_LIVE_CLASSES.find((c) => c.id === id) || FALLBACK_LIVE_CLASSES[0];
  ctx.setAttendeesUnavailable(true);
  ctx.setAttendeesLoading(false);
  if (!fallback) {
    ctx.setError(t('liveClass.notFound', 'Classroom session not found or concluded.'));
    return;
  }
  ctx.setLiveClass(fallback);
  ctx.setActivePoll(fallback.activePoll || null);
  const cleanMsgs = (fallback.chatMessages || []).map(sanitizeMessage).filter(Boolean);
  ctx.setChatMessages(cleanMsgs);
  ctx.setError('');
};

const attachRemoteMediaStream = (videoEl, stream, setIsLiveWebcamActive) => {
  if (!videoEl || !stream) return;
  videoEl.pause();
  videoEl.removeAttribute('src');
  videoEl.srcObject = stream;
  const playPromise = videoEl.play();
  if (playPromise !== undefined) {
    playPromise.catch((err) => {
      logger.warn('Learner play stream autoplay policy restriction, retrying muted:', err);
      videoEl.muted = true;
      videoEl.play().catch((e) => console.error('Muted autoplay failed:', e));
    });
  }
  setIsLiveWebcamActive(true);
};

const connectWebRtcOffer = async ({ offer, instructorId, id, studentIdRef, peerConnectionRef, videoRef, sendSocketMessage, setIsLiveWebcamActive }) => {
  if (peerConnectionRef.current) {
    try {
      peerConnectionRef.current.close();
    } catch (error) {
      logger.warn('Failed to close existing WebRTC peer connection:', error);
    }
  }

  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  });
  peerConnectionRef.current = pc;

  pc.ontrack = (event) => {
    attachRemoteMediaStream(videoRef.current, event.streams?.[0], setIsLiveWebcamActive);
  };

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      sendSocketMessage({
        type: 'WEBRTC_ICE_CANDIDATE',
        classId: id,
        to: instructorId,
        from: studentIdRef.current,
        candidate: event.candidate
      });
    }
  };

  await pc.setRemoteDescription(new RTCSessionDescription(offer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  sendSocketMessage({
    type: 'WEBRTC_ANSWER',
    classId: id,
    to: instructorId,
    from: studentIdRef.current,
    answer
  });
};

const closeClassroomPeerAndSocket = (peerConnectionRef, ws) => {
  if (peerConnectionRef.current) {
    try {
      peerConnectionRef.current.close();
    } catch (error) {
      logger.warn('Failed to close WebRTC peer connection on cleanup:', error);
    }
    peerConnectionRef.current = null;
  }
  if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
    ws.close();
  }
};

const incrementPollOptionVote = (prev, optionId) => {
  if (!prev) return prev;
  const updatedOptions = (prev.options || []).map((opt) => (
    opt.id === optionId ? { ...opt, votes: (opt.votes || 0) + 1 } : opt
  ));
  return {
    ...prev,
    options: updatedOptions,
    totalVotes: (prev.totalVotes || 0) + 1
  };
};

const submitPollVoteRequest = async ({
  id,
  optionId,
  token,
  currentUser,
  t,
  setActivePoll,
  setSelectedOptionId,
  setHasVoted,
  setPollError,
  sendSocketMessage
}) => {
  if (!isApiBaseUrlConfigured()) {
    setPollError(
      getApiConfigurationError({ requireConfigured: true }) ||
        'API base URL is missing or invalid.'
    );
    return;
  }

  const apiBase = getApiBaseUrl();
  const headers = buildPollVoteHeaders(token);
  const res = await fetch(`${apiBase}/api/live-classes/${id}/poll/vote`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ optionId })
  });

  if (res.ok) {
    const data = await res.json().catch(() => null);
    if (data?.poll) {
      setActivePoll(data.poll);
    } else {
      setActivePoll((prev) => incrementPollOptionVote(prev, optionId));
    }
    setSelectedOptionId(optionId);
    setHasVoted(true);
    setPollError('');

    sendSocketMessage({
      type: 'VOTE_POLL',
      classId: id,
      optionId,
      user: { id: currentUser.id || 'u-guest' }
    });
    return;
  }

  if (res.status === 409) {
    setPollError(t('liveClass.alreadyVoted', 'You have already voted in this poll.'));
    setHasVoted(true);
    return;
  }

  setPollError(await getPollVoteErrorMessage(res, t));
};

const setupClassroomWebSocket = ({
  id,
  currentUserName,
  studentIdRef,
  peerConnectionRef,
  wsRef,
  sendSocketMessage,
  handleIncomingMessageRef
}) => {
  if (!id) return undefined;
  const isHttps = window.location.protocol === 'https:';
  if (isHttps && window.location.hostname !== 'localhost') return undefined;

  try {
    const wsUrl = `ws://${window.location.hostname || 'localhost'}:5000`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      sendSocketMessage({
        type: 'JOIN_LIVE_CLASS',
        classId: id,
        user: {
          id: studentIdRef.current,
          name: currentUserName,
          role: 'student',
          avatar: '🧑‍🎓'
        }
      });
      sendSocketMessage({
        type: 'REQUEST_STREAM',
        classId: id,
        studentId: studentIdRef.current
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
      closeClassroomPeerAndSocket(peerConnectionRef, ws);
    };
  } catch (wsErr) {
    logger.warn('WebSocket could not be established:', wsErr);
    return undefined;
  }
};

const toggleStudentHandRaise = ({
  id,
  isHandRaised,
  currentUser,
  studentIdRef,
  sendSocketMessage,
  setIsHandRaised,
  setHandRaiseNotice,
  t
}) => {
  if (!id) return;
  if (isHandRaised) {
    sendSocketMessage({
      type: 'LOWER_HAND',
      classId: id,
      studentId: studentIdRef.current
    });
    setIsHandRaised(false);
    setHandRaiseNotice(t('liveClass.handLoweredNotice', 'Hand lowered.'));
  } else {
    sendSocketMessage({
      type: 'RAISE_HAND',
      classId: id,
      user: {
        id: studentIdRef.current,
        name: currentUser?.name || currentUser?.username || 'Learner',
        role: 'student',
        avatar: '🧑‍🎓'
      }
    });
    setIsHandRaised(true);
    setHandRaiseNotice(t('liveClass.handRaisedSuccess', '✋ Hand raised! Instructor will invite you to ask your question.'));
  }
  setTimeout(() => setHandRaiseNotice(''), 4000);
};

const sendClassroomSocketPayload = (wsRef, broadcastChannelRef, payload) => {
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

const setupBroadcastChannelListener = (broadcastChannelRef, handleIncomingMessageRef) => {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('virtual_classroom_channel');
      broadcastChannelRef.current = bc;
      bc.onmessage = (event) => {
        handleIncomingMessageRef.current?.(event.data);
      };
    }
  } catch (e) {
    logger.warn('BroadcastChannel not supported:', e);
  }
  return () => {
    try {
      broadcastChannelRef.current?.close();
    } catch (error) {
      logger.warn('Failed to close BroadcastChannel:', error);
    }
  };
};

const buildStudentChatMessage = (trimmedText, currentUser) => ({
  id: createClientUniqueId('chat'),
  text: trimmedText,
  user: {
    id: currentUser.id || `u-${Date.now()}`,
    name: currentUser.name || currentUser.username || 'Learner',
    role: 'student',
    avatar: '🧑‍🎓'
  },
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
});

const ClassroomTopBar = ({
  liveClass,
  isLive,
  attendeeBadgeMeta,
  attendeesCount,
  attendeesLoading,
  attendeesUnavailable,
  isHandRaised,
  copySuccess,
  onBack,
  onToggleHandRaise,
  onCopyShareLink,
  t
}) => (
  <div style={{
    padding: '12px 24px',
    background: 'var(--bg-secondary)',
    borderBottom: '1px solid var(--border-color)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px'
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
      <button
        onClick={onBack}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          fontSize: '14px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: 0
        }}
      >
        ← {t('liveClass.allClasses', 'Classes')}
      </button>

      <div style={{ height: '18px', width: '1px', background: 'var(--border-color)' }} />

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {liveClass.title}
          </h2>
          {isLive ? (
            <span style={{
              background: '#ef4444',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: '10px',
              fontSize: '10px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fff', animation: 'pulse 1.5s infinite' }} />
              <span>LIVE</span>
            </span>
          ) : (
            <span style={{
              background: 'var(--bg-primary)',
              color: 'var(--text-secondary)',
              padding: '2px 8px',
              borderRadius: '10px',
              fontSize: '10px',
              fontWeight: 700
            }}>
              {liveClass.status.toUpperCase()}
            </span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
          {liveClass.instructor} • {liveClass.category}
        </div>
      </div>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <div
        data-testid="attendee-badge"
        data-status={attendeeBadgeMeta.status}
        aria-label={attendeeBadgeMeta.ariaLabel}
        title={attendeeBadgeMeta.title}
        style={{
          background: 'var(--bg-primary)',
          border: '1px solid var(--border-color)',
          padding: '6px 12px',
          borderRadius: '8px',
          fontSize: '12px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          color: 'var(--text-primary)'
        }}
      >
        <span>👥</span>
        <span data-testid="attendees-badge-text">
          <span data-testid="attendee-count">
            {formatAttendeeDisplay(attendeesCount, attendeesLoading, attendeesUnavailable)}
          </span>{' '}
          {t('liveClass.studentsInRoom', 'in class')}
        </span>
      </div>

      <button
        onClick={onToggleHandRaise}
        style={{
          padding: '8px 16px',
          borderRadius: '8px',
          background: isHandRaised ? '#f59e0b' : 'var(--bg-primary)',
          color: isHandRaised ? '#000' : 'var(--text-primary)',
          border: isHandRaised ? 'none' : '1px solid var(--border-color)',
          fontWeight: 700,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          transition: 'all 0.2s',
          boxShadow: isHandRaised ? '0 0 12px rgba(245, 158, 11, 0.5)' : 'none'
        }}
      >
        <span>✋</span>
        {isHandRaised ? t('liveClass.lowerHandBtn', 'Lower Hand (Waiting...)') : t('liveClass.raiseHandBtn', 'Raise Hand')}
      </button>

      <button
        onClick={onCopyShareLink}
        style={{
          padding: '8px 14px',
          borderRadius: '8px',
          background: copySuccess ? '#10b981' : 'var(--bg-primary)',
          color: copySuccess ? '#fff' : 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          fontWeight: 600,
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>🔗</span>
        {copySuccess || t('liveClass.share', 'Share')}
      </button>
    </div>
  </div>
);

const LiveClassroom = () => {
  const { id } = useParams();


  const navigate = useNavigate();
  const { t } = useLanguage();
  const { user } = useAuth();
  const currentUser = user || {};

  const [liveClass, setLiveClass] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Real-time state
  const [attendeesCount, setAttendeesCount] = useState(0);
  const [attendeesLoading, setAttendeesLoading] = useState(true);
  const [attendeesUnavailable, setAttendeesUnavailable] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [handRaiseNotice, setHandRaiseNotice] = useState('');
  const [activePoll, setActivePoll] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [isVoting, setIsVoting] = useState(false);
  const [pollError, setPollError] = useState('');
  const isVotingRef = useRef(false);
  const currentPollIdRef = useRef(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [bottomTab, setBottomTab] = useState('notes'); // 'notes', 'resources', 'bio'
  const [copySuccess, setCopySuccess] = useState('');
  const [isLiveWebcamActive, setIsLiveWebcamActive] = useState(false);

  const wsRef = useRef(null);
  const videoRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const chatEndRef = useRef(null);
  const broadcastChannelRef = useRef(null);
  const studentIdRef = useRef(currentUser?.id || currentUser?.userId || createClientUniqueId('u'));

  // Helper to broadcast socket message
  const sendSocketMessage = (payload) => {
    sendClassroomSocketPayload(wsRef, broadcastChannelRef, payload);
  };

  // Central handler for incoming messages from WS or BroadcastChannel
  const handleIncomingMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    try {
      dispatchLiveClassMessage(msg, {
        id,
        currentUser,
        liveClass,
        studentIdRef,
        peerConnectionRef,
        videoRef,
        currentPollIdRef,
        isVotingRef,
        setAttendeesCount,
        setAttendeesUnavailable,
        setAttendeesLoading,
        setActivePoll,
        setChatMessages,
        setIsHandRaised,
        setHasVoted,
        setSelectedOptionId,
        setPollError,
        setIsVoting,
        setLiveClass,
        setIsLiveWebcamActive,
        sendSocketMessage,
        handleReceiveOffer
      });
    } catch (err) {
      logger.error('Incoming message parse error', err);
    }
  };

  const handleIncomingMessageRef = useRef(null);
  handleIncomingMessageRef.current = handleIncomingMessage;

  // Cross-tab BroadcastChannel listener
  useEffect(() => setupBroadcastChannelListener(broadcastChannelRef, handleIncomingMessageRef), []);

  // Fetch initial class details with fallback support
  const fetchClassDetails = async () => {
    const detailsCtx = {
      setLiveClass,
      setAttendeesCount,
      setAttendeesUnavailable,
      setAttendeesLoading,
      setActivePoll,
      setChatMessages,
      setIsHandRaised,
      setError
    };

    try {
      setLoading(true);
      setAttendeesLoading(true);
      setAttendeesUnavailable(false);
      const apiBase = getAssetBaseUrl();
      const res = await fetch(`${apiBase}/api/live-classes/${id}`);
      if (res.ok) {
        const data = await res.json();
        applyLoadedLiveClassDetails(data, currentUser.id, detailsCtx);
        return;
      }
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
    } catch (err) {
      logger.warn('Backend live class unreachable, using fallback session:', err);
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
    } finally {
      setLoading(false);
    }

    applyFallbackLiveClassDetails(id, t, detailsCtx);
  };

  const fetchClassDetailsRef = useRef(null);
  fetchClassDetailsRef.current = fetchClassDetails;

  useEffect(() => {
    fetchClassDetailsRef.current?.();
  }, [id]);

  const activePollId = activePoll?.id;
  // Reset voting state only when switching to a different poll
  useEffect(() => {
    if (activePollId && activePollId !== currentPollIdRef.current) {
      currentPollIdRef.current = activePollId;
      setHasVoted(false);
      setSelectedOptionId(null);
      setPollError('');
      isVotingRef.current = false;
      setIsVoting(false);
    }
  }, [activePollId]);

  // Handle receiving WebRTC live video/audio from instructor
  const handleReceiveOffer = async (offer, instructorId) => {
    try {
      await connectWebRtcOffer({
        offer,
        instructorId,
        id,
        studentIdRef,
        peerConnectionRef,
        videoRef,
        sendSocketMessage,
        setIsLiveWebcamActive
      });
    } catch (err) {
      console.error('Error handling WebRTC offer:', err);
    }
  };

  const currentUserName = currentUser.name || currentUser.username || 'Learner';
  const liveClassStreamUrl = liveClass?.streamUrl;

  // WebSocket Connection (guarded against SecurityErrors on HTTPS)
  useEffect(() => setupClassroomWebSocket({
    id,
    currentUserName,
    studentIdRef,
    peerConnectionRef,
    wsRef,
    sendSocketMessage,
    handleIncomingMessageRef
  }), [id, liveClassStreamUrl, currentUserName]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [chatMessages]);

  // Raise / Lower Hand toggle
  const toggleHandRaise = () => {
    toggleStudentHandRaise({
      id,
      isHandRaised,
      currentUser,
      studentIdRef,
      sendSocketMessage,
      setIsHandRaised,
      setHandRaiseNotice,
      t
    });
  };

  // Vote on active poll
  const submitPollVote = async (optionId) => {
    // Synchronous guards to prevent double-clicking & race conditions
    if (isVotingRef.current || hasVoted || isVoting || !activePoll || !id || !optionId) {
      return;
    }

    // 1. Authentication check: retrieve and validate existing access token
    const token = getAccessToken();
    if (!isValidToken(token)) {
      setPollError(t('liveClass.authRequired', 'Authentication required. Please sign in to vote.'));
      return;
    }

    // Mark as in-progress synchronously and in state
    isVotingRef.current = true;
    setIsVoting(true);
    setPollError('');

    try {
      await submitPollVoteRequest({
        id,
        optionId,
        token,
        currentUser,
        t,
        setActivePoll,
        setSelectedOptionId,
        setHasVoted,
        setPollError,
        sendSocketMessage
      });
    } catch (err) {
      logger.warn('Poll vote network error:', err);
      // Network failure: show clear error without falsely recording a successful vote
      setPollError(t('liveClass.networkError', 'Network error. Please check your connection and try again.'));
    } finally {
      setIsVoting(false);
      isVotingRef.current = false;
    }
  };

  // Send Chat message
  const handleSendChat = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !id) return;

    const chatMsg = buildStudentChatMessage(trimmed, currentUser);
    setChatMessages((prev) => [...prev, chatMsg]);

    sendSocketMessage({
      type: 'LIVE_CHAT_MESSAGE',
      classId: id,
      text: trimmed,
      message: chatMsg,
      user: chatMsg.user
    });
    setChatInput('');
  };

  const copyShareLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).catch((err) => {
      logger.warn('Failed to copy classroom link:', err);
    });
    setCopySuccess(t('liveClass.linkCopied', 'Classroom link copied!'));
    setTimeout(() => setCopySuccess(''), 3000);
  };

  if (loading) {
    return (
      <div style={{
        padding: '80px 20px',
        textAlign: 'center',
        color: 'var(--text-secondary)'
      }}>
        Connecting to virtual classroom broadcast...
      </div>
    );
  }

  if (error || !liveClass) {
    return (
      <div style={{
        padding: '80px 20px',
        textAlign: 'center',
        color: 'var(--text-primary)'
      }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚠️</div>
        <h2 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 10px' }}>
          {error || 'Classroom not available'}
        </h2>
        <Link
          to="/live-classes"
          style={{
            display: 'inline-block',
            marginTop: '16px',
            padding: '10px 20px',
            background: '#6366f1',
            color: '#fff',
            borderRadius: '8px',
            textDecoration: 'none',
            fontWeight: 600
          }}
        >
          ← Back to Live Webcasts
        </Link>
      </div>
    );
  }

  const isLive = liveClass.status === 'live';
  const attendeeBadgeMeta = getAttendeeBadgeMeta(attendeesLoading, attendeesUnavailable, attendeesCount, t);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: 'calc(100vh - 60px)',
      background: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      overflow: 'hidden'
    }}>
      {/* Top Classroom Bar */}
      <ClassroomTopBar
        liveClass={liveClass}
        isLive={isLive}
        attendeeBadgeMeta={attendeeBadgeMeta}
        attendeesCount={attendeesCount}
        attendeesLoading={attendeesLoading}
        attendeesUnavailable={attendeesUnavailable}
        isHandRaised={isHandRaised}
        copySuccess={copySuccess}
        onBack={() => navigate('/live-classes')}
        onToggleHandRaise={toggleHandRaise}
        onCopyShareLink={copyShareLink}
        t={t}
      />

      {/* Hand Raised Notification Toast */}
      {handRaiseNotice && (
        <div style={{
          background: isHandRaised ? 'rgba(245, 158, 11, 0.95)' : 'var(--bg-secondary)',
          color: isHandRaised ? '#000' : 'var(--text-primary)',
          padding: '10px 24px',
          fontSize: '13px',
          fontWeight: 600,
          textAlign: 'center',
          borderBottom: '1px solid var(--border-color)',
          transition: 'all 0.3s'
        }}>
          {handRaiseNotice}
        </div>
      )}

      {/* Main Classroom Layout (Left: Video Player & Tabs, Right: Live Chat) */}
      <div style={{
        flex: 1,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.8fr) minmax(340px, 1fr)',
        overflow: 'hidden'
      }}>
        {/* Left Stage */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflowY: 'auto',
          borderRight: '1px solid var(--border-color)'
        }}>
          {/* Live Video Player */}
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
              ref={videoRef}
              src={isLiveWebcamActive ? undefined : getAssetUrl(
                liveClass.streamUrl || '/uploads/video-1783335443739-730573726.mp4',
                'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
              )}
              autoPlay
              controls
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: isLiveWebcamActive ? 'cover' : 'contain'
              }}
            >
              <track kind="captions" label="Captions" />
            </video>

            {/* Live Watermark Overlay */}
            <div style={{
              position: 'absolute',
              top: '16px',
              left: '16px',
              background: 'rgba(0, 0, 0, 0.75)',
              color: '#fff',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.6px',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              pointerEvents: 'none'
            }}>
              <span style={{ 
                width: '8px', 
                height: '8px', 
                borderRadius: '50%', 
                background: isLiveWebcamActive ? '#10b981' : '#ef4444', 
                animation: 'pulse 1.2s infinite' 
              }} />
              <span>{getStreamWatermarkLabel(isLiveWebcamActive, isLive)}</span>
            </div>

            {/* Floating Live Poll Popup (When Active) */}
            <ClassroomPollOverlay
              activePoll={activePoll}
              hasVoted={hasVoted}
              isVoting={isVoting}
              selectedOptionId={selectedOptionId}
              pollError={pollError}
              onVote={submitPollVote}
            />
          </div>

          {/* Lower Stage Tabs & Content */}
          <ClassroomLowerTabs
            bottomTab={bottomTab}
            setBottomTab={setBottomTab}
            liveClass={liveClass}
            t={t}
          />
        </div>

        {/* Right Stage: Live Interactive Chat */}
        <ClassroomChatPanel
          chatMessages={chatMessages}
          chatEndRef={chatEndRef}
          chatInput={chatInput}
          setChatInput={setChatInput}
          onSendChat={handleSendChat}
          t={t}
        />
      </div>
    </div>
  );
};

export default LiveClassroom;
