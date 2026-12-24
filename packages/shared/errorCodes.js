/**
 * Canonical Server Error Code Registry & i18n Error Catalog shared across XLURN portals.
 *
 * Maps stable machine-readable server error codes (`data.code`) to i18n translation
 * keys instead of branching on nonstandard HTTP statuses (310/421/430) or embedding
 * hardcoded English literals in application logic.
 */

const SERVER_ERROR_CODES = Object.freeze({
  ACTIVE_USERS_ONLINE: 'ACTIVE_USERS_ONLINE',
  CLIENT_ACTIVE_USERS_ONLINE: 'CLIENT_ACTIVE_USERS_ONLINE',
  ACCOUNT_DEACTIVATED: 'ACCOUNT_DEACTIVATED'
});

const ERROR_CATALOG = Object.freeze({
  [SERVER_ERROR_CODES.ACTIVE_USERS_ONLINE]: 'errors.activeUsersOnline',
  [SERVER_ERROR_CODES.CLIENT_ACTIVE_USERS_ONLINE]: 'errors.clientActiveUsersOnline',
  [SERVER_ERROR_CODES.ACCOUNT_DEACTIVATED]: 'errors.accountDeactivated'
});

// Single boundary map translating legacy custom status codes to canonical error codes
const LEGACY_STATUS_TO_ERROR_CODE = Object.freeze({
  310: SERVER_ERROR_CODES.ACTIVE_USERS_ONLINE,
  421: SERVER_ERROR_CODES.CLIENT_ACTIVE_USERS_ONLINE,
  430: SERVER_ERROR_CODES.ACCOUNT_DEACTIVATED
});

const extractRawErrorCode = (payload) => {
  if (!payload || typeof payload !== 'object') return null;
  const candidate = payload.code || payload.errorCode || payload.error_code;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim().toUpperCase();
  }
  return null;
};

/**
 * Extracts a canonical server error code from a response payload or legacy HTTP status.
 */
const extractServerErrorCode = (payload, status) => {
  const payloadCode = extractRawErrorCode(payload);
  if (payloadCode) {
    return payloadCode;
  }

  const nestedCode = extractRawErrorCode(payload?.data) || extractRawErrorCode(payload?.response?.data);
  if (nestedCode) {
    return nestedCode;
  }

  const rawStatus = status ?? payload?.status ?? payload?.statusCode ?? payload?.response?.status;
  const numericStatus = Number(rawStatus);
  if (Number.isInteger(numericStatus) && LEGACY_STATUS_TO_ERROR_CODE[numericStatus]) {
    return LEGACY_STATUS_TO_ERROR_CODE[numericStatus];
  }

  return null;
};

/**
 * Resolves a localized user-facing error message using ERROR_CATALOG[code] + i18n translator.
 */
const resolveCatalogErrorMessage = (payloadOrErr, translateFn, fallback = '') => {
  const code = extractServerErrorCode(payloadOrErr, payloadOrErr?.status);
  const i18nKey = code ? ERROR_CATALOG[code] : null;
  if (i18nKey && typeof translateFn === 'function') {
    const translated = translateFn(i18nKey);
    if (translated && translated !== i18nKey) {
      return translated;
    }
  }
  const errMessage = typeof payloadOrErr === 'object' ? payloadOrErr?.message : null;
  return errMessage || fallback || i18nKey || '';
};

module.exports = {
  SERVER_ERROR_CODES,
  ERROR_CATALOG,
  LEGACY_STATUS_TO_ERROR_CODE,
  extractServerErrorCode,
  resolveCatalogErrorMessage
};
