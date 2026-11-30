/**
 * Wichteln Game Engine & Persistent Storage
 * - Festive German Wichteln commands with smart anti-repeat filtering
 * - Fair round-robin shuffled player turn queue
 * - Saves player names, duration & music preference in localStorage
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'wichtel_app_state_v2';

  const FILLER_COMMANDS = [
    'Mischen… 🎄',
    'Wichteln… 🎁',
    'Wer bekommt was? ✨',
    'Achtung… 🔔',
    'Spannung… ⭐',
    'Geschenke wandern… 🛷',
    'Rentiere starten… 🦌',
    'Schneegestöber… ❄️',
    'Glöckchen klingen… 🔔',
    'Festliche Magie… 🌟'
  ];

  const CATEGORY_META = {
    NEUTRAL:     { label: '✨ Bereit',        css: '' },
    DIRECTIONAL: { label: '➡️ Weitergeben',   css: 'type-directional' },
    POSITIONAL:  { label: '🔄 Aktion',        css: 'type-positional' },
    SWAP:        { label: '🤝 Tausch',        css: 'type-swap' },
    CHAOS:       { label: '🚨 CHAOS-ALARM!',  css: 'type-chaos' }
  };

  function shuffleArray(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  const WichtelGame = {
    players: [],
    duration: 15,
    musicEnabled: true,
    turnQueue: [],
    currentPlayer: null,
    roundCount: 0,
    lastCommandText: '',
    endTime: null,

    loadSettings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.players)) {
          this.players = parsed.players
            .filter((p) => p && typeof p.name === 'string' && p.name.trim())
            .map((p, idx) => ({
              id: String(p.id || Date.now() + '_' + idx),
              name: p.name.trim().slice(0, 28)
            }));
        }
        if (typeof parsed.duration === 'number' && parsed.duration >= 1 && parsed.duration <= 45) {
          this.duration = Math.round(parsed.duration);
        }
        if (typeof parsed.musicEnabled === 'boolean') {
          this.musicEnabled = parsed.musicEnabled;
        }
      } catch (_) {
        // Ignore storage errors (private browsing, etc.)
      }
    },

    saveSettings() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            players: this.players,
            duration: this.duration,
            musicEnabled: this.musicEnabled
          })
        );
      } catch (_) {}
    },

    addPlayer(rawName) {
      const name = String(rawName || '').trim().slice(0, 28);
      if (!name) return { ok: false, reason: 'empty' };
      const exists = this.players.some(
        (p) => p.name.toLowerCase() === name.toLowerCase()
      );
      if (exists) return { ok: false, reason: 'duplicate' };

      const player = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name
      };
      this.players.push(player);
      this.saveSettings();
      return { ok: true, player };
    },

    removePlayer(id) {
      this.players = this.players.filter((p) => p.id !== id);
      this.saveSettings();
    },

    setDuration(minutes) {
      const clamped = Math.max(1, Math.min(45, Math.round(Number(minutes) || 15)));
      this.duration = clamped;
      this.saveSettings();
      return clamped;
    },

    setMusicEnabled(enabled) {
      this.musicEnabled = !!enabled;
      this.saveSettings();
    },

    startSession() {
      if (this.players.length < 2) return false;
      const shuffled = shuffleArray(this.players);
      this.currentPlayer = shuffled[0];
      this.turnQueue = shuffled.slice(1);
      this.roundCount = 0;
      this.lastCommandText = '';
      this.endTime = Date.now() + this.duration * 60 * 1000;
      return true;
    },

    isTimeUp() {
      return this.endTime !== null && Date.now() >= this.endTime;
    },

    advanceTurn() {
      let nextQueue = this.turnQueue.slice();
      if (nextQueue.length === 0) {
        nextQueue = shuffleArray(this.players);
        if (this.players.length > 1 && this.currentPlayer && nextQueue[0].id === this.currentPlayer.id) {
          const tmp = nextQueue[0];
          nextQueue[0] = nextQueue[1];
          nextQueue[1] = tmp;
        }
      }
      this.currentPlayer = nextQueue[0];
      this.turnQueue = nextQueue.slice(1);
      return this.currentPlayer;
    },

    getRandomFiller() {
      return FILLER_COMMANDS[Math.floor(Math.random() * FILLER_COMMANDS.length)];
    },

    getCategoryMeta(type) {
      return CATEGORY_META[type] || CATEGORY_META.NEUTRAL;
    },

    getRandomCommand() {
      const players = this.players;
      const pool = [
        { text: 'Alle geben ihr Geschenk 1 Platz nach LINKS! ⬅️', type: 'DIRECTIONAL' },
        { text: 'Alle geben ihr Geschenk 1 Platz nach RECHTS! ➡️', type: 'DIRECTIONAL' },
        { text: 'Alle geben ihr Geschenk 2 Plätze nach LINKS! ⬅️⬅️', type: 'DIRECTIONAL' },
        { text: 'Alle geben ihr Geschenk 2 Plätze nach RECHTS! ➡️➡️', type: 'DIRECTIONAL' },
        { text: 'Tausche mit der Person direkt gegenüber! ↔️', type: 'POSITIONAL' },
        { text: 'Tausche mit irgendeiner Person deiner Wahl! 🎁', type: 'POSITIONAL' },
        { text: 'Alle Geschenke in die Mitte – und schnell ein Neues schnappen! 🌪️', type: 'CHAOS' },
        { text: 'Tausche mit der 2. Person links von dir! 🔄', type: 'POSITIONAL' },
        { text: 'Tausche mit der 2. Person rechts von dir! 🔄', type: 'POSITIONAL' },
        { text: 'Alle stehen auf und setzen sich auf einen anderen Platz (Geschenke bleiben liegen)! 🪑', type: 'CHAOS' },
        { text: 'Gemütliche Pause: Alle behalten ihr Geschenk! ☕🎄', type: 'POSITIONAL' },
        { text: 'Wer das kleinste Paket hält, darf mit jemandem tauschen! 📦✨', type: 'SWAP' }
      ];

      if (players.length >= 2) {
        const shuffled = shuffleArray(players);
        const p1 = shuffled[0];
        const p2 = shuffled[1];
        pool.push({
          text: `${p1.name} tauscht mit ${p2.name}! 🤝`,
          type: 'SWAP'
        });

        const lucky = players[Math.floor(Math.random() * players.length)];
        const dir = Math.random() > 0.5 ? 'rechten' : 'linken';
        const emoji = dir === 'rechten' ? '👉' : '👈';
        pool.push({
          text: `${lucky.name} tauscht mit dem ${dir} Nachbarn! ${emoji}`,
          type: 'SWAP'
        });
      }

      if (players.length >= 3) {
        const selected = shuffleArray(players).slice(0, 3);
        const names = `${selected[0].name}, ${selected[1].name} & ${selected[2].name}`;
        const isRight = Math.random() > 0.5;
        const directionText = isRight ? 'rechtsherum' : 'linksherum';
        const arrow = isRight ? '➡️' : '⬅️';
        pool.push({
          text: `${names} tauschen im Kreis ${directionText}! ${arrow}`,
          type: 'SWAP'
        });
        pool.push({
          text: `${names} tauschen im Kreis ${directionText}! ${arrow}`,
          type: 'SWAP'
        });
      }

      // Avoid repeating the exact same command twice in a row
      const filtered = pool.filter((cmd) => cmd.text !== this.lastCommandText);
      const candidates = filtered.length > 0 ? filtered : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];

      this.lastCommandText = chosen.text;
      this.roundCount += 1;
      return chosen;
    }
  };

  global.WichtelGame = WichtelGame;
})(window);
