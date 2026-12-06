/**
 * Vercel Serverless Function: /api/hall
 * Real-time multi-user cushion occupancy & automatic 8-seat hall overflow via Upstash Redis REST API.
 * Gracefully reports `local-fallback` if Upstash Redis env vars are not configured yet.
 */

export const SEAT_CAPACITY = 8;
export const SEAT_TTL_SEC = 45;

export const BASE_HALLS = [
  { id: 'songfeng', name: '松风堂', subtitle: '林间松涛 · 一号堂' },
  { id: 'tingyu', name: '听雨堂', subtitle: '山涧微雨 · 二号堂' },
  { id: 'qiyun', name: '栖云堂', subtitle: '白纱高檐 · 三号堂' },
  { id: 'zhuying', name: '竹影堂', subtitle: '青苔竹径 · 四号堂' },
  { id: 'qingshi', name: '清溪堂', subtitle: '溪水松荫 · 五号堂' }
];

function getHallMeta(hallId) {
  const found = BASE_HALLS.find((h) => h.id === hallId);
  if (found) return found;
  const match = /^hall-(\d+)$/.exec(hallId || '');
  if (match) {
    const idx = Number(match[1]);
    return { id: hallId, name: `${idx}号林堂`, subtitle: `山林静室 · 第${idx}堂` };
  }
  return BASE_HALLS[0];
}

function seatKey(hallId, seatNo) {
  return `zen:seat:${hallId}:${seatNo}`;
}

function clientSeatKey(clientId) {
  return `zen:client:${clientId}`;
}

function isValidHallId(hallId) {
  return BASE_HALLS.some((h) => h.id === hallId) || /^hall-[6-9]$|^hall-[1-9]\d$/.test(hallId);
}

function sanitizeAlias(raw) {
  const s = String(raw || '山间客').replace(/[<>]/g, '').trim();
  return (s || '山间客').slice(0, 12);
}

function sanitizeMode(raw) {
  const allowed = ['静坐中', '观息中', '入静中'];
  return allowed.includes(raw) ? raw : '静坐中';
}

function sanitizeAvatar(raw) {
  return raw === 'female' || raw === 'male' ? raw : null;
}

function createRedisClient(env, fetchImpl = fetch) {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').replace(/\/$/, '');
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '';
  if (!url || !token) return null;

  async function command(args) {
    const resp = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    });
    if (!resp.ok) {
      throw new Error(`Upstash Redis HTTP ${resp.status}`);
    }
    const data = await resp.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  }

  async function pipeline(commands) {
    const resp = await fetchImpl(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(commands)
    });
    if (!resp.ok) {
      throw new Error(`Upstash Redis pipeline HTTP ${resp.status}`);
    }
    const results = await resp.json();
    return results.map((r) => (r && !r.error ? r.result : null));
  }

  return { command, pipeline };
}

async function readHallSnapshot(redis, requestedHallId) {
  // Always inspect base 5 halls + requested overflow hall if any
  const hallList = [...BASE_HALLS];
  if (requestedHallId && isValidHallId(requestedHallId) && !hallList.some((h) => h.id === requestedHallId)) {
    hallList.push(getHallMeta(requestedHallId));
  }

  const allKeys = [];
  for (const h of hallList) {
    for (let s = 1; s <= SEAT_CAPACITY; s++) {
      allKeys.push(seatKey(h.id, s));
    }
  }

  const rawValues = (await redis.command(['MGET', ...allKeys])) || [];

  const hallsSummary = [];
  const seatsByHall = {};
  let totalOnline = 0;
  let recommendedHallId = null;

  let cursor = 0;
  for (const h of hallList) {
    const seats = [];
    let occupiedCount = 0;
    for (let s = 1; s <= SEAT_CAPACITY; s++) {
      const raw = rawValues[cursor++];
      let occupant = null;
      if (raw) {
        try {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (parsed && parsed.clientId) {
            occupant = {
              clientId: parsed.clientId,
              alias: parsed.alias || '同修',
              avatar: sanitizeAvatar(parsed.avatar),
              mode: parsed.mode || '静坐中',
              seatedAt: parsed.seatedAt || Date.now()
            };
            occupiedCount += 1;
            totalOnline += 1;
          }
        } catch (_) {}
      }
      seats.push({ seatNo: s, occupant });
    }
    seatsByHall[h.id] = seats;
    hallsSummary.push({
      ...h,
      occupiedCount,
      capacity: SEAT_CAPACITY,
      isFull: occupiedCount >= SEAT_CAPACITY
    });
    if (!recommendedHallId && occupiedCount < SEAT_CAPACITY) {
      recommendedHallId = h.id;
    }
  }

  // If every inspected hall is full, dynamically open the next overflow hall
  if (!recommendedHallId) {
    const nextIdx = hallList.length + 1;
    const overflowHall = getHallMeta(`hall-${nextIdx}`);
    recommendedHallId = overflowHall.id;
    hallsSummary.push({
      ...overflowHall,
      occupiedCount: 0,
      capacity: SEAT_CAPACITY,
      isFull: false
    });
    seatsByHall[overflowHall.id] = Array.from({ length: SEAT_CAPACITY }, (_, i) => ({
      seatNo: i + 1,
      occupant: null
    }));
  }

  const activeHallId =
    requestedHallId && seatsByHall[requestedHallId]
      ? requestedHallId
      : recommendedHallId;

  return {
    mode: 'realtime',
    capacity: SEAT_CAPACITY,
    ttlSec: SEAT_TTL_SEC,
    totalOnline,
    recommendedHallId,
    activeHallId,
    halls: hallsSummary,
    seats: seatsByHall[activeHallId],
    serverTime: Date.now()
  };
}

