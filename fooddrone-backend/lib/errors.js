// Bentuk galat seragam sesuai Kontrak API Bab 2.3:
//   { "success": false, "error": { "code", "message", "details?" } }
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    },
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  // Body bukan JSON valid (dari express.json)
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: { code: 'MALFORMED_BODY', message: 'Body permintaan bukan JSON yang valid' },
    });
  }

  // Body terlalu besar
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Body permintaan terlalu besar (maksimum 100 KB)' },
    });
  }

  // Pelanggaran constraint unik dari PostgreSQL (mis. kode transaksi tabrakan)
  if (err && err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: { code: 'INVALID_STATE', message: 'Data yang sama sudah ada (konflik nilai unik)' },
    });
  }

  console.error('[fooddrone] INTERNAL:', err);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL', message: 'Kegagalan tak terduga di server' },
  });
}
