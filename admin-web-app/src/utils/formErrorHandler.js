/**
 * Centralized Form Error Handling & Request Tracking Utility
 * 
 * Provides robust error parsing, sanitization, request ID / correlation ID tracking,
 * safe status code fallbacks, user-friendly message formatting, and structured logging.
 */

import logger from './logger';

let fallbackCorrelationCounter = 0;

/**
 * Generate a unique client correlation ID for request tracing when the server
 * does not supply an X-Request-ID or X-Correlation-ID.
 * 
 * @returns {string} e.g. "client-7f3b8a1c-..." or fallback timestamp-based ID
 */
export const generateCorrelationId = () => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `client-${crypto.randomUUID()}`;
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint32Array(2);
      crypto.getRandomValues(bytes);
      return `client-${bytes[0].toString(36)}-${bytes[1].toString(36)}`;
    }
  } catch (e) {
    logger.warn('crypto correlation ID generation failed, falling back to monotonic ID:', e);
  }
  fallbackCorrelationCounter = (fallbackCorrelationCounter + 1) % 1679616;
  const timestamp = Date.now().toString(36);
  const seq = fallbackCorrelationCounter.toString(36).padStart(4, '0');
  return `client-${timestamp}-${seq}`;
};

const extractHeaderRequestId = (response) => {
  if (!response?.headers) return null;
  try {
    const headerId =
      response.headers.get('x-request-id') ||
      response.headers.get('X-Request-ID') ||
      response.headers.get('x-correlation-id') ||
      response.headers.get('X-Correlation-ID') ||
      response.headers.get('request-id');
    return typeof headerId === 'string' && headerId.trim() ? headerId.trim() : null;
  } catch (e) {
    logger.warn('Failed to extract request ID from response headers:', e);
    return null;
  }
};

const extractBodyRequestId = (parsedBody) => {
  if (!parsedBody || typeof parsedBody !== 'object') return null;
  const structuredId = typeof parsedBody.id === 'string' && parsedBody.id.startsWith('req') ? parsedBody.id : null;
  const bodyId =
    parsedBody.requestId ||
    parsedBody.request_id ||
    parsedBody.correlationId ||
    parsedBody.correlation_id ||
    structuredId;
  return typeof bodyId === 'string' && bodyId.trim() ? bodyId.trim() : null;
};

/**
 * Extract server-provided or client correlation request ID.
 * 
 * Checks in order:
 * 1. Response headers: x-request-id, x-correlation-id, request-id
 * 2. Response body: requestId, request_id, correlationId, correlation_id, id (if structured)
 * 3. Fallback: supplied client correlation ID or newly generated client ID
 * 
 * @param {Response} [response] - Fetch Response object
 * @param {object} [parsedBody] - Parsed response payload
 * @param {string} [clientCorrelationId] - Pre-generated client ID passed in headers
 * @returns {{ requestId: string, isServerId: boolean }}
 */
export const extractRequestId = (response, parsedBody, clientCorrelationId = null) => {
  const headerId = extractHeaderRequestId(response);
  if (headerId) {
    return { requestId: headerId, isServerId: true };
  }

  const bodyId = extractBodyRequestId(parsedBody);
  if (bodyId) {
    return { requestId: bodyId, isServerId: true };
  }

  if (typeof clientCorrelationId === 'string' && clientCorrelationId.trim()) {
    return { requestId: clientCorrelationId.trim(), isServerId: false };
  }

  return { requestId: generateCorrelationId(), isServerId: false };
};

/**
 * Patterns matching raw technical errors, database queries, stack traces, and internal file paths.
 */
const SQL_CLAUSE_SEQUENCES = [
  { leadRegex: /\bselect\s+/gi, tailRegex: /\s+from\s+/i },
  { leadRegex: /\bupdate\s+/gi, tailRegex: /\s+set\s+/i }
];

const hasSqlClauseSequence = (text) =>
  SQL_CLAUSE_SEQUENCES.some(({ leadRegex, tailRegex }) => {
    leadRegex.lastIndex = 0;
    const match = leadRegex.exec(text);
    if (!match) return false;
    return tailRegex.test(text.slice(match.index + match[0].length));
  });

