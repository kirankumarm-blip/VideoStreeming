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
  return typeof val === 'number' && !isNaN(val) && isFinite(val) && val >= 0;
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

const LiveClassroom = () => {
  const { id } = useParams();
  const sanitizeMessage = (m) => {
    if (!m || typeof m !== 'object') return null;
    let safeText = '';
    if (typeof m.text === 'string') safeText = m.text;
    else if (typeof m.text === 'object' && m.text !== null) safeText = m.text.text || m.text.message || '';
    else if (typeof m.message === 'string') safeText = m.message;
    else if (typeof m.message === 'object' && m.message !== null) safeText = m.message.text || m.message.message || '';
    else safeText = String(m.text || m.message || '');

    let safeSender = '';
    if (typeof m.sender === 'string') safeSender = m.sender;
    else if (typeof m.sender === 'object' && m.sender !== null) safeSender = m.sender.name || m.sender.username || 'Learner';
    else if (m.user && typeof m.user === 'object') safeSender = m.user.name || m.user.username || 'Learner';
    else safeSender = 'Learner';

    let safeRole = m.role || (m.user && m.user.role) || 'student';
    let safeTime = typeof m.timeStr === 'string' && m.timeStr ? m.timeStr : (typeof m.timestamp === 'string' ? m.timestamp : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

    return {
      ...m,
      id: m.id || Date.now() + Math.random(),
      sender: safeSender,
      role: safeRole,
      text: safeText,
      timeStr: safeTime
    };
  };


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
  const studentIdRef = useRef(currentUser?.id || currentUser?.userId || `u-${Math.random().toString(36).slice(2, 8)}`);

  // Helper to broadcast socket message
  const sendSocketMessage = (payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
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

  // Central handler for incoming messages from WS or BroadcastChannel
  const handleIncomingMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    try {
      if (msg.type === 'LIVE_CLASS_STATE') {
        const rawCount = msg.liveClass?.attendeesCount;
        if (isValidAttendeeCount(rawCount)) {
          setAttendeesCount(rawCount);
          setAttendeesUnavailable(false);
        } else if (rawCount === null || rawCount === undefined) {
          setAttendeesUnavailable(true);
        }
        setAttendeesLoading(false);
        setActivePoll(msg.liveClass?.activePoll || null);
        const cleanMsgs = (msg.liveClass?.chatMessages || []).map(sanitizeMessage).filter(Boolean);
        setChatMessages(cleanMsgs);
      } else if (msg.type === 'ATTENDEE_UPDATE') {
        const rawCount = msg.attendeesCount;
        if (isValidAttendeeCount(rawCount)) {
          setAttendeesCount(rawCount);
          setAttendeesUnavailable(false);
        } else if (rawCount === null || rawCount === undefined) {
          setAttendeesUnavailable(true);
        }
        setAttendeesLoading(false);
      } else if (msg.type === 'LIVE_CHAT_MESSAGE') {
        const cleanMsg = sanitizeMessage(msg.message || msg);
        if (cleanMsg) {
          setChatMessages(prev => {
            if (prev.some(m => m.id === cleanMsg.id || (m.timestamp && m.timestamp === cleanMsg.timestamp))) return prev;
            return [...prev, cleanMsg];
          });
        }
      } else if (msg.type === 'HAND_QUEUE_UPDATED') {
        if (currentUser.id) {
          const raised = (msg.handRaises || []).some(h => String(h.studentId) === String(currentUser.id));
          setIsHandRaised(raised);
        }
      } else if (msg.type === 'POLL_LAUNCHED') {
        const newPoll = msg.poll;
        if (newPoll && newPoll.id !== currentPollIdRef.current) {
          currentPollIdRef.current = newPoll.id;
          setHasVoted(false);
          setSelectedOptionId(null);
          setPollError('');
          isVotingRef.current = false;
          setIsVoting(false);
        }
        setActivePoll(newPoll);
      } else if (msg.type === 'POLL_UPDATED') {
        const updatedPoll = msg.poll;
        if (updatedPoll && updatedPoll.id !== currentPollIdRef.current) {
          currentPollIdRef.current = updatedPoll.id;
          setHasVoted(false);
          setSelectedOptionId(null);
          setPollError('');
          isVotingRef.current = false;
          setIsVoting(false);
        }
        setActivePoll(updatedPoll);
      } else if (msg.type === 'POLL_CLOSED') {
        setActivePoll(msg.poll);
      } else if (msg.type === 'CLASS_STATUS_CHANGED') {
        setLiveClass(prev => prev ? { ...prev, status: msg.status } : prev);
      } else if (msg.type === 'BROADCASTER_READY') {
        sendSocketMessage({
          type: 'REQUEST_STREAM',
          classId: id,
          studentId: studentIdRef.current
        });
      } else if (msg.type === 'WEBRTC_OFFER' && msg.offer) {
        handleReceiveOffer(msg.offer, msg.from);
      } else if (msg.type === 'WEBRTC_ICE_CANDIDATE' && msg.candidate) {
        if (peerConnectionRef.current) {
          peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch((error) => {
            logger.warn('Failed to add WebRTC ICE candidate:', error);
          });
        }
      } else if (msg.type === 'BROADCASTER_STOPPED') {
        if (peerConnectionRef.current) {
          try {
            peerConnectionRef.current.close();
          } catch (error) {
            logger.warn('Failed to close WebRTC peer connection:', error);
          }
          peerConnectionRef.current = null;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = null;
          let fallbackVideo = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
          if (liveClass?.streamUrl && liveClass.streamUrl.startsWith('http')) {
            fallbackVideo = liveClass.streamUrl;
          }
          videoRef.current.src = fallbackVideo;
          videoRef.current.play().catch((error) => {
            logger.warn('Fallback stream autoplay was prevented:', error);
          });
        }
        setIsLiveWebcamActive(false);
      }
    } catch (err) {
      logger.error('Incoming message parse error', err);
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
      logger.warn('BroadcastChannel not supported:', e);
    }
    return () => {
      try {
        broadcastChannelRef.current?.close();
      } catch (error) {
        logger.warn('Failed to close BroadcastChannel:', error);
      }
    };
  }, []);

  // Fetch initial class details with fallback support
  const fetchClassDetails = async () => {
    try {
      setLoading(true);
      setAttendeesLoading(true);
      setAttendeesUnavailable(false);
      const apiBase = getAssetBaseUrl();
      const res = await fetch(`${apiBase}/api/live-classes/${id}`);
      if (res.ok) {
        const data = await res.json();
        setLiveClass(data);

        // Validate attendee count: preserve legitimate 0, do not treat missing/null/undefined as 0
        const count = data?.attendeesCount;
        if (isValidAttendeeCount(count)) {
          setAttendeesCount(count);
          setAttendeesUnavailable(false);
        } else {
          // If count is missing or invalid, display an unavailable placeholder
          setAttendeesUnavailable(true);
        }
        setAttendeesLoading(false);

        setActivePoll(data.activePoll || null);
        const cleanMsgs = (data.chatMessages || []).map(sanitizeMessage).filter(Boolean);
        setChatMessages(cleanMsgs);

        if (data.handRaises && currentUser.id) {
          const raised = data.handRaises.some(h => String(h.studentId) === String(currentUser.id));
          setIsHandRaised(raised);
        }
        return;
      } else {
        // API response was not OK
        setAttendeesUnavailable(true);
        setAttendeesLoading(false);
      }
    } catch (err) {
      logger.warn('Backend live class unreachable, using fallback session:', err);
      // API call failed with network or runtime exception
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
    } finally {
      setLoading(false);
    }

    // Fallback: match by ID or use first session for class metadata (title, instructor, streamUrl)
    const fallback = FALLBACK_LIVE_CLASSES.find(c => c.id === id) || FALLBACK_LIVE_CLASSES[0];
    if (fallback) {
      setLiveClass(fallback);
      // When API call fails, do not silently fabricate 42 or an arbitrary attendee number
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
      setActivePoll(fallback.activePoll || null);
      const cleanMsgs = (fallback.chatMessages || []).map(sanitizeMessage).filter(Boolean);
      setChatMessages(cleanMsgs);
      setError('');
    } else {
      setAttendeesUnavailable(true);
      setAttendeesLoading(false);
      setError(t('liveClass.notFound', 'Classroom session not found or concluded.'));
    }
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
        if (videoRef.current && event.streams && event.streams[0]) {
          videoRef.current.pause();
          videoRef.current.removeAttribute('src');
          videoRef.current.srcObject = event.streams[0];
          const playPromise = videoRef.current.play();
          if (playPromise !== undefined) {
            playPromise.catch(err => {
              logger.warn('Learner play stream autoplay policy restriction, retrying muted:', err);
              if (videoRef.current) {
                videoRef.current.muted = true;
                videoRef.current.play().catch(e => console.error('Muted autoplay failed:', e));
              }
            });
          }
          setIsLiveWebcamActive(true);
        }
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
    } catch (err) {
      console.error('Error handling WebRTC offer:', err);
    }
  };

  const currentUserName = currentUser.name || currentUser.username || 'Learner';
  const liveClassStreamUrl = liveClass?.streamUrl;

  // WebSocket Connection (guarded against SecurityErrors on HTTPS)
  useEffect(() => {
    if (!id) return;

    const isHttps = window.location.protocol === 'https:';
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
    } catch (wsErr) {
      logger.warn('WebSocket could not be established:', wsErr);
    }
  }, [id, liveClassStreamUrl, currentUserName]);

  useEffect(() => {
    if (chatEndRef.current && typeof chatEndRef.current.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // Raise / Lower Hand toggle
  const toggleHandRaise = () => {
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
      const studentObj = {
        id: studentIdRef.current,
        name: currentUser?.name || currentUser?.username || 'Learner',
        role: 'student',
        avatar: '🧑‍🎓'
      };
      sendSocketMessage({
        type: 'RAISE_HAND',
        classId: id,
        user: studentObj
      });
      setIsHandRaised(true);
      setHandRaiseNotice(t('liveClass.handRaisedSuccess', '✋ Hand raised! Instructor will invite you to ask your question.'));
    }

    setTimeout(() => setHandRaiseNotice(''), 4000);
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
          setActivePoll(prev => {
            if (!prev) return prev;
            const updatedOptions = (prev.options || []).map(opt => {
              if (opt.id === optionId) {
                return { ...opt, votes: (opt.votes || 0) + 1 };
              }
              return opt;
            });
            return {
              ...prev,
              options: updatedOptions,
              totalVotes: (prev.totalVotes || 0) + 1
            };
          });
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
      } else if (res.status === 401) {
        setPollError(t('liveClass.sessionExpired', 'Your session has expired. Please sign in again.'));
      } else if (res.status === 403) {
        setPollError(t('liveClass.voteForbidden', 'You do not have permission to vote in this poll.'));
      } else if (res.status === 409) {
        // Documented duplicate-vote response
        setPollError(t('liveClass.alreadyVoted', 'You have already voted in this poll.'));
        setHasVoted(true);
      } else if (res.status >= 500) {
        setPollError(t('liveClass.pollServerError', 'Unable to record your vote right now. Please try again.'));
      } else {
        let errMsg = '';
        try {
          const errData = await res.json();
          errMsg = errData?.message || errData?.error || '';
        } catch (error) {
          logger.warn('Failed to parse poll vote error response:', error);
        }
        setPollError(errMsg || t('liveClass.voteFailed', 'Failed to submit vote. Please try again.'));
      }
    } catch (err) {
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
    if (!chatInput.trim() || !id) return;

    const chatMsg = {
      id: `chat-${Date.now()}`,
      text: chatInput.trim(),
      user: {
        id: currentUser.id || `u-${Date.now()}`,
        name: currentUser.name || currentUser.username || 'Learner',
        role: 'student',
        avatar: '🧑‍🎓'
      },
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    // Add locally immediately
    setChatMessages(prev => [...prev, chatMsg]);

    sendSocketMessage({
      type: 'LIVE_CHAT_MESSAGE',
      classId: id,
      text: chatInput.trim(),
      message: chatMsg,
      user: chatMsg.user
    });
    setChatInput('');
  };

  const copyShareLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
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
            onClick={() => navigate('/live-classes')}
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
                  LIVE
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

        {/* Right Action Tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Attendee Count Badge */}
          <div
            data-testid="attendee-badge"
            data-status={attendeesLoading ? 'loading' : attendeesUnavailable ? 'unavailable' : 'loaded'}
            aria-label={attendeesLoading ? 'Loading attendee count' : attendeesUnavailable ? 'Attendee count unavailable' : `${attendeesCount} ${t('liveClass.studentsInRoom', 'in class')}`}
            title={attendeesLoading ? 'Loading attendee count...' : attendeesUnavailable ? 'Unavailable' : `${attendeesCount} ${t('liveClass.studentsInRoom', 'in class')}`}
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

          {/* Raise Hand Button */}
          <button
            onClick={toggleHandRaise}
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

          {/* Share Classroom Button */}
          <button
            onClick={copyShareLink}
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
            />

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
              {isLiveWebcamActive 
                ? '🔴 LIVE INSTRUCTOR BROADCAST' 
                : (isLive ? 'XLURN LIVE STREAM' : 'RECORDED CLASSROOM')}
            </div>

            {/* Floating Live Poll Popup (When Active) */}
            {activePoll && activePoll.status === 'active' && (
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
                        onClick={() => submitPollVote(opt.id)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '8px',
                          background: isSelected 
                            ? 'rgba(99, 102, 241, 0.4)' 
                            : (hasVoted ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.12)'),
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
            )}
          </div>

          {/* Lower Stage Tab Controls */}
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
            ].map(tab => (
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

          {/* Lower Stage Tab Content */}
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
                  ].map((res, idx) => (
                    <div
                      key={idx}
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
        </div>

        {/* Right Stage: Live Interactive Chat */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          background: 'var(--bg-secondary)',
          overflow: 'hidden'
        }}>
          {/* Chat Header */}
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

          {/* Messages Feed */}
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
              chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: msg.role === 'instructor' 
                      ? 'rgba(99, 102, 241, 0.12)' 
                      : (msg.role === 'system' ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-primary)'),
                    borderLeft: msg.role === 'instructor' ? '3px solid #6366f1' : (msg.role === 'system' ? '3px solid #f59e0b' : 'none')
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>
                        {typeof msg.sender === 'object' ? (msg.sender?.name || 'User') : String(msg.sender || msg.user?.name || 'User')}
                      </span>
                      {(msg.role === 'instructor' || msg.user?.role === 'instructor') && (
                        <span style={{ background: '#6366f1', color: '#fff', fontSize: '10px', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          INSTRUCTOR
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                      {typeof msg.timeStr === 'string' ? msg.timeStr : ''}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {typeof msg.text === 'object' ? (msg.text?.text || msg.text?.message || JSON.stringify(msg.text)) : String(msg.text || '')}
                  </p>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input Field */}
          <form onSubmit={handleSendChat} style={{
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
      </div>
    </div>
  );
};

export default LiveClassroom;
