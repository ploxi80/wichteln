/**
 * Weihnachts-Wichteln — Main Application Controller (Pure Vanilla JS)
 * Orchestrates Setup, Playing & Finished phases, UI bindings, haptics, and toasts.
 */
(function () {
  'use strict';

  const PHASES = {
    SETUP: 'SETUP',
    PLAYING: 'PLAYING',
    OWN_GIFT_CHECK: 'OWN_GIFT_CHECK',
    BONUS_SWAP: 'BONUS_SWAP',
    FINISHED: 'FINISHED'
  };

  let phase = PHASES.SETUP;
  let isSpinning = false;
  let spinTimeoutId = null;
  let gameTimerId = null;
  let toastTimerId = null;
  let finishedAt = 0;
  let ownGiftCheckAt = 0;
  let ownGiftBackTarget = 'question';
  let bonusResultShown = false;
  const selectedOwnGiftIds = new Set();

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
    dom.screenOwnGift = $('screen-own-gift');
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
    dom.commandSwapList = $('command-swap-list');
    dom.commandHint = $('command-hint');
    dom.playerBannerLabel = $('player-banner-label');
    dom.currentPlayerName = $('current-player-name');
    dom.baubleWrapper = $('bauble-wrapper');
    dom.baubleOrnament = $('bauble-ornament');
    dom.btnWichteln = $('btn-wichteln');
    dom.btnWichtelnSub = $('btn-wichteln-sub');
    dom.bonusResultActions = $('bonus-result-actions');
    dom.btnBonusFinish = $('btn-bonus-finish');
    dom.btnBonusAgain = $('btn-bonus-again');
    dom.playFooterText = $('play-footer-text');

    // Own-gift check & selection screen
    dom.ownGiftQuestion = $('own-gift-question');
    dom.ownGiftSelect = $('own-gift-select');
    dom.btnOwnGiftYes = $('btn-own-gift-yes');
    dom.btnOwnGiftNo = $('btn-own-gift-no');
    dom.ownGiftCountPill = $('own-gift-count-pill');
    dom.ownGiftPlayerList = $('own-gift-player-list');
    dom.ownGiftRuleHint = $('own-gift-rule-hint');
    dom.btnStartBonusSwap = $('btn-start-bonus-swap');
    dom.btnOwnGiftBack = $('btn-own-gift-back');

    // Finished screen
    dom.finaleStats = $('finale-stats');
    dom.btnResetGame = $('btn-reset-game');
    dom.btnLateOwnGift = $('btn-late-own-gift');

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

    const inPlayStage = phase === PHASES.PLAYING || phase === PHASES.BONUS_SWAP;
    dom.screenSetup.classList.toggle('is-active', phase === PHASES.SETUP);
    dom.screenPlay.classList.toggle('is-active', inPlayStage);
    dom.screenOwnGift.classList.toggle('is-active', phase === PHASES.OWN_GIFT_CHECK);
    dom.screenFinish.classList.toggle('is-active', phase === PHASES.FINISHED);

    dom.btnExit.classList.toggle('hidden', !inPlayStage);
    dom.roundBadge.classList.toggle('hidden', !inPlayStage);
    dom.btnMusicTop.classList.toggle('hidden', !inPlayStage);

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

  function renderPlayFooter() {
    if (!dom.playFooterText) return;
    if (phase === PHASES.BONUS_SWAP) {
      dom.playFooterText.textContent = WichtelGame.musicEnabled
        ? 'Nach-Tausch-Runde • Musik läuft 🎵'
        : 'Nach-Tausch-Runde 🎁';
    } else {
      dom.playFooterText.textContent = 'Der geheime Timer läuft… 🤫';
    }
  }

  function setCommandDisplay(text, type, spinning = false) {
    const meta = WichtelGame.getCategoryMeta(type);
    dom.commandCard.className = 'command-card' + (meta.css ? ` ${meta.css}` : '');
    dom.commandBadge.textContent = spinning ? '🎄 Es wird gelost…' : meta.label;
    dom.commandText.classList.remove('hidden');
    dom.commandText.textContent = text;
    dom.commandSwapList.classList.add('hidden');
    dom.commandSwapList.innerHTML = '';
    dom.commandHint.classList.add('hidden');
    dom.commandHint.textContent = '';

    dom.commandText.classList.toggle('is-spinning', spinning);
    if (!spinning) {
      dom.commandText.classList.remove('is-revealed');
      void dom.commandText.offsetWidth;
      dom.commandText.classList.add('is-revealed');
    }

    const isChaos = !spinning && type === 'CHAOS' && phase === PHASES.PLAYING;
    document.body.classList.toggle('is-chaos', isChaos);
    if (phase === PHASES.BONUS_SWAP) {
      dom.btnWichtelnSub.textContent = 'Tippen zum Tauschen';
    } else {
      dom.btnWichtelnSub.textContent = isChaos ? 'Alarm stoppen & weiter' : 'Tippen zum Losen';
    }
  }

  function renderBonusSwapResult(result) {
    const meta = WichtelGame.getCategoryMeta('BONUS_SWAP');
    dom.commandCard.className = 'command-card ' + meta.css;
    dom.commandBadge.textContent = '🤝 Tausch-Ergebnis';
    document.body.classList.remove('is-chaos');

    if (result.mode === 'group') {
      dom.commandText.classList.add('hidden');
      dom.commandText.classList.remove('is-spinning');
      dom.commandSwapList.innerHTML = '';

      result.swaps.forEach((swap) => {
        const row = document.createElement('div');
        row.className = 'swap-row' + (swap.kind === 'cycle' ? ' is-cycle' : '');

        if (swap.kind === 'pair') {
          const p1 = document.createElement('span');
          p1.textContent = swap.players[0].name;
          const arrow = document.createElement('span');
          arrow.className = 'swap-arrow';
          arrow.textContent = '↔';
          const p2 = document.createElement('span');
          p2.textContent = swap.players[1].name;
          row.append(p1, arrow, p2);
        } else {
          const sequence = [swap.players[0], swap.players[1], swap.players[2], swap.players[0]];
          sequence.forEach((player, idx) => {
            if (idx > 0) {
              const arrow = document.createElement('span');
              arrow.className = 'swap-arrow';
              arrow.textContent = '➔';
              row.appendChild(arrow);
            }
            const nameEl = document.createElement('span');
            nameEl.textContent = player.name;
            row.appendChild(nameEl);
          });
        }

        dom.commandSwapList.appendChild(row);
      });

      dom.commandSwapList.classList.remove('hidden');
      if (result.hint) {
        dom.commandHint.textContent = result.hint;
        dom.commandHint.classList.remove('hidden');
      } else {
        dom.commandHint.classList.add('hidden');
      }
    } else {
      setCommandDisplay(result.text, 'BONUS_SWAP', false);
      dom.commandBadge.textContent = '🤝 Tausch-Ergebnis';
    }
  }

  function setBaubleSpinning(spinning) {
    dom.btnWichteln.disabled = spinning;
    if (dom.baubleOrnament) {
      dom.baubleOrnament.classList.toggle('is-spinning', spinning);
    }
  }

  function updateOwnGiftSelectionSummary() {
    const count = selectedOwnGiftIds.size;
    dom.ownGiftCountPill.textContent = `${count} ausgewählt`;
    dom.btnStartBonusSwap.disabled = count === 0;

    if (count === 0) {
      dom.ownGiftRuleHint.textContent = 'Bitte mindestens 1 Person auswählen.';
    } else if (count === 1) {
      dom.ownGiftRuleHint.textContent =
        '1 Person: tauscht zufällig mit jemandem aus der gesamten Runde.';
    } else if (count === 2) {
      dom.ownGiftRuleHint.textContent = '2 Personen: tauschen direkt miteinander.';
    } else if (count % 2 === 0) {
      dom.ownGiftRuleHint.textContent =
        `${count} Personen: tauschen zufällig in ${count / 2} Paaren untereinander.`;
    } else if (count === 3) {
      dom.ownGiftRuleHint.textContent =
        '3 Personen: tauschen untereinander in einer 3er-Kette (A ➔ B ➔ C ➔ A).';
    } else {
      const pairs = (count - 3) / 2;
      const pairWord = pairs === 1 ? '1 Paar' : `${pairs} Paare`;
      dom.ownGiftRuleHint.textContent =
        `${count} Personen: tauschen untereinander (${pairWord} + eine 3er-Kette).`;
    }
  }

  function renderOwnGiftPlayers() {
    const players = WichtelGame.players;
    dom.ownGiftPlayerList.innerHTML = '';

    players.forEach((player) => {
      const selected = selectedOwnGiftIds.has(player.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'selectable-player-btn' + (selected ? ' is-selected' : '');
      btn.setAttribute('aria-pressed', String(selected));

      const check = document.createElement('span');
      check.className = 'selectable-player-check';
      check.setAttribute('aria-hidden', 'true');
      check.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = player.name;

      btn.append(check, nameSpan);
      btn.addEventListener('click', () => {
        const nextSelected = !selectedOwnGiftIds.has(player.id);
        if (nextSelected) {
          selectedOwnGiftIds.add(player.id);
        } else {
          selectedOwnGiftIds.delete(player.id);
        }
        btn.classList.toggle('is-selected', nextSelected);
        btn.setAttribute('aria-pressed', String(nextSelected));
        updateOwnGiftSelectionSummary();

        WichtelAudio.unlock();
        WichtelAudio.playPop();
        vibrate(15);
      });

      dom.ownGiftPlayerList.appendChild(btn);
    });

    updateOwnGiftSelectionSummary();
  }

  function openOwnGiftCheck(step = 'question', backTarget = 'question') {
    ownGiftBackTarget = backTarget;
    selectedOwnGiftIds.clear();
    dom.ownGiftQuestion.classList.toggle('hidden', step !== 'question');
    dom.ownGiftSelect.classList.toggle('hidden', step !== 'select');
    if (step === 'select') {
      renderOwnGiftPlayers();
    }
    setPhase(PHASES.OWN_GIFT_CHECK);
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
    bonusResultShown = false;
    selectedOwnGiftIds.clear();
    setBaubleSpinning(false);
    dom.baubleWrapper.classList.remove('hidden');
    dom.bonusResultActions.classList.add('hidden');
    dom.playerBannerLabel.textContent = 'An der Reihe ist';

    setPhase(PHASES.PLAYING);
    renderRound();
    renderCurrentPlayer(true);
    renderPlayFooter();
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
    WichtelGame.endTime = null;
    setBaubleSpinning(false);

    WichtelAudio.stopAlarm();
    // Pause (not stop) so music can seamlessly resume if a bonus swap is needed
    WichtelAudio.pauseMusic();
    WichtelAudio.playGameEnd();
    vibrate([120, 60, 120, 60, 220]);

    ownGiftCheckAt = Date.now();
    openOwnGiftCheck('question', 'question');
  }

  function startBonusSwapRound() {
    const selectedPlayers = WichtelGame.players.filter((p) => selectedOwnGiftIds.has(p.id));
    if (selectedPlayers.length === 0) {
      showToast('Bitte mindestens 1 Person auswählen!');
      return;
    }

    WichtelAudio.unlock();
    WichtelDisplay.ensureWakeLock(true);

    clearTimeout(spinTimeoutId);
    isSpinning = false;
    bonusResultShown = false;
    setBaubleSpinning(false);
    dom.baubleWrapper.classList.remove('hidden');
    dom.bonusResultActions.classList.add('hidden');

    dom.roundCountText.textContent = 'Nach-Tausch';
    dom.playerBannerLabel.textContent = 'Nach-Tausch für';
    if (selectedPlayers.length === 1) {
      dom.currentPlayerName.textContent = selectedPlayers[0].name;
    } else if (selectedPlayers.length === 2) {
      dom.currentPlayerName.textContent = `${selectedPlayers[0].name} & ${selectedPlayers[1].name}`;
    } else {
      dom.currentPlayerName.textContent = `${selectedPlayers.length} Spieler`;
    }

    setPhase(PHASES.BONUS_SWAP);
    renderPlayFooter();
    setCommandDisplay('Drücke die Weihnachtskugel zum Tauschen! 🎄', 'BONUS_SWAP', false);

    // Resume festive music seamlessly if enabled
    WichtelAudio.setMusicEnabled(WichtelGame.musicEnabled, false);
    if (WichtelGame.musicEnabled) {
      WichtelAudio.startMusic(false);
    }

    WichtelGraphics.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.65, 'gold');
    vibrate([30, 30, 45]);
  }

  function enterFinalCelebration(playFanfare = false) {
    clearInterval(gameTimerId);
    clearTimeout(spinTimeoutId);
    isSpinning = false;
    bonusResultShown = false;
    setBaubleSpinning(false);

    WichtelAudio.stopAlarm();
    WichtelAudio.stopMusic();

    if (playFanfare) {
      WichtelAudio.playGameEnd();
      vibrate([120, 60, 120, 60, 220]);
    } else {
      WichtelAudio.playChime();
      vibrate([60, 40, 100]);
    }

    const rounds = WichtelGame.roundCount;
    const baseStats =
      rounds === 1
        ? `1 aufregende Runde in ${WichtelGame.duration} Min`
        : `${rounds} aufregende Runden in ${WichtelGame.duration} Min`;
    const bonusCount = WichtelGame.bonusSwapCount;
    if (bonusCount === 1) {
      dom.finaleStats.textContent = `${baseStats} • 1 Nach-Tausch`;
    } else if (bonusCount > 1) {
      dom.finaleStats.textContent = `${baseStats} • ${bonusCount} Nach-Tausch-Runden`;
    } else {
      dom.finaleStats.textContent = baseStats;
    }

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
    bonusResultShown = false;
    selectedOwnGiftIds.clear();
    setBaubleSpinning(false);
    dom.baubleWrapper.classList.remove('hidden');
    dom.bonusResultActions.classList.add('hidden');
    dom.playerBannerLabel.textContent = 'An der Reihe ist';

    WichtelAudio.stopAlarm();
    WichtelAudio.stopMusic();
    hideExitModal();
    setPhase(PHASES.SETUP);
  }

  function handleWichtelnPress() {
    const isNormal = phase === PHASES.PLAYING;
    const isBonus = phase === PHASES.BONUS_SWAP && !bonusResultShown;
    if ((!isNormal && !isBonus) || isSpinning) return;

    // Read layout geometry BEFORE mutating DOM classes (avoids forced synchronous reflow)
    const rect = dom.btnWichteln.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    WichtelAudio.unlock();
    WichtelAudio.stopAlarm();

    isSpinning = true;
    setBaubleSpinning(true);
    document.body.classList.remove('is-chaos');
    vibrate(45);

    // Burst right from the golden ornament button center
    WichtelGraphics.triggerBurst(cx, cy, 'gold');

    // Progressive roulette slowdown (18 steps: fast -> suspenseful slowdown)
    const totalSteps = 18;
    let step = 0;

    const runStep = () => {
      if ((isNormal && phase !== PHASES.PLAYING) || (isBonus && phase !== PHASES.BONUS_SWAP)) {
        isSpinning = false;
        return;
      }

      if (step < totalSteps) {
        const progress = step / totalSteps;
        const filler = isBonus
          ? WichtelGame.getRandomBonusFiller()
          : WichtelGame.getRandomFiller();
        if (step === 0) {
          setCommandDisplay(filler, 'NEUTRAL', true);
        } else {
          dom.commandText.textContent = filler;
        }
        WichtelAudio.playTick(progress);
        step++;
        // Ease-out delay: starts at 62ms, ends around 185ms
        const delay = Math.round(62 + Math.pow(progress, 2.2) * 125);
        spinTimeoutId = setTimeout(runStep, delay);
      } else if (isBonus) {
        // Final reveal for bonus swap!
        const result = WichtelGame.createBonusSwap(Array.from(selectedOwnGiftIds));
        isSpinning = false;
        setBaubleSpinning(false);

        if (!result) {
          openOwnGiftCheck('select', 'question');
          return;
        }

        const cardRect = dom.commandCard.getBoundingClientRect();
        bonusResultShown = true;
        renderBonusSwapResult(result);
        dom.baubleWrapper.classList.add('hidden');
        dom.bonusResultActions.classList.remove('hidden');

        WichtelGraphics.triggerBurst(
          cardRect.left + cardRect.width / 2,
          cardRect.top + cardRect.height / 2,
          'gold'
        );

        WichtelAudio.playChime();
        vibrate([80, 40, 80]);
      } else {
        // Final reveal for regular round!
        const cmd = WichtelGame.getRandomCommand();
        const cardRect = dom.commandCard.getBoundingClientRect();
        isSpinning = false;
        setBaubleSpinning(false);

        setCommandDisplay(cmd.text, cmd.type, false);
        renderRound();

        // Sparkle reveal burst from the command card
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

    // Music toggle (Top bar while playing or during bonus swap)
    dom.btnMusicTop.addEventListener('click', () => {
      WichtelAudio.unlock();
      const next = !WichtelGame.musicEnabled;
      WichtelGame.setMusicEnabled(next);
      WichtelAudio.setMusicEnabled(
        next,
        phase === PHASES.PLAYING || phase === PHASES.BONUS_SWAP
      );
      vibrate(15);
      renderMusicState();
      renderPlayFooter();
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

    // Late bonus swap entry from Finished screen
    dom.btnLateOwnGift.addEventListener('click', () => {
      if (Date.now() - finishedAt < 1200) return;
      WichtelAudio.unlock();
      WichtelAudio.playPop();
      vibrate(18);
      openOwnGiftCheck('select', 'finished');
    });

    // Own-gift check & player selection controls
    dom.btnOwnGiftYes.addEventListener('click', () => {
      if (Date.now() - ownGiftCheckAt < 1200) return;
      WichtelAudio.unlock();
      WichtelAudio.playPop();
      vibrate(20);
      openOwnGiftCheck('select', 'question');
    });

    dom.btnOwnGiftNo.addEventListener('click', () => {
      if (Date.now() - ownGiftCheckAt < 1200) return;
      WichtelAudio.unlock();
      enterFinalCelebration(false);
    });

    dom.btnStartBonusSwap.addEventListener('click', () => {
      startBonusSwapRound();
    });

    dom.btnOwnGiftBack.addEventListener('click', () => {
      WichtelAudio.unlock();
      WichtelAudio.playPop();
      vibrate(15);
      if (ownGiftBackTarget === 'finished') {
        setPhase(PHASES.FINISHED);
      } else {
        openOwnGiftCheck('question', 'question');
      }
    });

    // Post-reveal bonus swap actions
    dom.btnBonusFinish.addEventListener('click', () => {
      WichtelAudio.unlock();
      enterFinalCelebration(true);
    });

    dom.btnBonusAgain.addEventListener('click', () => {
      WichtelAudio.unlock();
      WichtelAudio.pauseMusic();
      WichtelAudio.playPop();
      vibrate(18);
      openOwnGiftCheck('select', 'question');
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
