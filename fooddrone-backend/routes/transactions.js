// Endpoint transaksi pelanggan — Kontrak API Bab 6.
import { Router } from 'express';
import { requireUser } from '../lib/auth.js';
import { vUuid } from '../lib/validate.js';
import {
  createTransaction,
  listTransactions,
  getTransactionDetail,
  cancelTransaction,
  getTracking,
} from '../services/transactions.js';

const router = Router();

router.use(requireUser);

// 6.1 Membuat pesanan (checkout)
router.post('/', async (req, res) => {
  const data = await createTransaction(req.userId, req.body);
  res.status(201).json({ success: true, data });
});

// 6.2 Riwayat transaksi — query opsional: status
router.get('/', async (req, res) => {
  const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
  const data = await listTransactions(req.userId, status);
  res.json({ success: true, data });
});

// 6.5 Pelacakan — didaftarkan sebelum /:id agar tidak tertelan param
router.get('/:id/tracking', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await getTracking(req.userId, id);
  res.json({ success: true, data });
});

// 6.3 Detail transaksi
router.get('/:id', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await getTransactionDetail(req.userId, id);
  res.json({ success: true, data });
});

// 6.4 Membatalkan transaksi
router.post('/:id/cancel', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await cancelTransaction(req.userId, id, req.body);
  res.json({ success: true, data });
});

export default router;
