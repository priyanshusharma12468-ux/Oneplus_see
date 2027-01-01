import express from 'express';
import rateLimit from 'express-rate-limit';
import releases, { authorize } from '../server/src/routes/releases.js';
import { authMiddleware } from '../server/src/middleware/auth.middleware.js';
import { getSupabaseAdmin } from '../server/src/config/supabase.js';
import { errorMiddleware } from '../server/src/middleware/error.middleware.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(rateLimit({ windowMs: 60000, limit: 60 }));
app.use(express.json({ limit: '32kb' }));
app.get(
  '/api/releases/overview',
  (req, res, next) => {
    if (!req.headers.authorization?.startsWith('Bearer ')) return res.sendStatus(401);
    next();
  },
  authMiddleware,
  async (req, res, next) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      authorize(req);
      const db = getSupabaseAdmin();
      const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1));
      const [{ data, error }, devices] = await Promise.all([
        db.auth.admin.listUsers({ page, perPage: 100 }),
        db
          .from('application_versions')
          .select('platform,seen_at,health')
          .order('seen_at', { ascending: false })
          .limit(1000),
      ]);
      if (error || devices.error) throw Error('Overview unavailable');
      res.json({
        total: data.total,
        next: data.nextPage,
        users: data.users.map((u) => ({
          email: u.email,
          joined: u.created_at,
          last: u.last_sign_in_at,
          verified: !!u.email_confirmed_at,
        })),
        devices: devices.data.map((d) => ({
          platform: d.platform,
          seen: d.seen_at,
          scans: Number(d.health?.scans) || 0,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);
app.use(
  '/api/releases',
  (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.path === '/check' || !req.headers.authorization?.startsWith('Bearer '))
      return res.sendStatus(401);
    if (
      req.method === 'POST' &&
      !['create', 'build', 'test', 'approve', 'pause', 'fail', 'recover', 'cancel', 'archive'].includes(
        req.body?.op,
      )
    ) {
      return res.status(403).json({ error: { message: 'Publishing is disabled.' } });
    }
    next();
  },
  releases,
);
app.use(errorMiddleware);
export default app;
