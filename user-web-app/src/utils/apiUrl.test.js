import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ALLOWED_ORIGINS, getApiBaseUrl, isApiBaseUrlConfigured, validateApiConfiguration, validateApiOrigin, getApiConfigurationError } from './apiUrl';
import { getBaseUrl } from '../services/api';
import App from '../App';
import StudyRooms from '../pages/StudyRooms';
import { AuthProvider } from '../context/AuthContext';
import { LanguageProvider } from '../context/LanguageContext';

describe('user-web-app: API URL Configuration and Security Isolation', () => {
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
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    localStorage.setItem('server_url', 'https://attacker-controlled.site/api');
    localStorage.setItem('serverUrl', 'https://attacker-controlled.site/api');

    expect(getApiBaseUrl()).toBe('http://localhost:5000');
    expect(getApiBaseUrl()).not.toContain('attacker-controlled');
  });

  test('Security: changing localStorage.server_url does not change the destination of webhook or REST API requests', () => {
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    process.env.REACT_APP_WEBHOOK_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';

    const beforeRestUrl = getApiBaseUrl();
    const beforeWebhookUrl = getBaseUrl();

    // Attacker attempts to override API via localStorage injection
    localStorage.setItem('server_url', 'https://rogue-api.hacker.io');
    localStorage.setItem('serverUrl', 'https://rogue-api.hacker.io');

    const afterRestUrl = getApiBaseUrl();
    const afterWebhookUrl = getBaseUrl();

    expect(afterRestUrl).toBe(beforeRestUrl);
    expect(afterRestUrl).toBe('http://localhost:5000');

    expect(afterWebhookUrl).toBe(beforeWebhookUrl);
    expect(afterWebhookUrl).toBe('https://uat-02-admin-api.darpanx.com/webhook');
  });

  test('Security: validateApiOrigin enforces ALLOWED_ORIGINS allowlist and rejects untrusted or malformed origins', () => {
    expect(Array.isArray(ALLOWED_ORIGINS)).toBe(true);
    expect(ALLOWED_ORIGINS).toContain('http://localhost:5000');
    expect(ALLOWED_ORIGINS).toContain('https://uat-02-admin-api.darpanx.com');

    expect(() => validateApiOrigin('')).toThrow('Invalid API origin');
    expect(() => validateApiOrigin('not-a-valid-url')).toThrow('Invalid API origin');
    expect(() => validateApiOrigin(['javascript', 'alert(1)'].join(':'))).toThrow('Invalid API origin');
    expect(() => validateApiOrigin('https://evil-attacker.site/webhook')).toThrow('Invalid API origin');
    expect(validateApiOrigin('http://localhost:5000///')).toBe('http://localhost:5000');
  });

  test('Security: getApiBaseUrl and getBaseUrl reject untrusted API origins', () => {
    process.env.REACT_APP_API_BASE_URL = 'https://untrusted-server.evil.com/api';
    expect(() => getApiBaseUrl()).toThrow('Invalid API origin');

    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000';
    process.env.REACT_APP_WEBHOOK_BASE_URL = 'https://untrusted-webhook.evil.com/webhook';
    expect(() => getBaseUrl()).toThrow('Invalid API origin');

    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    window.__API_BASE_URL__ = 'https://untrusted-runtime.evil.com';
    expect(() => getApiBaseUrl()).toThrow('Invalid API origin');
  });

  test('Preserves required path prefixes without duplicate slashes', () => {
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000///';
    expect(getApiBaseUrl()).toBe('http://localhost:5000');
  });

  test('Returns empty string when no config is provided without crashing', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    expect(getApiBaseUrl()).toBe('');
  });

  test('getBaseUrl always returns a valid webhook base URL', () => {
    expect(getBaseUrl()).toBeTruthy();
    expect(getBaseUrl()).toContain('/webhook');
  });

  test('validateApiConfiguration enforces valid configuration and origin allowlist', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    delete process.env.VITE_API_BASE_URL;
    process.env.NODE_ENV = 'production';
    expect(() => validateApiConfiguration()).toThrow('[API Configuration Error]');

    process.env.NODE_ENV = 'development';
    process.env.REACT_APP_API_BASE_URL = 'https://evil.example.org/api';
    expect(() => validateApiConfiguration()).toThrow('Invalid API origin');
  });

  test('Direct UAT routing: always resolves directly to full configured remote API URL', () => {
    process.env.REACT_APP_WEBHOOK_BASE_URL = 'https://uat-02-admin-api.darpanx.com/webhook';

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

      process.env.REACT_APP_API_BASE_URL = 'https://api.lurnax.com';
      expect(isApiBaseUrlConfigured()).toBe(true);
      expect(getApiConfigurationError()).toBeNull();
    });

    test('App displays API Configuration Error screen when API base URL is invalid', () => {
      process.env.REACT_APP_API_BASE_URL = 'not-a-valid-url';
      render(<App />);
      expect(screen.getByTestId('api-config-error')).toBeInTheDocument();
      expect(screen.getByText('API Configuration Error')).toBeInTheDocument();
    });

    test('API-dependent screen (StudyRooms) displays configuration error and blocks fetch when URL is missing', async () => {
      delete process.env.REACT_APP_API_BASE_URL;
      delete process.env.VITE_API_BASE_URL;
      const fetchSpy = jest.spyOn(global, 'fetch');

      render(
        <LanguageProvider>
          <AuthProvider>
            <MemoryRouter>
              <StudyRooms />
            </MemoryRouter>
          </AuthProvider>
        </LanguageProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('study-rooms-config-error')).toBeInTheDocument();
      });
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });
});
