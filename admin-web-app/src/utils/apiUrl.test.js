import React from 'react';
import { render, screen } from '@testing-library/react';
import { ALLOWED_ORIGINS, getApiBaseUrl, isApiBaseUrlConfigured, validateApiConfiguration, validateApiOrigin, getApiConfigurationError } from './apiUrl';
import { getBaseUrl } from '../services/api';
import App from '../App';

describe('API URL Configuration and Security Isolation', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    localStorage.clear();
    delete window.__API_BASE_URL__;
    delete window.VITE_API_BASE_URL;
  });

  afterEach(() => {
    process.env = originalEnv;
    localStorage.clear();
    delete window.__API_BASE_URL__;
    delete window.VITE_API_BASE_URL;
  });

  test('Security: getApiBaseUrl strictly ignores server_url and serverUrl in localStorage', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';
    localStorage.setItem('server_url', 'https://attacker-controlled.site/api');
    localStorage.setItem('serverUrl', 'https://attacker-controlled.site/api');

    expect(getApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
    expect(getApiBaseUrl()).not.toContain('attacker-controlled');
  });

  test('Security: changing localStorage.server_url does not change the destination of API requests', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';
    const beforeUrl = getBaseUrl();

    // Attacker or rogue script attempts to redirect API traffic via localStorage
    localStorage.setItem('server_url', 'https://malicious-gateway.evil.com/webhook');
    localStorage.setItem('serverUrl', 'https://malicious-gateway.evil.com/webhook');

    const afterUrl = getBaseUrl();
    expect(afterUrl).toBe(beforeUrl);
    expect(afterUrl).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  test('Security: validateApiOrigin enforces ALLOWED_ORIGINS allowlist and rejects untrusted or malformed origins', () => {
    expect(Array.isArray(ALLOWED_ORIGINS)).toBe(true);
    expect(ALLOWED_ORIGINS).toContain('https://uat-02-admin-api.darpanx.com');

    expect(() => validateApiOrigin('')).toThrow('Invalid API origin');
    expect(() => validateApiOrigin('not-a-url')).toThrow('Invalid API origin');
    expect(() => validateApiOrigin(['javascript', 'alert(1)'].join(':'))).toThrow('Invalid API origin');
    expect(() => validateApiOrigin('https://malicious-gateway.evil.com/webhook')).toThrow('Invalid API origin');
    expect(validateApiOrigin('https://uat-02-admin-api.darpanx.com/webhook///')).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  test('Security: getApiBaseUrl and getBaseUrl reject untrusted API origins', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://malicious-gateway.evil.com/webhook';
    expect(() => getApiBaseUrl()).toThrow('Invalid API origin');
    expect(() => getBaseUrl()).toThrow('Invalid API origin');

    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    window.__API_BASE_URL__ = 'https://malicious-runtime.evil.com/webhook';
    expect(() => getApiBaseUrl()).toThrow('Invalid API origin');
  });

  test('Reads REACT_APP_API_BASE_URL from environment', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';
    expect(getApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  test('Preserves required /webhook path prefix without duplicates or missing slashes', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook///';
    expect(getApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  test('getApiBaseUrl returns empty string when no config is provided without crashing', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    expect(getApiBaseUrl()).toBe('');
  });

  test('getBaseUrl always returns a valid base URL', () => {
    expect(getBaseUrl()).toBeTruthy();
    expect(isApiBaseUrlConfigured()).toBe(true);
  });

  test('validateApiConfiguration enforces valid configuration and origin allowlist', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    process.env.NODE_ENV = 'production';
    expect(() => validateApiConfiguration()).toThrow('[API Configuration Error]');

    process.env.NODE_ENV = 'development';
    process.env.REACT_APP_API_BASE_URL = 'https://evil-admin.example.org/webhook';
    expect(() => validateApiConfiguration()).toThrow('Invalid API origin');
  });

  test('Direct UAT routing: always resolves directly to full configured remote API URL', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';

    expect(getApiBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
    expect(getBaseUrl()).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  describe('isApiBaseUrlConfigured & Configuration Guard', () => {
    test('returns false when API URL is missing, empty, or whitespace even if webhook URL is set', () => {
      delete process.env.REACT_APP_API_BASE_URL;
      delete process.env.VITE_API_BASE_URL;
      process.env.REACT_APP_WEBHOOK_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';
      expect(isApiBaseUrlConfigured()).toBe(false);

      process.env.REACT_APP_API_BASE_URL = '   ';
      expect(isApiBaseUrlConfigured()).toBe(false);
    });

    test('rejects malformed URLs and non-HTTP/HTTPS schemes', () => {
      process.env.REACT_APP_API_BASE_URL = 'not-a-valid-url';
      expect(isApiBaseUrlConfigured()).toBe(false);
      expect(getApiConfigurationError()).toMatch(/Invalid API origin/i);

      process.env.REACT_APP_API_BASE_URL = 'ftp://localhost:5000';
      expect(isApiBaseUrlConfigured()).toBe(false);

      process.env.REACT_APP_API_BASE_URL = ['javascript', 'alert(1)'].join(':');
      expect(isApiBaseUrlConfigured()).toBe(false);

      process.env.REACT_APP_API_BASE_URL = 'ws://localhost:5000';
      expect(isApiBaseUrlConfigured()).toBe(false);
    });

    test('returns true for valid HTTP and HTTPS allowlisted URLs', () => {
      process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
      expect(isApiBaseUrlConfigured()).toBe(true);
      expect(getApiConfigurationError()).toBeNull();

      process.env.REACT_APP_API_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';
      expect(isApiBaseUrlConfigured()).toBe(true);
      expect(getApiConfigurationError()).toBeNull();
    });

    test('App displays API Configuration Error screen when API base URL is invalid', () => {
      process.env.REACT_APP_API_BASE_URL = 'ftp://invalid-protocol.example.com';
      render(<App />);
      expect(screen.getByTestId('api-config-error')).toBeInTheDocument();
      expect(screen.getByText('API Configuration Error')).toBeInTheDocument();
    });
  });
});
