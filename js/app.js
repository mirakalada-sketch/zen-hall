/**
 * Main application orchestrator for 【网上禅修堂】.
 */

import { CHAKRA_PRESETS, ZenAudioEngine } from './audio.js?v=3.1.0';
import { BreathworkController } from './breath.js';
import { HallController } from './hall.js';
import { PresenceManager } from './presence.js';
import {
  addSession,
  clearSessions,
  computeStats,
  getOrCreateIdentity,
  loadPrefs,
  loadSessions,
  savePrefs,
  updateIdentity
} from './storage.js';
import { MeditationTimer } from './timer.js';

const audio = new ZenAudioEngine();
let identity = getOrCreateIdentity();
let prefs = loadPrefs();
let pendingCompletion = null;
let selectedFeeling = '清净安稳';
let deferredInstallPrompt = null;
let toastTimer = null;

// Apply saved audio levels & chakra preset
audio.chakraPresetId = prefs.chakraPreset || 'himalaya';
Object.entries(prefs.levels || {}).forEach(([k, v]) => audio.setLevel(k, v));

function showToast(msg) {
  const el = document.getElementById('zen-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// ---------------- View Navigation ----------------

function switchView(viewName) {
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${viewName}`);
  });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewName);
  });
  if (viewName === 'record') {
    renderJournal();
  }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ---------------- Hall & Real-Time Presence ----------------

const hallCtrl = new HallController(
  {
    hallTabs: document.getElementById('hall-tabs'),
    cushionStage: document.getElementById('cushion-stage'),
    teacherQuote: document.getElementById('teacher-quote'),
    periodTag: document.getElementById('period-tag'),
    syncBadge: document.getElementById('sync-badge'),
    overflowNotice: document.getElementById('overflow-notice'),
    seatStatusText: document.getElementById('seat-status-text'),
    enterActions: document.getElementById('enter-actions'),
    leaveSeatBtn: document.getElementById('leave-seat-btn')
  },
  {
    onSwitchHall: async (hallId) => {
      savePrefs({ lastHallId: hallId });
      await presence.switchHall(hallId);
    },
    onSelectSeat: async (hallId, seatNo) => {
      audio.ensureContext();
      if (!identity.avatar) {
        openIdentityModal({ hallId, seatNo });
        return;
      }
      await seatAndChime(hallId, seatNo);
    },
    onQuickEnterPractice: () => {
      switchView('timer');
    },
    onToast: showToast
  }
);

const presence = new PresenceManager(identity, (state) => {
  hallCtrl.render(state);
});

async function seatAndChime(hallId, seatNo) {
  const res = await presence.joinSeat(hallId, seatNo);
  if (!res.ok) {
    showToast(res.message || '该蒲团已有同修落座');
    return;
  }
  audio.playBowl('seat');
  if (!audio.ambientActive) {
    audio.startAmbient();
    syncAudioUI();
  }
  savePrefs({ lastHallId: hallId, lastSeatNo: seatNo });
  const hall = presence.getActiveHall();
  showToast(`已落座 ${hall.name} · ${seatNo} 号蒲团`);
}

// ---------------- Identity & Gender Avatar Picker ----------------

const identityModal = document.getElementById('identity-modal');
const identityAliasInput = document.getElementById('identity-alias-input');
const identityConfirmBtn = document.getElementById('identity-confirm-btn');
let pendingSeatTarget = null;
let draftAvatar = identity.avatar || 'female';

function syncAvatarPickerUI() {
  document.querySelectorAll('.avatar-option').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.avatar === draftAvatar);
  });
}

function openIdentityModal(seatTarget = null) {
  pendingSeatTarget = seatTarget;
  draftAvatar = identity.avatar || 'female';
  if (identityAliasInput) identityAliasInput.value = identity.alias || '';
  if (identityConfirmBtn) {
    identityConfirmBtn.textContent = seatTarget ? `择衣落座 ${seatTarget.seatNo} 号蒲团` : '保存形象与禅号';
  }
  syncAvatarPickerUI();
  if (identityModal) identityModal.hidden = false;
}

document.querySelectorAll('.avatar-option').forEach((btn) => {
  btn.addEventListener('click', () => {
    draftAvatar = btn.dataset.avatar === 'male' ? 'male' : 'female';
    syncAvatarPickerUI();
  });
});

document.getElementById('identity-cancel-btn')?.addEventListener('click', () => {
  pendingSeatTarget = null;
  if (identityModal) identityModal.hidden = true;
});

identityConfirmBtn?.addEventListener('click', async () => {
  const nextAlias = identityAliasInput ? identityAliasInput.value.trim() : '';
  identity = updateIdentity({
    alias: nextAlias || identity.alias,
    avatar: draftAvatar
  });
  presence.setIdentity(identity);
  if (identityModal) identityModal.hidden = true;

  if (pendingSeatTarget) {
    const target = pendingSeatTarget;
    pendingSeatTarget = null;
    audio.ensureContext();
    await seatAndChime(target.hallId, target.seatNo);
  } else {
    showToast(`已设为「${identity.alias} · ${draftAvatar === 'female' ? '女禅者' : '男禅者'}」`);
  }
});

document.getElementById('quick-go-timer')?.addEventListener('click', () => switchView('timer'));
document.getElementById('quick-go-breath')?.addEventListener('click', () => switchView('breath'));

document.getElementById('leave-seat-btn')?.addEventListener('click', async () => {
  await presence.leaveSeat();
  showToast('已起身离座，蒲团已空出');
});

document.getElementById('edit-alias-btn')?.addEventListener('click', () => {
  openIdentityModal(null);
});

// ---------------- Meditation Timer ----------------

const silentOverlay = document.getElementById('silent-overlay');
silentOverlay?.addEventListener('click', () => {
  silentOverlay.hidden = true;
});

const timerCtrl = new MeditationTimer(
  {
    clockDisplay: document.getElementById('timer-clock'),
    silentClock: document.getElementById('silent-clock'),
    statusSub: document.getElementById('timer-status-sub'),
    progressCircle: document.getElementById('timer-progress'),
    presetBtns: document.querySelectorAll('#timer-setup-area .chip-btn[data-min]'),
    customBtn: document.getElementById('timer-custom-btn'),
    intervalSelect: document.getElementById('interval-select'),
    primaryBtn: document.getElementById('timer-primary-btn'),
    finishBtn: document.getElementById('timer-finish-btn'),
    silentBtn: document.getElementById('timer-silent-btn'),
    secondaryRow: document.getElementById('timer-secondary-row'),
    setupArea: document.getElementById('timer-setup-area')
  },
  audio,
  {
    onSavePrefs: (p) => { prefs = savePrefs(p); },
    onStateChange: (state, modeLabel) => {
      syncAudioUI();
      presence.setPracticeMode(modeLabel);
      if (state === 'running' && breathCtrl.running) {
        breathCtrl.stop(true);
      }
    },
    onToggleSilentMode: (visible) => {
      if (silentOverlay) silentOverlay.hidden = !visible;
    },
    onComplete: (info) => openReflectionModal(info),
    onToast: showToast
  }
);
timerCtrl.applyPrefs(prefs);

// ---------------- Professional Breathwork ----------------

const breathCtrl = new BreathworkController(
  {
    protocolBtns: document.querySelectorAll('.protocol-btn'),
    roundBtns: document.querySelectorAll('.mini-chip[data-rounds]'),
    benefitText: document.getElementById('breath-benefit-text'),
    guidanceText: document.getElementById('breath-guidance-text'),
    phaseWord: document.getElementById('breath-phase-word'),
    phaseSec: document.getElementById('breath-phase-sec'),
    orb: document.getElementById('breath-orb'),
    orbAura: document.getElementById('breath-orb-aura'),
    voiceToggle: document.getElementById('breath-voice-toggle'),
    qizhiToggle: document.getElementById('breath-qizhi-toggle'),
    cueToggle: document.getElementById('breath-cue-toggle'),
    hapticToggle: document.getElementById('breath-haptic-toggle'),
    skipPrepBtn: document.getElementById('breath-skip-prep-btn'),
    startBtn: document.getElementById('breath-start-btn'),
    configBox: document.getElementById('breath-config-box')
  },
  audio,
  {
    onSavePrefs: (p) => { prefs = savePrefs(p); },
    onStateChange: (state, modeLabel) => {
      syncAudioUI();
      presence.setPracticeMode(modeLabel);
      if (state === 'running') {
        timerCtrl.requestWakeLock();
      } else if (timerCtrl.state !== 'running') {
        timerCtrl.releaseWakeLock();
      }
    },
    onComplete: (info) => openReflectionModal(info)
  }
);
breathCtrl.applyPrefs(prefs);

// ---------------- Audio Mixer Bottom Sheet ----------------

const audioSheet = document.getElementById('audio-sheet');
const audioBackdrop = document.getElementById('audio-sheet-backdrop');
const soundToggleBtn = document.getElementById('sound-toggle-btn');
const soundChipLabel = document.getElementById('sound-chip-label');
const ambientPowerBtn = document.getElementById('ambient-power-btn');
const chakraGrid = document.getElementById('chakra-grid');
const chakraFreqReadout = document.getElementById('chakra-freq-readout');
const chakraDescText = document.getElementById('chakra-desc-text');

function openAudioSheet() {
  audioSheet.hidden = false;
  audioBackdrop.hidden = false;
}

function closeAudioSheet() {
  audioSheet.hidden = true;
  audioBackdrop.hidden = true;
}

soundToggleBtn?.addEventListener('click', openAudioSheet);
audioBackdrop?.addEventListener('click', closeAudioSheet);
document.getElementById('close-audio-sheet-btn')?.addEventListener('click', closeAudioSheet);

document.getElementById('test-bowl-btn')?.addEventListener('click', () => {
  audio.ensureContext();
  audio.playBowl('start');
});

ambientPowerBtn?.addEventListener('click', () => {
  audio.toggleAmbient();
  syncAudioUI();
});

function renderChakraPresets() {
  if (!chakraGrid) return;
  chakraGrid.innerHTML = '';
  CHAKRA_PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chakra-btn${p.id === audio.chakraPresetId ? ' active' : ''}`;
    btn.textContent = p.name;
    btn.addEventListener('click', () => {
      audio.setChakraPreset(p.id);
      if (!audio.ambientActive && p.id !== 'off') {
        audio.startAmbient();
      }
      prefs = savePrefs({ chakraPreset: p.id });
      renderChakraPresets();
      syncAudioUI();
    });
    chakraGrid.appendChild(btn);
  });

  const active = CHAKRA_PRESETS.find((p) => p.id === audio.chakraPresetId) || CHAKRA_PRESETS[0];
  if (chakraFreqReadout) chakraFreqReadout.textContent = active.freqLabel;
  if (chakraDescText) chakraDescText.textContent = active.desc;
}

