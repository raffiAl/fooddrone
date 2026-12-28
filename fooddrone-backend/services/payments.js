// Simulasi pembayaran — Kontrak API Bab 7.
// Satu baris payments per percobaan (audit); percobaan gagal tidak
// mematikan transaksi — pelanggan bisa mengulang sampai berhasil.
import { randomBytes } from 'node:crypto';
import { withTransaction } from '../lib/db.js';
import { ApiError } from '../lib/errors.js';

export async function simulatePayment(userId, transactionId, body) {
  const raw = typeof body?.result === 'string' ? body.result.toLowerCase() : undefined;
  if (raw !== 'success' && raw !== 'fail') {
    throw new ApiError(422, 'VALIDATION_ERROR', "result harus 'success' atau 'fail' (tidak peka huruf besar-kecil)", {
      allowed: ['success', 'fail'],
    });
  }

  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, code, status, payment_status, total
         FROM transactions
        WHERE id = $1 AND user_id = $2
        FOR UPDATE`,
      [transactionId, userId]
    );
    const t = rows[0];
    if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

    if (t.status !== 'PENDING') {
      throw new ApiError(409, 'INVALID_STATE', `Pembayaran hanya untuk transaksi berstatus PENDING (saat ini ${t.status})`, {
        current_status: t.status,
      });
    }
    if (t.payment_status === 'PAID') {
      throw new ApiError(409, 'INVALID_STATE', 'Transaksi sudah lunas');
    }

    const ok = raw === 'success';
    const reference = `SIM-${randomBytes(6).toString('hex').toUpperCase()}`;

    const paymentRes = await client.query(
      `INSERT INTO payments
         (transaction_id, user_id, payment_method, payment_provider,
          provider_reference, amount, status, paid_at, metadata)
       VALUES ($1, $2, 'MOCK', 'fooddrone-simulator', $3, $4, $5, $6, $7)
       RETURNING id, status, amount::int4 AS amount, payment_method, payment_provider, paid_at`,
      [
        t.id,
        userId,
        reference,
        t.total,
        ok ? 'PAID' : 'FAILED',
        ok ? new Date() : null,
        JSON.stringify({ simulated: true, result: raw }),
      ]
    );

    let paymentStatus = t.payment_status; // UNPAID bila percobaan gagal
    if (ok) {
      await client.query(
        `UPDATE transactions SET payment_status = 'PAID', payment_method = 'MOCK' WHERE id = $1`,
        [t.id]
      );
      paymentStatus = 'PAID';
    }

    return {
      payment: paymentRes.rows[0],
      transaction: { id: t.id, status: t.status, payment_status: paymentStatus },
    };
  });

  return result;
}
