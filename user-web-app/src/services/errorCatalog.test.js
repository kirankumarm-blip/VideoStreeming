import { TextEncoder, TextDecoder } from 'util';
import {
  SERVER_ERROR_CODES,
  ERROR_CATALOG,
  extractServerErrorCode,
  resolveCatalogErrorMessage
} from '@xlurn/shared/errorCodes';
import { api, setTokens, setCurrentUser } from './api';
import { translate } from '../context/LanguageContext';

if (typeof global.TextEncoder === 'undefined') {
  global.TextEncoder = TextEncoder;
}
if (typeof global.TextDecoder === 'undefined') {
  global.TextDecoder = TextDecoder;
}

describe('Learner Error Catalog & i18n Resolution', () => {
  const prevApiBase = process.env.REACT_APP_API_BASE_URL;
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000/api';
    jest.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (prevApiBase === undefined) {
      delete process.env.REACT_APP_API_BASE_URL;
    } else {
      process.env.REACT_APP_API_BASE_URL = prevApiBase;
    }
    localStorage.clear();
    sessionStorage.clear();
  });

  test('ERROR_CATALOG maps canonical codes strictly to i18n keys across en, hi, kn', () => {
    expect(ERROR_CATALOG[SERVER_ERROR_CODES.ACTIVE_USERS_ONLINE]).toBe('errors.activeUsersOnline');
    expect(ERROR_CATALOG[SERVER_ERROR_CODES.ACCOUNT_DEACTIVATED]).toBe('errors.accountDeactivated');

    for (const code of Object.values(SERVER_ERROR_CODES)) {
      const i18nKey = ERROR_CATALOG[code];
      const enText = translate(i18nKey, '', 'en');
      const hiText = translate(i18nKey, '', 'hi');
      const knText = translate(i18nKey, '', 'kn');

      expect(enText).not.toBe(i18nKey);
      expect(hiText).not.toBe(i18nKey);
      expect(knText).not.toBe(i18nKey);
      expect(hiText).not.toBe(enText);
      expect(knText).not.toBe(enText);
    }
  });

  test('learner API maps ACCOUNT_DEACTIVATED via ERROR_CATALOG using active language', async () => {
    setCurrentUser({ id: 'u1', role: 'user' });
    setTokens('u-acc', 'u-ref');
    localStorage.setItem('language', 'kn');

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 403,
        text: async () =>
          JSON.stringify({
            code: 'ACCOUNT_DEACTIVATED',
            message: 'Raw backend message'
          })
      })
    );

    let caughtError = null;
    try {
      await api.auth.login('learner@xlurn.com', 'secret');
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeTruthy();
    expect({
      code: caughtError.code,
      status: caughtError.status,
      message: caughtError.message,
      fetchCalls: global.fetch.mock.calls.length
    }).toEqual({
      code: 'ACCOUNT_DEACTIVATED',
      status: 403,
      message: translate('errors.accountDeactivated', '', 'kn'),
      fetchCalls: 1
    });

    const hiMsg = resolveCatalogErrorMessage(
      caughtError,
      (key) => translate(key, '', 'hi'),
      'Fallback'
    );
    expect(hiMsg).toBe(translate('errors.accountDeactivated', '', 'hi'));
  });

  test('extractServerErrorCode prefers payload code over legacy HTTP status', () => {
    expect(extractServerErrorCode({ code: 'ACCOUNT_DEACTIVATED' }, 403)).toBe('ACCOUNT_DEACTIVATED');
    expect(extractServerErrorCode({}, 430)).toBe('ACCOUNT_DEACTIVATED');
  });
});
