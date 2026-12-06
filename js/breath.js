/**
 * BreathworkController — Professional guided breathwork module with:
 * - Real serene Mandarin human voice guidance (Seven-Point Vairocana Posture / 毗卢七支坐 + breath phase voice cues)
 * - 4 evidence-based breathwork protocols (4-7-8, Box 4-4-4-4, Physiological Sigh, Coherent 5.5-5.5)
 * - Eyes-closed audio cues, gentle haptic vibration, and post-session harvest summary.
 */

export const QIZHI_STEPS = [
  { key: 'qizhi_1', title: '一 · 双足盘坐', text: '请轻坐蒲团，以毗卢七支坐调整身姿。第一支，双足盘坐，稳稳安住于大地之上。', pauseMs: 1800 },
  { key: 'qizhi_2', title: '二 · 脊柱如松', text: '第二支，脊柱如松，自然端直，不僵硬也不塌腰。', pauseMs: 1700 },
  { key: 'qizhi_3', title: '三 · 双肩松沉', text: '第三支，双肩松沉，微微向后舒展，打开胸怀。', pauseMs: 1700 },
  { key: 'qizhi_4', title: '四 · 手结定印', text: '第四支，双手结禅定印，轻放于丹田之前。', pauseMs: 1700 },
  { key: 'qizhi_5', title: '五 · 下颌微收', text: '第五支，下颌微收，颈项松柔放松。', pauseMs: 1600 },
  { key: 'qizhi_6', title: '六 · 舌抵上腭', text: '第六支，舌尖轻抵上腭，双唇自然轻闭。', pauseMs: 1600 },
  { key: 'qizhi_7', title: '七 · 轻闭双眼', text: '第七支，双眼轻闭，目光内收，准备跟随气息，缓缓开始。', pauseMs: 1500 }
];

export const BREATH_PROTOCOLS = {
  '478': {
    id: '478',
    name: '4-7-8 副交感安神',
    shortName: '4-7-8 安神',
    rhythmLabel: '吸 4s · 屏 7s · 呼 8s',
    benefit: '显著激活副交感神经，平复焦虑心悸、深度助眠',
    postureTip: '舌尖轻抵上腭，经鼻缓吸、经口如吹拂羽毛般细长呼出。',
    defaultRounds: 6,
    phases: [
      { key: 'inhale', label: '缓吸', sec: 4, scale: 1.24, cue: '经鼻轻柔吸气，感受气息直入下腹', voiceEarly: 'breath_inhale_slow', voiceLate: 'breath_inhale' },
      { key: 'hold', label: '屏息', sec: 7, scale: 1.24, cue: '柔和含住气息，不耸肩、不憋紧', voiceEarly: 'breath_hold', voiceLate: 'breath_hold_short' },
      { key: 'exhale', label: '长呼', sec: 8, scale: 0.82, cue: '细长而匀缓地吐出，双肩随呼气彻底下沉', voiceEarly: 'breath_exhale_long', voiceLate: 'breath_exhale' }
    ]
  },
  box: {
    id: 'box',
    name: '箱式平衡呼吸',
    shortName: '箱式 4-4-4-4',
    rhythmLabel: '吸 4s · 屏 4s · 呼 4s · 空 4s',
    benefit: '快速稳定心率与情绪波动，回归清明专注',
    postureTip: '脊柱自然中正，四段等长如正方形四边，平稳柔和无顿挫。',
    defaultRounds: 8,
    phases: [
      { key: 'inhale', label: '匀吸', sec: 4, scale: 1.22, cue: '均匀吸气，胸腹如容器般自然充盈', voiceEarly: 'breath_inhale_slow', voiceLate: 'breath_inhale' },
      { key: 'hold', label: '止息', sec: 4, scale: 1.22, cue: '轻停片刻，觉察此刻内在的宁静', voiceEarly: 'breath_hold', voiceLate: 'breath_hold_short' },
      { key: 'exhale', label: '匀呼', sec: 4, scale: 0.84, cue: '平稳呼气，放下眉心与下颌的紧绷', voiceEarly: 'breath_exhale', voiceLate: 'breath_exhale' },
      { key: 'rest', label: '空停', sec: 4, scale: 0.84, cue: '吐尽后的微暂停顿，安静等待下一口气升起', voiceEarly: 'breath_rest', voiceLate: 'breath_rest' }
    ]
  },
  sigh: {
    id: 'sigh',
    name: '生理叹息深度释放',
    shortName: '生理叹息',
    rhythmLabel: '深吸 2.5s · 补吸 1.5s · 长呼 6s',
    benefit: '神经科学验证最快释放胸闷与交感神经高压的方法',
    postureTip: '先鼻吸至八分满，再轻补一小口打开肺泡，随后彻底长叹呼出。',
    defaultRounds: 8,
    phases: [
      { key: 'inhale', label: '深吸', sec: 2.5, scale: 1.15, cue: '经鼻深吸，让空气充盈胸腹', voiceEarly: 'breath_inhale_deep', voiceLate: 'breath_inhale_deep' },
      { key: 'inhale2', label: '补吸', sec: 1.5, scale: 1.28, cue: '在顶峰再轻柔补吸一小口，完全舒展肺部', voiceEarly: 'breath_inhale_topup', voiceLate: 'breath_inhale_topup' },
      { key: 'exhale', label: '叹呼', sec: 6, scale: 0.8, cue: '如释放重担般缓缓长呼，全身随重力放松', voiceEarly: 'breath_exhale_long', voiceLate: 'breath_exhale' }
    ]
  },
  coherent: {
    id: 'coherent',
    name: '心肺共振慢呼吸',
    shortName: '共振 5.5-5.5',
    rhythmLabel: '缓吸 5.5s · 缓呼 5.5s',
    benefit: '约 5.5 次/分达到心肺共振频率，提升 HRV 与禅定深度',
    postureTip: '吸呼自然衔接如潮汐往复，不设停顿，专注觉察鼻端微凉与温热。',
    defaultRounds: 10,
    phases: [
      { key: 'inhale', label: '潮起 · 吸', sec: 5.5, scale: 1.24, cue: '绵长缓吸，腹部如莲花般柔和外展', voiceEarly: 'breath_inhale_slow', voiceLate: 'breath_inhale' },
      { key: 'exhale', label: '潮落 · 呼', sec: 5.5, scale: 0.82, cue: '绵长缓呼，气息如林间白雾归于山谷', voiceEarly: 'breath_exhale_long', voiceLate: 'breath_exhale' }
    ]
  }
};

