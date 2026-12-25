/**
 * Festive Password Splashscreen (Salted SHA-256) & Privacy Policy Controller
 * - Never stores the plaintext access code anywhere in source
 * - Uses Web Crypto SHA-256 with a pure-JS SHA-256 fallback (works over HTTPS & file://)
 * - Controls both the Christmas PIN splashscreen and the Datenschutzerklärung modal
 */
(function (global) {
  'use strict';

  const CODE_LENGTH = 4;
  const HASH_SALT = 'wichtel-fest-2026#';
  const EXPECTED_HASH = 'b30c6f13452857a44da491a7279adf32af76fad3d294ba70016c5f337b47c2f4';
  const SESSION_KEY = 'wichtel_unlocked_v2';

  /**
   * Compact pure-JS SHA-256 fallback (FIPS 180-4) for non-HTTPS contexts
   */
  function sha256Fallback(ascii) {
    const rightRotate = (v, amount) => (v >>> amount) | (v << (32 - amount));
    const maxWord = Math.pow(2, 32);
    const words = [];
    const bytes = new TextEncoder().encode(ascii);
    const bitLength = bytes.length * 8;

    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};

    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[bytes.length] = 0x80;

    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 4, bitLength, false);

    for (let i = 0; i < padded.length; i += 4) {
      words.push(view.getUint32(i, false));
    }

    const h = hash.slice(0, 8);
    const w = new Array(64);

    for (let j = 0; j < words.length; j += 16) {
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        if (i < 16) {
          w[i] = words[j + i];
        } else {
          const w15 = w[i - 15];
          const w2 = w[i - 2];
          const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
          const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (hh + S1 + ch + k[i] + w[i]) | 0;
        const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;

        hh = g;
        g = f;
        f = e;
        e = (d + temp1) | 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) | 0;
      }
      h[0] = (h[0] + a) | 0;
      h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0;
      h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0;
      h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0;
      h[7] = (h[7] + hh) | 0;
    }

    return h.map((val) => (val >>> 0).toString(16).padStart(8, '0')).join('');
  }

  async function computeSaltedHash(input) {
    const payload = HASH_SALT + String(input || '');
    if (global.crypto && global.crypto.subtle && typeof global.crypto.subtle.digest === 'function') {
      try {
        const data = new TextEncoder().encode(payload);
        const digest = await global.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (_) {
        // Fall through to pure-JS implementation
      }
    }
    return sha256Fallback(payload);
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  function playErrorTone() {
    if (!global.WichtelAudio) return;
    const ctx = global.WichtelAudio.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.18);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  const WichtelAuth = {
    code: '',
    locked: true,
    checking: false,
    hasError: false,
    els: {},

    async verifyCode(candidate) {
      const hash = await computeSaltedHash(candidate);
      return hash === EXPECTED_HASH;
    },

    isAlreadyUnlocked() {
      try {
        return sessionStorage.getItem(SESSION_KEY) === EXPECTED_HASH.slice(0, 16);
      } catch (_) {
        return false;
      }
    },

    markUnlocked() {
      try {
        sessionStorage.setItem(SESSION_KEY, EXPECTED_HASH.slice(0, 16));
      } catch (_) {}
    },

    init() {
      this.els = {
        splash: document.getElementById('auth-splash'),
        card: document.getElementById('auth-card'),
        dotsWrap: document.getElementById('pin-dots'),
        dots: Array.from(document.querySelectorAll('#pin-dots .pin-dot')),
        errorMsg: document.getElementById('auth-error'),
        keypad: document.getElementById('auth-keypad'),
        privacyModal: document.getElementById('privacy-modal'),
        privacyCloseBtns: Array.from(document.querySelectorAll('[data-close-privacy]')),
        privacyOpenBtns: Array.from(document.querySelectorAll('[data-open-privacy]')),
        clearDataBtn: document.getElementById('btn-clear-local-data')
      };

      this._bindPrivacyModal();

      if (!this.els.splash) return;

      if (this.isAlreadyUnlocked()) {
        this.locked = false;
        this.els.splash.classList.add('hidden');
        document.body.classList.remove('is-locked');
        return;
      }

      this.locked = true;
      document.body.classList.add('is-locked');
      this.els.splash.classList.remove('hidden');
      this._bindSplashEvents();
    },

    _bindSplashEvents() {
      const handleKeypadAction = (key) => {
        if (key === 'clear') {
          this._clearInput();
        } else if (key === 'back') {
          this._backspace();
        } else if (/^\d$/.test(key)) {
          this._appendDigit(key);
        }
      };

      if (this.els.keypad) {
        // Immediate response on finger/mouse press (eliminates mobile click release delay)
        this.els.keypad.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const btn = e.target.closest('button[data-key]');
          if (!btn) return;

          btn.classList.add('is-pressed');
          setTimeout(() => btn.classList.remove('is-pressed'), 110);

          handleKeypadAction(btn.dataset.key);
        });

        // Keep keyboard accessibility (Enter/Space synthetic clicks) & iOS audio unlock fallback
        this.els.keypad.addEventListener('click', (e) => {
          const btn = e.target.closest('button[data-key]');
          if (!btn) return;
          if (global.WichtelAudio) global.WichtelAudio.unlock();
          if (e.detail === 0) {
            handleKeypadAction(btn.dataset.key);
          }
        });
      }

      document.addEventListener('keydown', (e) => {
        if (!this.locked) return;
        // Don't hijack keys while privacy modal is open
        if (this.els.privacyModal && !this.els.privacyModal.classList.contains('hidden')) {
          if (e.key === 'Escape') this.closePrivacy();
          return;
        }
        if (/^\d$/.test(e.key)) {
          e.preventDefault();
          this._appendDigit(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          this._backspace();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this._clearInput();
        }
      });
    },

    _appendDigit(digit) {
      if (this.checking || this.code.length >= CODE_LENGTH) return;
      this.code += digit;
      this._clearError();
      this._renderDots();

      if (global.WichtelAudio) {
        global.WichtelAudio.unlock();
        global.WichtelAudio.playPop();
      }
      vibrate(15);

      if (this.code.length === CODE_LENGTH) {
        this._submit();
      }
    },

    _backspace() {
      if (this.checking || this.code.length === 0) return;
      this.code = this.code.slice(0, -1);
      this._clearError();
      this._renderDots();
      vibrate(10);
    },

    _clearInput() {
      if (this.checking) return;
      this.code = '';
      this._clearError();
      this._renderDots();
      vibrate(10);
    },

    _renderDots() {
      const len = this.code.length;
      for (let i = 0; i < this.els.dots.length; i++) {
        this.els.dots[i].classList.toggle('is-filled', i < len);
      }
    },

    _clearError() {
      if (!this.hasError) return;
      this.hasError = false;
      if (this.els.errorMsg) {
        this.els.errorMsg.textContent = '';
        this.els.errorMsg.classList.remove('is-visible');
      }
      if (this.els.dotsWrap) {
        this.els.dotsWrap.classList.remove('is-error');
      }
    },

    async _submit() {
      this.checking = true;
      const valid = await this.verifyCode(this.code);

      if (valid) {
        this.locked = false;
        this.markUnlocked();
        this.els.dots.forEach((dot) => dot.classList.add('is-success'));
        if (global.WichtelAudio) global.WichtelAudio.playChime();
        if (global.WichtelGraphics) {
          global.WichtelGraphics.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.42, 'gold');
        }
        vibrate([30, 30, 60]);

        setTimeout(() => {
          this.els.splash.classList.add('is-unlocking');
          document.body.classList.remove('is-locked');
          setTimeout(() => {
            this.els.splash.classList.add('hidden');
            this.els.splash.classList.remove('is-unlocking');
            this.checking = false;
          }, 420);
        }, 260);
      } else {
        this.hasError = true;
        playErrorTone();
        vibrate([70, 40, 70]);
        if (this.els.dotsWrap) {
          this.els.dotsWrap.classList.remove('is-error');
          void this.els.dotsWrap.offsetWidth;
          this.els.dotsWrap.classList.add('is-error');
        }
        if (this.els.errorMsg) {
          this.els.errorMsg.textContent = 'Falscher Code – bitte erneut versuchen';
          this.els.errorMsg.classList.add('is-visible');
        }
        setTimeout(() => {
          this.code = '';
          this._renderDots();
          this.checking = false;
        }, 520);
      }
    },

    // ========================================================================
    // Privacy Policy (Datenschutzerklärung) Modal
    // ========================================================================

    _bindPrivacyModal() {
      this.els.privacyOpenBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          vibrate(12);
          this.openPrivacy();
        });
      });

      this.els.privacyCloseBtns.forEach((btn) => {
        btn.addEventListener('click', () => this.closePrivacy());
      });

      if (this.els.privacyModal) {
        this.els.privacyModal.addEventListener('click', (e) => {
          if (e.target === this.els.privacyModal) this.closePrivacy();
        });
      }

      document.addEventListener('keydown', (e) => {
        if (
          e.key === 'Escape' &&
          this.els.privacyModal &&
          !this.els.privacyModal.classList.contains('hidden')
        ) {
          this.closePrivacy();
        }
      });

      if (this.els.clearDataBtn) {
        this.els.clearDataBtn.addEventListener('click', () => {
          try {
            localStorage.removeItem('wichtel_app_state_v2');
          } catch (_) {}

          if (global.WichtelGame) {
            global.WichtelGame.players = [];
            global.WichtelGame.duration = 15;
            global.WichtelGame.musicEnabled = true;
          }
          // Notify app.js if listening
          window.dispatchEvent(new CustomEvent('wichtel:data-cleared'));

          const statusEl = document.getElementById('privacy-clear-status');
          if (statusEl) {
            statusEl.textContent = '✓ Alle lokal gespeicherten Spieldaten wurden gelöscht.';
            statusEl.classList.remove('hidden');
          }
          vibrate(25);
        });
      }
    },

    openPrivacy() {
      if (!this.els.privacyModal) return;
      const statusEl = document.getElementById('privacy-clear-status');
      if (statusEl) statusEl.classList.add('hidden');
      this.els.privacyModal.classList.remove('hidden');
    },

    closePrivacy() {
      if (!this.els.privacyModal) return;
      this.els.privacyModal.classList.add('hidden');
    }
  };

  global.WichtelAuth = WichtelAuth;
})(window);
