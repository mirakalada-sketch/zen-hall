/**
 * PresenceManager — Syncs 8-seat meditation hall occupancy with /api/hall (Vercel + Upstash Redis),
 * and seamlessly falls back to a calm local ambient co-meditation mode when offline or on static hosting.
 */

export const SEAT_CAPACITY = 8;

const DEFAULT_HALLS = [
  { id: 'songfeng', name: '松风堂', subtitle: '林间松涛 · 一号堂' },
  { id: 'tingyu', name: '听雨堂', subtitle: '山涧微雨 · 二号堂' },
  { id: 'qiyun', name: '栖云堂', subtitle: '白纱高檐 · 三号堂' },
  { id: 'zhuying', name: '竹影堂', subtitle: '青苔竹径 · 四号堂' },
  { id: 'qingshi', name: '清溪堂', subtitle: '溪水松荫 · 五号堂' }
];

// Serene ambient companions used only in offline / static-preview fallback mode
const AMBIENT_PEERS_BY_HALL = {
  songfeng: [
    { seatNo: 1, alias: '松下客', mode: '静坐中' },
    { seatNo: 3, alias: '听泉', mode: '观息中' },
    { seatNo: 6, alias: '山月', mode: '静坐中' }
  ],
  tingyu: [
    { seatNo: 2, alias: '栖云', mode: '静坐中' },
    { seatNo: 5, alias: '素心', mode: '观息中' }
  ],
  qiyun: [
    { seatNo: 4, alias: '青苔', mode: '静坐中' }
  ],
  zhuying: [
    { seatNo: 1, alias: '竹影', mode: '静坐中' },
    { seatNo: 7, alias: '清风', mode: '观息中' }
  ],
  qingshi: []
};

export class PresenceManager {
  constructor(identity, onUpdate) {
    this.identity = identity;
    this.onUpdate = onUpdate;

    this.connectionMode = 'local-fallback'; // 'realtime' | 'local-fallback'
    this.activeHallId = 'songfeng';
    this.recommendedHallId = 'songfeng';
    this.mySeat = null; // { hallId, seatNo }
    this.currentPracticeMode = '静坐中';

    this.halls = [];
    this.seats = [];
    this.totalOnline = 0;

    this._pollTimer = null;
    this._heartbeatTimer = null;
    this._setupUnloadHooks();
  }

  setIdentity(identity) {
    this.identity = identity;
    if (this.mySeat) {
      if (this.connectionMode === 'realtime') {
        this._sendHeartbeat();
      } else {
        this._buildLocalSnapshot();
      }
    }
  }

  setPracticeMode(modeLabel) {
    this.currentPracticeMode = modeLabel || '静坐中';
    if (this.mySeat) {
      if (this.connectionMode === 'realtime') {
        this._sendHeartbeat();
      } else {
        this._buildLocalSnapshot();
      }
    }
  }

  async init(preferredHallId = null) {
    const ok = await this.fetchSnapshot(preferredHallId, true);
    if (!ok) {
      this.connectionMode = 'local-fallback';
      this.activeHallId = preferredHallId && DEFAULT_HALLS.some((h) => h.id === preferredHallId)
        ? preferredHallId
        : 'songfeng';
      this._buildLocalSnapshot();
    }
    this._startLoops();
  }

  async switchHall(hallId) {
    this.activeHallId = hallId;
    if (this.connectionMode === 'realtime') {
      await this.fetchSnapshot(hallId, false);
    } else {
      this._buildLocalSnapshot();
    }
  }

  async joinSeat(hallId, seatNo) {
    if (this.connectionMode === 'realtime') {
      try {
        const resp = await fetch('/api/hall', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'join',
            hallId,
            seatNo,
            clientId: this.identity.clientId,
            alias: this.identity.alias,
            avatar: this.identity.avatar,
            mode: this.currentPracticeMode
          })
        });

