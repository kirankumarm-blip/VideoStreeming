import logger from './logger';

function rc4(key, str) {
  const s = [];
  let j = 0;
  let x;
  let res = '';
  for (let i = 0; i < 256; i++) {
    s[i] = i;
  }
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key.codePointAt(i % key.length)) % 256;
    x = s[i];
    s[i] = s[j];
    s[j] = x;
  }
  let i = 0;
  j = 0;
  for (let y = 0; y < str.length; y++) {
    i = (i + 1) % 256;
    j = (j + s[i]) % 256;
    x = s[i];
    s[i] = s[j];
    s[j] = x;
    res += String.fromCodePoint(str.codePointAt(y) ^ s[(s[i] + s[j]) % 256]);
  }
  return res;
}

export function encryptUrl(url) {
  if (!url) return '';
  try {
    if (typeof url !== 'string') {
      throw new TypeError('URL must be a string');
    }
    const key = 'LurnAxSecretEncryptionKey2026';
    const utf8Plaintext = Array.from(new TextEncoder().encode(url), (b) => String.fromCodePoint(b)).join('');
    const encrypted = rc4(key, utf8Plaintext);
    return btoa(encrypted);
  } catch (e) {
    logger.warn('URL encryption failed:', e);
    throw new Error('payload-encryption-failed');
  }
}

export function decryptUrl(ciphertextBase64) {
  if (!ciphertextBase64) return '';
  try {
    const key = 'LurnAxSecretEncryptionKey2026';
    const decodedBytes = atob(ciphertextBase64);
    const decryptedBytes = rc4(key, decodedBytes);
    const byteArray = Uint8Array.from(decryptedBytes, (ch) => ch.codePointAt(0));
    return new TextDecoder().decode(byteArray);
  } catch (e) {
    logger.debug('URL payload is not RC4 encrypted:', e);
    return ciphertextBase64;
  }
}
