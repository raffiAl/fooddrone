// Endpoint panel merchant — Kontrak API Bab 8.
// Header x-user-id milik owner (terdaftar di merchant_users).
import { Router } from 'express';
import { requireMerchantUser } from '../lib/auth.js';
import { vUuid } from '../lib/validate.js';
import {
  listMerchantTransactions,
  acceptTransaction,
  rejectTransaction,
  readyTransaction,
} from '../services/merchant.js';

const router = Router();

router.use(requireMerchantUser);

// 8.1 Daftar pesanan merchant — query opsional: status
router.get('/transactions', async (req, res) => {
  const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
  const data = await listMerchantTransactions(req.merchantIds, status);
  res.json({ success: true, data });
});

// 8.2 Menerima pesanan
router.post('/transactions/:id/accept', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await acceptTransaction(req.userId, req.merchantIds, id);
  res.json({ success: true, data });
});

// 8.3 Menolak pesanan
router.post('/transactions/:id/reject', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await rejectTransaction(req.userId, req.merchantIds, id, req.body);
  res.json({ success: true, data });
});

// 8.4 Menandai makanan siap
router.post('/transactions/:id/ready', async (req, res) => {
  const id = vUuid(req.params.id, 'id transaksi');
  const data = await readyTransaction(req.userId, req.merchantIds, id);
  res.json({ success: true, data });
});

export default router;