        const data = await resp.json().catch(() => null);
        if (resp.status === 409 && data) {
          this._applyServerSnapshot(data);
          return { ok: false, reason: 'seat_taken', message: data.message || '该蒲团已有同修落座' };
        }
        if (resp.ok && data && data.mode === 'realtime' && data.ok) {
          this.mySeat = { hallId, seatNo };
          this._applyServerSnapshot(data);
          return { ok: true, hallId, seatNo };
        }
      } catch (_) {
        // Fall through to offline mode seamlessly
        this.connectionMode = 'local-fallback';
      }
    }

    // Local / offline seat selection
    const peers = AMBIENT_PEERS_BY_HALL[hallId] || [];
    if (peers.some((p) => p.seatNo === seatNo)) {
      return { ok: false, reason: 'seat_taken', message: '该蒲团已有同修静坐，请另择空蒲团' };
    }
    this.activeHallId = hallId;
    this.mySeat = { hallId, seatNo };
    this._buildLocalSnapshot();
    return { ok: true, hallId, seatNo };
  }

  async leaveSeat() {
    if (!this.mySeat) return;
    const prevHall = this.mySeat.hallId;
    this.mySeat = null;

    if (this.connectionMode === 'realtime') {
      try {
        const resp = await fetch('/api/hall', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'leave',
            hallId: prevHall,
            clientId: this.identity.clientId
          })
        });
        const data = await resp.json().catch(() => null);
        if (resp.ok && data && data.mode === 'realtime') {
          this._applyServerSnapshot(data);
          return;
        }
      } catch (_) {}
    }
    this._buildLocalSnapshot();
  }

  getActiveHall() {
    return this.halls.find((h) => h.id === this.activeHallId) || this.halls[0] || DEFAULT_HALLS[0];
  }

  async fetchSnapshot(hallId = this.activeHallId, allowAutoRecommend = false) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.connectionMode = 'local-fallback';
      this._buildLocalSnapshot();
      return false;
    }

    try {
      const qs = hallId ? `?hallId=${encodeURIComponent(hallId)}` : '';
      const resp = await fetch(`/api/hall${qs}`, { cache: 'no-store' });
      if (!resp.ok) return false;

      const data = await resp.json();
      if (!data || data.mode !== 'realtime') {
        return false;
      }

      this.connectionMode = 'realtime';

      // Auto-redirect to first available hall on entry if current hall is full and user isn't seated there
      if (allowAutoRecommend && data.recommendedHallId && data.recommendedHallId !== data.activeHallId) {
        const target = data.halls.find((h) => h.id === data.activeHallId);
        const seatedHere = this.mySeat && this.mySeat.hallId === data.activeHallId;
        if (target && target.isFull && !seatedHere) {
          return this.fetchSnapshot(data.recommendedHallId, false);
        }
      }

      this._applyServerSnapshot(data);
      return true;
    } catch (_) {
      return false;
    }
  }

  _applyServerSnapshot(data) {
    this.connectionMode = 'realtime';
    this.activeHallId = data.activeHallId || this.activeHallId;
    this.recommendedHallId = data.recommendedHallId || this.activeHallId;
    this.halls = data.halls || [];
    this.seats = data.seats || [];
    this.totalOnline = data.totalOnline || 0;
    this._emit();
  }

  _buildLocalSnapshot() {
    let total = 0;
    this.halls = DEFAULT_HALLS.map((h) => {
      const peers = AMBIENT_PEERS_BY_HALL[h.id] || [];
      const hasMe = this.mySeat && this.mySeat.hallId === h.id;
      const count = peers.length + (hasMe ? 1 : 0);
      total += count;
      return {
        ...h,
        occupiedCount: count,
        capacity: SEAT_CAPACITY,
        isFull: count >= SEAT_CAPACITY
      };
    });

    const peers = AMBIENT_PEERS_BY_HALL[this.activeHallId] || [];
    this.seats = Array.from({ length: SEAT_CAPACITY }, (_, idx) => {
      const seatNo = idx + 1;
      if (this.mySeat && this.mySeat.hallId === this.activeHallId && this.mySeat.seatNo === seatNo) {
        return {
          seatNo,
          occupant: {
            clientId: this.identity.clientId,
            alias: this.identity.alias,
            avatar: this.identity.avatar,
            mode: this.currentPracticeMode,
            isSelf: true
          }
        };
      }
      const peer = peers.find((p) => p.seatNo === seatNo);
      if (peer) {
        return {
          seatNo,
          occupant: {
            clientId: `ambient-${this.activeHallId}-${seatNo}`,
            alias: peer.alias,
            mode: peer.mode,
            isAmbient: true
          }
        };
      }
      return { seatNo, occupant: null };
    });

    this.totalOnline = total;
    this.recommendedHallId = (this.halls.find((h) => !h.isFull) || this.halls[0]).id;
    this._emit();
  }

  async _sendHeartbeat() {
    if (this.connectionMode !== 'realtime' || !this.mySeat) return;
    try {
      const resp = await fetch('/api/hall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'heartbeat',
          hallId: this.mySeat.hallId,
          seatNo: this.mySeat.seatNo,
          clientId: this.identity.clientId,
          alias: this.identity.alias,
          avatar: this.identity.avatar,
          mode: this.currentPracticeMode
        })
      });
      const data = await resp.json().catch(() => null);
      if (resp.status === 409) {
        this.mySeat = null;
        if (data) this._applyServerSnapshot(data);
      } else if (resp.ok && data && data.mode === 'realtime') {
        this._applyServerSnapshot(data);
      }
    } catch (_) {}
  }

  _startLoops() {
    clearInterval(this._pollTimer);
    clearInterval(this._heartbeatTimer);

    this._pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && this.connectionMode === 'realtime') {
        this.fetchSnapshot(this.activeHallId, false);
      }
    }, 10000);

    this._heartbeatTimer = setInterval(() => {
      if (this.connectionMode === 'realtime' && this.mySeat) {
        this._sendHeartbeat();
      }
    }, 15000);

    window.addEventListener('online', () => {
      this.fetchSnapshot(this.activeHallId, false);
    });
    window.addEventListener('offline', () => {
      this.connectionMode = 'local-fallback';
      this._buildLocalSnapshot();
    });
  }

  _setupUnloadHooks() {
    const beaconLeave = () => {
      if (this.connectionMode !== 'realtime' || !this.mySeat) return;
      if (navigator.sendBeacon) {
        const blob = new Blob(
          [JSON.stringify({
            action: 'leave',
            hallId: this.mySeat.hallId,
            clientId: this.identity.clientId
          })],
          { type: 'application/json' }
        );
        navigator.sendBeacon('/api/hall', blob);
      }
    };
    window.addEventListener('pagehide', beaconLeave);
  }

  _emit() {
    if (typeof this.onUpdate === 'function') {
      this.onUpdate({
        connectionMode: this.connectionMode,
        activeHallId: this.activeHallId,
        recommendedHallId: this.recommendedHallId,
        halls: this.halls,
        seats: this.seats,
        mySeat: this.mySeat,
        totalOnline: this.totalOnline,
        identity: this.identity
      });
    }
  }
}
