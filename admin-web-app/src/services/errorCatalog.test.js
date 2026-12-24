import {
  SERVER_ERROR_CODES,
  ERROR_CATALOG,
  extractServerErrorCode,
  resolveCatalogErrorMessage
} from '@xlurn/shared/errorCodes';
import { api, setSessionData } from './api';
import { translate } from '../context/LanguageContext';
import { resolveDeleteErrorMessage } from '../pages/superAdminDashboard/superAdminHelpers';

describe('Admin Error Catalog & i18n Resolution', () => {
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

  test('ERROR_CATALOG maps canonical error codes strictly to i18n keys across en, hi, kn', () => {
    expect(ERROR_CATALOG[SERVER_ERROR_CODES.ACTIVE_USERS_ONLINE]).toBe('errors.activeUsersOnline');
    expect(ERROR_CATALOG[SERVER_ERROR_CODES.CLIENT_ACTIVE_USERS_ONLINE]).toBe('errors.clientActiveUsersOnline');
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

  test('admin API resolves server error codes using active language without UI status branching', async () => {
    setSessionData({ id: 'sa1', role: 'super_admin' }, Date.now() + 3600_000, {
      accessToken: 'sa-token',
      refreshToken: 'sa-refresh'
    });
    localStorage.setItem('language', 'hi');

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 409,
        json: async () => ({
          code: 'CLIENT_ACTIVE_USERS_ONLINE',
          message: 'Fallback English message'
        })
      })
    );

    let caughtError = null;
    try {
      await api.vdclients.deleteClient('client-1');
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeTruthy();
    expect(caughtError.code).toBe('CLIENT_ACTIVE_USERS_ONLINE');
    expect(caughtError.message).toBe(translate('errors.clientActiveUsersOnline', '', 'hi'));

    const uiMsg = resolveDeleteErrorMessage(
      caughtError,
      'Failed to delete client',
      (key) => translate(key, '', 'kn')
    );
    expect(uiMsg).toBe(translate('errors.clientActiveUsersOnline', '', 'kn'));
  });

  test('boundary normalizes legacy custom statuses 310/421/430 into canonical codes for ERROR_CATALOG', () => {
    expect(extractServerErrorCode({}, 310)).toBe('ACTIVE_USERS_ONLINE');
    expect(extractServerErrorCode({}, 421)).toBe('CLIENT_ACTIVE_USERS_ONLINE');
    expect(extractServerErrorCode({}, 430)).toBe('ACCOUNT_DEACTIVATED');

    const localized = resolveCatalogErrorMessage(
      { status: 430, message: 'legacy text' },
      (key) => translate(key, '', 'kn'),
      'Fallback'
    );
    expect(localized).toBe(translate('errors.accountDeactivated', '', 'kn'));
  });
});
