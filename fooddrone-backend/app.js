// Aplikasi Express — dipakai bersama oleh server.js (lokal) dan api/index.js (Vercel).
import express from 'express';
import cors from 'cors';
import apiRoutes from './routes/index.js';
import { notFoundHandler, errorHandler } from './lib/errors.js';

const app = express();

app.disable('x-powered-by');
app.use(cors()); // prototipe tim: izinkan semua origin
app.use(express.json({ limit: '100kb' }));

// Logger sederhana untuk pengembangan lokal
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});

app.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      name: 'FoodDrone Backend API',
      stage: 'Tahap 2',
      contract_version: '1.0',
      docs: 'docs/API_CONTRACT.md',
      health: '/api/health',
    },
  });
});

app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
