// Endpoint simulasi pembayaran — Kontrak API Bab 7.
import { Router } from 'express';
import { requireUser } from '../lib/auth.js';
import { vUuid } from '../lib/validate.js';
import { simulatePayment } from '../services/payments.js';

const router = Router();

// 7.1 POST /payments/:transactionId/simulate
router.post('/:transactionId/simulate', requireUser, async (req, res) => {
  const transactionId = vUuid(req.params.transactionId, 'transactionId');
  const data = await simulatePayment(req.userId, transactionId, req.body);
  res.json({ success: true, data });
});

export default router;
