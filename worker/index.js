import { DurableObject } from "cloudflare:workers";

const SEAT_CAPACITY = 8;
const SEAT_TTL_MS = 45_000;

const BASE_HALLS = [
  { id: "songfeng", name: "松风堂", subtitle: "林间松涛 · 一号堂" },
  { id: "tingyu", name: "听雨堂", subtitle: "山涧微雨 · 二号堂" },
  { id: "qiyun", name: "栖云堂", subtitle: "白纱高檐 · 三号堂" },
  { id: "zhuying", name: "竹影堂", subtitle: "青苔竹径 · 四号堂" },
  { id: "qingshi", name: "清溪堂", subtitle: "溪水松荫 · 五号堂" }
];

function getHallMeta(hallId) {
  const found = BASE_HALLS.find((h) => h.id === hallId);
  if (found) return found;
  const match = /^hall-(\d+)$/.exec(hallId || "");
  if (match) {
    const idx = Number(match[1]);
    return { id: hallId, name: `${idx}号林堂`, subtitle: `山林静室 · 第${idx}堂` };
  }
  return BASE_HALLS[0];
}

function isValidHallId(hallId) {
  return BASE_HALLS.some((h) => h.id === hallId) || /^hall-[6-9]$|^hall-[1-9]\d$/.test(hallId);
}

function sanitizeAlias(raw) {
  const s = String(raw || "山间客").replace(/[<>]/g, "").trim();
  return (s || "山间客").slice(0, 12);
}

function sanitizeMode(raw) {
  return ["静坐中", "观息中", "入静中"].includes(raw) ? raw : "静坐中";
}

function sanitizeAvatar(raw) {
  return raw === "female" || raw === "male" ? raw : null;
}