const QUICK_PREP_SECONDS = 5;

const PROGRESSIVE_INSIGHTS = [
  '将注意力轻轻安放在鼻尖与丹田之间，不必评判杂念。',
  '觉察每次呼气末梢，肩颈与眼周是否又柔软了一分。',
  '若思绪飘远，只须温和察觉，再轻带回这一口气上。',
  '无需用力控制，让身体自己记起大地的承托与节奏。',
  '临近收功，细细感受此刻心神澄清、呼吸绵长的余韵。'
];

export class BreathworkController {
  constructor(elements, audio, callbacks) {
    this.el = elements;
    this.audio = audio;
    this.cb = callbacks;

    this.protocolId = '478';
    this.targetRounds = 6;
    this.voiceGuideEnabled = true;
    this.qizhiPrepEnabled = true;
    this.audioCueEnabled = true;
    this.hapticEnabled = true;

    this.running = false;
    this.stage = 'idle'; // 'idle' | 'qizhi' | 'prep' | 'active'
    this.currentRound = 0;
    this.phaseIndex = 0;
    this.phaseStartMs = 0;
    this.sessionStartMs = 0;
    this._rafId = null;
    this._qizhiRunId = 0;
    this._qizhiPauseTimer = null;

    this._bindControls();
    this.renderProtocolInfo();
  }

  applyPrefs(prefs) {
    if (prefs.breathProtocol && BREATH_PROTOCOLS[prefs.breathProtocol]) {
      this.protocolId = prefs.breathProtocol;
    }
    if (prefs.breathRounds) {
      this.targetRounds = prefs.breathRounds;
    }
    this.voiceGuideEnabled = prefs.breathVoiceGuide !== false;
    this.qizhiPrepEnabled = prefs.breathQizhiPrep !== false;
    this.audioCueEnabled = prefs.breathAudioCue !== false;
    this.hapticEnabled = prefs.breathHaptic !== false;

    if (this.el.voiceToggle) this.el.voiceToggle.checked = this.voiceGuideEnabled;
    if (this.el.qizhiToggle) this.el.qizhiToggle.checked = this.qizhiPrepEnabled;
    if (this.el.cueToggle) this.el.cueToggle.checked = this.audioCueEnabled;
    if (this.el.hapticToggle) this.el.hapticToggle.checked = this.hapticEnabled;
    this.renderProtocolInfo();
  }

