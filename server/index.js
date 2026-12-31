import express from 'express';
import helmet from 'helmet';
import { Readable } from 'node:stream';
import path from 'node:path';
import * as chat from '../api/chat.ts';
import * as connectors from '../api/connectors.ts';

const APP = "default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.googleusercontent.com; connect-src 'self' https://*.googleapis.com; frame-src 'self' https://*.firebaseapp.com; object-src 'none'; base-uri 'none'";
const PREVIEW = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https:; img-src https: data: blob:; font-src https:; connect-src https:";
const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' } }));
app.use(express.text({ type: 'application/json', limit: '64kb' }));
for (const [route, mod] of Object.entries({ chat, connectors })) app.all('/api/' + route, async (req, res) => {
  const handler = ['GET', 'POST', 'DELETE'].includes(req.method) && mod[req.method];
  if (!handler) return res.sendStatus(405);
  const r = await handler(new Request('http://local' + req.originalUrl, { method: req.method, headers: req.headers, body: req.method === 'POST' ? String(req.body) : undefined }));
  res.status(r.status);
  r.headers.forEach((v, k) => res.setHeader(k, v));
  if (r.body) Readable.fromWeb(r.body).pipe(res); else res.end();
});
app.use((req, res, next) => { res.setHeader('Content-Security-Policy', req.path === '/preview.html' ? PREVIEW : APP); if (req.path === '/preview.html') res.removeHeader('X-Frame-Options'); next(); });
app.use(express.static(path.resolve('dist')));
app.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
app.listen(process.env.PORT || 3001, () => console.log('Jilowa server running'));