function syncAudioUI() {
  const playing = audio.ambientActive;
  soundToggleBtn?.classList.toggle('is-playing', playing);
  if (soundChipLabel) {
    soundChipLabel.textContent = playing ? '声景开启' : '山林声景';
  }
  if (ambientPowerBtn) {
    ambientPowerBtn.textContent = playing ? '静音关闭' : '开启声音';
  }
}

const sliderMap = [
  ['vol-birds', 'birds'],
  ['vol-stream', 'stream'],
  ['vol-wind', 'wind'],
  ['vol-rain', 'rain'],
  ['vol-chakra', 'chakra'],
  ['vol-voice', 'voice']
];

sliderMap.forEach(([id, key]) => {
  const input = document.getElementById(id);
  if (!input) return;
  input.value = String(Math.round((audio.levels[key] || 0) * 100));
  input.addEventListener('input', () => {
    const val = Number(input.value) / 100;
    audio.setLevel(key, val);
    if (!audio.ambientActive && val > 0.02) {
      audio.startAmbient();
      syncAudioUI();
    }
    prefs = savePrefs({ levels: { [key]: val } });
  });
});

renderChakraPresets();
syncAudioUI();

// ---------------- Post-Session Reflection Modal ----------------

const reflectionModal = document.getElementById('reflection-modal');
const reflectionSummary = document.getElementById('reflection-summary');
const reflectionNote = document.getElementById('reflection-note');

