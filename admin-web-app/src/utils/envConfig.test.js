import fs from 'fs';
import path from 'path';
import {
  getConfiguredApiBaseUrl,
  getConfiguredAssetBaseUrl,
  getConfiguredWebhookBaseUrl,
  isProductionEnv
} from './envConfig';
import { getApiBaseUrl, isApiBaseUrlConfigured, validateApiConfiguration } from './apiUrl';
import { getAssetBaseUrl, getAssetUrl } from './assetUrl';
import { getBaseUrl } from '../services/api';
import logger from './logger';

describe('Centralized Environment Configuration (admin-web-app)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete window.__API_BASE_URL__;
    delete window.__ASSET_BASE_URL__;
    delete window.__WEBHOOK_BASE_URL__;
    delete window.REACT_APP_API_BASE_URL;
    delete window.VITE_API_BASE_URL;
    delete window.REACT_APP_ASSET_BASE_URL;
    delete window.VITE_ASSET_BASE_URL;
    delete window.REACT_APP_WEBHOOK_BASE_URL;
    delete window.VITE_WEBHOOK_BASE_URL;
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  test('does not use new Function() in envConfig.js, apiUrl.js, or assetUrl.js', () => {
    ['envConfig.js', 'apiUrl.js', 'assetUrl.js'].forEach((file) => {
      const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
      expect(source).not.toMatch(/new\s+Function\s*\(/);
    });
  });

  test('resolves API, asset, and webhook URLs consistently from centralized process.env in development and production', () => {
    ['development', 'production'].forEach((nodeEnv) => {
      process.env.NODE_ENV = nodeEnv;
      process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook///';
      process.env.REACT_APP_ASSET_BASE_URL = 'https://cdn.example.com///';
      process.env.REACT_APP_WEBHOOK_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';

      expect(isProductionEnv()).toBe(nodeEnv === 'production');
      expect(getConfiguredApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook///');
      expect(getApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
      expect(isApiBaseUrlConfigured()).toBe(true);
      expect(validateApiConfiguration()).toBe(true);

      expect(getConfiguredAssetBaseUrl()).toBe('https://cdn.example.com');
      expect(getAssetBaseUrl()).toBe('https://cdn.example.com');
      expect(getAssetUrl('/uploads/thumb.png')).toBe('https://cdn.example.com/uploads/thumb.png');

      expect(getConfiguredWebhookBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
      expect(getBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
    });
  });

  test('falls back to trusted window runtime configuration when env vars are unset', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    delete process.env.REACT_APP_ASSET_BASE_URL;
    delete process.env.VITE_ASSET_BASE_URL;

    window.__API_BASE_URL__ = 'http://localhost:5000/';
    window.__ASSET_BASE_URL__ = 'http://localhost:5050/';

    expect(getApiBaseUrl()).toBe('http://localhost:5000');
    expect(getAssetBaseUrl()).toBe('http://localhost:5050');
  });

  test('logs a warning instead of silently hiding invalid API configuration errors', () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});
    process.env.REACT_APP_API_BASE_URL = 'https://untrusted.invalid.example/webhook';

    expect(isApiBaseUrlConfigured()).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      'API base URL configuration check failed:',
      'Invalid API origin'
    );
  });
});
