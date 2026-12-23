import React from 'react';

export const SEARCH_DEBOUNCE_MS = 300;
export const SEARCH_PAGE_LIMIT = 5;
export const EMPTY_SEARCH_RESULTS = {
  courses: [],
  videos: [],
  resources: [],
  categories: [],
  total: 0,
  hasMore: false
};

const FILTER_KEY_MAP = {
  'Last 7 days': { key: 'filter.7days', fallback: 'Last 7 days' },
  'last 1 month': { key: 'filter.1month', fallback: 'Last 1 month' },
  'more than 1 month': { key: 'filter.more1month', fallback: 'More than 1 month' }
};

export const formatRecentFilterLabel = (filter, t) => {
  const entry = FILTER_KEY_MAP[filter];
  return entry ? t(entry.key, entry.fallback) : filter;
};

export const resolveUserRoleLabel = (role, t) => {
  if (role === 'super_admin') return t('admin.superTitle');
  if (role === 'admin') return t('admin.title');
  return t('nav.brand');
};

export const formatVideoTime = (seconds) => {
  if (Number.isNaN(seconds) || seconds === null || seconds === undefined) return '00:00';
  const totalSecs = Math.floor(seconds);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const highlightMatch = (text, query) => {
  if (!query || !text) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const parts = String(text).split(new RegExp(`(${escaped})`, 'gi'));
  const lowerQuery = query.toLowerCase();
  let offset = 0;
  return parts.map((part) => {
    const startOffset = offset;
    offset += part.length;
    if (part.toLowerCase() !== lowerQuery) return part;
    return (
      <strong key={`${startOffset}-${part}`} style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>
        {part}
      </strong>
    );
  });
};

export const mergeUniqueItems = (existing, incoming, keyFn) => {
  const seen = new Set(existing.map(keyFn));
  const appended = incoming.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...existing, ...appended];
};

export const mergeSearchResultsPage = (prev, payload, searchPage) => {
  const nextCourses = Array.isArray(payload.courses) ? payload.courses : [];
  const nextVideos = Array.isArray(payload.videos) ? payload.videos : [];
  const nextResources = Array.isArray(payload.resources) ? payload.resources : [];
  const nextCategories = Array.isArray(payload.categories) ? payload.categories : [];
  const nextHasMore = Boolean(payload.hasMore);

  if (searchPage <= 1) {
    const total =
      typeof payload.total === 'number'
        ? payload.total
        : nextCourses.length + nextVideos.length + nextResources.length + nextCategories.length;
    return {
      courses: nextCourses,
      videos: nextVideos,
      resources: nextResources,
      categories: nextCategories,
      total,
      hasMore: nextHasMore
    };
  }

  const courses = mergeUniqueItems(prev.courses, nextCourses, (c) => String(c.id || c.title));
  const videos = mergeUniqueItems(prev.videos, nextVideos, (v) => String(v.id || v.title));
  const resources = mergeUniqueItems(prev.resources, nextResources, (r) => String(r.id || r.fileName));
  const categories = mergeUniqueItems(prev.categories, nextCategories, (cat) =>
    String(typeof cat === 'object' ? (cat.id || cat.name || cat.title) : cat)
  );

  return {
    courses,
    videos,
    resources,
    categories,
    total: courses.length + videos.length + resources.length + categories.length,
    hasMore: nextHasMore
  };
};

const parseNotificationJson = (item) => {
  if (!item?.json) return {};
  if (typeof item.json !== 'string') return item.json;
  try {
    return JSON.parse(item.json);
  } catch (_err) {
    // Non-JSON string metadata falls back to empty object
    return {};
  }
};

const extractNotificationMessage = (item, jsonObj) => {
  const raw = item.message || jsonObj.message || item.description || jsonObj.description || '';
  if (typeof raw === 'object' && raw !== null) {
    return raw.text || raw.message || JSON.stringify(raw);
  }
  if (typeof raw === 'string') {
    return raw.replace(/^"|"$/g, '');
  }
  return String(raw || '');
};

const resolveNotificationTitle = (item, jsonObj, msgVal) => {
  const explicit = item.title || jsonObj.title || item.name || jsonObj.name;
  if (explicit) return explicit;
  return msgVal.toLowerCase().includes('course') ? 'New Course Published' : 'New Video Uploaded';
};

const resolveNotificationRead = (item, jsonObj) => {
  if (item.read !== undefined) return Boolean(item.read);
  if (jsonObj.read !== undefined) return Boolean(jsonObj.read);
  return false;
};

const DEFAULT_NOTIFICATION_TITLES = new Set(['New Video Uploaded', 'New Course Published', 'Notification']);

export const buildNormalizedNotifications = (data) => {
  let list = [];
  if (Array.isArray(data)) {
    list = data;
  } else if (data && Array.isArray(data.data)) {
    list = data.data;
  }
  return list
    .map((item, idx) => {
      const safeItem = item || {};
      const jsonObj = parseNotificationJson(safeItem);
      const msgVal = extractNotificationMessage(safeItem, jsonObj);
      const titleVal = resolveNotificationTitle(safeItem, jsonObj, msgVal);
      const dateVal = safeItem.date || jsonObj.date || safeItem.created_at || jsonObj.created_at || new Date().toISOString();
      const idVal = String(safeItem.id || jsonObj.id || safeItem.pairedItem?.item || idx);
      return {
        id: idVal,
        title: titleVal,
        message: msgVal,
        date: dateVal,
        read: resolveNotificationRead(safeItem, jsonObj)
      };
    })
    .filter((n) => {
      if (!n) return false;
      const msgStr = String(n.message || '').trim();
      const titleStr = String(n.title || '').trim();
      if (!msgStr && (!titleStr || DEFAULT_NOTIFICATION_TITLES.has(titleStr))) {
        return false;
      }
      return msgStr.length > 0 || titleStr.length > 0;
    });
};

export const formatRecentlyViewedList = (response) => {
  let list = [];
  if (Array.isArray(response)) {
    list = response;
  } else if (response?.data && Array.isArray(response.data)) {
    list = response.data;
  }
  return list.map((item, idx) => {
    const data = item?.json || item || {};
    return {
      id: data.id || item?.id || idx,
      video: {
        id: data.video_id || data.id || idx,
        title: data.title || '',
        thumbnail: data.thumbnail || '',
        video_url: data.video_url || data.videoUrl || data.url || ''
      },
      completionPercentage: Number.parseFloat(data.completion_percentage || 0),
      watchDuration: data.watch_duration || '',
      watchStatus: data.watch_status || '',
      startedAt: data.started_at || ''
    };
  });
};