export class ZenHallCoordinator extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS seats (
          seat_key TEXT PRIMARY KEY,
          hall_id TEXT NOT NULL,
          seat_no INTEGER NOT NULL,
          client_id TEXT NOT NULL,
          alias TEXT NOT NULL,
          avatar TEXT,
          mode TEXT NOT NULL,
          seated_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_seats_client ON seats(client_id);
        CREATE INDEX IF NOT EXISTS idx_seats_expires ON seats(expires_at);
      `);
    });
  }

  _purgeExpired(now) {
    this.ctx.storage.sql.exec("DELETE FROM seats WHERE expires_at <= ?", now);
  }

  _buildSnapshot(requestedHallId, now) {
    const rows = this.ctx.storage.sql
      .exec(
        "SELECT hall_id, seat_no, client_id, alias, avatar, mode, seated_at FROM seats WHERE expires_at > ?",
        now
      )
      .toArray();

    const hallList = [...BASE_HALLS];
    const extraIds = new Set();
    if (requestedHallId && isValidHallId(requestedHallId) && !hallList.some((h) => h.id === requestedHallId)) {
      extraIds.add(requestedHallId);
    }
    for (const r of rows) {
      if (!hallList.some((h) => h.id === r.hall_id)) extraIds.add(r.hall_id);
    }
    [...extraIds].sort().forEach((id) => hallList.push(getHallMeta(id)));

    const byKey = new Map();
    for (const r of rows) {
      byKey.set(`${r.hall_id}:${r.seat_no}`, r);
    }

    const hallsSummary = [];
    const seatsByHall = {};
    let totalOnline = 0;
    let recommendedHallId = null;

    for (const h of hallList) {
      const seats = [];
      let occupiedCount = 0;
      for (let s = 1; s <= SEAT_CAPACITY; s++) {
        const rec = byKey.get(`${h.id}:${s}`) || null;
        if (rec) {
          occupiedCount += 1;
          totalOnline += 1;
        }
        seats.push({
          seatNo: s,
          occupant: rec
            ? {
                clientId: rec.client_id,
                alias: rec.alias,
                avatar: rec.avatar || null,
                mode: rec.mode || "静坐中",
                seatedAt: rec.seated_at
              }
            : null
        });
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

    if (!recommendedHallId) {
      const nextIdx = hallList.length + 1;
      const overflow = getHallMeta(`hall-${nextIdx}`);
      recommendedHallId = overflow.id;
      hallsSummary.push({
        ...overflow,
        occupiedCount: 0,
        capacity: SEAT_CAPACITY,
        isFull: false
      });
      seatsByHall[overflow.id] = Array.from({ length: SEAT_CAPACITY }, (_, i) => ({
        seatNo: i + 1,
        occupant: null
      }));
    }

    const activeHallId =
      requestedHallId && seatsByHall[requestedHallId] ? requestedHallId : recommendedHallId;

    return {
      mode: "realtime",
      provider: "cloudflare-durable-object",
      capacity: SEAT_CAPACITY,
      ttlSec: Math.round(SEAT_TTL_MS / 1000),
      totalOnline,
      recommendedHallId,
      activeHallId,
      halls: hallsSummary,
      seats: seatsByHall[activeHallId],
      serverTime: now
    };
  }

  getSnapshot(requestedHallId = null) {
    const now = Date.now();
    this._purgeExpired(now);
    return { status: 200, body: this._buildSnapshot(requestedHallId, now) };
  }

  joinSeat({ hallId, seatNo, clientId, alias, avatar, mode }) {
    const now = Date.now();
    this._purgeExpired(now);

    const safeHall = isValidHallId(hallId) ? hallId : "songfeng";
    const key = `${safeHall}:${seatNo}`;
    const existing = this.ctx.storage.sql
      .exec("SELECT client_id, seated_at FROM seats WHERE seat_key = ? AND expires_at > ?", key, now)
      .toArray()[0];

    if (existing && existing.client_id !== clientId) {
      return {
        status: 409,
        body: {
          ok: false,
          error: "seat_taken",
          message: "该蒲团已有同修落座，请轻触其他空蒲团",
          ...this._buildSnapshot(safeHall, now)
        }
      };
    }

    // Single seat per client
    this.ctx.storage.sql.exec("DELETE FROM seats WHERE client_id = ?", clientId);
    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO seats
       (seat_key, hall_id, seat_no, client_id, alias, avatar, mode, seated_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      key,
      safeHall,
      seatNo,
      clientId,
      sanitizeAlias(alias),
      sanitizeAvatar(avatar),
      sanitizeMode(mode),
      existing ? existing.seated_at : now,
      now,
      now + SEAT_TTL_MS
    );

    return {
      status: 200,
      body: {
        ok: true,
        seated: { hallId: safeHall, seatNo },
        ...this._buildSnapshot(safeHall, now)
      }
    };
  }

  heartbeat({ hallId, seatNo, clientId, alias, avatar, mode }) {
    const now = Date.now();
    this._purgeExpired(now);

    const safeHall = isValidHallId(hallId) ? hallId : "songfeng";
    const key = `${safeHall}:${seatNo}`;
    const existing = this.ctx.storage.sql
      .exec("SELECT client_id, seated_at, avatar FROM seats WHERE seat_key = ? AND expires_at > ?", key, now)
      .toArray()[0];

    if (existing && existing.client_id !== clientId) {
      return {
        status: 409,
        body: {
          ok: false,
          error: "seat_lost",
          ...this._buildSnapshot(safeHall, now)
        }
      };
    }

    const nextAvatar = sanitizeAvatar(avatar) || (existing ? existing.avatar : null);
    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO seats
       (seat_key, hall_id, seat_no, client_id, alias, avatar, mode, seated_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      key,
      safeHall,
      seatNo,
      clientId,
      sanitizeAlias(alias),
      nextAvatar,
      sanitizeMode(mode),
      existing ? existing.seated_at : now,
      now,
      now + SEAT_TTL_MS
    );

    return {
      status: 200,
      body: {
        ok: true,
        ...this._buildSnapshot(safeHall, now)
      }
    };
  }

  leaveSeat({ hallId, clientId }) {
    const now = Date.now();
    this._purgeExpired(now);
    this.ctx.storage.sql.exec("DELETE FROM seats WHERE client_id = ?", clientId);
    return {
      status: 200,
      body: {
        ok: true,
        ...this._buildSnapshot(hallId || null, now)
      }
    };
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/hall") {
      try {
        const stub = env.ZEN_HALL.getByName("sanctuary-v1");

        if (request.method === "GET") {
          const hallId = url.searchParams.get("hallId");
          const res = await stub.getSnapshot(hallId);
          return jsonResponse(res.body, res.status);
        }

        if (request.method === "POST") {
          let body = {};
          try {
            body = await request.json();
          } catch (_) {
            return jsonResponse({ error: "invalid_json" }, 400);
          }

          const action = body.action;
          const clientId = String(body.clientId || "").trim().slice(0, 64);
          if (!clientId) {
            return jsonResponse({ error: "missing_client_id" }, 400);
          }

          if (action === "leave") {
            const res = await stub.leaveSeat({ hallId: body.hallId || null, clientId });
            return jsonResponse(res.body, res.status);
          }

          const seatNo = Number(body.seatNo);
          if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > SEAT_CAPACITY) {
            return jsonResponse({ error: "invalid_seat_no" }, 400);
          }

          if (action === "join") {
            const res = await stub.joinSeat({
              hallId: body.hallId,
              seatNo,
              clientId,
              alias: body.alias,
              avatar: body.avatar,
              mode: body.mode
            });
            return jsonResponse(res.body, res.status);
          }

          if (action === "heartbeat") {
            const res = await stub.heartbeat({
              hallId: body.hallId,
              seatNo,
              clientId,
              alias: body.alias,
              avatar: body.avatar,
              mode: body.mode
            });
            return jsonResponse(res.body, res.status);
          }

          return jsonResponse({ error: "unsupported_action" }, 400);
        }

        return jsonResponse({ error: "method_not_allowed" }, 405);
      } catch (err) {
        console.error(JSON.stringify({ event: "api_hall_error", message: err?.message || String(err) }));
        return jsonResponse({ error: "internal_error" }, 500);
      }
    }

    // Serve static PWA assets from Cloudflare edge
    const assetResponse = await env.ASSETS.fetch(request);
    if (url.pathname === "/sw.js") {
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers
      });
    }
    return assetResponse;
  }
};
