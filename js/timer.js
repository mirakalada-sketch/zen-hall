/**
 * MeditationTimer — Drift-free meditation timer with Himalayan singing bowls,
 * interval chimes, Screen Wake Lock API, and silent fullscreen mode.
 */

export class MeditationTimer {
  constructor(elements, audio, callbacks) {
    this.el = elements;
    this.audio = audio;
    this.cb = callbacks;

    this.durationMin = 15;
    this.intervalBell = 'off'; // 'off' | '5' | '10' | 'half'

    this.state = 'idle'; // 'idle' | 'running' | 'paused'
    this.totalMs = this.durationMin * 60 * 1000;
    this.remainingMs = this.totalMs;
    this.endTimestamp = 0;
    this.startedAtMs = 0;
    this.elapsedBeforePauseMs = 0;
    this._firedIntervals = new Set();
    this._rafId = null;
    this._wakeLock = null;

    this._circumference = 2 * Math.PI * 108; // SVG progress circle radius = 108
    if (this.el.progressCircle) {
      this.el.progressCircle.style.strokeDasharray = `${this._circumference}`;
      this.el.progressCircle.style.strokeDashoffset = '0';
    }

    this._bindControls();
    this._bindWakeLockVisibility();
    this.render();
  }

  applyPrefs(prefs) {
    if (prefs.timerMinutes) {
      this.durationMin = Number(prefs.timerMinutes) || 15;
      this.totalMs = this.durationMin * 60 * 1000;
      this.remainingMs = this.totalMs;
    }
    if (prefs.intervalBell) {
      this.intervalBell = prefs.intervalBell;
      if (this.el.intervalSelect) this.el.intervalSelect.value = this.intervalBell;
    }
    this.render();
  }

