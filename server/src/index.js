import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import db, { DB_CLIENT } from './config/db.js';
import { runSeed } from './db/seed.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import orderRoutes, { razorpayWebhookHandler } from './routes/orders.js';
import readerRoutes from './routes/reader.js';
import examRoutes, { purgeExpiredMockTestAttempts } from './routes/exams.js';
import adminRoutes from './routes/admin.js';
import supportRoutes from './routes/support.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
let lastBootstrapError = null;

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true
  })
);
// Razorpay webhook needs raw body before express.json() parses it
app.post('/api/orders/razorpay/webhook', express.raw({ type: 'application/json' }), razorpayWebhookHandler);
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({
      ok: true,
      database: DB_CLIENT === 'mysql' ? 'mysql-connected' : 'local-sqlite-connected',
      seedError: lastBootstrapError,
      service: 'NISE Digital Knowledge Platform API'
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      database: 'disconnected',
      dbHost: process.env.DB_HOST || 'localhost',
      error: err.message,
      seedError: lastBootstrapError
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api', orderRoutes);
app.use('/api', readerRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/support', supportRoutes);

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

async function bootstrap() {
  app.listen(PORT, () => {
    console.log(`NISE Knowledge Platform API running on port/socket ${PORT} (DB mode: ${DB_CLIENT})`);
  });

  try {
    await runSeed({ onlyIfEmpty: true });
    lastBootstrapError = null;
    // Auto-purge mock test records older than 6 months (180 days) on startup & every 24h
    await purgeExpiredMockTestAttempts().catch(() => {});
    setInterval(() => {
      purgeExpiredMockTestAttempts().catch(() => {});
    }, 24 * 60 * 60 * 1000).unref();
  } catch (err) {
    lastBootstrapError = err.message || String(err);
    console.error('Database bootstrap warning:', err);
  }
}

bootstrap();
