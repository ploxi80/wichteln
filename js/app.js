/**
 * Weihnachts-Wichteln — Main Application Controller (Pure Vanilla JS)
 * Orchestrates Setup, Playing & Finished phases, UI bindings, haptics, and toasts.
 */
(function () {
  'use strict';

  const PHASES = {
    SETUP: 'SETUP',
    PLAYING: 'PLAYING',
    FINISHED: 'FINISHED'
  };

  let phase = PHASES.SETUP;
  let isSpinning = false;
  let spinTimeoutId = null;
  let gameTimerId = null;
  let toastTimerId = null;
  let finishedAt = 0;

  // Cached DOM references
  const dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  function showToast(message, durationMs = 2800) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    clearTimeout(toastTimerId);
    toastTimerId = setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, durationMs);
  }

  function cacheDom() {
    dom.canvas = $('fx-canvas');
    dom.screenSetup = $('screen-setup');
    dom.screenPlay = $('screen-play');
    dom.screenFinish = $('screen-finish');

    // Top bar
    dom.btnExit = $('btn-exit');
    dom.roundBadge = $('round-badge');
    dom.roundCountText = $('round-count-text');
    dom.wakePill = $('btn-wake');
    dom.wakeLabel = $('wake-label');
    dom.btnMusicTop = $('btn-music-top');
    dom.iconMusicOnTop = $('icon-music-on-top');
    dom.iconMusicOffTop = $('icon-music-off-top');
    dom.btnFullscreen = $('btn-fullscreen');
    dom.iconFsEnter = $('icon-fs-enter');
    dom.iconFsExit = $('icon-fs-exit');

    // Setup controls
    dom.playerInput = $('player-input');
    dom.btnAddPlayer = $('btn-add-player');
    dom.playerList = $('player-list');
    dom.playerCountPill = $('player-count-pill');
    dom.durationValue = $('duration-value');
    dom.durationSlider = $('duration-slider');
    dom.presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
    dom.musicToggleRow = $('music-toggle-row');
    dom.musicSwitch = $('music-switch');
    dom.btnStartGame = $('btn-start-game');

    // Playing screen
    dom.commandCard = $('command-card');
    dom.commandBadge = $('command-badge');
    dom.commandText = $('command-text');
    dom.currentPlayerName = $('current-player-name');
    dom.btnWichteln = $('btn-wichteln');
    dom.btnWichtelnSub = $('btn-wichteln-sub');

    // Finished screen
    dom.finaleStats = $('finale-stats');
    dom.btnResetGame = $('btn-reset-game');

    // Exit modal & toast
    dom.exitModal = $('exit-modal');
    dom.modalTitle = $('modal-title');
    dom.modalDesc = $('modal-desc');
    dom.btnModalCancel = $('btn-modal-cancel');
    dom.btnModalConfirm = $('btn-modal-confirm');
    dom.toast = $('toast');
  }

  // ==========================================================================
  // Rendering Helpers
  // ==========================================================================

  function setPhase(nextPhase) {
    phase = nextPhase;

    dom.screenSetup.classList.toggle('is-active', phase === PHASES.SETUP);
    dom.screenPlay.classList.toggle('is-active', phase === PHASES.PLAYING);
    dom.screenFinish.classList.toggle('is-active', phase === PHASES.FINISHED);

    const inGame = phase === PHASES.PLAYING;
    dom.btnExit.classList.toggle('hidden', !inGame);
    dom.roundBadge.classList.toggle('hidden', !inGame);
    dom.btnMusicTop.classList.toggle('hidden', !inGame);

    if (phase !== PHASES.PLAYING) {
      document.body.classList.remove('is-chaos');
    }

    WichtelGraphics.setCelebration(phase === PHASES.FINISHED);
  }

  function renderPlayers() {
    const players = WichtelGame.players;
    dom.playerList.innerHTML = '';

    dom.playerCountPill.textContent =
      players.length === 1 ? '1 Spieler' : `${players.length} Spieler`;

    if (players.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-players';
      empty.textContent = 'Füge mindestens 2 Spieler hinzu…';
      dom.playerList.appendChild(empty);
    } else {
      players.forEach((player) => {
        const chip = document.createElement('span');
        chip.className = 'player-chip';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = player.name;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'player-remove-btn';
        removeBtn.setAttribute('aria-label', `${player.name} entfernen`);
        removeBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 18 18"/></svg>';
        removeBtn.addEventListener('click', () => {
          WichtelAudio.unlock();
          WichtelGame.removePlayer(player.id);
          vibrate(15);
          renderPlayers();
        });

        chip.appendChild(nameSpan);
        chip.appendChild(removeBtn);
        dom.playerList.appendChild(chip);
      });
    }

    dom.btnStartGame.disabled = players.length < 2;
  }

  function renderDuration() {
    const d = WichtelGame.duration;
    dom.durationValue.textContent = `${d} Min`;
    dom.durationSlider.value = String(d);

    dom.presetButtons.forEach((btn) => {
      const val = Number(btn.dataset.minutes);
      btn.classList.toggle('is-selected', val === d);
    });
  }

  function renderMusicState() {
    const enabled = WichtelGame.musicEnabled;
    dom.musicSwitch.classList.toggle('is-on', enabled);
    dom.musicSwitch.setAttribute('aria-checked', String(enabled));

    dom.btnMusicTop.classList.toggle('is-muted', !enabled);
    dom.iconMusicOnTop.classList.toggle('hidden', !enabled);
    dom.iconMusicOffTop.classList.toggle('hidden', enabled);
    dom.btnMusicTop.title = enabled ? 'Musik ausschalten' : 'Musik einschalten';
  }

  function renderWakeState(active) {
    dom.wakePill.classList.toggle('wake-active', active);
    dom.wakeLabel.textContent = active ? 'Display an' : 'Display-Schutz';
    dom.wakePill.title = active
      ? 'Display bleibt dauerhaft an (Wachmodus aktiv)'
      : 'Tippen, um Display dauerhaft anzuhalten';
  }

  function renderFullscreenState(active) {
    dom.iconFsEnter.classList.toggle('hidden', active);
    dom.iconFsExit.classList.toggle('hidden', !active);
    dom.btnFullscreen.classList.toggle('is-active', active);
    dom.btnFullscreen.title = active ? 'Vollbild beenden' : 'Vollbild aktivieren';
  }

  function renderRound() {
    dom.roundCountText.textContent = `Runde ${WichtelGame.roundCount}`;
  }

  function renderCurrentPlayer(animate = true) {
    const name = WichtelGame.currentPlayer ? WichtelGame.currentPlayer.name : '…';
    dom.currentPlayerName.textContent = name;
    if (animate) {
      dom.currentPlayerName.classList.remove('is-changing');
      void dom.currentPlayerName.offsetWidth;
      dom.currentPlayerName.classList.add('is-changing');
    }
  }

  function setCommandDisplay(text, type, spinning = false) {
    const meta = WichtelGame.getCategoryMeta(type);
    dom.commandCard.className = 'command-card' + (meta.css ? ` ${meta.css}` : '');
    dom.commandBadge.textContent = spinning ? '🎄 Es wird gelost…' : meta.label;
    dom.commandText.textContent = text;

    dom.commandText.classList.toggle('is-spinning', spinning);
    if (!spinning) {
      dom.commandText.classList.remove('is-revealed');
      void dom.commandText.offsetWidth;
      dom.commandText.classList.add('is-revealed');
    }

    const isChaos = !spinning && type === 'CHAOS';
    document.body.classList.toggle('is-chaos', isChaos);
    dom.btnWichtelnSub.textContent = isChaos ? 'Alarm stoppen & weiter' : 'Tippen zum Losen';
  }

  // ==========================================================================
  // Game Flow Actions
  // ==========================================================================

  function handleAddPlayer() {
    WichtelAudio.unlock();
    WichtelDisplay.ensureWakeLock(true);

    const result = WichtelGame.addPlayer(dom.playerInput.value);
    if (!result.ok) {
      if (result.reason === 'duplicate') {
        showToast('Dieser Name ist schon in der Runde!');
      }
      dom.playerInput.focus();
      return;
    }

    dom.playerInput.value = '';
    WichtelAudio.playPop();
    vibrate(20);
    renderPlayers();
    dom.playerList.scrollTop = dom.playerList.scrollHeight;
  }

  function handleStartGame() {
    WichtelAudio.unlock();
    WichtelDisplay.ensureWakeLock(true);

    if (!WichtelGame.startSession()) {
      showToast('Bitte mindestens 2 Spieler hinzufügen!');
      return;
    }

    clearTimeout(spinTimeoutId);
    isSpinning = false;
    dom.btnWichteln.disabled = false;
    dom.btnWichteln.classList.remove('is-spinning');

    setPhase(PHASES.PLAYING);
    renderRound();
    renderCurrentPlayer(true);
    setCommandDisplay('Drücke die Weihnachtskugel! 🎄', 'NEUTRAL', false);

    WichtelAudio.setMusicEnabled(WichtelGame.musicEnabled, false);
    if (WichtelGame.musicEnabled) {
      WichtelAudio.startMusic(true);
    }

    // Celebrate start with a gentle golden sparkle burst
    WichtelGraphics.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.65, 'gold');
    vibrate([35, 30, 50]);

    startGameTimer();
  }

  function startGameTimer() {
    clearInterval(gameTimerId);
    gameTimerId = setInterval(checkTimer, 500);
  }

  function checkTimer() {
    if (phase === PHASES.PLAYING && WichtelGame.isTimeUp()) {
      finishGame();
    }
  }

  function finishGame() {
    clearInterval(gameTimerId);
    clearTimeout(spinTimeoutId);
    isSpinning = false;
    dom.btnWichteln.disabled = false;
    dom.btnWichteln.classList.remove('is-spinning');

    WichtelAudio.stopAlarm();
    WichtelAudio.stopMusic();
    WichtelAudio.playGameEnd();
    vibrate([120, 60, 120, 60, 220]);

    const rounds = WichtelGame.roundCount;
    dom.finaleStats.textContent =
      rounds === 1
        ? `1 aufregende Runde in ${WichtelGame.duration} Min`
        : `${rounds} aufregende Runden in ${WichtelGame.duration} Min`;

    finishedAt = Date.now();
    setPhase(PHASES.FINISHED);

    // Double sparkle burst on finale
    WichtelGraphics.triggerBurst(window.innerWidth * 0.3, window.innerHeight * 0.35, 'gold');
    setTimeout(() => {
      WichtelGraphics.triggerBurst(window.innerWidth * 0.7, window.innerHeight * 0.35, 'gold');
    }, 240);
  }

  function resetToSetup() {
    clearInterval(gameTimerId);
    clearTimeout(spinTimeoutId);
    isSpinning = false;
    dom.btnWichteln.disabled = false;
    dom.btnWichteln.classList.remove('is-spinning');

    WichtelAudio.stopAlarm();
    WichtelAudio.stopMusic();
    hideExitModal();
    setPhase(PHASES.SETUP);
  }

  function handleWichtelnPress() {
    if (phase !== PHASES.PLAYING || isSpinning) return;

    WichtelAudio.unlock();
    WichtelDisplay.ensureWakeLock(true);
    WichtelAudio.stopAlarm();

    isSpinning = true;
    dom.btnWichteln.disabled = true;
    dom.btnWichteln.classList.add('is-spinning');
    document.body.classList.remove('is-chaos');
    vibrate(45);

    // Burst right from the golden ornament button center
    const rect = dom.btnWichteln.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    WichtelGraphics.triggerBurst(cx, cy, 'gold');

    // Progressive roulette slowdown (18 steps: fast -> suspenseful slowdown)
    const totalSteps = 18;
    let step = 0;

    const runStep = () => {
      if (phase !== PHASES.PLAYING) {
        isSpinning = false;
        return;
      }

      if (step < totalSteps) {
        const progress = step / totalSteps;
        setCommandDisplay(WichtelGame.getRandomFiller(), 'NEUTRAL', true);
        WichtelAudio.playTick(progress);
        step++;
        // Ease-out delay: starts at 62ms, ends around 185ms
        const delay = Math.round(62 + Math.pow(progress, 2.2) * 125);
        spinTimeoutId = setTimeout(runStep, delay);
      } else {
        // Final reveal!
        const cmd = WichtelGame.getRandomCommand();
        isSpinning = false;
        dom.btnWichteln.disabled = false;
        dom.btnWichteln.classList.remove('is-spinning');

        setCommandDisplay(cmd.text, cmd.type, false);
        renderRound();

        // Sparkle reveal burst from the command card
        const cardRect = dom.commandCard.getBoundingClientRect();
        WichtelGraphics.triggerBurst(
          cardRect.left + cardRect.width / 2,
          cardRect.top + cardRect.height / 2,
          cmd.type === 'CHAOS' ? 'chaos' : 'gold'
        );

        if (cmd.type === 'CHAOS') {
          WichtelAudio.startChaosAlarm();
          vibrate([120, 60, 120, 60, 160]);
        } else {
          WichtelAudio.playChime();
          vibrate([80, 40, 80]);
        }

        WichtelGame.advanceTurn();
        renderCurrentPlayer(true);
      }
    };

    runStep();
  }

  // ==========================================================================
  // Exit Confirmation Modal
  // ==========================================================================

  function showExitModal(mode = 'playing') {
    if (mode === 'finished') {
      dom.modalTitle.textContent = 'Wirklich verlassen?';
      dom.modalDesc.textContent =
        'Möchtest du den Endbildschirm wirklich verlassen und zurück ins Hauptmenü?';
      dom.btnModalCancel.textContent = 'Hier bleiben';
      dom.btnModalConfirm.textContent = 'Zum Hauptmenü';
    } else {
      dom.modalTitle.textContent = 'Spiel beenden?';
      dom.modalDesc.textContent =
        'Möchtest du die laufende Wichtel-Runde wirklich abbrechen und zurück zum Menü?';
      dom.btnModalCancel.textContent = 'Weiterspielen';
      dom.btnModalConfirm.textContent = 'Beenden';
    }
    dom.exitModal.classList.remove('hidden');
  }

  function hideExitModal() {
    dom.exitModal.classList.add('hidden');
  }

  // ==========================================================================
  // Event Listeners & Initialization
  // ==========================================================================

  function bindEvents() {
    // Player input
    dom.btnAddPlayer.addEventListener('click', handleAddPlayer);
    dom.playerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddPlayer();
      }
    });

    // Duration presets & slider
    dom.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        WichtelAudio.unlock();
        WichtelGame.setDuration(Number(btn.dataset.minutes));
        WichtelAudio.playPop();
        vibrate(15);
        renderDuration();
      });
    });

    dom.durationSlider.addEventListener('input', (e) => {
      WichtelGame.setDuration(Number(e.target.value));
      renderDuration();
    });

    // Music toggle (Setup)
    const toggleSetupMusic = () => {
      WichtelAudio.unlock();
      const next = !WichtelGame.musicEnabled;
      WichtelGame.setMusicEnabled(next);
      WichtelAudio.setMusicEnabled(next, false);
      WichtelAudio.playPop();
      vibrate(15);
      renderMusicState();
    };
    dom.musicToggleRow.addEventListener('click', toggleSetupMusic);
    dom.musicToggleRow.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleSetupMusic();
      }
    });

    // Music toggle (Top bar while playing)
    dom.btnMusicTop.addEventListener('click', () => {
      WichtelAudio.unlock();
      const next = !WichtelGame.musicEnabled;
      WichtelGame.setMusicEnabled(next);
      WichtelAudio.setMusicEnabled(next, phase === PHASES.PLAYING);
      vibrate(15);
      renderMusicState();
      showToast(next ? '🎵 Weihnachtsmusik an' : '🔇 Musik stummgeschaltet', 1800);
    });

    // Wake Lock status pill (tapping explicitly triggers Wake Lock & informs user)
    dom.wakePill.addEventListener('click', async () => {
      const ok = await WichtelDisplay.ensureWakeLock(true);
      vibrate(15);
      showToast(
        ok
          ? '☀️ Display bleibt dauerhaft an!'
          : 'Display-Wachmodus wird von diesem Browser eingeschränkt.'
      );
    });

    // Fullscreen button
    dom.btnFullscreen.addEventListener('click', async () => {
      vibrate(15);
      const res = await WichtelDisplay.toggleFullscreen();
      if (res && res.message) {
        showToast(res.message, 4200);
      }
    });

    // Start & Reset (with accidental-tap shield + confirmation modal on finish screen)
    dom.btnStartGame.addEventListener('click', handleStartGame);
    dom.btnResetGame.addEventListener('click', () => {
      // Ignore accidental taps right as the finished screen pops up over the Wichteln ball
      if (Date.now() - finishedAt < 1200) return;
      WichtelAudio.unlock();
      vibrate(20);
      showExitModal('finished');
    });

    // Main Wichteln Bauble Button
    dom.btnWichteln.addEventListener('click', handleWichtelnPress);

    // Tapping the chaos card also stops the alarm conveniently
    dom.commandCard.addEventListener('click', () => {
      if (document.body.classList.contains('is-chaos')) {
        WichtelAudio.stopAlarm();
        showToast('🔕 Alarm gestoppt!', 1600);
      }
    });

    // Exit game modal
    dom.btnExit.addEventListener('click', () => {
      vibrate(15);
      showExitModal();
    });
    dom.btnModalCancel.addEventListener('click', hideExitModal);
    dom.btnModalConfirm.addEventListener('click', () => {
      vibrate(25);
      resetToSetup();
    });
    dom.exitModal.addEventListener('click', (e) => {
      if (e.target === dom.exitModal) hideExitModal();
    });

    // Check timer immediately if returning from background
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkTimer();
      }
    });
  }

  function init() {
    cacheDom();
    WichtelGame.loadSettings();
    WichtelAudio.setMusicEnabled(WichtelGame.musicEnabled, false);

    WichtelGraphics.init(dom.canvas);
    WichtelDisplay.init({
      onWakeChange: renderWakeState,
      onFullscreenChange: renderFullscreenState
    });

    renderPlayers();
    renderDuration();
    renderMusicState();
    setPhase(PHASES.SETUP);
    bindEvents();

    if (window.WichtelAuth) {
      window.WichtelAuth.init();
    }

    window.addEventListener('wichtel:data-cleared', () => {
      renderPlayers();
      renderDuration();
      renderMusicState();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
