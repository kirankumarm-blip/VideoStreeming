import * as XLSX from 'xlsx';
import logger from '../../utils/logger';

export const REQUIRED_EXCEL_COLUMNS = [
  { key: 'firstName', label: 'First Name', keys: ['firstname', 'first name', 'first_name'] },
  { key: 'lastName', label: 'Last Name', keys: ['lastname', 'last name', 'last_name'] },
  { key: 'email', label: 'Email Address', keys: ['emailaddress', 'email address', 'email_address', 'email'] },
  { key: 'phone', label: 'Phone Number', keys: ['phonenumber', 'phone number', 'phone_number', 'mobile', 'mobilenumber', 'mobile number', 'mobile_number', 'phone'] },
  { key: 'gender', label: 'Gender', keys: ['gender'] },
  { key: 'dob', label: 'Date Of Birth', keys: ['dateofbirth', 'date of birth', 'date_of_birth', 'dob'] },
  { key: 'address', label: 'Address', keys: ['address', 'streetaddress', 'street address'] },
  { key: 'state', label: 'State', keys: ['state'] },
  { key: 'city', label: 'City', keys: ['city'] },
  { key: 'zipcode', label: 'Zipcode', keys: ['zipcode', 'zip code', 'zip_code', 'zip', 'postalcode', 'postal code', 'pincode'] },
  { key: 'password', label: 'Password', keys: ['password', 'pass', 'userpassword', 'user_password'] }
];

const ALL_MISSING_HEADERS = REQUIRED_EXCEL_COLUMNS.map((c) => c.label);

