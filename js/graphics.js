/**
 * High-Performance Festive Canvas Graphics Engine
 * - Single DPR-aware requestAnimationFrame loop with delta-time clamping
 * - Auto-pauses when tab is hidden to save mobile battery
 * - Layered parallax snowfall with soft bokeh + gentle winter breeze
 * - Twinkling golden Christmas background stars
 * - Interactive sparkle bursts (gold on tap/reveal, crimson/gold on CHAOS)
 * - Celebration confetti ribbons & stars on game finale
 */
(function (global) {
  'use strict';

  const CONFETTI_COLORS = ['#fde047', '#f59e0b', '#ef4444', '#22c55e', '#fffaf2', '#fb7185'];
  const GOLD_SPARKLES = ['#fef08a', '#fde047', '#f59e0b', '#fffaf2'];
  const CHAOS_SPARKLES = ['#ef4444', '#f87171', '#fde047', '#ffffff'];

  const WichtelGraphics = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    rafId: null,
    lastTime: 0,
    elapsed: 0,
    running: false,
    reducedMotion: false,
    celebrating: false,

    snowflakes: [],
    stars: [],
    bursts: [],
    confetti: [],

    init(canvasEl) {
      if (!canvasEl) return;
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d', { alpha: true });
      if (!this.ctx) return;

      this.reducedMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.resize();
      this._initSnowAndStars();

      window.addEventListener('resize', () => this.resize(), { passive: true });
      window.addEventListener('orientationchange', () => {
        setTimeout(() => this.resize(), 120);
      }, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stop();
        } else {
          this.start();
        }
      });

      this.start();
    },

    resize() {
      if (!this.canvas || !this.ctx) return;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    },

    _initSnowAndStars() {
      const areaFactor = Math.min(1.25, Math.max(0.65, (this.width * this.height) / (390 * 844)));
      const snowCount = this.reducedMotion ? 20 : Math.round(58 * areaFactor);
      const starCount = this.reducedMotion ? 12 : Math.round(28 * areaFactor);

      this.snowflakes = [];
      for (let i = 0; i < snowCount; i++) {
        this.snowflakes.push(this._createFlake(true));
      }

      this.stars = [];
      for (let i = 0; i < starCount; i++) {
        this.stars.push({
          x: Math.random() * this.width,
          y: Math.random() * (this.height * 0.78),
          radius: 1 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          speed: 0.9 + Math.random() * 1.8,
          isGold: Math.random() > 0.35
        });
      }
    },

    _createFlake(randomY = false) {
      // 3 depth layers: 0 = distant, 1 = mid, 2 = foreground soft bokeh
      const layer = Math.random() < 0.55 ? 0 : Math.random() < 0.8 ? 1 : 2;
      const radius = layer === 0 ? 1.1 + Math.random() * 1.4
                   : layer === 1 ? 2.2 + Math.random() * 2.0
                   : 4.0 + Math.random() * 3.0;
      const speedY = layer === 0 ? 18 + Math.random() * 16
                   : layer === 1 ? 34 + Math.random() * 26
                   : 52 + Math.random() * 32;
      const alpha = layer === 0 ? 0.28 + Math.random() * 0.25
                  : layer === 1 ? 0.50 + Math.random() * 0.32
                  : 0.22 + Math.random() * 0.22;

      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : -10 - Math.random() * 20,
        radius,
        speedY,
        swayAmp: 10 + Math.random() * 22,
        swayFreq: 0.4 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        alpha,
        layer
      };
    },

    /** Emit a celebratory sparkle burst from screen coordinates (x, y) */
    triggerBurst(x, y, mode = 'gold') {
      if (this.reducedMotion) return;
      const palette = mode === 'chaos' ? CHAOS_SPARKLES : GOLD_SPARKLES;
      const count = mode === 'chaos' ? 38 : 26;

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 90 + Math.random() * (mode === 'chaos' ? 280 : 210);
        this.bursts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 2.2 + Math.random() * 3.8,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 0,
          maxLife: 0.55 + Math.random() * 0.45,
          isStar: Math.random() > 0.4
        });
      }
    },

    /** Toggle festive confetti celebration (for the Finished screen) */
    setCelebration(enabled) {
      this.celebrating = !!enabled;
      if (this.celebrating && !this.reducedMotion) {
        const count = Math.min(95, Math.max(55, Math.round(this.width / 5.5)));
        this.confetti = [];
        for (let i = 0; i < count; i++) {
          this.confetti.push(this._createConfetti(true));
        }
      } else if (!this.celebrating) {
        this.confetti = [];
      }
    },

    _createConfetti(initialSpread = false) {
      return {
        x: Math.random() * this.width,
        y: initialSpread ? -Math.random() * this.height : -16 - Math.random() * 40,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        vy: 90 + Math.random() * 130,
        vx: (Math.random() - 0.5) * 70,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 3 + Math.random() * 4
      };
    },

    start() {
      if (this.running || !this.ctx) return;
      this.running = true;
      this.lastTime = performance.now();
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.elapsed += dt;
        this._render(dt);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    },

    stop() {
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    _drawFourPointStar(ctx, x, y, r, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    _render(dt) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.clearRect(0, 0, w, h);

      // 1. Twinkling background Christmas stars
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const twinkle = this.reducedMotion
          ? 0.5
          : 0.22 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed * s.speed + s.phase));
        const color = s.isGold ? '#fde68a' : '#fffaf2';
        this._drawFourPointStar(ctx, s.x, s.y, s.radius * 2.1, color, twinkle * 0.72);
      }

      // 2. Layered parallax snowfall
      const wind = Math.sin(this.elapsed * 0.25) * 14;
      for (let i = 0; i < this.snowflakes.length; i++) {
        const f = this.snowflakes[i];
        if (!this.reducedMotion) {
          f.y += f.speedY * dt;
          f.x += (wind * (0.4 + f.layer * 0.35) + Math.sin(this.elapsed * f.swayFreq + f.phase) * f.swayAmp) * dt;
        }

        if (f.y > h + 12) {
          const reset = this._createFlake(false);
          f.x = reset.x;
          f.y = reset.y;
        }
        if (f.x > w + 15) f.x = -15;
        if (f.x < -15) f.x = w + 15;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 250, 242, ${f.alpha})`;
        ctx.fill();
      }

      // 3. Interactive sparkle bursts
      if (this.bursts.length > 0) {
        for (let i = this.bursts.length - 1; i >= 0; i--) {
          const p = this.bursts[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            this.bursts.splice(i, 1);
            continue;
          }
          p.vy += 320 * dt; // soft gravity
          p.vx *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          const progress = p.life / p.maxLife;
          const alpha = 1 - progress * progress;

          if (p.isStar) {
            this._drawFourPointStar(ctx, p.x, p.y, p.size * 1.9 * (1 - progress * 0.4), p.color, alpha);
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (1 - progress * 0.5), 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = alpha;
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      }

      // 4. Celebration confetti
      if (this.celebrating && this.confetti.length > 0) {
        for (let i = 0; i < this.confetti.length; i++) {
          const c = this.confetti[i];
          c.y += c.vy * dt;
          c.x += c.vx * dt + Math.sin(this.elapsed * 2 + c.tilt) * 28 * dt;
          c.rot += c.vRot * dt;
          c.tilt += c.vTilt * dt;

          if (c.y > h + 20) {
            const next = this._createConfetti(false);
            c.x = next.x;
            c.y = next.y;
          }

          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rot);
          ctx.scale(1, Math.max(0.25, Math.abs(Math.cos(c.tilt))));
          ctx.fillStyle = c.color;
          ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
          ctx.restore();
        }
      }
    }
  };

  global.WichtelGraphics = WichtelGraphics;
})(window);
