import 'express-async-errors'; // must load before any router so async handler errors reach the error middleware
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { installRouter } from './routes/install.js';
import { telegramRouter } from './routes/telegram.js';
import { connectDb } from './store/db.js';
import { storeConfig } from './store/env.js';
import { catalogRouter } from './store/routes/catalog.js';
import { adminRouter } from './store/routes/admin.js';
import { ordersRouter } from './store/routes/orders.js';
import { accountRouter } from './store/routes/account.js';
import { staffRouter } from './store/routes/staff.js';
import { designsRouter } from './store/routes/designs.js';
import { reportsRouter } from './store/routes/reports.js';
import { siteRouter } from './store/routes/site.js';
import { shareRouter } from './store/share.js';
import { scheduleQoyodSync } from './store/qoyod-sync.js';

const app = express();
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', config.publicOrigin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-admin-secret');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use('/uploads', express.static(storeConfig.uploadDir, { maxAge: '30d', fallthrough: false }));

app.get('/api/health', (_req, res) => res.json({ ok: true, redirect: config.redirectUrl }));
app.use(shareRouter);
app.use('/api', telegramRouter);
app.use('/api', installRouter);
app.use('/api', catalogRouter);
app.use('/api', adminRouter);
app.use('/api', ordersRouter);
app.use('/api', accountRouter);
app.use('/api', staffRouter);
app.use('/api', designsRouter);
app.use('/api', reportsRouter);
app.use('/api', siteRouter);

app.use((_req, res) => res.status(404).json({ error: 'not found' }));

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  void next;
  console.error(err);
  if (!res.headersSent) res.status(500).json({ error: 'server error' });
});
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));

connectDb()
  .then(() => {
    app.listen(config.port, () => console.log(`Lighting Design API listening on ${config.port}`));
    scheduleQoyodSync();
  })
  .catch((e) => {
    console.error('Could not connect to MongoDB:', e.message);
    process.exit(1);
  });
