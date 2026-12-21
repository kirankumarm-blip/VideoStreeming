import { TextEncoder, TextDecoder } from 'util';
import { api, encryptPayload, decryptIfNeeded } from './api';
import { encryptUrl, decryptUrl } from '../utils/crypto';

describe('Admin payload encryption fail-closed behavior', () => {
  const originalFetch = global.fetch;
  const originalBtoa = global.btoa;
  const originalTextEncoder = global.TextEncoder;
  const originalTextDecoder = global.TextDecoder;

  beforeAll(() => {
    if (typeof global.TextEncoder === 'undefined') {
      global.TextEncoder = TextEncoder;
    }
    if (typeof global.TextDecoder === 'undefined') {
      global.TextDecoder = TextDecoder;
    }
  });

  afterAll(() => {
    global.TextEncoder = originalTextEncoder;
    global.TextDecoder = originalTextDecoder;
  });

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    global.btoa = originalBtoa;
    jest.restoreAllMocks();
  });

  test('encryptPayload encrypts plaintext and never returns raw input', () => {
    const email = 'admin@example.com';
    const encrypted = encryptPayload(email);

    expect(encrypted).toBeTruthy();
    expect(encrypted).not.toBe(email);
    expect(decryptUrl(encrypted)).toBe(email);
  });

  test('encryptPayload throws payload-encryption-failed when encoding fails', () => {
    global.btoa = jest.fn(() => {
      throw new Error('btoa failure');
    });

    expect(() => encryptPayload('secret@example.com')).toThrow('payload-encryption-failed');
  });

  test('encryptPayload throws payload-encryption-failed on non-string input', () => {
    expect(() => encryptPayload({ email: 'secret@example.com' })).toThrow('payload-encryption-failed');
  });

  test('api.auth.login blocks network request and rejects with payload-encryption-failed when encryption fails', async () => {
    global.btoa = jest.fn(() => {
      throw new Error('crypto failure');
    });

    await expect(api.auth.login('admin@example.com', 'SuperSecret123!')).rejects.toThrow(
      'payload-encryption-failed'
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('api.auth.resetPassword blocks network request and rejects with payload-encryption-failed when encryption fails', async () => {
    global.btoa = jest.fn(() => {
      throw new Error('crypto failure');
    });

    await expect(
      api.auth.resetPassword('admin@example.com', 'reset-token', 'NewSecret123!')
    ).rejects.toThrow('payload-encryption-failed');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('encryptUrl throws payload-encryption-failed when encoding fails instead of returning plaintext', () => {
    global.btoa = jest.fn(() => {
      throw new Error('btoa failure');
    });

    expect(() => encryptUrl('https://cdn.example.com/private.mp4')).toThrow(
      'payload-encryption-failed'
    );
  });

  test('decryptIfNeeded does not rewrite localhost:5000 or alter URL hosts', () => {
    const rawUrl = 'http://localhost:5000/uploads/video.mp4';
    expect(decryptIfNeeded(rawUrl)).toBe(rawUrl);

    const encrypted = encryptPayload(rawUrl);
    expect(decryptIfNeeded(encrypted)).toBe(rawUrl);

    expect(decryptIfNeeded('/uploads/video.mp4')).toBe('/uploads/video.mp4');
  });
});
