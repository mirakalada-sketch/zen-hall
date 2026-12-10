/**
 * ZenAudioEngine v3 — 100% Real Nature Field Recordings + Real Tibetan Singing Bowl
 * + Pure-Sine Himalayan Chakra Resonance + Male Zen Master Voice Guidance.
 * Zero synthetic noise generators, zero ConvolverNode hiss/buzz.
 */

export const CHAKRA_PRESETS = [
  {
    id: 'off',
    name: '静音',
    freqLabel: '关闭',
    desc: '仅保留真实自然声景与起止铜钵'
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

export const AMBIENT_TRACKS = {
  birds: './audio/ambient/birds.mp3',
  stream: './audio/ambient/stream.mp3',
  wind: './audio/ambient/wind.mp3',
  rain: './audio/ambient/rain.mp3'
};

export const BOWL_TRACK = './audio/ambient/bowl.mp3';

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

const AMBIENT_GAIN_SCALE = {
  birds: 0.62,
  stream: 0.46,
  wind: 0.44,
  rain: 0.45
};

export class ZenAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.limiter = null;
    this.ambientBus = null;
    this.voiceBus = null;
    this.voiceInput = null;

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

    this._ambientBuffers = new Map();
    this._ambientLoading = new Map();
    this._layers = {};
    this._ambientSessionToken = 0;

    this._bowlBuffer = null;
    this._bowlLoading = null;

    this._chakraNodes = null;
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
      this.masterGain.gain.value = this.masterMuted ? 0 : 0.9;

      // Transparent peak safety limiter only
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -2;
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

      // Clean direct human voice bus (no noise convolver)
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = this.levels.voice ?? 0.9;
      const voiceHp = this.ctx.createBiquadFilter();
      voiceHp.type = 'highpass';
      voiceHp.frequency.value = 85;
      voiceHp.connect(this.voiceBus);
      this.voiceInput = voiceHp;
      this.voiceBus.connect(this.masterGain);

      // Warm-preload the real Tibetan singing bowl in the background
      this._loadBowlBuffer().catch(() => null);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Trims MP3 encoder padding (65ms each end) and applies a 1.6s equal-power
   * sine/cosine loop crossfade directly on PCM samples for 100% gapless, click-free looping.
   */
  _makeSeamlessLoopBuffer(rawBuf, fadeSec = 1.6) {
    const rate = rawBuf.sampleRate;
    const trim = Math.min(Math.floor(rate * 0.065), Math.floor(rawBuf.length * 0.05));
    const usableLen = rawBuf.length - trim * 2;
    if (usableLen <= rate * 2) return rawBuf;

    const fadeLen = Math.min(Math.floor(rate * fadeSec), Math.floor(usableLen * 0.25));
    const outLen = usableLen - fadeLen;
    const channels = rawBuf.numberOfChannels;
    const loopBuf = this.ctx.createBuffer(channels, outLen, rate);

    for (let ch = 0; ch < channels; ch++) {
      const src = rawBuf.getChannelData(ch);
      const dst = loopBuf.getChannelData(ch);

      // Copy main body
      for (let i = fadeLen; i < outLen; i++) {
        dst[i] = src[trim + i];
      }

      // Equal-power crossfade tail into head
      for (let i = 0; i < fadeLen; i++) {
        const theta = (i / fadeLen) * (Math.PI / 2);
        const headSample = src[trim + i];
        const tailSample = src[trim + outLen + i];
        dst[i] = headSample * Math.sin(theta) + tailSample * Math.cos(theta);
      }
    }
    return loopBuf;
  }

  async _loadAmbientBuffer(key) {
    if (this._ambientBuffers.has(key)) return this._ambientBuffers.get(key);
    if (this._ambientLoading.has(key)) return this._ambientLoading.get(key);
    const url = AMBIENT_TRACKS[key];
    if (!url || !this.ctx) return null;

    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => this.ctx.decodeAudioData(arr))
      .then((decoded) => {
        const seamless = this._makeSeamlessLoopBuffer(decoded, 1.6);
        this._ambientBuffers.set(key, seamless);
        this._ambientLoading.delete(key);
        return seamless;
      })
      .catch(() => {
        this._ambientLoading.delete(key);
        return null;
      });

    this._ambientLoading.set(key, promise);
    return promise;
  }

  async _loadBowlBuffer() {
    if (this._bowlBuffer) return this._bowlBuffer;
    if (this._bowlLoading) return this._bowlLoading;
    if (!this.ctx) return null;

    this._bowlLoading = fetch(BOWL_TRACK)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => this.ctx.decodeAudioData(arr))
      .then((decoded) => {
        this._bowlBuffer = decoded;
        this._bowlLoading = null;
        return decoded;
      })
      .catch(() => {
        this._bowlLoading = null;
        return null;
      });

    return this._bowlLoading;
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
        this.ambientBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.18);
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
   * Authentic Tibetan Copper Singing Bowl (uses real studio recording bowl.mp3;
   * clean pure-sine fallback only while bowl.mp3 is still downloading on first tap)
   */
  playBowl(kind = 'start') {
    const ctx = this.ensureContext();
    if (!ctx || this.masterMuted) return;

    const profiles = {
      start: { rate: 0.92, gain: 0.68, base: 198, decay: 9.0 },
      end: { rate: 1.0, gain: 0.72, base: 216, decay: 10.0 },
      interval: { rate: 1.24, gain: 0.42, base: 324, decay: 5.5 },
      seat: { rate: 1.08, gain: 0.46, base: 256, decay: 5.0 }
    };
    const p = profiles[kind] || profiles.start;

    if (this._bowlBuffer) {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this._bowlBuffer;
      src.playbackRate.value = p.rate;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 0.02);

      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }

    // Trigger load for subsequent chimes, and play pure-sine chime immediately
    this._loadBowlBuffer().catch(() => null);
    const now = ctx.currentTime;
    [
      { freq: p.base, amp: 0.18, decay: p.decay },
      { freq: p.base + 0.85, amp: 0.1, decay: p.decay * 0.9 },
      { freq: p.base * 2.756, amp: 0.045, decay: p.decay * 0.6 }
    ].forEach((pt) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pt.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(pt.amp, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + pt.decay);
      osc.connect(g);
      g.connect(this.masterGain);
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
    osc.start(now);
    osc.stop(now + 1.75);
  }

  startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.ambientActive) {
      this._ensureActiveAmbientLayers();
      this._applyAllLevels();
      return;
    }
    this.ambientActive = true;
    this._ambientSessionToken += 1;

    this._ensureActiveAmbientLayers();
    this._startChakraLayer(this.chakraPresetId);
    this._applyAllLevels();
  }

  _ensureActiveAmbientLayers() {
    const token = this._ambientSessionToken;
    Object.keys(AMBIENT_TRACKS).forEach((key) => {
      if ((this.levels[key] || 0) > 0.01 && !this._layers[key]) {
        this._startRealTrackLayer(key, token);
      }
    });
  }

  async _startRealTrackLayer(key, sessionToken) {
    if (this._layers[key]) return;
    // Mark placeholder to prevent duplicate fetches
    this._layers[key] = { loading: true };

    const buffer = await this._loadAmbientBuffer(key);
    if (!this.ambientActive || sessionToken !== this._ambientSessionToken || !this.ctx || !buffer) {
      if (this._layers[key]?.loading) delete this._layers[key];
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.0001, now);

    src.connect(outGain);
    outGain.connect(this.ambientBus);

    // Randomize start offset slightly so multiple layers feel organic every visit
    const offset = Math.random() * Math.max(0.1, buffer.duration - 2);
    src.start(now, offset);

    this._layers[key] = {
      loading: false,
      gain: outGain,
      nodes: [src, outGain]
    };

    const target = (this.levels[key] || 0) * (AMBIENT_GAIN_SCALE[key] || 0.45);
    outGain.gain.setTargetAtTime(Math.max(0.0001, target), now, 0.8);
  }

  stopAmbient() {
    if (!this.ambientActive) return;
    this.ambientActive = false;
    this._ambientSessionToken += 1;

    clearTimeout(this._sympatheticTimer);
    this._sympatheticTimer = null;

    const now = this.ctx ? this.ctx.currentTime : 0;

    Object.values(this._layers).forEach((layer) => {
      if (!layer || layer.loading) return;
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
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.12);
    }
  }

  setLevel(key, value) {
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    this.levels[key] = v;
    if (key === 'voice' && this.voiceBus && this.ctx) {
      this.voiceBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.12);
    }
    if (this.ambientActive) {
      if (AMBIENT_TRACKS[key] && v > 0.01 && !this._layers[key]) {
        this._startRealTrackLayer(key, this._ambientSessionToken);
      }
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

    Object.keys(AMBIENT_TRACKS).forEach((key) => {
      const layer = this._layers[key];
      if (layer && !layer.loading && layer.gain) {
        const target = (this.levels[key] || 0) * (AMBIENT_GAIN_SCALE[key] || 0.45);
        layer.gain.gain.setTargetAtTime(target <= 0.001 ? 0.0001 : target, now, 0.25);
      }
    });

    if (this._chakraNodes && this._chakraNodes.gain) {
      const target = (this.levels.chakra || 0) * 0.22;
      this._chakraNodes.gain.gain.setTargetAtTime(target <= 0.001 ? 0.0001 : target, now, 0.35);
    }
  }

  /**
   * 100% pure-sine penetrating Himalayan chakra resonance (zero noise, zero triangle buzz)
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
    bus.gain.setTargetAtTime((this.levels.chakra || 0) * 0.22, now, 1.6);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 680;
    toneFilter.Q.value = 0.5;

    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = 0.055;
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 180;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(toneFilter.frequency);
    filterLfo.start(now);
    nodes.push(filterLfo, filterLfoGain);

    toneFilter.connect(bus);
    bus.connect(this.ambientBus);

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

    addPureSine(preset.sub, 0.22, 0);
    addPureSine(preset.base, 0.2, -0.35);
    addPureSine(preset.base + (preset.shimmerHz || 0.65), 0.19, 0.35);
    addPureSine(preset.base * 1.5, 0.05, 0.12);
    addPureSine(preset.high, 0.055, -0.15);
    if (preset.shimmer) {
      addPureSine(preset.shimmer, 0.02, 0.2);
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
    g.gain.linearRampToValueAtTime(0.038 * level, now + 2.4);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 8.5);

    osc.connect(g);
    g.connect(this.ambientBus);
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