const findColumnIndices = (headerRow) => {
  const normalizedHeaders = headerRow.map((h) => String(h || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const missingHeaders = [];
  const colIndices = {};

  for (const col of REQUIRED_EXCEL_COLUMNS) {
    let foundIdx = -1;
    for (const key of col.keys) {
      const normK = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      const idx = normalizedHeaders.indexOf(normK);
      if (idx !== -1) {
        foundIdx = idx;
        break;
      }
    }
    if (foundIdx === -1) {
      missingHeaders.push(col.label);
    } else {
      colIndices[col.key] = foundIdx;
    }
  }

  return { missingHeaders, colIndices };
};

const formatExcelDobString = (rawCellVal, cellStr) => {
  if (rawCellVal instanceof Date) {
    const d = String(rawCellVal.getDate()).padStart(2, '0');
    const m = String(rawCellVal.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${rawCellVal.getFullYear()}`;
  }
  if (typeof rawCellVal === 'number' && XLSX.SSF?.parse_date_code) {
    const dateObj = XLSX.SSF.parse_date_code(rawCellVal);
    if (dateObj) {
      const d = String(dateObj.d).padStart(2, '0');
      const m = String(dateObj.m).padStart(2, '0');
      return `${d}/${m}/${dateObj.y}`;
    }
  }
  if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(cellStr)) {
    const parts = cellStr.split(/[/-]/);
    return `${String(parts[2]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}/${parts[0]}`;
  }
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(cellStr)) {
    const parts = cellStr.split(/[/-]/);
    return `${String(parts[0]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}/${parts[2]}`;
  }
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2}$/.test(cellStr)) {
    const parts = cellStr.split(/[/-]/);
    const yy = Number.parseInt(parts[2], 10);
    const y = yy <= 30 ? 2000 + yy : 1900 + yy;
    return `${String(parts[0]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}/${y}`;
  }
  return cellStr;
};

const validateExcelCell = (col, rawCellVal, excelRowNumber) => {
  const cellStr = String(rawCellVal || '').trim();
  if (!cellStr) {
    return `Row ${excelRowNumber}: '${col.label}' cell is empty.`;
  }
  if (col.key === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cellStr)) {
    return `Row ${excelRowNumber}: Invalid Email Address '${cellStr}'.`;
  }
  if (col.key === 'phone') {
    const phoneClean = cellStr.replace(/[\s\-()+]/g, '');
    if (!/^\d{10}$/.test(phoneClean)) {
      return `Row ${excelRowNumber}: Phone Number must be exactly 10 digits (Found: '${cellStr}').`;
    }
  }
  if (col.key === 'dob') {
    const formattedDob = formatExcelDobString(rawCellVal, cellStr);
    if (!/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/.test(formattedDob)) {
      return `Row ${excelRowNumber}: Date of Birth must be in DD/MM/YYYY format (e.g. 12/12/1997). Found: '${cellStr}'.`;
    }
  }
  if (col.key === 'zipcode' && !/^\d{6}$/.test(cellStr.replace(/\s/g, ''))) {
    return `Row ${excelRowNumber}: Zipcode must be exactly 6 digits (Found: '${cellStr}').`;
  }
  return null;
};

const validateExcelRows = (dataRows, colIndices) => {
  const dataErrors = [];
  dataRows.forEach((rowArr, rIdx) => {
    const isRowEmpty = rowArr.every((cell) => String(cell || '').trim() === '');
    if (isRowEmpty) return;
    const excelRowNumber = rIdx + 2;
    for (const col of REQUIRED_EXCEL_COLUMNS) {
      const errMsg = validateExcelCell(col, rowArr[colIndices[col.key]], excelRowNumber);
      if (errMsg) dataErrors.push(errMsg);
    }
  });
  return dataErrors;
};

export const parseAndValidateExcelFile = (file) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        if (!workbook.SheetNames?.length) {
          resolve({ missingHeaders: ALL_MISSING_HEADERS, dataErrors: [] });
          return;
        }
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, raw: false, defval: '' });
        if (!jsonRows?.length) {
          resolve({ missingHeaders: ALL_MISSING_HEADERS, dataErrors: [] });
          return;
        }

        const { missingHeaders, colIndices } = findColumnIndices(jsonRows[0]);
        if (missingHeaders.length > 0) {
          resolve({ missingHeaders, dataErrors: [] });
          return;
        }

        const dataErrors = validateExcelRows(jsonRows.slice(1), colIndices);
        resolve({ missingHeaders: [], dataErrors, colIndices });
      } catch (err) {
        logger.error('Error parsing Excel file:', err);
        resolve({ missingHeaders: [], dataErrors: [], colIndices: {} });
      }
    };
    reader.onerror = (err) => {
      logger.error('FileReader error while validating Excel file:', err);
      resolve({ missingHeaders: [], dataErrors: [], colIndices: {} });
    };
    reader.readAsArrayBuffer(file);
  });

export const createNormalizedExcelFile = (originalFile, colIndices) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        if (!workbook.SheetNames?.length) {
          resolve(originalFile);
          return;
        }
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, raw: false, defval: '' });
        if (!jsonRows || jsonRows.length <= 1) {
          resolve(originalFile);
          return;
        }

        const canonicalHeaders = REQUIRED_EXCEL_COLUMNS.map((col) => col.label);
        const normalizedRows = [canonicalHeaders];

        for (const rowArr of jsonRows.slice(1)) {
          if (rowArr.every((cell) => String(cell || '').trim() === '')) continue;
          const newRow = REQUIRED_EXCEL_COLUMNS.map((col) => {
            const cellIdx = colIndices[col.key];
            const cellVal = cellIdx !== undefined ? rowArr[cellIdx] : '';
            return cellVal ?? '';
          });
          normalizedRows.push(newRow);
        }

        const newWorksheet = XLSX.utils.aoa_to_sheet(normalizedRows);
        const newWorkbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(newWorkbook, newWorksheet, 'Users');

        const isCsv = (originalFile.name || '').toLowerCase().endsWith('.csv');
        const blob = isCsv
          ? new Blob([XLSX.write(newWorkbook, { bookType: 'csv', type: 'string' })], { type: 'text/csv;charset=utf-8;' })
          : new Blob([XLSX.write(newWorkbook, { bookType: 'xlsx', type: 'array' })], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });

        const fallbackName = isCsv ? 'bulk_users.csv' : 'bulk_users.xlsx';
        const mimeType = isCsv ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        resolve(new File([blob], originalFile.name || fallbackName, { type: mimeType }));
      } catch (err) {
        logger.error('Error creating normalized Excel file:', err);
        resolve(originalFile);
      }
    };
    reader.onerror = () => resolve(originalFile);
    reader.readAsArrayBuffer(originalFile);
  });

export const extractConflictItems = (data, keys = []) => {
  const targetObj = Array.isArray(data) && data.length > 0 ? data[0] : data;
  if (!targetObj || typeof targetObj !== 'object') return [];

  for (const k of keys) {
    if (Array.isArray(targetObj[k]) && targetObj[k].length > 0) {
      return targetObj[k];
    }
    if (typeof targetObj[k] === 'string' && targetObj[k].trim()) {
      return [targetObj[k].trim()];
    }
  }
  return [];
};
