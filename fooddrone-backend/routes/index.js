// Router utama — seluruh endpoint Tahap 2 (Kontrak Bab 2.5) + health check.
import { Router } from 'express';
import { query } from '../lib/db.js';
import catalogRoutes from './catalog.js';
import transactionRoutes from './transactions.js';
import paymentRoutes from './payments.js';
import merchantRoutes from './merchant.js';
import simulatorRoutes from './simulator.js';

const router = Router();

// Utilitas (bukan bagian kontrak) — memastikan server + database hidup
router.get('/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({
      success: true,
      data: { status: 'ok', database: 'connected', time: new Date().toISOString() },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: { code: 'INTERNAL', message: 'Database tidak terhubung — periksa DATABASE_URL' },
    });
  }
});

router.use('/merchants', catalogRoutes);
router.use('/transactions', transactionRoutes);
router.use('/payments', paymentRoutes);
router.use('/merchant', merchantRoutes);
router.use('/simulator', simulatorRoutes);

export default router;