document.querySelectorAll('.feeling-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedFeeling = chip.dataset.feeling;
    document.querySelectorAll('.feeling-chip').forEach((c) => {
      c.classList.toggle('active', c === chip);
    });
  });
});

function openReflectionModal(info) {
  pendingCompletion = info;
  if (reflectionSummary) reflectionSummary.textContent = info.summary || '';
  if (reflectionNote) reflectionNote.value = '';
  if (reflectionModal) reflectionModal.hidden = false;
}

function savePendingSession(includeNote) {
  if (!pendingCompletion) return;
  const activeHall = presence.getActiveHall();
  const activeChakra = CHAKRA_PRESETS.find((p) => p.id === audio.chakraPresetId);

  addSession({
    type: pendingCompletion.type,
    label: pendingCompletion.label,
    durationSec: pendingCompletion.durationSec,
    hallName: activeHall ? activeHall.name : '松风堂',
    chakraName: activeChakra && activeChakra.id !== 'off' ? activeChakra.name : '纯自然声景',
    feeling: selectedFeeling,
    note: includeNote ? reflectionNote.value : ''
  });

  pendingCompletion = null;
  if (reflectionModal) reflectionModal.hidden = true;
  renderJournal();
  showToast('已记入你的禅修修习录');
}

document.getElementById('reflection-save-btn')?.addEventListener('click', () => savePendingSession(true));
document.getElementById('reflection-skip-btn')?.addEventListener('click', () => savePendingSession(false));

