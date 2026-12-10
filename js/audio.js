/**
 * ZenAudioEngine v2 — Ultra-clean, zero-static offline Web Audio API soundscape,
 * pure-sine Himalayan chakra resonance, and serene male Zen Master voice guidance.
 */

export const CHAKRA_PRESETS = [
  {
    id: 'off',
    name: '静音',
    freqLabel: '关闭',
    desc: '仅保留自然声景与起止铜钵'
  },
  {
    id: 'himalaya',
    name: '山林颂钵',
    freqLabel: '108 · 216 · 432 Hz',
    desc: '纯净喜马拉雅大地正弦共鸣，温润悠长',
    base: 216,
    sub: 108,
    high: 432,
    shimmerHz: 0.65
  },
  {
    id: 'root',
    name: '海底轮 · 扎根',
    freqLabel: '198 · 396 Hz',
    desc: '沉稳大地低频共鸣，释放焦虑与不安',
    base: 198,
    sub: 99,
    high: 396,
    shimmerHz: 0.55
  },
  {
    id: 'heart',
    name: '心轮 · 敞开',
    freqLabel: '264 · 528 Hz',
    desc: '温和疗愈纯音，滋养副交感神经放松',
    base: 264,
    sub: 132,
    high: 528,
    shimmerHz: 0.72
  },
  {
    id: 'thirdEye',
    name: '眉心轮 · 清明',
    freqLabel: '213 · 426 · 852 Hz',
    desc: '清澈通透高泛音，收敛散乱思绪',
    base: 213,
    sub: 106.5,
    high: 426,
    shimmer: 852,
    shimmerHz: 0.78
  },
  {
    id: 'crown',
    name: '顶轮 · 空灵',
    freqLabel: '240.75 · 963 Hz',
    desc: '悠长空灵泛音，进入宽广静寂觉察',
    base: 240.75,
    sub: 120.375,
    high: 481.5,
    shimmer: 963,
    shimmerHz: 0.82
  }
];

export const VOICE_CLIPS = {
  qizhi_1: './audio/voice/qizhi_1.mp3',
  qizhi_2: './audio/voice/qizhi_2.mp3',
  qizhi_3: './audio/voice/qizhi_3.mp3',
  qizhi_4: './audio/voice/qizhi_4.mp3',
  qizhi_5: './audio/voice/qizhi_5.mp3',
  qizhi_6: './audio/voice/qizhi_6.mp3',
  qizhi_7: './audio/voice/qizhi_7.mp3',
  breath_inhale: './audio/voice/breath_inhale.mp3',
  breath_inhale_slow: './audio/voice/breath_inhale_slow.mp3',
  breath_inhale_deep: './audio/voice/breath_inhale_deep.mp3',
  breath_inhale_topup: './audio/voice/breath_inhale_topup.mp3',
  breath_hold: './audio/voice/breath_hold.mp3',
  breath_hold_short: './audio/voice/breath_hold_short.mp3',
  breath_exhale: './audio/voice/breath_exhale.mp3',
  breath_exhale_long: './audio/voice/breath_exhale_long.mp3',
  breath_rest: './audio/voice/breath_rest.mp3',
  breath_closing: './audio/voice/breath_closing.mp3'
};