const TECHNICAL_ERROR_PATTERNS = [
  /insert\s+into\s+/i,
  /delete\s+from\s+/i,
  /syntax\s+error\s+at\s+or\s+near/i,
  /relation\s+".*?"\s+does\s+not\s+exist/i,
  /column\s+".*?"\s+does\s+not\s+exist/i,
  /pg_catalog/i,
  /ora-\d{4,5}/i,
  /sqlite3?::/i,
  /sequelize/i,
  /prisma/i,
  /foreign\s+key\s+constraint/i,
  /unique\s+constraint/i,
  /null\s+value\s+in\s+column/i,
  /duplicate\s+key/i,
  /at\s+[\w$.<>]+\s+\(.*?\)/i,
  /\bat\s+(?:file:\/\/|[a-z]:\\|\/).*?:\d+:\d+/i,
  /node_modules/i,
  /webpack:\/\//i,
  /bearer\s+[a-z0-9._-]+/i,
  /<!doctype\s+html/i,
  /<html[\s\S]*?>/i,
  /<body[\s\S]*?>/i
];

/**
 * Checks if a message string contains internal or sensitive technical details.
 * 
 * @param {string} text 
 * @returns {boolean}
 */
export const isSensitiveOrTechnicalMessage = (text) => {
  if (!text || typeof text !== 'string') return false;
  return hasSqlClauseSequence(text) || TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(text));
};

const pickContextMessage = (isStudyRoom, studyMsg, defaultMsg) => (isStudyRoom ? studyMsg : defaultMsg);

const STATUS_FALLBACK_TABLE = {
  400: ['Unable to create Study Room. Please check the entered details.', 'Unable to process request. Please check the entered details.'],
  422: ['Unable to create Study Room. Please check the entered details.', 'Unable to process request. Please check the entered details.'],
  401: ['Your session has expired. Please sign in again.', 'Your session has expired. Please sign in again.'],
  403: ['You do not have permission to perform this action.', 'You do not have permission to perform this action.'],
  404: ['Study room service was not found. Please try again later.', 'Requested resource was not found.'],
  409: ['A study room with this name or code already exists.', 'A resource with these details already exists.'],
  429: ['Too many requests. Please wait a moment and try again.', 'Too many requests. Please wait a moment and try again.'],
  500: ['Unable to create Study Room right now. Please try again.', 'Unable to complete request right now. Please try again.'],
  502: ['Unable to create Study Room right now. Please try again.', 'Unable to complete request right now. Please try again.'],
  503: ['Unable to create Study Room right now. Please try again.', 'Unable to complete request right now. Please try again.'],
  504: ['Unable to create Study Room right now. Please try again.', 'Unable to complete request right now. Please try again.']
};

/**
 * Get safe, user-friendly fallback error messages based on HTTP status code.
 * 
 * @param {number} status 
 * @param {string} [formContext] - Context name e.g. "CreateStudyRoom"
 * @returns {string}
 */
export const getSafeStatusFallback = (status, formContext = '') => {
  const isStudyRoom = Boolean(formContext?.toLowerCase().includes('studyroom'));
  const entry = STATUS_FALLBACK_TABLE[status];
  if (entry) {
    return pickContextMessage(isStudyRoom, entry[0], entry[1]);
  }
  if (status >= 500) {
    return pickContextMessage(
      isStudyRoom,
      'Unable to create Study Room right now. Please try again.',
      'Unable to complete request right now. Please try again.'
    );
  }
  return pickContextMessage(
    isStudyRoom,
    'Unable to create Study Room. Please check the entered details.',
    'Unable to complete request. Please try again.'
  );
};

const stripTrailingStatusCode = (value) => {
  const match = /\(status:\s*\d+\)$/i.exec(value);
  return match ? value.slice(0, match.index).trimEnd() : value;
};

/**
 * Sanitize error message: strips database queries, stack traces, paths, and HTML,
 * returning a clean learner-safe message.
 * 
 * @param {string} rawMessage - Message from server or error object
 * @param {number} [status] - HTTP status code
 * @param {string} [formContext] - Context name
 * @returns {string}
 */
export const sanitizeErrorMessage = (rawMessage, status = 0, formContext = '') => {
  if (!rawMessage || typeof rawMessage !== 'string' || !rawMessage.trim()) {
    return getSafeStatusFallback(status, formContext);
  }

  const trimmed = rawMessage.trim();

  // If message contains internal technical leakages or HTML, substitute with safe fallback
  if (isSensitiveOrTechnicalMessage(trimmed)) {
    return getSafeStatusFallback(status, formContext);
  }

  // Remove trailing internal error codes if present, but keep human text
  const clean = stripTrailingStatusCode(trimmed.replace(/^Error:\s*/i, '')).trim();

  return clean || getSafeStatusFallback(status, formContext);
};

