// Endpoint simulator Webots — Kontrak API Bab 9 (publik, tanpa header).
import { Router } from 'express';
import { listDrones, pollTask, telemetry, report } from '../services/simulator.js';

const router = Router();

// 9.1 Daftar armada — dipanggil sekali saat inisialisasi dunia Webots
router.get('/drones', async (req, res) => {
  const data = await listDrones();
  res.json({ success: true, data });
});

// 9.2 Mengambil tugas — poll tiap 2 detik per drone
router.post('/poll-task', async (req, res) => {
  const data = await pollTask(req.body);
  res.json({ success: true, data });
});

// 9.3 Telemetri — kirim tiap 1 detik selama simulasi berjalan
router.post('/telemetry', async (req, res) => {
  const data = await telemetry(req.body);
  res.json({ success: true, data });
});

// 9.4 Laporan peristiwa misi
router.post('/report', async (req, res) => {
  const data = await report(req.body);
  res.json({ success: true, data });
});

export default router;
