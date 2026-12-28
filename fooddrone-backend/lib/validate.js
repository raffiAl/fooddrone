// Validator kecil — semua galat validasi memakai kode VALIDATION_ERROR 422
// sesuai Kontrak API Bab 2.3.
import { ApiError } from './errors.js';

const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const invalid = (message, details) => new ApiError(422, 'VALIDATION_ERROR', message, details);

export function vUuid(value, field) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw invalid(`${field} wajib berupa UUID yang valid`);
  }
  return value;
}

export function vInt(value, field, { min = -Infinity, max = Infinity } = {}) {
  if (!Number.isInteger(value)) {
    throw invalid(`${field} wajib bilangan bulat`);
  }
  if (value < min || value > max) {
    throw invalid(`${field} harus di antara ${min} dan ${max}`, { field, value });
  }
  return value;
}

export function vNumber(value, field, { min = -Infinity, max = Infinity } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw invalid(`${field} wajib berupa angka`);
  }
  if (value < min || value > max) {
    throw invalid(`${field} harus di antara ${min} dan ${max}`, { field, value });
  }
  return value;
}

export function vString(value, field, { maxLength = 500, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw invalid(`${field} wajib diisi`);
    return null;
  }
  if (typeof value !== 'string') {
    throw invalid(`${field} wajib berupa teks`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw invalid(`${field} wajib diisi`);
    return null;
  }
  if (trimmed.length > maxLength) {
    throw invalid(`${field} maksimal ${maxLength} karakter`);
  }
  return trimmed;
}

export function vEnum(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw invalid(`${field} harus salah satu dari: ${allowed.join(', ')}`, { allowed });
  }
  return value;
}

export function vLat(value, field) {
  return vNumber(value, field, { min: -90, max: 90 });
}

export function vLng(value, field) {
  return vNumber(value, field, { min: -180, max: 180 });
}
