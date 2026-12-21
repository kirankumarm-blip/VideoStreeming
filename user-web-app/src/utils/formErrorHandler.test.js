import {
  generateCorrelationId,
  extractRequestId,
  isSensitiveOrTechnicalMessage,
  getSafeStatusFallback,
  sanitizeErrorMessage,
  formatDisplayErrorMessage,
  handleFormApiError
} from './formErrorHandler';

describe('formErrorHandler utility (user-web-app)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('generateCorrelationId returns a non-empty client-prefixed correlation ID', () => {
    const id = generateCorrelationId();
    expect(id).toMatch(/^client-/);
  });

  test('extractRequestId prioritizes response headers, then body ID, then client fallback', () => {
    const fromHeader = extractRequestId(
      { headers: { get: (name) => (name === 'x-request-id' ? 'srv-req-123' : null) } },
      { requestId: 'body-id' },
      'client-fallback'
    );
    expect(fromHeader).toEqual({ requestId: 'srv-req-123', isServerId: true });

    const fromBody = extractRequestId(null, { correlation_id: 'corr-456' }, 'client-fallback');
    expect(fromBody).toEqual({ requestId: 'corr-456', isServerId: true });

    const fromClient = extractRequestId(null, null, 'client-fallback');
    expect(fromClient).toEqual({ requestId: 'client-fallback', isServerId: false });
  });

  test('isSensitiveOrTechnicalMessage and sanitizeErrorMessage strip SQL, stack traces, and HTML', () => {
    expect(isSensitiveOrTechnicalMessage('SELECT * FROM users WHERE id = 1')).toBe(true);
    expect(isSensitiveOrTechnicalMessage('<html><body>502 Bad Gateway</body></html>')).toBe(true);
    expect(isSensitiveOrTechnicalMessage('Authorization: Bearer eyJ123')).toBe(true);
    expect(isSensitiveOrTechnicalMessage('Room name already exists')).toBe(false);

    expect(sanitizeErrorMessage('SELECT password FROM admins', 500, 'CreateStudyRoom')).toBe(
      'Unable to create Study Room right now. Please try again.'
    );
    expect(sanitizeErrorMessage('Error: Invalid room capacity (status: 400)', 400)).toBe(
      'Invalid room capacity'
    );
  });

  test('getSafeStatusFallback maps HTTP status codes to user-friendly messages', () => {
    expect(getSafeStatusFallback(401)).toBe('Your session has expired. Please sign in again.');
    expect(getSafeStatusFallback(403)).toBe('You do not have permission to perform this action.');
    expect(getSafeStatusFallback(409, 'CreateStudyRoom')).toBe(
      'A study room with this name or code already exists.'
    );
    expect(getSafeStatusFallback(429)).toBe('Too many requests. Please wait a moment and try again.');
  });

  test('formatDisplayErrorMessage formats Reference ID for server IDs and Client Ref for client IDs', () => {
    expect(
      formatDisplayErrorMessage({ message: 'Failed.', requestId: 'req-99', isServerId: true })
    ).toBe('Failed. Reference ID: req-99');
    expect(
      formatDisplayErrorMessage({ message: 'Failed.', requestId: 'client-99', isServerId: false })
    ).toBe('Failed. Client Ref: client-99');
  });

  test('handleFormApiError handles JSON responses, HTML error pages, and AbortError safely', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const jsonRes = {
      status: 400,
      headers: { get: (h) => (h === 'x-request-id' ? 'req-json-1' : null) },
      text: jest.fn().mockResolvedValue(JSON.stringify({ message: 'Duplicate room title' }))
    };
    const jsonResult = await handleFormApiError(jsonRes, null, { formName: 'CreateStudyRoom' });
    expect(jsonResult.status).toBe(400);
    expect(jsonResult.rawMessage).toBe('Duplicate room title');
    expect(jsonResult.displayMessage).toBe('Duplicate room title Reference ID: req-json-1');

    const htmlRes = {
      status: 502,
      headers: { get: () => null },
      text: jest.fn().mockResolvedValue('<!DOCTYPE html><html><body>Bad Gateway</body></html>')
    };
    const htmlResult = await handleFormApiError(htmlRes, null, {
      formName: 'CreateStudyRoom',
      clientCorrelationId: 'client-123'
    });
    expect(htmlResult.rawMessage).toBe('Unable to create Study Room right now. Please try again.');
    expect(htmlResult.displayMessage).toContain('Client Ref: client-123');

    const timeoutErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    const timeoutResult = await handleFormApiError(null, timeoutErr, {
      clientCorrelationId: 'client-timeout'
    });
    expect(timeoutResult.rawMessage).toBe('Request timed out. Please try again.');
    expect(errorSpy).toHaveBeenCalledTimes(3);
  });
});