export class ZenAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientBus = null;
    this.voiceBus = null;
    this.voiceInput = null;
    this.reverbNode = null;
    this.reverbSend = null;

    this.streamNoiseBuffer = null;
    this.windNoiseBuffer = null;
    this.rainNoiseBuffer = null;

    this.masterMuted = false;
    this.levels = {
      birds: 0.45,
      stream: 0.4,
      wind: 0.35,
      rain: 0,
      chakra: 0.5,
      voice: 0.9
    };
    this.chakraPresetId = 'himalaya';
    this.ambientActive = false;

    this._layers = {};
    this._chakraNodes = null;
    this._birdTimer = null;
    this._dropletTimer = null;
    this._sympatheticTimer = null;

    this._voiceBuffers = new Map();
    this._voiceLoading = new Map();
    this._activeVoiceSrc = null;
    this._activeVoiceGain = null;
    this._voiceToken = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterMuted ? 0 : 0.88;

      // Gentle safety limiter only (no aggressive pumping of quiet background)
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.005;
      this.limiter.release.value = 0.15;

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      // Ambient bus allows smooth ducking while the Zen Master speaks
      this.ambientBus = this.ctx.createGain();
      this.ambientBus.gain.value = 1.0;
      this.ambientBus.connect(this.masterGain);

      // Clean warm human voice bus
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = this.levels.voice ?? 0.9;
      const voiceHp = this.ctx.createBiquadFilter();
      voiceHp.type = 'highpass';
      voiceHp.frequency.value = 85;
      voiceHp.connect(this.voiceBus);
      this.voiceInput = voiceHp;
      this.voiceBus.connect(this.masterGain);

      // Silky heavily damped wooden-hall reverb (ONLY for tonal bells, birds, droplets & subtle voice — NEVER for noise layers)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.normalize = true;
      this.reverbNode.buffer = this._createSmoothHallImpulse(2.4, 3.0);

      const reverbLp = this.ctx.createBiquadFilter();
      reverbLp.type = 'lowpass';
      reverbLp.frequency.value = 1800;

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.24;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbLp);
      reverbLp.connect(this.ambientBus);

      // Subtle hall warmth for teacher voice
      this.voiceReverbSend = this.ctx.createGain();
      this.voiceReverbSend.gain.value = 0.09;
      this.voiceBus.connect(this.voiceReverbSend);
      this.voiceReverbSend.connect(this.reverbNode);

      // Three independent, uncorrelated, velvety low-passed noise buffers (zero comb-filtering, zero loop clicks)
      this.streamNoiseBuffer = this._createVelvetNoiseBuffer(10, 0.78);
      this.windNoiseBuffer = this._createVelvetNoiseBuffer(12, 0.93);
      this.rainNoiseBuffer = this._createVelvetNoiseBuffer(10, 0.65);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createSmoothHallImpulse(durationSec, decayRate) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft fade-in over first 15ms avoids harsh initial slap
        const onset = Math.min(1, i / (rate * 0.015));
        const env = onset * Math.pow(1 - t, decayRate);
        const white = Math.random() * 2 - 1;
        // Double one-pole smoothing for silky wooden warmth with zero grain
        s1 = s1 * 0.84 + white * 0.16;
        s2 = s2 * 0.84 + s1 * 0.16;
        data[i] = s2 * env;
      }
    }
    return impulse;
  }

  /**
   * Generates a silky, uncorrelated stereo noise buffer with equal-power loop crossfade
   * and heavy analog-style smoothing so it never sounds like electrical static.
   */
  _createVelvetNoiseBuffer(durationSec, smoothness = 0.85) {
    const rate = this.ctx.sampleRate;
    const fadeLen = Math.floor(rate * 1.4);
    const rawLen = Math.floor(rate * durationSec) + fadeLen;
    const finalLen = rawLen - fadeLen;
    const buffer = this.ctx.createBuffer(2, finalLen, rate);

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(rawLen);
      let a = 0;
      let b = 0;
      let dc = 0;
      let peak = 0.0001;
      const alpha = 1 - smoothness;

      for (let i = 0; i < rawLen; i++) {
        const white = Math.random() * 2 - 1;
        a = a * smoothness + white * alpha;
        b = b * smoothness + a * alpha;
        // Gentle DC blocker
        dc = dc * 0.999 + b * 0.001;
        const val = b - dc;
        raw[i] = val;
        const abs = Math.abs(val);
        if (abs > peak) peak = abs;
      }

      const out = buffer.getChannelData(ch);
      const norm = 0.45 / peak;
      for (let i = 0; i < finalLen; i++) {
        out[i] = raw[i] * norm;
      }

      // Equal-power sine/cosine crossfade for 100% seamless click-free looping
      for (let i = 0; i < fadeLen; i++) {
        const theta = (i / fadeLen) * (Math.PI / 2);
        out[i] = raw[i] * norm * Math.sin(theta) + raw[finalLen + i] * norm * Math.cos(theta);
      }
    }
    return buffer;
  }

  async preloadVoices(keys = Object.keys(VOICE_CLIPS)) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    await Promise.all(keys.map((k) => this._loadVoiceBuffer(k).catch(() => null)));
  }

  async _loadVoiceBuffer(key) {
    if (this._voiceBuffers.has(key)) return this._voiceBuffers.get(key);
    if (this._voiceLoading.has(key)) return this._voiceLoading.get(key);
    const url = VOICE_CLIPS[key];
    if (!url || !this.ctx) return null;

    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => this.ctx.decodeAudioData(arr))
      .then((buf) => {
        this._voiceBuffers.set(key, buf);
        this._voiceLoading.delete(key);
        return buf;
      })
      .catch(() => {
        this._voiceLoading.delete(key);
        return null;
      });

    this._voiceLoading.set(key, promise);
    return promise;
  }

  stopVoice() {
    this._voiceToken += 1;
    if (this._activeVoiceSrc) {
      try {
        if (this._activeVoiceGain && this.ctx) {
          this._activeVoiceGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02);
        }
        const s = this._activeVoiceSrc;
        setTimeout(() => {
          try { s.stop(); } catch (_) {}
          try { s.disconnect(); } catch (_) {}
        }, 70);
      } catch (_) {}
      this._activeVoiceSrc = null;
      this._activeVoiceGain = null;
    }
    if (this.ambientBus && this.ctx) {
      this.ambientBus.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.25);
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  async playVoice(key, fallbackText = '', { duckAmbient = true } = {}) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterMuted || (this.levels.voice ?? 0.9) <= 0.01) return;

    this.stopVoice();
    const myToken = this._voiceToken;

    const buffer = await this._loadVoiceBuffer(key);
    if (myToken !== this._voiceToken) return;

    if (!buffer) {
      return this._speakFallback(fallbackText, myToken);
    }

    return new Promise((resolve) => {
      if (myToken !== this._voiceToken) {
        resolve();
        return;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.035);

      src.connect(g);
      g.connect(this.voiceInput);

      this._activeVoiceSrc = src;
      this._activeVoiceGain = g;

      if (duckAmbient && this.ambientBus) {
        this.ambientBus.gain.setTargetAtTime(0.62, ctx.currentTime, 0.18);
      }

      src.onended = () => {
        if (this._activeVoiceSrc === src) {
          this._activeVoiceSrc = null;
          this._activeVoiceGain = null;
        }
        if (duckAmbient && this.ambientBus && myToken === this._voiceToken) {
          this.ambientBus.gain.setTargetAtTime(1.0, ctx.currentTime, 0.35);
        }
        resolve();
      };

      try {
        src.start(ctx.currentTime);
      } catch (_) {
        resolve();
      }
    });
  }

  _speakFallback(text, token) {
    if (!text || typeof window === 'undefined' || !window.speechSynthesis) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      if (token !== this._voiceToken) return resolve();
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = 0.84;
        utter.pitch = 0.92;
        utter.volume = Math.min(1, this.levels.voice ?? 0.9);
        const voices = window.speechSynthesis.getVoices();
        const zh = voices.find((v) => /zh[-_]CN/i.test(v.lang));
        if (zh) utter.voice = zh;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch (_) {
        resolve();
      }
    });
  }

  /**
   * Pure-sine Himalayan Copper Singing Bowl strike (zero noise click, lush 10s decay)
   */
  playBowl(kind = 'start') {
    const ctx = this.ensureContext();
    if (!ctx || this.masterMuted) return;

    const now = ctx.currentTime;
    const profiles = {
      start: { base: 198, decay: 10.0, gain: 0.22 },
      end: { base: 216, decay: 11.0, gain: 0.24 },
      interval: { base: 324, decay: 6.0, gain: 0.14 },
      seat: { base: 256, decay: 5.5, gain: 0.15 }
    };
    const p = profiles[kind] || profiles.start;

    const partials = [
      { freq: p.base, amp: p.gain, decay: p.decay },
      { freq: p.base + 0.9, amp: p.gain * 0.58, decay: p.decay * 0.94 },
      { freq: p.base * 2.756, amp: p.gain * 0.26, decay: p.decay * 0.65 },
      { freq: p.base * 2.756 + 1.2, amp: p.gain * 0.12, decay: p.decay * 0.58 },
      { freq: p.base * 5.404, amp: p.gain * 0.06, decay: p.decay * 0.36 }
    ];

    partials.forEach((pt) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pt.freq, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(pt.amp, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + pt.decay);

      osc.connect(g);
      g.connect(this.masterGain);
      g.connect(this.reverbSend);

      osc.start(now);
      osc.stop(now + pt.decay + 0.1);
    });
  }

  /**
   * Gentle eyes-closed pure-sine pentatonic cue for breath transitions
   */
  playBreathCue(phase) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterMuted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';

    if (phase === 'inhale') {
      osc.frequency.setValueAtTime(288, now);
      osc.frequency.exponentialRampToValueAtTime(342, now + 0.45);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    } else if (phase === 'inhale2') {
      osc.frequency.setValueAtTime(384, now);
      osc.frequency.exponentialRampToValueAtTime(432, now + 0.35);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    } else if (phase === 'hold') {
      osc.frequency.setValueAtTime(432, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    } else if (phase === 'exhale') {
      osc.frequency.setValueAtTime(324, now);
      osc.frequency.exponentialRampToValueAtTime(216, now + 0.55);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    } else {
      osc.frequency.setValueAtTime(198, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.035, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    }

    osc.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 1.75);
  }

  startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.ambientActive) {
      this._applyAllLevels();
      return;
    }
    this.ambientActive = true;

    this._startStreamLayer();
    this._startWindLayer();
    this._startRainLayer();
    this._startBirdsScheduler();
    this._startChakraLayer(this.chakraPresetId);
    this._applyAllLevels();
  }

  stopAmbient() {
    if (!this.ambientActive) return;
    this.ambientActive = false;

    clearTimeout(this._birdTimer);
    clearTimeout(this._dropletTimer);
    clearTimeout(this._sympatheticTimer);
    this._birdTimer = null;
    this._dropletTimer = null;
    this._sympatheticTimer = null;

    const now = this.ctx ? this.ctx.currentTime : 0;

    Object.values(this._layers).forEach((layer) => {
      if (!layer) return;
      try {
        layer.gain.gain.cancelScheduledValues(now);
        layer.gain.gain.setTargetAtTime(0.0001, now, 0.25);
        setTimeout(() => {
          layer.nodes.forEach((n) => {
            try { n.stop(); } catch (_) {}
            try { n.disconnect(); } catch (_) {}
          });
        }, 900);
      } catch (_) {}
    });
    this._layers = {};

    this._stopChakraLayer();
  }

  toggleAmbient() {
    if (this.ambientActive) this.stopAmbient();
    else this.startAmbient();
    return this.ambientActive;
  }

  setMasterMuted(muted) {
    this.masterMuted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, this.ctx.currentTime, 0.12);
    }
  }

  setLevel(key, value) {
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    this.levels[key] = v;
    if (key === 'voice' && this.voiceBus && this.ctx) {
      this.voiceBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.12);
    }
    if (this.ambientActive) {
      this._applyAllLevels();
    }
  }

  setChakraPreset(presetId) {
    this.chakraPresetId = presetId;
    if (this.ambientActive) {
      this._stopChakraLayer();
      this._startChakraLayer(presetId);
    }
  }

  _applyAllLevels() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.voiceBus) {
      this.voiceBus.gain.setTargetAtTime(this.levels.voice ?? 0.9, now, 0.12);
    }
    if (this._layers.stream) {
      this._layers.stream.gain.gain.setTargetAtTime(this.levels.stream * 0.17, now, 0.25);
    }
    if (this._layers.wind) {
      this._layers.wind.gain.gain.setTargetAtTime(this.levels.wind * 0.22, now, 0.25);
    }
    if (this._layers.rain) {
      this._layers.rain.gain.gain.setTargetAtTime(this.levels.rain * 0.14, now, 0.25);
    }
    if (this._chakraNodes && this._chakraNodes.gain) {
      this._chakraNodes.gain.gain.setTargetAtTime(this.levels.chakra * 0.24, now, 0.35);
    }
  }

  /**
   * Warm babbling mountain creek (low-passed silky murmur + musical water droplets, ZERO static hiss)
   */
  _startStreamLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.streamNoiseBuffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 190;

    // Gentle low-mid water warmth — strictly capped below 1050Hz so zero electrical hiss
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 780;
    lp.Q.value = 0.8;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.22;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    const outGain = ctx.createGain();
    outGain.gain.value = 0.0001;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(outGain);
    // Dry only (do NOT send noise to reverb!)
    outGain.connect(this.ambientBus);

    src.start();
    lfo.start();

    this._layers.stream = { gain: outGain, nodes: [src, lfo, hp, lp, lfoGain, outGain] };

    // Crisp musical creek water droplets (routed cleanly to hall reverb)
    const scheduleDroplet = () => {
      if (!this.ambientActive) return;
      const delay = 1300 + Math.random() * 2900;
      this._dropletTimer = setTimeout(() => {
        if (this.ambientActive && this.levels.stream > 0.05 && !this.masterMuted) {
          this._triggerWaterDroplet(this.levels.stream);
        }
        scheduleDroplet();
      }, delay);
    };
    scheduleDroplet();
  }

  _triggerWaterDroplet(level) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    const fStart = 880 + Math.random() * 620;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.55, now + 0.06);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022 * level, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(g);
    if (pan) {
      pan.pan.value = (Math.random() * 1.1) - 0.55;
      g.connect(pan);
      pan.connect(this.reverbSend);
      pan.connect(this.ambientBus);
    } else {
      g.connect(this.reverbSend);
    }

    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Velvety mountain pine breeze (deep warm air below 460Hz, zero static)
   */
  _startWindLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.windNoiseBuffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    lp.Q.value = 0.6;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.065;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    const gustLfo = ctx.createOscillator();
    gustLfo.frequency.value = 0.095;
    const gustAmp = ctx.createGain();
    gustAmp.gain.value = 0.25;

    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.72;
    gustLfo.connect(gustAmp);
    gustAmp.connect(swellGain.gain);

    const outGain = ctx.createGain();
    outGain.gain.value = 0.0001;

    src.connect(lp);
    lp.connect(swellGain);
    swellGain.connect(outGain);
    // Dry only (zero reverb mud/static)
    outGain.connect(this.ambientBus);

    src.start();
    lfo.start();
    gustLfo.start();

    this._layers.wind = { gain: outGain, nodes: [src, lfo, gustLfo, lp, lfoGain, gustAmp, swellGain, outGain] };
  }

  /**
   * Soft forest drizzle (warm damped high end, zero harsh sizzle)
   */
  _startRainLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.rainNoiseBuffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 340;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1850;

    const outGain = ctx.createGain();
    outGain.gain.value = 0.0001;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(outGain);
    outGain.connect(this.ambientBus);

    src.start();
    this._layers.rain = { gain: outGain, nodes: [src, hp, lp, outGain] };
  }

  _startBirdsScheduler() {
    const loop = () => {
      if (!this.ambientActive) return;
      const waitMs = 2800 + Math.random() * 5400;
      this._birdTimer = setTimeout(() => {
        if (this.ambientActive && this.levels.birds > 0.04 && !this.masterMuted) {
          this._triggerForestBird(this.levels.birds);
        }
        loop();
      }, waitMs);
    };
    this._birdTimer = setTimeout(() => {
      if (this.ambientActive && this.levels.birds > 0.04 && !this.masterMuted) {
        this._triggerForestBird(this.levels.birds);
      }
      loop();
    }, 900);
  }

  _triggerForestBird(level) {
    const ctx = this.ctx;
    if (!ctx) return;

    const panVal = (Math.random() * 1.4) - 0.7;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = panVal;
      pan.connect(this.reverbSend);
      const dry = ctx.createGain();
      dry.gain.value = 0.4;
      pan.connect(dry);
      dry.connect(this.ambientBus);
    }

    const noteCount = Math.random() < 0.55 ? 2 : 3;
    const baseFreq = 2200 + Math.random() * 1400;
    const now = ctx.currentTime;

    for (let i = 0; i < noteCount; i++) {
      const startT = now + i * (0.15 + Math.random() * 0.09);
      const dur = 0.1 + Math.random() * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';

      const f1 = baseFreq * (0.92 + Math.random() * 0.22);
      const f2 = f1 * (Math.random() < 0.5 ? 1.2 : 0.8);
      osc.frequency.setValueAtTime(f1, startT);
      osc.frequency.exponentialRampToValueAtTime(f2, startT + dur * 0.65);
      osc.frequency.exponentialRampToValueAtTime(f1 * 1.04, startT + dur);

      const peak = (0.026 + Math.random() * 0.016) * level;
      g.gain.setValueAtTime(0.0001, startT);
      g.gain.linearRampToValueAtTime(peak, startT + dur * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

      osc.connect(g);
      if (pan) g.connect(pan);
      else g.connect(this.reverbSend);
      osc.start(startT);
      osc.stop(startT + dur + 0.04);
    }
  }

  /**
   * 100% pure-sine penetrating chakra resonance with ultra-slow organic singing-bowl shimmer
   * (zero triangle buzz, zero transformer hum)
   */
  _startChakraLayer(presetId) {
    if (!this.ctx || !presetId || presetId === 'off') return;
    const preset = CHAKRA_PRESETS.find((p) => p.id === presetId);
    if (!preset || !preset.base) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const nodes = [];

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.setTargetAtTime(this.levels.chakra * 0.24, now, 1.5);

    // Velvety lowpass filter with slow 15s meditative swell
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 780;
    toneFilter.Q.value = 0.5;

    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = 0.06;
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 210;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(toneFilter.frequency);
    filterLfo.start(now);
    nodes.push(filterLfo, filterLfoGain);

    toneFilter.connect(bus);
    bus.connect(this.ambientBus);
    bus.connect(this.reverbSend);

    const addPureSine = (freq, amp, panPos = 0) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.value = amp;

      osc.connect(g);
      if (ctx.createStereoPanner && panPos !== 0) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = panPos;
        g.connect(pan);
        pan.connect(toneFilter);
        nodes.push(pan);
      } else {
        g.connect(toneFilter);
      }
      osc.start(now);
      nodes.push(osc, g);
    };

    // Pure sine harmonic stack with ultra-gentle singing-bowl shimmer (< 0.85Hz)
    addPureSine(preset.sub, 0.22, 0);
    addPureSine(preset.base, 0.2, -0.35);
    addPureSine(preset.base + (preset.shimmerHz || 0.65), 0.19, 0.35);
    addPureSine(preset.base * 1.5, 0.055, 0.12); // pure sine fifth — warm & velvety
    addPureSine(preset.high, 0.06, -0.15);
    if (preset.shimmer) {
      addPureSine(preset.shimmer, 0.022, 0.2);
    }

    this._chakraNodes = { gain: bus, nodes: [...nodes, toneFilter, bus] };

    const scheduleSwell = () => {
      if (!this.ambientActive || this.chakraPresetId !== presetId) return;
      const delay = 14000 + Math.random() * 9000;
      this._sympatheticTimer = setTimeout(() => {
        if (this.ambientActive && this.levels.chakra > 0.05 && !this.masterMuted) {
          this._playSympatheticOvertone(preset.high, this.levels.chakra);
        }
        scheduleSwell();
      }, delay);
    };
    scheduleSwell();
  }

  _playSympatheticOvertone(freq, level) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042 * level, now + 2.4);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 8.5);

    osc.connect(g);
    g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 8.8);
  }

  _stopChakraLayer() {
    clearTimeout(this._sympatheticTimer);
    this._sympatheticTimer = null;
    if (!this._chakraNodes) return;

    const current = this._chakraNodes;
    this._chakraNodes = null;
    const now = this.ctx ? this.ctx.currentTime : 0;
    try {
      current.gain.gain.cancelScheduledValues(now);
      current.gain.gain.setTargetAtTime(0.0001, now, 0.35);
      setTimeout(() => {
        current.nodes.forEach((n) => {
          try { n.stop(); } catch (_) {}
          try { n.disconnect(); } catch (_) {}
        });
      }, 1200);
    } catch (_) {}
  }
}
