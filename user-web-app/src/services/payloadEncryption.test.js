import { TextEncoder, TextDecoder } from 'util';
import { api, encryptPayload, decryptUrl, decryptIfNeeded } from './api';

describe('User payload encryption fail-closed behavior', () => {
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

  test('encryptPayload encrypts plaintext and round-trips through decryptUrl', () => {
    const email = 'learner@example.com';
    const encrypted = encryptPayload(email);

    expect(encrypted).toBeTruthy();
    expect(encrypted).not.toBe(email);
    expect(decryptUrl(encrypted)).toBe(email);
  });

  test('encryptPayload throws payload-encryption-failed when encoding fails', () => {
    global.btoa = jest.fn(() => {
      throw new Error('btoa failure');
    });

    expect(() => encryptPayload('learner@example.com')).toThrow('payload-encryption-failed');
  });

  test('encryptPayload throws payload-encryption-failed on non-string input', () => {
    expect(() => encryptPayload({ email: 'learner@example.com' })).toThrow('payload-encryption-failed');
  });

  test('api.auth.login blocks network request and rejects with payload-encryption-failed when encryption fails', async () => {
    global.btoa = jest.fn(() => {
      throw new Error('crypto failure');
    });

    await expect(api.auth.login('learner@example.com', 'SuperSecret123!')).rejects.toThrow(
      'payload-encryption-failed'
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('api.auth.resetPassword blocks network request and rejects with payload-encryption-failed when encryption fails', async () => {
    global.btoa = jest.fn(() => {
      throw new Error('crypto failure');
    });

    await expect(api.auth.resetPassword('learner@example.com', 'NewSecret123!')).rejects.toThrow(
      'payload-encryption-failed'
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('decryptIfNeeded does not rewrite localhost:5000 or corrupt URL paths', () => {
    const rawUrl = 'http://localhost:5000/uploads/video.mp4';
    expect(decryptIfNeeded(rawUrl)).toBe(rawUrl);

    const encrypted = encryptPayload(rawUrl);
    expect(decryptIfNeeded(encrypted)).toBe(rawUrl);

    const pathWithDoubleSlash = 'https://cdn.example.com/media//clip.mp4';
    expect(decryptIfNeeded(pathWithDoubleSlash)).toBe(pathWithDoubleSlash);
  });
});
