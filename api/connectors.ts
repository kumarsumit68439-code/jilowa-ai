import { MongoClient } from 'mongodb';
import { guard, fail, seal, unseal, clean, Fail } from './_lib.js';

const get = async (url: string, token: string, headers: Record<string, string> = {}): Promise<any> => {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, ...headers }, redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Fail(502, `Connector returned ${r.status}`);
  return r.json();
};
const G = 'https://www.googleapis.com';
// all connectors are read-only. secret format for supabase: "https://xyz.supabase.co|KEY"
export const readers: Record<string, (s: string) => Promise<unknown>> = {
  gmail: async t => {
    const list = await get(`${G}/gmail/v1/users/me/messages?maxResults=5`, t);
    return Promise.all((list.messages ?? []).map(async (m: { id: string }) => {
      const x = await get(`${G}/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`, t);
      return { headers: x.payload.headers, snippet: x.snippet };
    }));
  },
  calendar: async t => (await get(`${G}/calendar/v3/calendars/primary/events?maxResults=10&singleEvents=true&orderBy=startTime&timeMin=${new Date().toISOString()}`, t)).items?.map((e: any) => ({ title: e.summary, start: e.start })),
  stripe: async k => {
    if (!/^(rk_|sk_test_)/.test(k)) throw new Fail(400, 'Use a restricted or test key');
    const [balance, charges, customers] = await Promise.all(['balance', 'charges?limit=5', 'customers?limit=100'].map(p => get(`https://api.stripe.com/v1/${p}`, k)));
    return { balance, charges: charges.data.map((c: any) => ({ amount: c.amount, currency: c.currency, status: c.status })), customers: `${customers.data.length}${customers.has_more ? '+' : ''}` };
  },
  vercel: async t => (await get('https://api.vercel.com/v6/deployments?limit=5', t)).deployments.map((d: any) => ({ name: d.name, state: d.state, url: d.url })),
  supabase: async s => {
    const [url, key] = s.split('|');
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !key) throw new Fail(400, 'Format: https://xyz.supabase.co|KEY');
    return { tables: Object.keys((await get(`${url}/rest/v1/`, key, { apikey: key })).definitions ?? {}) };
  },
  neon: async k => (await get('https://console.neon.tech/api/v2/projects', k)).projects?.map((p: any) => ({ name: p.name, region: p.region_id })),
  mongodb: async uri => {
    if (!/^mongodb\+srv:\/\/[^@/]+@[\w-]+(\.[\w-]+)*\.mongodb\.net(\/|\?|$)/.test(uri)) throw new Fail(400, 'Use an Atlas mongodb+srv:// URI');
    const c = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
    try { await c.connect(); return (await c.db().listCollections().toArray()).map(x => x.name); } finally { await c.close(); }
  },
};

export async function GET(req: Request) {
  try {
    const { uid, db } = await guard(req);
    return Response.json((await db.collection('user_connectors').find({ uid: { $eq: uid } }).toArray()).map(x => x.name));
  } catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try {
    const { uid, db } = await guard(req);
    const b = await req.json(), name = clean(b?.name), col = db.collection('user_connectors');
    const filter = { uid: { $eq: uid }, name: { $eq: name } };
    if (!Object.hasOwn(readers, name)) throw new Fail(400, 'Unknown connector');
    if (b.action === 'disconnect') await col.deleteOne(filter);
    else if (b.action === 'connect') {
      if (typeof b.secret !== 'string' || !b.secret || b.secret.length > 4000) throw new Fail(400, 'Invalid credential');
      await readers[name](b.secret); // save only credentials that work
      await col.updateOne(filter, { $set: { secret: seal(b.secret) } }, { upsert: true });
    } else {
      const doc = await col.findOne(filter);
      if (!doc) throw new Fail(404, 'Not connected');
      await readers[name](unseal(doc.secret));
    }
    return Response.json({ ok: true });
  } catch (e) { return fail(e); }
}