// ---------------- Journal Rendering ----------------

function formatSessionTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}月${day}日 ${hh}:${mm}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderJournal() {
  const sessions = loadSessions();
  const stats = computeStats(sessions);

  const elMin = document.getElementById('stat-minutes');
  const elCnt = document.getElementById('stat-count');
  const elStr = document.getElementById('stat-streak');
  if (elMin) elMin.textContent = String(stats.totalMinutes);
  if (elCnt) elCnt.textContent = String(stats.totalCount);
  if (elStr) elStr.textContent = `${stats.streak}天`;

  const dotsEl = document.getElementById('week-dots');
  if (dotsEl) {
    dotsEl.innerHTML = stats.last7
      .map(
        (d) => `
          <div class="day-cell">
            <div class="day-dot${d.active ? ' active' : ''}"></div>
            <span>${d.label}</span>
          </div>
        `
      )
      .join('');
  }

  const listEl = document.getElementById('session-list');
  if (!listEl) return;
  if (!sessions.length) {
    listEl.innerHTML = '<div class="empty-state">尚无修习记录。择一蒲团静坐或观息后，你的每一次觉察都会沉淀于此。</div>';
    return;
  }

  listEl.innerHTML = sessions
    .slice(0, 30)
    .map((s) => {
      const mins = Math.max(1, Math.round((s.durationSec || 60) / 60));
      return `
        <div class="session-item">
          <div class="session-top">
            <strong>${escapeHtml(s.label)}</strong>
            <span class="session-dur">${mins} 分钟</span>
          </div>
          <div class="session-meta">
            <span>${formatSessionTime(s.createdAt)}</span>
            <span>${escapeHtml(s.hallName)}</span>
            ${s.feeling ? `<span>· ${escapeHtml(s.feeling)}</span>` : ''}
          </div>
          ${s.note ? `<div class="session-note">${escapeHtml(s.note)}</div>` : ''}
        </div>
      `;
    })
    .join('');
}

document.getElementById('export-json-btn')?.addEventListener('click', () => {
  const data = JSON.stringify(loadSessions(), null, 2);
  const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zen-hall-records-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('已导出本地禅修记录 JSON');
});

document.getElementById('clear-records-btn')?.addEventListener('click', () => {
  if (!loadSessions().length) return;
  if (window.confirm('确认清空全部本地禅修记录吗？此操作不可恢复。')) {
    clearSessions();
    renderJournal();
    showToast('本地记录已清空');
  }
});

// ---------------- PWA Install & Service Worker ----------------

const pwaInstallCard = document.getElementById('pwa-install-card');
const pwaInstallBtn = document.getElementById('pwa-install-btn');

const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

if (isStandalone && pwaInstallCard) {
  pwaInstallCard.hidden = true;
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (pwaInstallBtn) pwaInstallBtn.hidden = false;
});

pwaInstallBtn?.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    showToast('已添加到手机主屏幕');
    if (pwaInstallCard) pwaInstallCard.hidden = true;
  }
  deferredInstallPrompt = null;
});

if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

// ---------------- Bootstrap ----------------

renderJournal();
presence.init(prefs.lastHallId || 'songfeng').then(() => {
  // Gently prompt gender/robe & alias selection on very first visit
  if (!identity.avatar) {
    openIdentityModal(null);
  }
});
