import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase, persistDbNow, ROOT_DIR } from './db.js';
import { attachAuth } from './middleware.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import databaseRoutes from './routes/database.js';
import libraryRoutes from './routes/library.js';
import listenTogetherRoutes from './routes/listenTogether.js';

const PORT = Number(process.env.PORT) || 3001;

await initDatabase();

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' }));
app.use(attachAuth);

// Static media files (covers & uploaded artwork)
app.use('/media', express.static(path.join(ROOT_DIR, 'server', 'media')));

// API Routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'Sonora Music', timestamp: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api', libraryRoutes);
app.use('/api', databaseRoutes);
app.use('/api', listenTogetherRoutes);

// Production frontend serving (if built)
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Terjadi kesalahan server.' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎵 Sonora server berjalan di http://0.0.0.0:${PORT}`);
});

function shutdown() {
  persistDbNow();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