  _bindControls() {
    this.el.protocolBtns?.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.running) return;
        const id = btn.dataset.protocol;
        if (!BREATH_PROTOCOLS[id]) return;
        this.protocolId = id;
        this.targetRounds = BREATH_PROTOCOLS[id].defaultRounds;
        this.cb.onSavePrefs({ breathProtocol: id, breathRounds: this.targetRounds });
        this.renderProtocolInfo();
      });
    });

    this.el.roundBtns?.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.running) return;
        const r = Number(btn.dataset.rounds);
        if (!r) return;
        this.targetRounds = r;
        this.cb.onSavePrefs({ breathRounds: r });
        this.renderProtocolInfo();
      });
    });

    this.el.voiceToggle?.addEventListener('change', (e) => {
      this.voiceGuideEnabled = e.target.checked;
      this.cb.onSavePrefs({ breathVoiceGuide: this.voiceGuideEnabled });
    });

    this.el.qizhiToggle?.addEventListener('change', (e) => {
      this.qizhiPrepEnabled = e.target.checked;
      this.cb.onSavePrefs({ breathQizhiPrep: this.qizhiPrepEnabled });
    });

    this.el.cueToggle?.addEventListener('change', (e) => {
      this.audioCueEnabled = e.target.checked;
      this.cb.onSavePrefs({ breathAudioCue: this.audioCueEnabled });
    });

    this.el.hapticToggle?.addEventListener('change', (e) => {
      this.hapticEnabled = e.target.checked;
      this.cb.onSavePrefs({ breathHaptic: this.hapticEnabled });
    });

    this.el.skipPrepBtn?.addEventListener('click', () => {
      if (this.running && (this.stage === 'qizhi' || this.stage === 'prep')) {
        this._beginActiveBreathing();
      }
    });

    this.el.startBtn?.addEventListener('click', () => {
      if (this.running) {
        this.stop(true);
      } else {
        this.start();
      }
    });
  }

  renderProtocolInfo() {
    const p = BREATH_PROTOCOLS[this.protocolId];
    this.el.protocolBtns?.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.protocol === this.protocolId);
    });
    this.el.roundBtns?.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.rounds) === this.targetRounds);
    });

    const cycleSec = p.phases.reduce((sum, ph) => sum + ph.sec, 0);
    const prepEst = this.qizhiPrepEnabled ? 42 : QUICK_PREP_SECONDS;
    const totalMin = Math.max(1, Math.round((cycleSec * this.targetRounds + prepEst) / 60));

    if (this.el.benefitText) {
      this.el.benefitText.textContent = `${p.rhythmLabel} · ${p.benefit}`;
    }
    if (this.el.guidanceText && !this.running) {
      this.el.guidanceText.textContent = `调身要领：${p.postureTip}`;
    }
    if (this.el.phaseWord && !this.running) {
      this.el.phaseWord.textContent = p.shortName;
    }
    if (this.el.phaseSec && !this.running) {
      this.el.phaseSec.textContent = `${this.targetRounds} 轮 · 约 ${totalMin} 分钟`;
    }
    if (this.el.startBtn) {
      this.el.startBtn.textContent = this.running ? '结束观息' : '起式 · 真人语音观息';
      this.el.startBtn.classList.toggle('is-running', this.running);
    }
    if (this.el.skipPrepBtn) {
      this.el.skipPrepBtn.hidden = !(this.running && (this.stage === 'qizhi' || this.stage === 'prep'));
    }
    if (this.el.configBox) {
      this.el.configBox.classList.toggle('is-dimmed', this.running);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.currentRound = 1;
    this.phaseIndex = 0;
    this.sessionStartMs = performance.now();
    this.phaseStartMs = this.sessionStartMs;
    this._qizhiRunId += 1;

    this.audio.ensureContext();
    // Warm up voice clips in background for seamless zero-lag transitions
    if (this.voiceGuideEnabled) {
      this.audio.preloadVoices();
    }
    this.audio.playBowl('seat');
    if (!this.audio.ambientActive) {
      this.audio.startAmbient();
    }

    this.cb.onStateChange?.('running', '观息中');
    this._updateOrbVisual(1.0, 0.8);

    if (this.qizhiPrepEnabled) {
      this.stage = 'qizhi';
      this.renderProtocolInfo();
      this._runQizhiSequence(this._qizhiRunId);
    } else {
      this.stage = 'prep';
      this.renderProtocolInfo();
      const p = BREATH_PROTOCOLS[this.protocolId];
      if (this.el.phaseWord) this.el.phaseWord.textContent = '安坐调息';
      if (this.el.guidanceText) {
        this.el.guidanceText.textContent = `轻闭双眼，双肩自然下沉。${p.postureTip}`;
      }
      this._tick();
    }
  }

  async _runQizhiSequence(runId) {
    const wait = (ms) =>
      new Promise((resolve) => {
        clearTimeout(this._qizhiPauseTimer);
        this._qizhiPauseTimer = setTimeout(resolve, ms);
      });

    // Brief 1.1s pause to let the opening bowl breathe before the teacher speaks
    if (this.el.phaseWord) this.el.phaseWord.textContent = '毗卢七支坐';
    if (this.el.phaseSec) this.el.phaseSec.textContent = '闭眼聆听 · 调身起式';
    if (this.el.guidanceText) {
      this.el.guidanceText.textContent = '请先闭上双眼，听随导师语音逐步安顿身姿。';
    }
    await wait(1100);
    if (!this.running || this._qizhiRunId !== runId || this.stage !== 'qizhi') return;

    for (let i = 0; i < QIZHI_STEPS.length; i++) {
      if (!this.running || this._qizhiRunId !== runId || this.stage !== 'qizhi') return;
      const step = QIZHI_STEPS[i];

      if (this.el.phaseWord) this.el.phaseWord.textContent = step.title;
      if (this.el.phaseSec) this.el.phaseSec.textContent = `七支坐调身 · ${i + 1}/7`;
      if (this.el.guidanceText) this.el.guidanceText.textContent = step.text;

      // Gentle breathing orb pulse for each posture adjustment
      this._updateOrbVisual(i % 2 === 0 ? 1.08 : 0.96, 1.8);

      if (this.voiceGuideEnabled) {
        await this.audio.playVoice(step.key, step.text, { duckAmbient: true });
      } else {
        await wait(2400);
      }

      if (!this.running || this._qizhiRunId !== runId || this.stage !== 'qizhi') return;
      await wait(step.pauseMs);
    }

    if (!this.running || this._qizhiRunId !== runId || this.stage !== 'qizhi') return;
    this._beginActiveBreathing();
  }

  _beginActiveBreathing() {
    clearTimeout(this._qizhiPauseTimer);
    this._qizhiRunId += 1;
    this.audio.stopVoice();

    this.stage = 'active';
    this.currentRound = 1;
    this.renderProtocolInfo();
    this.audio.playBowl('start');
    this._enterPhase(0);
    cancelAnimationFrame(this._rafId);
    this._tick();
  }

  stop(manual = false) {
    if (!this.running) return;
    const elapsedSec = Math.round((performance.now() - this.sessionStartMs) / 1000);
    const completedRounds = this.stage === 'active' ? Math.max(0, this.currentRound - (manual ? 1 : 0)) : 0;

    this.running = false;
    this.stage = 'idle';
    this._qizhiRunId += 1;
    clearTimeout(this._qizhiPauseTimer);
    cancelAnimationFrame(this._rafId);
    this._rafId = null;
    this.audio.stopVoice();

    this._updateOrbVisual(1.0, 0.6);
    this.renderProtocolInfo();
    this.cb.onStateChange?.('idle', '静坐中');

    if (!manual || elapsedSec >= 20) {
      this.audio.playBowl('end');
      if (!manual && this.voiceGuideEnabled) {
        setTimeout(() => {
          this.audio.playVoice(
            'breath_closing',
            '观息圆满。请保持闭眼片刻，细细感受此刻呼吸绵长、身心轻安的宁静，随后缓缓睁开双眼。',
            { duckAmbient: true }
          );
        }, 700);
      }
      const p = BREATH_PROTOCOLS[this.protocolId];
      this.cb.onComplete?.({
        type: 'breath',
        label: `观息 · ${p.name}`,
        durationSec: Math.max(elapsedSec, 15),
        summary: `已完成 ${Math.max(1, completedRounds)} 轮「${p.name}」`
      });
    }
  }

  _enterPhase(index) {
    const p = BREATH_PROTOCOLS[this.protocolId];
    const phase = p.phases[index];
    this.phaseIndex = index;
    this.phaseStartMs = performance.now();

    if (this.el.phaseWord) this.el.phaseWord.textContent = phase.label;

    if (index === 0) {
      const progressRatio = (this.currentRound - 1) / Math.max(1, this.targetRounds - 1);
      const insightIdx = Math.min(
        PROGRESSIVE_INSIGHTS.length - 1,
        Math.floor(progressRatio * PROGRESSIVE_INSIGHTS.length)
      );
      if (this.el.guidanceText) {
        this.el.guidanceText.textContent =
          this.currentRound === 1
            ? phase.cue
            : `第 ${this.currentRound}/${this.targetRounds} 轮 · ${PROGRESSIVE_INSIGHTS[insightIdx]}`;
      }
    } else if (this.el.guidanceText) {
      this.el.guidanceText.textContent = phase.cue;
    }

    this._updateOrbVisual(phase.scale, phase.sec);

    // Real human voice cue (full gentle guidance in rounds 1-2, concise serene cues from round 3+)
    if (this.voiceGuideEnabled) {
      const clipKey = this.currentRound <= 2 ? phase.voiceEarly : phase.voiceLate;
      if (clipKey) {
        this.audio.playVoice(clipKey, phase.label, { duckAmbient: false });
      }
    } else if (this.audioCueEnabled) {
      this.audio.playBreathCue(phase.key);
    }

    // Subtle harmonic chime layered quietly alongside voice when both enabled
    if (this.voiceGuideEnabled && this.audioCueEnabled) {
      this.audio.playBreathCue(phase.key);
    }

    if (this.hapticEnabled && navigator.vibrate) {
      if (phase.key === 'inhale') navigator.vibrate(22);
      else if (phase.key === 'inhale2') navigator.vibrate([15, 45, 15]);
      else if (phase.key === 'exhale') navigator.vibrate(32);
      else navigator.vibrate(12);
    }
  }

  _updateOrbVisual(scale, transitionSec) {
    if (!this.el.orb) return;
    this.el.orb.style.transition = `transform ${transitionSec}s cubic-bezier(0.37, 0, 0.25, 1)`;
    this.el.orb.style.transform = `scale(${scale})`;
    if (this.el.orbAura) {
      this.el.orbAura.style.transition = `transform ${transitionSec}s cubic-bezier(0.37, 0, 0.25, 1), opacity ${transitionSec}s ease`;
      this.el.orbAura.style.transform = `scale(${scale * 1.12})`;
      this.el.orbAura.style.opacity = scale > 1.1 ? '0.88' : '0.35';
    }
  }

  _tick() {
    if (!this.running) return;
    const now = performance.now();

    if (this.stage === 'prep') {
      const elapsed = (now - this.phaseStartMs) / 1000;
      const remain = Math.max(0, QUICK_PREP_SECONDS - elapsed);
      if (this.el.phaseSec) {
        this.el.phaseSec.textContent = `${Math.ceil(remain)} 秒后入息`;
      }
      if (elapsed >= QUICK_PREP_SECONDS) {
        this._beginActiveBreathing();
        return;
      }
    } else if (this.stage === 'active') {
      const p = BREATH_PROTOCOLS[this.protocolId];
      const phase = p.phases[this.phaseIndex];
      const elapsed = (now - this.phaseStartMs) / 1000;
      const remain = Math.max(0, phase.sec - elapsed);

      if (this.el.phaseSec) {
        this.el.phaseSec.textContent = `${remain.toFixed(1)}s · 第 ${this.currentRound}/${this.targetRounds} 轮`;
      }

      if (elapsed >= phase.sec) {
        const nextIdx = this.phaseIndex + 1;
        if (nextIdx < p.phases.length) {
          this._enterPhase(nextIdx);
        } else {
          this.currentRound += 1;
          if (this.currentRound > this.targetRounds) {
            this.currentRound = this.targetRounds;
            this.stop(false);
            return;
          }
          this._enterPhase(0);
        }
      }
    }

    this._rafId = requestAnimationFrame(() => this._tick());
  }
}
