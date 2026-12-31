import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MongoClient } from 'mongodb';

const HF_BASE = 'https://' + 'sumit-orp-own-ai-engine.hf.space/gradio_api/call';
const ALLOWED_MODELS = new Set(['ultragods-0.1s', 'Sonnet-0.1', 'sonnet-0.1', 'hyper-1s', 'god-20b']);

let cachedClient: MongoClient | null = null;
async function getDb() {
  try {
    const uri = (process.env.MONGO_URI || '').replace(/^["']|["']$/g, '').trim();
    if (!uri || !uri.startsWith('mongodb')) return null;
    if (!cachedClient) {
      cachedClient = new MongoClient(uri, { serverSelectionTimeoutMS: 2500, connectTimeoutMS: 2500 });
      await cachedClient.connect();
    }
    return cachedClient.db(process.env.DB_NAME || 'jilowa_db');
  } catch {
    return null;
  }
}

function sanitize(val: unknown, maxLen = 800): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\$\{\}\[\]\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, maxLen);
}

function decodeFirebaseUid(idToken: string): string {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return '';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return sanitize(payload.user_id || payload.sub || '', 64);
  } catch {
    return '';
  }
}

async function callGradio(endpoint: string, args: unknown[]) {
  const r1 = await fetch(`${HF_BASE}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: args })
  });
  if (!r1.ok) throw new Error(`Engine HTTP ${r1.status}`);
  const j1 = await r1.json();
  if (!j1?.event_id) throw new Error('No event_id returned');

  const r2 = await fetch(`${HF_BASE}/${endpoint}/${j1.event_id}`);
  const txt = await r2.text();
  for (const line of txt.split('\n')) {
    if (line.startsWith('data: ')) {
      const outer = JSON.parse(line.slice(6));
      if (!Array.isArray(outer) || outer[0] == null) {
        throw new Error("Neural engine is still loading weights (~20s). Please try again.");
      }
      return typeof outer[0] === 'string' ? JSON.parse(outer[0]) : outer[0];
    }
  }
  throw new Error('Empty engine response');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const authHeader = req.headers.authorization || '';
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const idToken = sanitize(body.idToken || authHeader.replace('Bearer ', ''), 2500);
  const uid = decodeFirebaseUid(idToken);
  const db = await getDb();
  const sessionsCol = db ? db.collection('web_chat_sessions') : null;

  // 1. GET: Returns Msg[] if ?id=... is provided, otherwise returns { chatId, title }[] array
  if (req.method === 'GET') {
    const queryId = sanitize(String(req.query.id || ''), 64);
    if (!uid || !sessionsCol) {
      return res.status(200).json([]);
    }
    try {
      if (queryId) {
        const doc = await sessionsCol.findOne({ uid: { $eq: uid }, chatId: { $eq: queryId } }, { projection: { _id: 0 } });
        return res.status(200).json(Array.isArray(doc?.messages) ? doc.messages : []);
      }
      const list = await sessionsCol
        .find({ uid: { $eq: uid } }, { projection: { _id: 0, chatId: 1, title: 1 } })
        .sort({ at: -1 })
        .limit(30)
        .toArray();
      return res.status(200).json(Array.isArray(list) ? list : []);
    } catch {
      return res.status(200).json([]);
    }
  }

  // 2. DELETE: Delete saved chat session
  if (req.method === 'DELETE') {
    const sid = sanitize(String(req.query.sessionId || req.query.id || body.chatId || ''), 64);
    if (uid && sid && sessionsCol) {
      try { await sessionsCol.deleteOne({ uid: { $eq: uid }, chatId: { $eq: sid } }); } catch {}
    }
    return res.status(200).json({ status: 'deleted' });
  }

  // 3. POST: Stream NDJSON lines ({ step }, { delta }, { meta }) matching Chat.tsx reader!
  if (req.method === 'POST') {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');

    const writeEvent = (obj: unknown) => {
      res.write(JSON.stringify(obj) + '\n');
    };

    try {
      const prompt = sanitize(body.prompt, 800);
      const rawM = String(body.model || ''); const model = rawM.toLowerCase() === 'sonnet-0.1' ? 'Sonnet-0.1' : (ALLOWED_MODELS.has(rawM) ? rawM : 'ultragods-0.1s');
      const chatId = sanitize(body.chatId || `chat_${Date.now()}`, 64);
      const activeTools: string[] = Array.isArray(body.tools) ? body.tools.map((t: unknown) => sanitize(t, 32)).filter(Boolean) : [];

      if (!prompt) {
        writeEvent({ error: 'Prompt cannot be empty.' });
        return res.end();
      }
      if (!idToken) {
        writeEvent({ error: 'Session expired. Please sign out and sign in again.' });
        return res.end();
      }

      // Step 1: Auto-connect to Developer Console
      writeEvent({ step: { id: 'auth', label: 'Developer Console · Syncing API key', status: 'running', ms: 0 } });
      const tAuth = Date.now();
      const conn = await callGradio('auto_connect', [idToken]);
      if (conn?.error) {
        writeEvent({ step: { id: 'auth', label: 'Developer Console · Sync failed', status: 'error', ms: Date.now() - tAuth } });
        writeEvent({ error: conn.error });
        return res.end();
      }
      const apiKey = conn.api_key;
      writeEvent({ step: { id: 'auth', label: 'Developer Console · Connected', status: 'done', ms: Date.now() - tAuth } });

      // Step 2: Show active connectors if enabled
      if (activeTools.length > 0) {
        writeEvent({ step: { id: 'conn', label: `Connectors Active · ${activeTools.join(', ')}`, status: 'done', ms: 15 } });
      }

      // Step 3: Run Neural Engine Inference
      const isCode = /\b(code|program|script|html|css|js|python|react|java|cpp|rust|sql|api|website|game|3d|banao|likho)\b/i.test(prompt);
      writeEvent({ step: { id: 'ai', label: `${model} · ${isCode ? "Code & Artifact Synthesis" : "Direct Q&A Reasoning"}`, status: 'running', ms: 0 } });
      const tInf = Date.now();
      const resultObj = await callGradio('generate', [apiKey, prompt, model]);
      const infMs = Date.now() - tInf;

      if (resultObj?.error) {
        writeEvent({ step: { id: 'ai', label: `${model} · Error`, status: 'error', ms: infMs } });
        writeEvent({ error: resultObj.error });
        return res.end();
      }

      const doneStep = { id: 'ai', label: `${model} · Completed`, status: 'done', ms: Number(resultObj?.usage?.latency_ms || infMs) };
      writeEvent({ step: doneStep });

      // Stream response text in smooth chunks
      const fullText = String(resultObj.output || '');
      const words = fullText.match(/\S+\s*/g) || [fullText];
      for (let i = 0; i < words.length; i += 6) {
        writeEvent({ delta: words.slice(i, i + 6).join('') });
      }

      const pTok = Number(resultObj?.usage?.prompt_tokens || 1);
      const cTok = Number(resultObj?.usage?.completion_tokens || 1);
      const usageStr = `${pTok} in · ${cTok} out · ${pTok + cTok} tok`;
      const serverMs = Number(resultObj?.usage?.latency_ms || infMs);

      writeEvent({ meta: { model, ms: serverMs, usage: usageStr } });

      // Save conversation to MongoDB
      if (uid && sessionsCol) {
        try {
          const now = Date.now();
          const finalTrace = [
            { id: 'auth', label: 'Developer Console · Connected', status: 'done', ms: 20 },
            doneStep
          ];
          await sessionsCol.updateOne(
            { uid: { $eq: uid }, chatId: { $eq: chatId } },
            {
              $setOnInsert: { chatId, uid, title: prompt.slice(0, 60) },
              $set: { at: now, model },
              $push: {
                messages: {
                  $each: [
                    { role: 'user', content: prompt },
                    { role: 'assistant', content: fullText, model, ms: serverMs, usage: usageStr, trace: finalTrace }
                  ]
                }
              } as any
            },
            { upsert: true }
          );
        } catch {}
      }

      return res.end();
    } catch (err: any) {
      writeEvent({ error: err?.message || 'Internal Server Error' });
      return res.end();
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
