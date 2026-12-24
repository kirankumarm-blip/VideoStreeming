const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SERVER_ERROR_CODES,
  ERROR_CATALOG,
  extractServerErrorCode,
  resolveCatalogErrorMessage
} = require('./errorCodes');

test('ERROR_CATALOG maps canonical error codes strictly to i18n keys without English literals', () => {
  assert.equal(ERROR_CATALOG[SERVER_ERROR_CODES.ACTIVE_USERS_ONLINE], 'errors.activeUsersOnline');
  assert.equal(ERROR_CATALOG[SERVER_ERROR_CODES.CLIENT_ACTIVE_USERS_ONLINE], 'errors.clientActiveUsersOnline');
  assert.equal(ERROR_CATALOG[SERVER_ERROR_CODES.ACCOUNT_DEACTIVATED], 'errors.accountDeactivated');

  for (const key of Object.values(ERROR_CATALOG)) {
    assert.match(key, /^errors\.[a-zA-Z]+$/, `Expected catalog value "${key}" to be an i18n key`);
  }
});

test('extractServerErrorCode prioritizes explicit server data.code and normalizes legacy statuses at boundary', () => {
  assert.equal(extractServerErrorCode({ code: 'active_users_online' }, 409), 'ACTIVE_USERS_ONLINE');
  assert.equal(extractServerErrorCode({ errorCode: 'ACCOUNT_DEACTIVATED' }, 403), 'ACCOUNT_DEACTIVATED');
  assert.equal(extractServerErrorCode({ data: { code: 'CLIENT_ACTIVE_USERS_ONLINE' } }, 409), 'CLIENT_ACTIVE_USERS_ONLINE');

  // Legacy numeric / string status bridge
  assert.equal(extractServerErrorCode({}, 310), 'ACTIVE_USERS_ONLINE');
  assert.equal(extractServerErrorCode({}, '421'), 'CLIENT_ACTIVE_USERS_ONLINE');
  assert.equal(extractServerErrorCode({ status: 430 }), 'ACCOUNT_DEACTIVATED');

  // Unknown statuses return null
  assert.equal(extractServerErrorCode({}, 500), null);
});

test('resolveCatalogErrorMessage translates mapped code via supplied i18n translator and falls back safely', () => {
  const dict = {
    'errors.activeUsersOnline': 'सक्रिय उपयोगकर्ता अभी ऑनलाइन हैं!',
    'errors.accountDeactivated': 'ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ.'
  };
  const t = (k) => dict[k] || k;

  assert.equal(
    resolveCatalogErrorMessage({ code: 'ACTIVE_USERS_ONLINE' }, t, 'Default error'),
    'सक्रिय उपयोगकर्ता अभी ऑनलाइन हैं!'
  );
  assert.equal(
    resolveCatalogErrorMessage({ code: 'ACCOUNT_DEACTIVATED' }, t, 'Default error'),
    'ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ.'
  );
  assert.equal(
    resolveCatalogErrorMessage({ code: 'UNKNOWN_CODE', message: 'Server message' }, t, 'Default error'),
    'Server message'
  );
  assert.equal(
    resolveCatalogErrorMessage({}, t, 'Default error'),
    'Default error'
  );
});
