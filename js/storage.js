/**
 * Local persistence layer for meditation sessions, reflection notes,
 * streak calculation, and user preferences.
 */

const KEYS = {
  SESSIONS: 'zen_hall_sessions_v1',
  PREFS: 'zen_hall_prefs_v1',
  IDENTITY: 'zen_hall_identity_v1'
};

const ZEN_ALIASES = [
  '松下客', '听泉', '栖云', '山月', '竹影', '清风',
  '素心', '青苔', '归林', '云水', '知秋', '空谷',
  '观自在', '行云', '溪声', '山岚'
];

export function getOrCreateIdentity() {
  try {
    const raw = localStorage.getItem(KEYS.IDENTITY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.clientId && parsed.alias) {
        return {
          clientId: parsed.clientId,
          alias: parsed.alias,
          avatar: parsed.avatar === 'female' || parsed.avatar === 'male' ? parsed.avatar : null
        };
      }
    }
  } catch (_) {}

  const clientId =
    (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `zen-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const alias = ZEN_ALIASES[Math.floor(Math.random() * ZEN_ALIASES.length)];
  const identity = { clientId, alias, avatar: null };
  try {
    localStorage.setItem(KEYS.IDENTITY, JSON.stringify(identity));
  } catch (_) {}
  return identity;
}

export function updateIdentity({ alias, avatar }) {
  const id = getOrCreateIdentity();
  if (typeof alias === 'string') {
    const clean = alias.trim().slice(0, 12);
    if (clean) id.alias = clean;
  }
  if (avatar === 'female' || avatar === 'male') {
    id.avatar = avatar;
  }
  try {
    localStorage.setItem(KEYS.IDENTITY, JSON.stringify(id));
  } catch (_) {}
  return id;
}

export function updateAlias(newAlias) {
  return updateIdentity({ alias: newAlias });
}

export function loadPrefs() {
  const defaults = {
    timerMinutes: 15,
    intervalBell: 'off', // 'off' | '5' | '10' | 'half'
    breathProtocol: '478',
    breathRounds: 6,
    breathVoiceGuide: true,
    breathQizhiPrep: true,
    breathAudioCue: true,
    breathHaptic: true,
    chakraPreset: 'himalaya',
    levels: {
      birds: 0.45,
      stream: 0.4,
      wind: 0.35,
      rain: 0,
      chakra: 0.5,
      voice: 0.9
    },
    lastHallId: 'songfeng',
    lastSeatNo: null
  };

  try {
    const raw = localStorage.getItem(KEYS.PREFS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      levels: { ...defaults.levels, ...(parsed.levels || {}) }
    };
  } catch (_) {
    return defaults;
  }
}

export function savePrefs(partial) {
  const current = loadPrefs();
  const next = {
    ...current,
    ...partial,
    levels: partial.levels ? { ...current.levels, ...partial.levels } : current.levels
  };
  try {
    localStorage.setItem(KEYS.PREFS, JSON.stringify(next));
  } catch (_) {}
  return next;
}

export function loadSessions() {
  try {
    const raw = localStorage.getItem(KEYS.SESSIONS);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

export function addSession(session) {
  const sessions = loadSessions();
  const entry = {
    id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: session.type || 'timer', // 'timer' | 'breath'
    label: session.label || '静坐修习',
    durationSec: Math.max(1, Math.round(session.durationSec || 60)),
    hallName: session.hallName || '松风堂',
    chakraName: session.chakraName || '',
    feeling: session.feeling || '',
    note: String(session.note || '').trim().slice(0, 200),
    createdAt: new Date().toISOString()
  };
  sessions.unshift(entry);
  try {
    localStorage.setItem(KEYS.SESSIONS, JSON.stringify(sessions.slice(0, 300)));
  } catch (_) {}
  return entry;
}

export function clearSessions() {
  try {
    localStorage.removeItem(KEYS.SESSIONS);
  } catch (_) {}
}

function toLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStats(sessions) {
  const totalSec = sessions.reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const totalMinutes = Math.round(totalSec / 60);
  const totalCount = sessions.length;

  const daySet = new Set(
    sessions
      .map((s) => {
        const dt = new Date(s.createdAt);
        return Number.isNaN(dt.getTime()) ? null : toLocalDateKey(dt);
      })
      .filter(Boolean)
  );

  // Calculate consecutive streak ending today or yesterday
  let streak = 0;
  const cursor = new Date();
  if (!daySet.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Last 7 days activity dots
  const last7 = [];
  const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = toLocalDateKey(d);
    last7.push({
      key,
      label: i === 0 ? '今' : weekdayNames[d.getDay()],
      active: daySet.has(key)
    });
  }

  return { totalMinutes, totalCount, streak, last7 };
}
