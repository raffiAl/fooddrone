// Entry point Vercel (serverless function).
// vercel.json me-rewrite seluruh path ke fungsi /api ini; Express tetap
// menerima path asli (mis. /api/transactions) sehingga routing tidak berubah
// antara lokal dan produksi.
import app from '../app.js';

export default app;
