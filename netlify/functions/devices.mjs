import { getStore } from '@netlify/blobs';

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
  }
});

export default async (req) => {
  if (req.method === 'OPTIONS') return json(200, { ok: true });
  const url = new URL(req.url);
  const adminKey = url.searchParams.get('key') || req.headers.get('x-admin-key') || '';
  const expected = process.env.ADMIN_KEY || '';
  const store = getStore('mon-cycle-devices');

  if (req.method === 'POST') {
    let body;
    try { body = await req.json(); } catch (e) { return json(400, { error: 'JSON invalide' }); }
    if (!body || body.type !== 'mon-cycle-device-report' || !body.deviceId) {
      return json(400, { error: 'Rapport d\'appareil invalide' });
    }
    const rec = { ...body, serverReceivedAt: new Date().toISOString() };
    try {
      await store.setJSON(`device:${body.deviceId}`, rec);
    } catch (e) {
      return json(500, { error: 'Stockage indisponible : ' + (e.message || 'erreur') });
    }
    return json(200, { ok: true, deviceId: body.deviceId });
  }

  if (!expected) return json(503, { error: 'ADMIN_KEY non configuree sur le serveur (Netlify > Site settings > Environment variables)' });
  if (adminKey !== expected) return json(401, { error: 'Cle admin invalide' });

  if (req.method === 'DELETE') {
    const id = url.searchParams.get('deviceId');
    if (!id) return json(400, { error: 'deviceId requis' });
    try { await store.delete(`device:${id}`); } catch (e) {}
    return json(200, { ok: true });
  }

  if (req.method === 'GET') {
    try {
      const { blobs } = await store.list({ prefix: 'device:' });
      const devices = (await Promise.all(blobs.map(b => store.get(b.key, { type: 'json' })))).filter(Boolean);
      return json(200, { devices, count: devices.length });
    } catch (e) {
      return json(500, { error: 'Lecture impossible : ' + (e.message || 'erreur') });
    }
  }

  return json(405, { error: 'Methode non autorisee' });
};