/**
 * Format error message with request ID for user-facing display.
 * Server-verified IDs are displayed as "Reference ID: <ID>".
 * Client-generated correlation IDs are displayed as "Client Ref: <ID>".
 * 
 * @param {object} params
 * @param {string} params.message
 * @param {string} [params.requestId]
 * @param {boolean} [params.isServerId]
 * @returns {string}
 */
export const formatDisplayErrorMessage = ({ message, requestId, isServerId = true }) => {
  const baseMessage = (message || 'An error occurred. Please try again.').trim();
  if (!requestId) {
    return baseMessage;
  }
  const label = isServerId ? 'Reference ID:' : 'Client Ref:';
  return `${baseMessage} ${label} ${requestId}`;
};

/**
 * Log structured error information to console without leaking sensitive credentials or passwords.
 * 
 * @param {object} params
 * @param {string} params.form - Form name (e.g. "CreateStudyRoom")
 * @param {string} [params.requestId] - Request or correlation ID
 * @param {number|string} [params.status] - HTTP status code
 * @param {string} params.message - Sanitized error message
 */
export const logFormError = ({ form = 'Form', requestId = 'N/A', status = 'N/A', message = 'Error' }) => {
  try {
    console.error('Form submission failed', {
      form,
      requestId,
      status,
      message,
      timestamp: new Date().toISOString()
    });
  } catch (e) {
    logger.warn('console.error unavailable while logging form error:', e);
  }
};

const parseErrorResponseBody = async (response) => {
  try {
    const text = await response.text();
    if (!text?.trim()) {
      return { parsedBody: null, rawMessage: '' };
    }
    try {
      const parsedBody = JSON.parse(text);
      const rawMessage =
        parsedBody.message ||
        parsedBody.error ||
        parsedBody.detail ||
        parsedBody.msg ||
        (typeof parsedBody === 'string' ? parsedBody : '');
      return { parsedBody, rawMessage };
    } catch (_jsonErr) {
      // Non-JSON responses (such as HTML gateways or plain text) fall back to the raw response text
      return { parsedBody: null, rawMessage: text };
    }
  } catch (readErr) {
    logger.warn('Failed to read error response body text:', readErr);
    return { parsedBody: null, rawMessage: '' };
  }
};

/**
 * Unified async helper for handling form API errors.
 * Safely parses JSON / non-JSON responses, extracts request IDs, sanitizes error messages,
 * formats learner display messages, and logs structured error details.
 * 
 * @param {Response|null} response - Fetch Response object if available
 * @param {Error|null} error - Caught JavaScript/Network error if thrown
 * @param {object} options
 * @param {string} [options.formName="CreateStudyRoom"]
 * @param {string} [options.clientCorrelationId]
 * @returns {Promise<{
 *   displayMessage: string,
 *   rawMessage: string,
 *   requestId: string,
 *   isServerId: boolean,
 *   status: number,
 *   payload: any
 * }>}
 */
export const handleFormApiError = async (response, error = null, options = {}) => {
  const { formName = 'CreateStudyRoom', clientCorrelationId = null } = options;

  let status = 0;
  let parsedBody = null;
  let rawMessage = '';

  if (response) {
    status = response.status || 0;
    const bodyResult = await parseErrorResponseBody(response);
    parsedBody = bodyResult.parsedBody;
    rawMessage = bodyResult.rawMessage;
  } else if (error) {
    rawMessage = error.name === 'AbortError'
      ? 'Request timed out. Please try again.'
      : 'Network error. Please check your internet connection and try again.';
  }

  // Extract or generate request ID
  const { requestId, isServerId } = extractRequestId(response, parsedBody, clientCorrelationId);

  // Sanitize message
  const sanitizedMessage = sanitizeErrorMessage(rawMessage, status, formName);

  // Format learner display string
  const displayMessage = formatDisplayErrorMessage({
    message: sanitizedMessage,
    requestId,
    isServerId
  });

  // Structured logging
  logFormError({
    form: formName,
    requestId,
    status: status || (error ? 'NETWORK_ERROR' : 'UNKNOWN'),
    message: sanitizedMessage
  });

  return {
    displayMessage,
    rawMessage: sanitizedMessage,
    requestId,
    isServerId,
    status,
    payload: parsedBody
  };
};
