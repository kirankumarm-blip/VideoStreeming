/**
 * Universal Date & Time Formatter
 * Converts ISO 8601 strings, UNIX timestamps, SQL datetimes, or Date objects
 * into clean, consistent, human-readable date strings (e.g. "23 Nov 2026, 08:22 AM").
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FORMATTED_DATE_REGEX = /^\d{1,2}\s+[a-z]{3}\s+\d{4}$/i;
const FORMATTED_DATETIME_REGEX = /^\d{1,2}\s+[a-z]{3}\s+\d{4},\s+\d{1,2}:\d{2}(?:\s*(?:am|pm))?$/i;
const MISSING_DATE_VALUES = new Set(['N/A', 'null', 'undefined', 'None']);

const isAlreadyFormattedDate = (trimmed) =>
  FORMATTED_DATE_REGEX.test(trimmed) || FORMATTED_DATETIME_REGEX.test(trimmed);

const parseDateInput = (input) => {
  if (input instanceof Date) return input;
  if (typeof input === 'number') return new Date(input);
  if (typeof input !== 'string') return null;

  const num = Number(input);
  const isNumericTimestamp =
    !Number.isNaN(num) && input.length >= 10 && !input.includes('-') && !input.includes('/') && !input.includes(':');
  return new Date(isNumericTimestamp ? num : input);
};

export function formatDate(input, options = {}) {
  if (!input || MISSING_DATE_VALUES.has(input)) {
    return 'N/A';
  }

  // If already formatted like "23 Nov 2026, 08:22 AM" or "23 Nov 2026"
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (isAlreadyFormattedDate(trimmed)) {
      return trimmed;
    }
  }

  const d = parseDateInput(input);
  if (!d || Number.isNaN(d.getTime())) {
    return String(input || 'N/A');
  }

  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();

  const isDateOnly = options.dateOnly || (
    typeof input === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
  );

  if (isDateOnly) {
    return `${day} ${month} ${year}`;
  }

  const rawHours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const hours12 = (rawHours % 12) || 12;
  const hoursStr = String(hours12).padStart(2, '0');

  return `${day} ${month} ${year}, ${hoursStr}:${minutes} ${ampm}`;
}

export function formatTime(input) {
  if (!input) return '';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  const rawHours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const hours12 = (rawHours % 12) || 12;
  const hoursStr = String(hours12).padStart(2, '0');
  return `${hoursStr}:${minutes} ${ampm}`;
}

/**
 * Validates that dobStr is in valid YYYY-MM-DD format,
 * represents a real calendar date (e.g. not Feb 30),
 * year is between 1900 and current year, and is not in the future.
 */
export function isValidDob(dobStr) {
  try {
    if (!dobStr || typeof dobStr !== 'string') return false;
    const trimmed = dobStr.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(trimmed);
    if (!match) return false;
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);
    if (year < 1900) return false;
    const now = new Date();
    if (year > now.getFullYear()) return false;
    if (month < 1 || month > 12) return false;
    const daysInMonth = new Date(year, month, 0).getDate();
    if (day < 1 || day > daysInMonth) return false;
    const dateObj = new Date(year, month - 1, day);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (dateObj > today) return false;
    return true;
  } catch (e) {
    // Unexpected parsing or calendar check errors mean the DOB input is invalid
    return false;
  }
}

/**
 * Returns original YYYY-MM-DD string without timezone conversion,
 * or null if invalid / empty.
 */
export function formatDobForSubmission(rawDob) {
  if (!rawDob) return null;
  const str = String(rawDob).trim();
  const dateOnly = str.includes('T') ? str.split('T')[0] : str;
  if (!isValidDob(dateOnly)) return null;
  return dateOnly;
}

export default formatDate;
