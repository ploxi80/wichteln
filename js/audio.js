/**
 * Festive Audio Engine (Pure Web Audio API + Smooth HTML5 Music Loop)
 * - Zero dependencies
 * - Handles mobile autoplay unlock gracefully
 * - Warm Christmas chimes, spinning ticks, chaotic alarm, finale fanfare
 */
(function (global) {
  'use strict';

  const WichtelAudio = {
    ctx: null,
    bgMusic: null,
    fadeTimer: null,
    alarmStopFn: null,
    musicEnabled: true,
    isPlayingMusic: false,

    getContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      return this.ctx;
    },

    unlock() {
      if (this.ctx && this.ctx.state === 'running') return;
      const ctx = this.getContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    },

    setMusicEnabled(enabled, applyImmediately = false) {
      this.musicEnabled = !!enabled;
      if (applyImmediately) {
        if (this.musicEnabled) {
          this.startMusic();
        } else {
          this.pauseMusic();
        }
      }
    },

    _ensureMusicElement() {
      if (!this.bgMusic) {
        const audio = new Audio('./music.mp3');
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = 0;
        this.bgMusic = audio;
      }
      return this.bgMusic;
    },

    startMusic(restart = false) {
      if (!this.musicEnabled) return;
      const music = this._ensureMusicElement();
      clearInterval(this.fadeTimer);

      if (restart) {
        try {
          music.currentTime = 0;
        } catch (_) {}
      }

      const targetVol = 0.38;
      music.volume = Math.min(music.volume, targetVol);

      const playPromise = music.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this.isPlayingMusic = true;
            this._fadeMusicTo(targetVol, 700);
          })
          .catch(() => {
            this.isPlayingMusic = false;
          });
      }
    },

    pauseMusic() {
      if (!this.bgMusic) return;
      this.isPlayingMusic = false;
      this._fadeMusicTo(0, 300, () => {
        if (this.bgMusic) this.bgMusic.pause();
      });
    },

    stopMusic() {
      if (!this.bgMusic) return;
      this.isPlayingMusic = false;
      this._fadeMusicTo(0, 350, () => {
        if (this.bgMusic) {
          this.bgMusic.pause();
          try {
            this.bgMusic.currentTime = 0;
          } catch (_) {}
        }
      });
    },

    _fadeMusicTo(target, durationMs, onDone) {
      clearInterval(this.fadeTimer);
      if (!this.bgMusic) {
        if (onDone) onDone();
        return;
      }
      const steps = 14;
      const interval = Math.max(16, durationMs / steps);
      const startVol = this.bgMusic.volume;
      const delta = (target - startVol) / steps;
      let step = 0;

      this.fadeTimer = setInterval(() => {
        step++;
        if (!this.bgMusic) {
          clearInterval(this.fadeTimer);
          return;
        }
        const nextVol = Math.max(0, Math.min(1, startVol + delta * step));
        this.bgMusic.volume = nextVol;
        if (step >= steps) {
          clearInterval(this.fadeTimer);
          this.bgMusic.volume = target;
          if (onDone) onDone();
        }
      }, interval);
    },

    /** Crisp festive roulette tick with rising pitch near the end */
    playTick(progress = 0) {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';

      const baseFreq = 620 + progress * 340;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    },

    /** Warm golden Christmas bell chord */
    playChime() {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Warm major-9th festive bell arpeggio (C5, E5, G5, B5, D6)
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];

      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();

        const start = now + i * 0.045;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.18, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.075, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.65);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 1.7);
        overtone.stop(start + 1.7);
      });
    },

    /** Subtle UI pop for adding players or toggling buttons */
    playPop() {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    },

    /** Dramatic CHAOS alarm loop */
    startChaosAlarm() {
      this.stopAlarm();
      const ctx = this.getContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 1400;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      let running = true;
      const sweep = () => {
        if (!running) return;
        const now = ctx.currentTime;
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.linearRampToValueAtTime(860, now + 0.42);
        osc.frequency.linearRampToValueAtTime(440, now + 0.84);
        gain.gain.setValueAtTime(0.095, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.42);
        gain.gain.linearRampToValueAtTime(0.095, now + 0.84);
      };

      sweep();
      const intervalId = setInterval(() => {
        if (running) sweep();
      }, 860);

      this.alarmStopFn = () => {
        running = false;
        clearInterval(intervalId);
        try {
          const now = ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          osc.stop(now + 0.14);
          setTimeout(() => {
            try {
              osc.disconnect();
              filter.disconnect();
              gain.disconnect();
            } catch (_) {}
          }, 220);
        } catch (_) {}
      };
    },

    stopAlarm() {
      if (this.alarmStopFn) {
        this.alarmStopFn();
        this.alarmStopFn = null;
      }
    },

    /** Triumphant Christmas Finale Fanfare */
    playGameEnd() {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Bright festive fanfare: G4 - C5 - E5 - G5 - E5 - C6 (chord)
      const notes = [
        { f: 392.00, t: 0.00, d: 0.22 },
        { f: 523.25, t: 0.18, d: 0.22 },
        { f: 659.25, t: 0.36, d: 0.22 },
        { f: 783.99, t: 0.54, d: 0.32 },
        { f: 659.25, t: 0.84, d: 0.22 },
        { f: 1046.50, t: 1.06, d: 1.25 },
        { f: 783.99, t: 1.06, d: 1.25 },
        { f: 523.25, t: 1.06, d: 1.25 }
      ];

      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.t);

        gain.gain.setValueAtTime(0.0001, now + n.t);
        gain.gain.linearRampToValueAtTime(0.08, now + n.t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.05);
      });
    }
  };

  global.WichtelAudio = WichtelAudio;
})(window);