  _bindControls() {
    this.el.presetBtns?.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state !== 'idle') return;
        const mins = Number(btn.dataset.min);
        if (!mins) return;
        this.setDuration(mins);
      });
    });

    this.el.customBtn?.addEventListener('click', () => {
      if (this.state !== 'idle') return;
      const val = window.prompt('请输入自定义静坐时长（1 ~ 180 分钟）：', String(this.durationMin));
      if (!val) return;
      const mins = Math.max(1, Math.min(180, Math.round(Number(val))));
      if (Number.isFinite(mins)) {
        this.setDuration(mins);
      }
    });

    this.el.intervalSelect?.addEventListener('change', (e) => {
      this.intervalBell = e.target.value;
      this.cb.onSavePrefs({ intervalBell: this.intervalBell });
    });

    this.el.primaryBtn?.addEventListener('click', () => {
      if (this.state === 'idle') this.start();
      else if (this.state === 'running') this.pause();
      else if (this.state === 'paused') this.resume();
    });

    this.el.finishBtn?.addEventListener('click', () => {
      this.finishEarly();
    });

    this.el.silentBtn?.addEventListener('click', () => {
      this.cb.onToggleSilentMode?.(true);
    });
  }

  setDuration(mins) {
    this.durationMin = mins;
    this.totalMs = mins * 60 * 1000;
    this.remainingMs = this.totalMs;
    this.cb.onSavePrefs({ timerMinutes: mins });
    this.render();
  }

  async start() {
    this.state = 'running';
    this.totalMs = this.durationMin * 60 * 1000;
    this.remainingMs = this.totalMs;
    this.startedAtMs = Date.now();
    this.elapsedBeforePauseMs = 0;
    this.endTimestamp = Date.now() + this.remainingMs;
    this._firedIntervals.clear();

    this.audio.ensureContext();
    this.audio.playBowl('start');
    if (!this.audio.ambientActive) {
      this.audio.startAmbient();
    }

    await this.requestWakeLock();
    this.cb.onStateChange?.('running', '静坐中');
    this.render();
    this._tick();
  }

  pause() {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.remainingMs = Math.max(0, this.endTimestamp - Date.now());
    this.elapsedBeforePauseMs += Date.now() - this.startedAtMs;
    cancelAnimationFrame(this._rafId);
    this._rafId = null;
    this.releaseWakeLock();
    this.render();
  }

  async resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.startedAtMs = Date.now();
    this.endTimestamp = Date.now() + this.remainingMs;
    await this.requestWakeLock();
    this.render();
    this._tick();
  }

  finishEarly() {
    if (this.state === 'idle') return;
    const activeSlice = this.state === 'running' ? Date.now() - this.startedAtMs : 0;
    const actualSec = Math.round((this.elapsedBeforePauseMs + activeSlice) / 1000);
    this._resetToIdle();

    if (actualSec >= 15) {
      this.audio.playBowl('end');
      this.cb.onComplete?.({
        type: 'timer',
        label: '山林静坐',
        durationSec: actualSec,
        summary: `本次静坐 ${Math.max(1, Math.round(actualSec / 60))} 分钟`
      });
    } else {
      this.cb.onToast?.('静坐未满 15 秒，本次未记入修习录');
    }
  }

  _completeNormally() {
    const durationSec = this.durationMin * 60;
    this._resetToIdle();
    this.audio.playBowl('end');
    this.cb.onComplete?.({
      type: 'timer',
      label: '山林静坐',
      durationSec,
      summary: `圆满完成 ${this.durationMin} 分钟静坐`
    });
  }

  _resetToIdle() {
    this.state = 'idle';
    cancelAnimationFrame(this._rafId);
    this._rafId = null;
    this.remainingMs = this.durationMin * 60 * 1000;
    this.releaseWakeLock();
    this.cb.onToggleSilentMode?.(false);
    this.cb.onStateChange?.('idle', '静坐中');
    this.render();
  }

  _checkIntervalChime(elapsedMs) {
    if (this.intervalBell === 'off') return;
    const elapsedSec = Math.floor(elapsedMs / 1000);
    const totalSec = Math.floor(this.totalMs / 1000);
    if (elapsedSec <= 5 || elapsedSec >= totalSec - 5) return;

    if (this.intervalBell === 'half') {
      const halfSec = Math.floor(totalSec / 2);
      if (elapsedSec >= halfSec && !this._firedIntervals.has('half')) {
        this._firedIntervals.add('half');
        this.audio.playBowl('interval');
      }
      return;
    }

    const stepMin = Number(this.intervalBell);
    if (!stepMin) return;
    const bucket = Math.floor(elapsedSec / (stepMin * 60));
    if (bucket >= 1 && !this._firedIntervals.has(bucket)) {
      this._firedIntervals.add(bucket);
      this.audio.playBowl('interval');
    }
  }

  _tick() {
    if (this.state !== 'running') return;
    const now = Date.now();
    this.remainingMs = Math.max(0, this.endTimestamp - now);
    const elapsedMs = this.totalMs - this.remainingMs;

    this._checkIntervalChime(elapsedMs);
    this._updateClockAndRing();

    if (this.remainingMs <= 0) {
      this._completeNormally();
      return;
    }

    this._rafId = requestAnimationFrame(() => this._tick());
  }

  _updateClockAndRing() {
    const totalSeconds = Math.ceil(this.remainingMs / 1000);
    const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const ss = String(totalSeconds % 60).padStart(2, '0');

    if (this.el.clockDisplay) {
      this.el.clockDisplay.textContent = `${mm}:${ss}`;
    }
    if (this.el.silentClock) {
      this.el.silentClock.textContent = `${mm}:${ss}`;
    }
    if (this.el.progressCircle) {
      const progress = this.totalMs > 0 ? 1 - this.remainingMs / this.totalMs : 0;
      const offset = this._circumference * (1 - progress);
      this.el.progressCircle.style.strokeDashoffset = `${offset}`;
    }
  }

  render() {
    this._updateClockAndRing();

    this.el.presetBtns?.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.min) === this.durationMin);
    });

    if (this.el.statusSub) {
      if (this.state === 'running') this.el.statusSub.textContent = '止语 · 屏幕常亮已护持';
      else if (this.state === 'paused') this.el.statusSub.textContent = '已暂歇 · 轻触继续';
      else this.el.statusSub.textContent = '敲响铜钵 · 归于山林';
    }

    if (this.el.primaryBtn) {
      this.el.primaryBtn.textContent =
        this.state === 'idle' ? '敲钵起香' : this.state === 'running' ? '暂歇片刻' : '继续静坐';
      this.el.primaryBtn.classList.toggle('is-running', this.state === 'running');
    }

    if (this.el.secondaryRow) {
      this.el.secondaryRow.hidden = this.state === 'idle';
    }
    if (this.el.setupArea) {
      this.el.setupArea.classList.toggle('is-dimmed', this.state !== 'idle');
    }
  }

  async requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      this._wakeLock = await navigator.wakeLock.request('screen');
    } catch (_) {}
  }

  releaseWakeLock() {
    if (this._wakeLock) {
      this._wakeLock.release().catch(() => {});
      this._wakeLock = null;
    }
  }

  _bindWakeLockVisibility() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.state === 'running') {
        this.requestWakeLock();
      }
    });
  }
}
