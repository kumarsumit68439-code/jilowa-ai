import { MongoClient, type Db } from 'mongodb';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export class Fail extends Error { constructor(public status: number, message: string) { super(message); } }
let db: Promise<Db> | undefined;
const connect = () => db ??= new MongoClient(process.env.MONGO_URI!).connect().then(async c => {
  const d = c.db('jilowa_db');
  await d.collection('web_chat_sessions').createIndex({ uid: 1, chatId: 1 }, { unique: true });
  await d.collection('user_connectors').createIndex({ uid: 1, name: 1 }, { unique: true });
  await d.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return d;
}).catch(e => { db = undefined; throw e; });

export const clean = (v: unknown, max = 100) => {
  if (typeof v !== 'string') throw new Fail(400, 'Invalid input');
  return v.replace(/[${}\[\]\0]/g, '').slice(0, max);
};
const secret = () => {
  if (!process.env.ENCRYPTION_KEY) throw new Fail(500, 'ENCRYPTION_KEY is not set');
  return createHash('sha256').update(process.env.ENCRYPTION_KEY).digest();
};
export const seal = (s: string) => {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', secret(), iv);
  const data = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
};
export const unseal = (s: string) => {
  const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
export async function guard(req: Request) {
  if (!getApps().length) initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID });
  const { uid } = await getAuth().verifyIdToken(req.headers.get('authorization')?.replace('Bearer ', '') ?? '').catch(() => { throw new Fail(401, 'Sign in again'); });
  const d = await connect();
  const r = await d.collection<{ _id: string; n: number }>('rate_limits').findOneAndUpdate({ _id: { $eq: `${uid}:${Math.floor(Date.now() / 60000)}` } },
    { $inc: { n: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 120000) } }, { upsert: true, returnDocument: 'after' });
  if (r!.n > 40) throw new Fail(429, 'Too many requests. Wait a minute.');
  return { uid, db: d };
}
export const fail = (e: unknown) => {
  if (!(e instanceof Fail)) console.error(e);
  return Response.json({ error: e instanceof Fail ? e.message : 'Server error' }, { status: e instanceof Fail ? e.status : 500 });
};
