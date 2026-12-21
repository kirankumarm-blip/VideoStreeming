/**
 * assetUrl.js - Centralized Asset URL Utility
 * Resolves video thumbnails, avatars, resources, and video stream URLs
 * based on environment configuration (Vite & Webpack/CRA).
 */

import { getConfiguredAssetBaseUrl } from './envConfig';

export const getAssetBaseUrl = () => getConfiguredAssetBaseUrl();

/**
 * Transforms an asset path into a fully qualified environment-based URL.
 * - Preserves absolute HTTP/HTTPS URLs.
 * - Preserves blob: and data: URLs.
 * - Handles relative paths and avoids duplicate slashes.
 * - Preserves query parameters.
 * - Rejects unsupported URI schemes (e.g. javascript:, ftp:).
 * - Avoids hardcoded localhost fallbacks.
 *
 * @param {string} path - The asset path, relative or absolute.
 * @param {string} [fallbackUrl=''] - Optional fallback URL when path is empty or invalid.
 * @returns {string} - The resolved asset URL or fallback.
 */
export const getAssetUrl = (path, fallbackUrl = '') => {
  if (!path || typeof path !== 'string' || !path.trim()) {
    return fallbackUrl;
  }

  const trimmed = path.trim();

  // Preserve valid absolute HTTP/HTTPS URLs
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // Preserve valid blob: and data: URLs
  if (/^(blob:|data:)/i.test(trimmed)) {
    return trimmed;
  }

  // Reject unsupported / dangerous URL schemes (e.g. javascript:, file:, ftp:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return fallbackUrl;
  }

  const baseUrl = getAssetBaseUrl();
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleanPath = normalized.replace(/^([^?#]+)/, (pathname) => pathname.replace(/\/+/g, '/'));

  if (!baseUrl) {
    // If no asset base URL is configured in environment, return relative path
    return cleanPath;
  }

  return `${baseUrl}${cleanPath}`;
};

/**
 * Resolves a lesson video source from an API video object (or raw URL string)
 * and optional offline blob URL through a single consistent URL-handling path.
 * Never substitutes hardcoded sample/fallback media when a URL is missing or invalid.
 *
 * @param {object|string|null|undefined} videoOrUrl - API video object or raw video URL.
 * @param {string} [offlineBlobUrl=''] - Optional offline Blob URL if saved locally.
 * @returns {string} - Resolved playable URL, or empty string if unavailable/invalid.
 */
export const resolveVideoUrl = (videoOrUrl, offlineBlobUrl = '') => {
  if (typeof offlineBlobUrl === 'string' && offlineBlobUrl.trim()) {
    const resolvedOffline = getAssetUrl(offlineBlobUrl.trim());
    if (resolvedOffline) {
      return resolvedOffline;
    }
  }

  let rawUrl = '';
  if (typeof videoOrUrl === 'string') {
    rawUrl = videoOrUrl;
  } else if (videoOrUrl && typeof videoOrUrl === 'object') {
    rawUrl =
      videoOrUrl.videoUrl ||
      videoOrUrl.video_url ||
      videoOrUrl.streamUrl ||
      videoOrUrl.stream_url ||
      videoOrUrl.url ||
      '';
  }

  if (typeof rawUrl !== 'string') {
    return '';
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === '#' || trimmed === 'null' || trimmed === 'undefined') {
    return '';
  }

  // Only allow video data URIs if data: scheme is passed
  if (/^data:/i.test(trimmed) && !/^data:video\//i.test(trimmed)) {
    return '';
  }

  return getAssetUrl(trimmed);
};

export default getAssetUrl;
