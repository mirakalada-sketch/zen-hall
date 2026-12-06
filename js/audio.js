/**
 * ZenAudioEngine — Pure offline Web Audio API soundscape & chakra resonance synthesizer.
 * Zero external audio assets required; runs reliably offline inside PWA.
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
    desc: '深沉喜马拉雅大地共振，舒缓神经紧绷',
    base: 216,
    sub: 108,
    high: 432,
    beatHz: 4.2
  },
  {
    id: 'root',
    name: '海底轮 · 扎根',
    freqLabel: '198 · 396 Hz',
    desc: '稳固大地气场，释放焦虑与不安',
    base: 198,
    sub: 99,
    high: 396,
    beatHz: 3.8
  },
  {
    id: 'heart',
    name: '心轮 · 敞开',
    freqLabel: '264 · 528 Hz',
    desc: '温和疗愈频段，滋养副交感神经放松',
    base: 264,
    sub: 132,
    high: 528,
    beatHz: 4.5
  },
  {
    id: 'thirdEye',
    name: '眉心轮 · 清明',
    freqLabel: '213 · 852 Hz',
    desc: '通透明澈泛音，收敛散乱思绪',
    base: 213,
    sub: 106.5,
    high: 426,
    shimmer: 852,
    beatHz: 5.2
  },
  {
    id: 'crown',
    name: '顶轮 · 空灵',
    freqLabel: '240.75 · 963 Hz',
    desc: '悠长高维泛音，进入宽广静寂觉察',
    base: 240.75,
    sub: 120.375,
    high: 481.5,
    shimmer: 963,
    beatHz: 5.5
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
    this.reverbNode = null;
    this.reverbSend = null;
    this.pinkBuffer = null;
    this.brownBuffer = null;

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

    // Real human voice guidance cache & active playback handle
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
      this.masterGain.gain.value = this.masterMuted ? 0 : 0.85;

      // Ambient bus allows gentle ducking while the instructor speaks
      this.ambientBus = this.ctx.createGain();
      this.ambientBus.gain.value = 1.0;
      this.ambientBus.connect(this.masterGain);

      // Dedicated warm human voice bus
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = this.levels.voice ?? 0.9;
      const voiceHp = this.ctx.createBiquadFilter();
      voiceHp.type = 'highpass';
      voiceHp.frequency.value = 95;
      voiceHp.connect(this.voiceBus);
      this.voiceInput = voiceHp;
      this.voiceBus.connect(this.masterGain);

      // Soft limiter / compressor so multi-track mixing stays lush and never clips
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.01;
      this.compressor.release.value = 0.25;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Warm wooden-hall stereo reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createHallImpulse(3.2, 2.4);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.48;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.ambientBus);

      // Subtle hall acoustic space for voice (keeps speech crystal clear yet atmospheric)
      this.voiceReverbSend = this.ctx.createGain();
      this.voiceReverbSend.gain.value = 0.16;
      this.voiceBus.connect(this.voiceReverbSend);
      this.voiceReverbSend.connect(this.reverbNode);

      this.pinkBuffer = this._createNoiseBuffer(6, 'pink');
      this.brownBuffer = this._createNoiseBuffer(6, 'brown');
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
        }, 60);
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

  /**
   * Play a pre-recorded serene Mandarin human guidance clip with subtle wooden-hall reverb
   * and automatic gentle ambient ducking. Falls back to Web Speech API if clip unavailable.
   * Resolves when playback completes (or is cancelled).
   */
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
      g.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.03);

      src.connect(g);
      g.connect(this.voiceInput);

      this._activeVoiceSrc = src;
      this._activeVoiceGain = g;

      if (duckAmbient && this.ambientBus) {
        this.ambientBus.gain.setTargetAtTime(0.72, ctx.currentTime, 0.18);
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
        utter.pitch = 0.95;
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

  _createHallImpulse(durationSec, decayRate) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decayRate);
        const white = Math.random() * 2 - 1;
        // One-pole lowpass damping for warm wooden & forest acoustics
        prev = prev * 0.72 + white * 0.28;
        data[i] = prev * env;
      }
    }
    return impulse;
  }

  _createNoiseBuffer(durationSec, type = 'pink') {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const buffer = this.ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      if (type === 'brown') {
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          out[i] = last * 3.2;
        }
      } else {
        // Voss-McCartney / Paul Kellet pink noise approximation
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      }

      // Crossfade loop ends smoothly to avoid clicks
      const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      for (let i = 0; i < fadeSamples; i++) {
        const ratio = i / fadeSamples;
        out[length - fadeSamples + i] =
          out[length - fadeSamples + i] * (1 - ratio) + out[i] * ratio;
      }
    }
    return buffer;
  }

  /**
   * Himalayan Copper Singing Bowl strike
   * @param {'start'|'end'|'interval'|'seat'} kind
   */
  playBowl(kind = 'start') {
    const ctx = this.ensureContext();
    if (!ctx || this.masterMuted) return;

    const now = ctx.currentTime;
    const profiles = {
      start: { base: 198, decay: 10.5, gain: 0.28 },
      end: { base: 216, decay: 11.5, gain: 0.3 },
      interval: { base: 324, decay: 6.2, gain: 0.16 },
      seat: { base: 256, decay: 5.8, gain: 0.17 }
    };
    const p = profiles[kind] || profiles.start;

    const partials = [
      { freq: p.base, amp: p.gain, decay: p.decay },
      { freq: p.base + 1.45, amp: p.gain * 0.62, decay: p.decay * 0.94 }, // singing beat shimmer
      { freq: p.base * 2.756, amp: p.gain * 0.34, decay: p.decay * 0.68 },
      { freq: p.base * 2.756 + 2.1, amp: p.gain * 0.18, decay: p.decay * 0.62 },
      { freq: p.base * 5.404, amp: p.gain * 0.11, decay: p.decay * 0.42 }
    ];

    partials.forEach((pt) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pt.freq, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(pt.amp, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + pt.decay);

      osc.connect(g);
      g.connect(this.masterGain);
      g.connect(this.reverbSend);

      osc.start(now);
      osc.stop(now + pt.decay + 0.1);
    });

    // Soft suede mallet strike warmth
    const mallet = ctx.createBufferSource();
    mallet.buffer = this.brownBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, now);
    mg.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    mallet.connect(filter);
    filter.connect(mg);
    mg.connect(this.masterGain);
    mallet.start(now, Math.random() * 2, 0.09);
  }

  /**
   * Gentle eyes-closed pentatonic cue for breath phase transitions
   * @param {'inhale'|'inhale2'|'hold'|'exhale'|'rest'} phase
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
      g.gain.exponentialRampToValueAtTime(0.065, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    } else if (phase === 'inhale2') {
      osc.frequency.setValueAtTime(384, now);
      osc.frequency.exponentialRampToValueAtTime(432, now + 0.35);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    } else if (phase === 'hold') {
      osc.frequency.setValueAtTime(432, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.04, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    } else if (phase === 'exhale') {
      osc.frequency.setValueAtTime(324, now);
      osc.frequency.exponentialRampToValueAtTime(216, now + 0.55);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.065, now + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    } else {
      osc.frequency.setValueAtTime(198, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    }

    osc.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 1.75);
  }

  /**
   * Start ambient forest soundscape & chakra resonance
   */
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
    if (this.ambientActive) {
      this.stopAmbient();
    } else {
      this.startAmbient();
    }
    return this.ambientActive;
  }

  setMasterMuted(muted) {
    this.masterMuted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.12);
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
      this._layers.stream.gain.gain.setTargetAtTime(this.levels.stream * 0.42, now, 0.2);
    }
    if (this._layers.wind) {
      this._layers.wind.gain.gain.setTargetAtTime(this.levels.wind * 0.48, now, 0.2);
    }
    if (this._layers.rain) {
      this._layers.rain.gain.gain.setTargetAtTime(this.levels.rain * 0.28, now, 0.2);
    }
    if (this._chakraNodes && this._chakraNodes.gain) {
      this._chakraNodes.gain.gain.setTargetAtTime(this.levels.chakra * 0.36, now, 0.35);
    }
  }

  _startStreamLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    src.loop = true;

    // Dual gently wandering bandpass filters for silky flowing creek water
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.value = 720;
    bp1.Q.value = 1.6;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.value = 1650;
    bp2.Q.value = 2.2;

    const lfo1 = ctx.createOscillator();
    lfo1.frequency.value = 0.17;
    const lfo1Gain = ctx.createGain();
    lfo1Gain.gain.value = 240;
    lfo1.connect(lfo1Gain);
    lfo1Gain.connect(bp1.frequency);

    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.29;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 420;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(bp2.frequency);

    const outGain = ctx.createGain();
    outGain.gain.value = 0.0001;

    src.connect(bp1);
    src.connect(bp2);
    bp1.connect(outGain);
    bp2.connect(outGain);
    outGain.connect(this.ambientBus);
    outGain.connect(this.reverbSend);

    src.start();
    lfo1.start();
    lfo2.start();

    this._layers.stream = { gain: outGain, nodes: [src, lfo1, lfo2, bp1, bp2, lfo1Gain, lfo2Gain, outGain] };

    // Subtle creek droplet sparkles
    const scheduleDroplet = () => {
      if (!this.ambientActive) return;
      const delay = 1400 + Math.random() * 3400;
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

    const fStart = 950 + Math.random() * 700;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.65, now + 0.055);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.018 * level, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(g);
    if (pan) {
      pan.pan.value = (Math.random() * 1.2) - 0.6;
      g.connect(pan);
      pan.connect(this.reverbSend);
      pan.connect(this.masterGain);
    } else {
      g.connect(this.reverbSend);
    }

    osc.start(now);
    osc.stop(now + 0.1);
  }

  _startWindLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 390;
    lp.Q.value = 0.9;

    // Two asynchronous slow LFOs simulate natural gusts rustling pine leaves & white veils
    const lfoA = ctx.createOscillator();
    lfoA.frequency.value = 0.075;
    const lfoAGain = ctx.createGain();
    lfoAGain.gain.value = 180;
    lfoA.connect(lfoAGain);
    lfoAGain.connect(lp.frequency);

    const gustLfo = ctx.createOscillator();
    gustLfo.frequency.value = 0.11;
    const gustAmp = ctx.createGain();
    gustAmp.gain.value = 0.25;

    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.75;
    gustLfo.connect(gustAmp);
    gustAmp.connect(swellGain.gain);

    const outGain = ctx.createGain();
    outGain.gain.value = 0.0001;

    src.connect(lp);
    lp.connect(swellGain);
    swellGain.connect(outGain);
    outGain.connect(this.ambientBus);
    outGain.connect(this.reverbSend);

    src.start();
    lfoA.start();
    gustLfo.start();

    this._layers.wind = { gain: outGain, nodes: [src, lfoA, gustLfo, lp, lfoAGain, gustAmp, swellGain, outGain] };
  }

  _startRainLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 650;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3800;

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
      const waitMs = 2600 + Math.random() * 5600;
      this._birdTimer = setTimeout(() => {
        if (this.ambientActive && this.levels.birds > 0.04 && !this.masterMuted) {
          this._triggerForestBird(this.levels.birds);
        }
        loop();
      }, waitMs);
    };
    // Trigger one gentle distant greeting chirp shortly after starting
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

    const panVal = (Math.random() * 1.5) - 0.75;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = panVal;
      pan.connect(this.reverbSend);
      const dry = ctx.createGain();
      dry.gain.value = 0.35;
      pan.connect(dry);
      dry.connect(this.masterGain);
    }

    const noteCount = Math.random() < 0.55 ? 2 : 3;
    const baseFreq = 2300 + Math.random() * 1600;
    const now = ctx.currentTime;

    for (let i = 0; i < noteCount; i++) {
      const startT = now + i * (0.14 + Math.random() * 0.09);
      const dur = 0.09 + Math.random() * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';

      const f1 = baseFreq * (0.92 + Math.random() * 0.24);
      const f2 = f1 * (Math.random() < 0.5 ? 1.24 : 0.78);
      osc.frequency.setValueAtTime(f1, startT);
      osc.frequency.exponentialRampToValueAtTime(f2, startT + dur * 0.65);
      osc.frequency.exponentialRampToValueAtTime(f1 * 1.05, startT + dur);

      const peak = (0.022 + Math.random() * 0.018) * level;
      g.gain.setValueAtTime(0.0001, startT);
      g.gain.exponentialRampToValueAtTime(peak, startT + dur * 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

      osc.connect(g);
      if (pan) {
        g.connect(pan);
      } else {
        g.connect(this.reverbSend);
      }
      osc.start(startT);
      osc.stop(startT + dur + 0.03);
    }
  }

  _startChakraLayer(presetId) {
    if (!this.ctx || !presetId || presetId === 'off') return;
    const preset = CHAKRA_PRESETS.find((p) => p.id === presetId);
    if (!preset || !preset.base) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const nodes = [];

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.setTargetAtTime(this.levels.chakra * 0.36, now, 1.4);

    // Warm breathing lowpass filter gives penetrating yet velvety aura
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 1150;
    toneFilter.Q.value = 0.7;

    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = 0.065; // ~15s meditative breath swell
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 460;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(toneFilter.frequency);
    filterLfo.start(now);
    nodes.push(filterLfo, filterLfoGain);

    toneFilter.connect(bus);
    bus.connect(this.ambientBus);
    bus.connect(this.reverbSend);

    const addVoice = (freq, amp, panPos = 0, type = 'sine') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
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

    // 1. Deep grounding earth octave
    addVoice(preset.sub, 0.24, 0, 'sine');
    // 2. Stereo binaural Theta shimmer pair (deeply relaxes nervous system)
    addVoice(preset.base, 0.22, -0.45, 'sine');
    addVoice(preset.base + (preset.beatHz || 4.2), 0.2, 0.45, 'sine');
    // 3. Harmonic fifth warmth
    addVoice(preset.base * 1.5, 0.075, 0.15, 'triangle');
    // 4. Penetrating crystal octave
    addVoice(preset.high, 0.085, -0.2, 'sine');
    if (preset.shimmer) {
      addVoice(preset.shimmer, 0.032, 0.25, 'sine');
    }

    this._chakraNodes = { gain: bus, nodes: [...nodes, toneFilter, bus] };

    // Occasional distant sympathetic singing-bowl resonance bloom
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
    g.gain.exponentialRampToValueAtTime(0.055 * level, now + 2.2);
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
