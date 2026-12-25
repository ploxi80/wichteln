/**
 * Screen Wake Lock & Cross-Browser Fullscreen Manager
 * - Keeps display permanently awake automatically (Native WakeLock API + Fallback)
 * - Re-acquires automatically on visibilitychange, focus, and first user gesture
 * - Handles Fullscreen API across Chrome/Android/Desktop + iOS Safari fallback
 */
(function (global) {
  'use strict';

  const WichtelDisplay = {
    wakeLockSentinel: null,
    wakeActive: false,
    _wakeInitialized: false,
    _wakeInFlight: null,
    fallbackVideo: null,
    fallbackTimer: null,
    reacquireTimer: null,
    pseudoFullscreen: false,
    onWakeChange: null,
    onFullscreenChange: null,

    init({ onWakeChange, onFullscreenChange } = {}) {
      this.onWakeChange = typeof onWakeChange === 'function' ? onWakeChange : null;
      this.onFullscreenChange = typeof onFullscreenChange === 'function' ? onFullscreenChange : null;

      // 1. Immediately attempt to acquire Wake Lock on load
      this.ensureWakeLock(false);

      // 2. Re-acquire Wake Lock automatically on user interaction without blocking pointerdown
      const unlockGesture = () => {
        if (!this.wakeActive && !this._wakeInFlight) {
          this.ensureWakeLock(true);
        }
      };
      ['pointerup', 'keydown'].forEach((evt) => {
        window.addEventListener(evt, unlockGesture, { passive: true });
      });

      // 3. Re-acquire automatically whenever returning to the tab / app
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.ensureWakeLock(false);
        }
      });

      window.addEventListener('focus', () => {
        if (document.visibilityState === 'visible' && !this.wakeActive) {
          this.ensureWakeLock(false);
        }
      });

      window.addEventListener('pageshow', () => {
        if (document.visibilityState === 'visible') {
          this.ensureWakeLock(false);
        }
      });

      // 4. Listen to all vendor-prefixed fullscreen change events
      const handleFs = () => {
        if (!this.getNativeFullscreenElement() && !this.pseudoFullscreen) {
          this._notifyFullscreen();
        } else {
          this._notifyFullscreen();
        }
      };
      ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach((evt) => {
        document.addEventListener(evt, handleFs);
      });

      // Emit initial fullscreen state (e.g., if launched as standalone PWA)
      this._notifyFullscreen();
    },

    _setWakeActive(active) {
      if (this.wakeActive !== active || !this._wakeInitialized) {
        this._wakeInitialized = true;
        this.wakeActive = active;
        if (this.onWakeChange) this.onWakeChange(active);
      }
    },

    async ensureWakeLock(fromUserGesture = false) {
      if (document.visibilityState !== 'visible') return false;

      // Already holding an active native sentinel
      if (this.wakeLockSentinel && !this.wakeLockSentinel.released) {
        this._setWakeActive(true);
        return true;
      }

      // If fallback video exists and was paused by OS when backgrounded, resume it
      if (this.fallbackVideo && this.fallbackVideo.paused) {
        try {
          await this.fallbackVideo.play();
          this._setWakeActive(true);
          return true;
        } catch (_) {}
      }

      if (this._isFallbackRunning()) {
        this._setWakeActive(true);
        return true;
      }

      // Deduplicate concurrent requests, but allow a user-gesture call to upgrade if a background check failed
      if (this._wakeInFlight) {
        const prevResult = await this._wakeInFlight;
        if (prevResult || !fromUserGesture) return prevResult;
      }

      this._wakeInFlight = (async () => {
        // Primary: Native Screen Wake Lock API (Chrome, Edge, Android, Safari 16.4+, iOS PWA)
        if ('wakeLock' in navigator && typeof navigator.wakeLock.request === 'function') {
          try {
            const sentinel = await navigator.wakeLock.request('screen');
            this.wakeLockSentinel = sentinel;
            this._setWakeActive(true);

            sentinel.addEventListener('release', () => {
              this.wakeLockSentinel = null;
              if (!this._isFallbackRunning()) {
                this._setWakeActive(false);
              }
              if (document.visibilityState === 'visible') {
                clearTimeout(this.reacquireTimer);
                this.reacquireTimer = setTimeout(() => {
                  this.ensureWakeLock(false);
                }, 800);
              }
            });
            return true;
          } catch (_) {
            if (!fromUserGesture) {
              this._setWakeActive(this._isFallbackRunning());
              return false;
            }
          }
        }

        // Fallback: Tiny hidden muted looping canvas-stream video (keeps older mobile browsers awake)
        if (fromUserGesture) {
          return this._startVideoFallback();
        }
        return false;
      })();

      try {
        return await this._wakeInFlight;
      } finally {
        this._wakeInFlight = null;
      }
    },

    _isFallbackRunning() {
      return !!(this.fallbackVideo && !this.fallbackVideo.paused);
    },

    async _startVideoFallback() {
      if (this._isFallbackRunning()) {
        this._setWakeActive(true);
        return true;
      }

      try {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof canvas.captureStream !== 'function') {
          return false;
        }

        // Paint minimal subtle pixel toggle every 10s so stream stays active at near-zero CPU cost
        let tick = 0;
        const paint = () => {
          ctx.fillStyle = tick++ % 2 === 0 ? '#000000' : '#010101';
          ctx.fillRect(0, 0, 2, 2);
        };
        paint();
        clearInterval(this.fallbackTimer);
        this.fallbackTimer = setInterval(paint, 10000);

        const stream = canvas.captureStream(1);
        const video = document.createElement('video');
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.setAttribute('muted', '');
        video.muted = true;
        video.loop = true;
        video.srcObject = stream;
        video.style.cssText =
          'position:fixed;width:1px;height:1px;opacity:0.001;pointer-events:none;bottom:0;right:0;z-index:-1;';
        document.body.appendChild(video);

        await video.play();
        this.fallbackVideo = video;
        this._setWakeActive(true);
        return true;
      } catch (err) {
        return false;
      }
    },

    // ========================================================================
    // Fullscreen Management
    // ========================================================================

    getNativeFullscreenElement() {
      return (
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement ||
        null
      );
    },

    isStandalonePWA() {
      return (
        window.matchMedia('(display-mode: fullscreen)').matches ||
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
      );
    },

    isNativeFullscreenSupported() {
      const el = document.documentElement;
      return !!(
        (document.fullscreenEnabled !== false && el.requestFullscreen) ||
        (document.webkitFullscreenEnabled !== false && el.webkitRequestFullscreen) ||
        el.mozRequestFullScreen ||
        el.msRequestFullscreen
      );
    },

    isFullscreen() {
      return !!(this.getNativeFullscreenElement() || this.pseudoFullscreen);
    },

    _notifyFullscreen() {
      document.body.classList.toggle('is-pseudo-fullscreen', this.pseudoFullscreen);
      if (this.onFullscreenChange) {
        this.onFullscreenChange(this.isFullscreen());
      }
    },

    /**
     * Toggles fullscreen cleanly and returns an object describing the result
     * so the UI can show helpful feedback on platforms like iOS Safari.
     */
    async toggleFullscreen() {
      // Also ensure wake lock on this user gesture
      this.ensureWakeLock(true);

      // Exit fullscreen if currently active
      if (this.getNativeFullscreenElement()) {
        try {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          } else if (document.mozCancelFullScreen) {
            document.mozCancelFullScreen();
          } else if (document.msExitFullscreen) {
            document.msExitFullscreen();
          }
          this.pseudoFullscreen = false;
          this._notifyFullscreen();
          return { active: false, mode: 'native' };
        } catch (err) {
          return { active: this.isFullscreen(), mode: 'error' };
        }
      }

      if (this.pseudoFullscreen) {
        this.pseudoFullscreen = false;
        this._notifyFullscreen();
        return { active: false, mode: 'pseudo' };
      }

      // Already running in installed PWA fullscreen/standalone mode without native API
      if (this.isStandalonePWA() && !this.isNativeFullscreenSupported()) {
        return {
          active: true,
          mode: 'pwa',
          message: 'App läuft bereits im Vollbild-App-Modus!'
        };
      }

      // Try native Fullscreen API with navigationUI: 'hide' for edge-to-edge mobile
      const el = document.documentElement;
      if (this.isNativeFullscreenSupported()) {
        try {
          if (el.requestFullscreen) {
            try {
              await el.requestFullscreen({ navigationUI: 'hide' });
            } catch (_) {
              await el.requestFullscreen();
            }
          } else if (el.webkitRequestFullscreen) {
            el.webkitRequestFullscreen();
          } else if (el.mozRequestFullScreen) {
            el.mozRequestFullScreen();
          } else if (el.msRequestFullscreen) {
            el.msRequestFullscreen();
          }
          this._notifyFullscreen();
          return { active: true, mode: 'native' };
        } catch (err) {
          // Fall through to pseudo-fullscreen fallback
        }
      }

      // Fallback for iOS Safari / restricted webviews
      this.pseudoFullscreen = true;
      window.scrollTo(0, 1);
      this._notifyFullscreen();
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

      return {
        active: true,
        mode: 'pseudo',
        message: isIOS
          ? 'Tipp fürs iPhone: Teilen → „Zum Home-Bildschirm“ für echtes Vollbild!'
          : 'Kompakt-Vollbild aktiviert!'
      };
    }
  };

  global.WichtelDisplay = WichtelDisplay;
})(window);