async function releasePreviousSeat(redis, clientId, keepHallId = null, keepSeatNo = null) {
  const prevRaw = await redis.command(['GET', clientSeatKey(clientId)]);
  if (!prevRaw) return;
  try {
    const prev = typeof prevRaw === 'string' ? JSON.parse(prevRaw) : prevRaw;
    if (!prev || !prev.hallId || !prev.seatNo) return;
    if (prev.hallId === keepHallId && Number(prev.seatNo) === Number(keepSeatNo)) return;

    const pKey = seatKey(prev.hallId, prev.seatNo);
    const holderRaw = await redis.command(['GET', pKey]);
    if (holderRaw) {
      const holder = typeof holderRaw === 'string' ? JSON.parse(holderRaw) : holderRaw;
      if (holder && holder.clientId === clientId) {
        await redis.command(['DEL', pKey]);
      }
    }
  } catch (_) {}
}

export async function handleHallRequest(req, res, deps = {}) {
  const env = deps.env || process.env;
  const fetchImpl = deps.fetch || fetch;

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const redis = createRedisClient(env, fetchImpl);
  if (!redis) {
    return res.status(200).json({
      mode: 'local-fallback',
      reason: 'redis_not_configured',
      capacity: SEAT_CAPACITY,
      halls: BASE_HALLS.map((h) => ({ ...h, occupiedCount: 0, capacity: SEAT_CAPACITY, isFull: false }))
    });
  }

  try {
    if (req.method === 'GET') {
      const hallId = req.query?.hallId || null;
      const snapshot = await readHallSnapshot(redis, hallId);
      return res.status(200).json(snapshot);
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (_) { body = {}; }
      }
      body = body || {};

      const action = body.action;
      const clientId = String(body.clientId || '').trim().slice(0, 64);
      if (!clientId) {
        return res.status(400).json({ error: 'missing_client_id' });
      }

      if (action === 'leave') {
        await releasePreviousSeat(redis, clientId);
        await redis.command(['DEL', clientSeatKey(clientId)]);
        const snapshot = await readHallSnapshot(redis, body.hallId || null);
        return res.status(200).json({ ok: true, ...snapshot });
      }

      const hallId = isValidHallId(body.hallId) ? body.hallId : BASE_HALLS[0].id;
      const seatNo = Number(body.seatNo);
      if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > SEAT_CAPACITY) {
        return res.status(400).json({ error: 'invalid_seat_no' });
      }

      const alias = sanitizeAlias(body.alias);
      const avatar = sanitizeAvatar(body.avatar);
      const mode = sanitizeMode(body.mode);
      const key = seatKey(hallId, seatNo);

      if (action === 'join') {
        const payload = JSON.stringify({
          clientId,
          alias,
          avatar,
          mode,
          seatedAt: Date.now(),
          updatedAt: Date.now()
        });

        // Atomic claim if empty
        let claimed = await redis.command(['SET', key, payload, 'NX', 'EX', String(SEAT_TTL_SEC)]);

        if (claimed !== 'OK') {
          // Check if already owned by the same client
          const currentRaw = await redis.command(['GET', key]);
          const current = currentRaw ? JSON.parse(currentRaw) : null;
          if (current && current.clientId === clientId) {
            await redis.command(['SET', key, payload, 'EX', String(SEAT_TTL_SEC)]);
            claimed = 'OK';
          }
        }

        if (claimed !== 'OK') {
          const snapshot = await readHallSnapshot(redis, hallId);
          return res.status(409).json({
            ok: false,
            error: 'seat_taken',
            message: '该蒲团已有同修落座，请轻触其他空蒲团',
            ...snapshot
          });
        }

        await releasePreviousSeat(redis, clientId, hallId, seatNo);
        await redis.command([
          'SET',
          clientSeatKey(clientId),
          JSON.stringify({ hallId, seatNo }),
          'EX',
          String(SEAT_TTL_SEC + 15)
        ]);

        const snapshot = await readHallSnapshot(redis, hallId);
        return res.status(200).json({ ok: true, seated: { hallId, seatNo }, ...snapshot });
      }

      if (action === 'heartbeat') {
        const currentRaw = await redis.command(['GET', key]);
        const current = currentRaw ? JSON.parse(currentRaw) : null;

        if (current && current.clientId !== clientId) {
          const snapshot = await readHallSnapshot(redis, hallId);
          return res.status(409).json({ ok: false, error: 'seat_lost', ...snapshot });
        }

        const payload = JSON.stringify({
          clientId,
          alias,
          avatar: avatar || sanitizeAvatar(current?.avatar),
          mode,
          seatedAt: current?.seatedAt || Date.now(),
          updatedAt: Date.now()
        });

        await redis.pipeline([
          ['SET', key, payload, 'EX', String(SEAT_TTL_SEC)],
          ['SET', clientSeatKey(clientId), JSON.stringify({ hallId, seatNo }), 'EX', String(SEAT_TTL_SEC + 15)]
        ]);

        const snapshot = await readHallSnapshot(redis, hallId);
        return res.status(200).json({ ok: true, ...snapshot });
      }

      return res.status(400).json({ error: 'unsupported_action' });
    }

    return res.status(405).json({ error: 'method_not_allowed' });
  } catch (err) {
    return res.status(200).json({
      mode: 'local-fallback',
      reason: 'redis_unavailable',
      detail: err?.message || 'unknown_error',
      capacity: SEAT_CAPACITY,
      halls: BASE_HALLS.map((h) => ({ ...h, occupiedCount: 0, capacity: SEAT_CAPACITY, isFull: false }))
    });
  }
}

export default async function handler(req, res) {
  return handleHallRequest(req, res);
}
