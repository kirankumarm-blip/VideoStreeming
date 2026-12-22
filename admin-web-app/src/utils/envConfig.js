/**
 * envConfig.js - Centralized Environment Configuration
 *
 * Uses static process.env references compatible with Create React App / Webpack
 * DefinePlugin compile-time substitution and Jest runtime overrides, with trusted
 * window runtime fallbacks. Avoids dynamic code evaluation (new Function / eval).
 */

import logger from './logger';

const normalizeString = (value) => (typeof value === 'string' ? value.trim() : '');

const stripTrailingSlashes = (value) => {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') {
    end -= 1;
  }
  return value.slice(0, end);
};

export const isProductionEnv = () => {
  try {
    return process.env.NODE_ENV === 'production';
  } catch (error) {
    logger.warn('Failed to determine NODE_ENV from process.env:', error);
    return false;
  }
};

export const getConfiguredApiBaseUrl = () => {
  let url = '';

  try {
    url = process.env.REACT_APP_API_BASE_URL || process.env.VITE_API_BASE_URL || '';
  } catch (error) {
    logger.warn('Failed to read API base URL from process.env:', error);
  }

  if (!normalizeString(url) && typeof window !== 'undefined') {
    url = window.__API_BASE_URL__ || window.REACT_APP_API_BASE_URL || window.VITE_API_BASE_URL || '';
  }

  return normalizeString(url);
};

export const getConfiguredAssetBaseUrl = () => {
  let url = '';

  try {
    url = process.env.REACT_APP_ASSET_BASE_URL || process.env.VITE_ASSET_BASE_URL || '';
  } catch (error) {
    logger.warn('Failed to read asset base URL from process.env:', error);
  }

  if (!normalizeString(url) && typeof window !== 'undefined') {
    url = window.__ASSET_BASE_URL__ || window.REACT_APP_ASSET_BASE_URL || window.VITE_ASSET_BASE_URL || '';
  }

  return stripTrailingSlashes(normalizeString(url));
};

export const getConfiguredWebhookBaseUrl = () => {
  let url = '';

  try {
    const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || process.env.VITE_API_BASE_URL || '';
    url =
      process.env.REACT_APP_WEBHOOK_BASE_URL ||
      process.env.VITE_WEBHOOK_BASE_URL ||
      (apiBaseUrl.includes('/webhook') ? apiBaseUrl : '');
  } catch (error) {
    logger.warn('Failed to read webhook base URL from process.env:', error);
  }

  if (!normalizeString(url) && typeof window !== 'undefined') {
    url = window.__WEBHOOK_BASE_URL__ || window.REACT_APP_WEBHOOK_BASE_URL || window.VITE_WEBHOOK_BASE_URL || '';
  }

  return normalizeString(url);
};
