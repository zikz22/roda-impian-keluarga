function getActiveWheelSegments() {
  const mode = (appState.roomData && appState.roomData.gameMode) || "CLASSIC";
  return mode === "VOWEL_PLUS" || mode === "MIX"
    ? SPECIAL_WHEEL_SEGMENTS
    : STANDARD_WHEEL_SEGMENTS;
}

function drawWheel() {
  const segments = getActiveWheelSegments();
  const canvas = document.getElementById("wheelCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  const radius = canvas.width / 2;
  const arc = (2 * Math.PI) / segments.length;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  segments.forEach((seg, i) => {
    const angle = i * arc - Math.PI / 2;
    ctx.beginPath();
    ctx.fillStyle = seg.color;
    ctx.moveTo(centerX, centerY);
    ctx.arc(centerX, centerY, radius, angle, angle + arc);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle + arc / 2);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Poppins";
    ctx.fillText(seg.label, radius - 14, 5);
    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(centerX, centerY, 22, 0, 2 * Math.PI);
  ctx.fillStyle = "#fde047";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#064e3b";
  ctx.stroke();
}

function buildKeyboard() {
  const keyboard = document.getElementById("keyboard");
  if (!keyboard) return;
  keyboard.innerHTML = "";
  ALPHABET.forEach((letter) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "key_" + letter;
    btn.className = "key-btn" + (VOWELS.includes(letter) ? " vowel" : "");
    btn.innerText = letter;
    btn.disabled = true;
    btn.onclick = () => guessLetter(letter);
    keyboard.appendChild(btn);
  });
}

function renderGameUI() {
  const roomData = appState.roomData;
  if (!roomData) return;

  const playersObj = roomData.players || {};
  const orderedIds = getOrderedPlayerIds(playersObj);
  const maxPlayers = parseInt(roomData.maxPlayers, 10) || 8;
  const mode = roomData.gameMode || "CLASSIC";
  const modeInfo = GAME_MODES[mode] || GAME_MODES.CLASSIC;
  const isTeamMode = mode === "TEAM" || mode === "MIX";
  const isVowelPurchaseMode = mode === "VOWEL_PLUS" || mode === "MIX";
  const isNoClueMode = mode === "NO_CLUE" || mode === "MIX";
  const isSpeedMode = mode === "SPEED" || mode === "MIX";
  const isWaitingPhase = roomData.phase === "WAITING";

  const desiredWheelType = isVowelPurchaseMode ? "SPECIAL" : "STANDARD";
  if (appState.lastDrawnWheelType !== desiredWheelType) {
    appState.lastDrawnWheelType = desiredWheelType;
    drawWheel();
  }

  document.getElementById("displayHeaderMode").innerText = modeInfo.short;

  const autoEnabled = Boolean(roomData.autoGenerateAi);

  if (appState.isHost) {
    const liveMax = document.getElementById("liveMaxPlayersSelect");
    const liveMode = document.getElementById("liveGameModeSelect");
    const adminMode = document.getElementById("adminGameModeSelect");
    const autoToggle = document.getElementById("autoGenerateAiToggle");
    const autoBadge = document.getElementById("autoAiStatusBadge");

    if (liveMax) liveMax.value = String(maxPlayers);
    if (liveMode) liveMode.value = mode;
    if (adminMode) adminMode.value = mode;

    if (autoToggle && document.activeElement !== autoToggle) {
      autoToggle.checked = autoEnabled;
    }
    if (autoBadge) {
      autoBadge.innerText = autoEnabled ? "ON" : "OFF";
      autoBadge.style.background = autoEnabled ? "#dcfce7" : "#ede9fe";
      autoBadge.style.color = autoEnabled ? "#166534" : "#5b21b6";
    }

    // Pastikan QR Code sentiasa terjana untuk Hos
    const qrContainer = document.getElementById("qrcodeWaiting");
    if (qrContainer && qrContainer.innerHTML.trim() === "" && appState.currentRoom && appState.currentPasscode) {
      renderRoomQRCode(appState.currentRoom, appState.currentPasscode);
    }
  }

  const waitingCard = document.getElementById("waitingRoomCard");
  const activePlayZone = document.getElementById("activePlayZone");
  const adminPanel = document.getElementById("adminPanel");

  if (isWaitingPhase) {
  waitingCard.classList.remove("hidden");
  activePlayZone.classList.add("hidden");
  if (adminPanel) adminPanel.classList.add("hidden");

  document.getElementById("playerCountSummary").innerText =
    `Slot Pemain: ${orderedIds.length} / ${maxPlayers} Pemain`;

  document.getElementById("waitingModeDescription").innerHTML =
    `<strong>${modeInfo.name}:</strong> ${modeInfo.desc}`;

  const waitingQrSection = document.getElementById("waitingQrSection");
  if (waitingQrSection) {
    waitingQrSection.classList.toggle("hidden", !appState.isHost);
  }

  const qrContainer = document.getElementById("qrcodeWaiting");
  const qrKey = `${appState.currentRoom || ""}_${appState.currentPasscode || ""}`;
  if (
    appState.isHost &&
    appState.currentRoom &&
    appState.currentPasscode &&
    qrContainer &&
    qrContainer.dataset.renderedKey !== qrKey
  ) {
    qrContainer.dataset.renderedKey = qrKey;
    renderRoomQRCode(appState.currentRoom, appState.currentPasscode);
  }

  const teamPicker = document.getElementById("playerTeamPicker");
    if (!appState.isHost && !appState.isTvDisplayTab && isTeamMode) {
      teamPicker.classList.remove("hidden");
      const myTeam = playersObj[appState.myPlayerId]?.team || "RED";
      document.getElementById("btnJoinRed").classList.toggle("selected", myTeam === "RED");
      document.getElementById("btnJoinBlue").classList.toggle("selected", myTeam === "BLUE");
    } else {
      teamPicker.classList.add("hidden");
    }

    const waitingList = document.getElementById("waitingPlayerList");
    waitingList.innerHTML = "";

    if (orderedIds.length === 0) {
      waitingList.innerHTML = `<div class="slot-item" style="background:#f9fafb; border-color:#e5e7eb; color:#6b7280;">Belum ada pemain di dalam ruang menunggu...</div>`;
    } else {
      orderedIds.forEach((pid, idx) => {
        const p = playersObj[pid];
        const teamBadge = isTeamMode
          ? p.team === "BLUE"
            ? `<span class="team-tag blue">🔵 BIRU</span>`
            : `<span class="team-tag red">🔴 MERAH</span>`
          : "";
        const item = document.createElement("div");
        item.className = "slot-item";
        item.innerHTML = `
          <span>${idx + 1}. ${p.name} ${teamBadge} ${p.joinedViaQR ? "<small style='color:#059669;'>(QR)</small>" : ""}</span>
          <span style="color:#059669; font-size:0.78rem;">● Bersedia</span>
        `;
        waitingList.appendChild(item);
      });
    }
    return;
  }

  waitingCard.classList.add("hidden");
  activePlayZone.classList.remove("hidden");
  if (appState.isHost && adminPanel) {
    adminPanel.classList.remove("hidden");
  }

  document.getElementById("speedTimerBar").classList.toggle("hidden", !isSpeedMode);

  const guessed = roomData.guessedLetters || [];
  const secretWord = (roomData.secretWord || "").toUpperCase();
  const isSolved = roomData.status === "SOLVED";

  if (isSolved && appState.isHost) {
    triggerAutoGenerateNextRoundIfEnabled();
  }

  let activePlayerId = roomData.currentTurnPlayerId;
  if ((!activePlayerId || !playersObj[activePlayerId]) && orderedIds.length > 0) {
    activePlayerId = orderedIds[0];
    if (appState.isHost) {
      db.ref(`rooms/${appState.currentRoom}/currentTurnPlayerId`).set(activePlayerId);
    }
  }

  const isMyTurn = !appState.isHost && !appState.isTvDisplayTab && (activePlayerId === appState.myPlayerId) && !isSolved;
  const activePlayerObj = playersObj[activePlayerId];
  const activePlayerName = activePlayerObj ? activePlayerObj.name : "Menunggu pemain...";
  const activeTeamLabel = isTeamMode && activePlayerObj
    ? activePlayerObj.team === "BLUE"
      ? " [🔵 Tim Biru]"
      : " [🔴 Tim Merah]"
    : "";

  document.getElementById("displayCategory").innerText = roomData.category || "UMUM";
  document.getElementById("displayLevel").innerText = "TAHAP: " + (roomData.level || "SEDERHANA");
  document.getElementById("displayBoardMode").innerText = modeInfo.short;
  document.getElementById("leaderboardLimitBadge").innerText = `${orderedIds.length} / ${maxPlayers} Pemain`;

  const clueRevealed = isNoClueMode ? (roomData.clueRevealed === true || isSolved) : true;
  const displayClueEl = document.getElementById("displayClue");
  const unlockClueAction = document.getElementById("unlockClueAction");
  const hostRevealClueBtn = document.getElementById("hostRevealClueBtn");

  if (clueRevealed) {
    displayClueEl.innerText = roomData.clue || "-";
    unlockClueAction.classList.add("hidden");
    if (hostRevealClueBtn) hostRevealClueBtn.classList.add("hidden");
  } else {
    displayClueEl.innerText = "🕵️ [PETUNJUK DISEMBUNYIKAN]";
    if (appState.isHost && hostRevealClueBtn) {
      hostRevealClueBtn.classList.remove("hidden");
    }
    if (isMyTurn) {
      unlockClueAction.classList.remove("hidden");
      const myScore = playersObj[appState.myPlayerId]?.score || 0;
      const btnBuyClue = document.getElementById("btnBuyClue");
      btnBuyClue.disabled = myScore < CLUE_PENALTY;
      btnBuyClue.innerText = `🔓 Tebus Petunjuk (-${CLUE_PENALTY} mata)`;
    } else {
      unlockClueAction.classList.add("hidden");
    }
  }

  const wordBoard = document.getElementById("wordBoard");
  wordBoard.innerHTML = "";
  const words = secretWord.split(" ");

  words.forEach((word) => {
    const wordGroup = document.createElement("div");
    wordGroup.className = "word-group";

    for (let char of word) {
      const tile = document.createElement("div");
      const isLetter = /^[A-Z]$/.test(char);

      if (!isLetter) {
        tile.className = "tile revealed";
        tile.innerText = char;
      } else if (isSolved || guessed.includes(char)) {
        tile.className = "tile revealed";
        tile.innerText = char;
      } else {
        tile.className = "tile hidden-letter";
        tile.innerText = "";
      }
      wordGroup.appendChild(tile);
    }
    wordBoard.appendChild(wordGroup);
  });

  const turnBanner = document.getElementById("turnBanner");
  if (orderedIds.length === 0) {
    turnBanner.className = "turn-banner";
    turnBanner.innerText = "📱 Menunggu pemain menyertai bilik...";
  } else if (isSolved) {
    turnBanner.className = "turn-banner my-turn";
    turnBanner.innerText = `🎉 PUSINGAN TAMAT! Jawapan: ${secretWord}`;
  } else if (isMyTurn) {
    turnBanner.className = "turn-banner my-turn";
    if (roomData.hasSpun) {
      turnBanner.innerText = isVowelPurchaseMode
        ? `🎯 GILIRAN ANDA! Pilih KONSONAN (Nilai: ${roomData.currentSpinValue}) atau beli Vokal (150).`
        : `🎯 GILIRAN ANDA! Pilih huruf (Nilai: ${roomData.currentSpinValue} mata)`;
    } else {
      turnBanner.innerText = isVowelPurchaseMode
        ? `🎡 GILIRAN ANDA! Putar Roda atau Beli Vokal (150 mata).`
        : `🎡 GILIRAN ANDA! Sila putar Roda Impian dahulu.`;
    }
  } else {
    turnBanner.className = "turn-banner";
    turnBanner.innerText = `⏳ Giliran ${activePlayerName}${activeTeamLabel} sedang bermain...`;
  }

  const kbLabel = document.getElementById("keyboardInstructionLabel");
  kbLabel.innerHTML = isVowelPurchaseMode
    ? `Pilih Huruf <span style="font-weight: 400; font-size: 0.75rem;">(Kuning = Vokal berharga ${VOWEL_COST} mata)</span>`
    : `Pilih Huruf (A-Z) <span style="font-weight: 400; font-size: 0.75rem;">(Kuning = Vokal)</span>`;

  if (!appState.isHost && !appState.isTvDisplayTab) {
    const spinBtn = document.getElementById("spinBtn");
    spinBtn.disabled = !(isMyTurn && !roomData.hasSpun && !appState.isSpinning);

    const myScore = playersObj[appState.myPlayerId]?.score || 0;

    ALPHABET.forEach((letter) => {
      const btn = document.getElementById("key_" + letter);
      if (!btn) return;

      btn.classList.remove("used-correct", "used-wrong");
      const isVowel = VOWELS.includes(letter);

      if (guessed.includes(letter)) {
        btn.disabled = true;
        btn.classList.add(secretWord.includes(letter) ? "used-correct" : "used-wrong");
      } else if (!isMyTurn) {
        btn.disabled = true;
      } else if (isVowelPurchaseMode && isVowel) {
        btn.disabled = myScore < VOWEL_COST;
      } else {
        btn.disabled = !roomData.hasSpun;
      }
    });

    document.getElementById("solveInput").disabled = !isMyTurn;
    document.getElementById("solveBtn").disabled = !isMyTurn;
  }

  const wheelResultText = document.getElementById("wheelResultText");
  if (roomData.lastEventMessage) {
    wheelResultText.innerText = roomData.lastEventMessage;
  }

  const teamScoreboard = document.getElementById("teamScoreboard");
  const leaderboardList = document.getElementById("leaderboardList");
  leaderboardList.innerHTML = "";

  if (isTeamMode) {
    teamScoreboard.classList.remove("hidden");
    let redTotal = 0;
    let blueTotal = 0;
    orderedIds.forEach((id) => {
      const p = playersObj[id];
      if (p.team === "BLUE") blueTotal += p.score || 0;
      else redTotal += p.score || 0;
    });
    document.getElementById("redTeamTotalScore").innerText = `${redTotal} mata`;
    document.getElementById("blueTeamTotalScore").innerText = `${blueTotal} mata`;
  } else {
    teamScoreboard.classList.add("hidden");
  }

  if (orderedIds.length === 0) {
    leaderboardList.innerHTML = `<p style="font-size:0.84rem; color:#6b7280; text-align:center; padding:8px;">Belum ada pemain menyertai bilik.</p>`;
  } else {
    const sortedPlayers = orderedIds
      .map((id) => ({ id, ...playersObj[id] }))
      .sort((a, b) => (b.score || 0) - (a.score || 0));

    sortedPlayers.forEach((p, index) => {
      const row = document.createElement("div");
      row.className = "player-row" + (p.id === activePlayerId && !isSolved ? " active-turn" : "");
      const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "👤";
      const turnTag = p.id === activePlayerId && !isSolved ? " 🎯" : "";
      const teamTag = isTeamMode
        ? p.team === "BLUE"
          ? `<span class="team-tag blue">BIRU</span>`
          : `<span class="team-tag red">MERAH</span>`
        : "";

      row.innerHTML = `
        <div class="player-info">${medal} ${p.name} ${teamTag}${turnTag}</div>
        <div class="player-score">${p.score || 0} mata</div>
      `;
      leaderboardList.appendChild(row);
    });
  }
}

function renderRoomQRCode(roomCode, passcode) {
  const qrContainer = document.getElementById("qrcodeWaiting");
  if (!qrContainer) return;

  qrContainer.innerHTML = "";
  const passLabel = document.getElementById("qrPasscodeLabel");
  if (passLabel) passLabel.innerText = passcode;

  const inviteUrl = getRoomInviteUrl(roomCode, passcode);

  try {
    if (typeof QRCode !== "undefined") {
      new QRCode(qrContainer, {
        text: inviteUrl,
        width: 164,
        height: 164,
        colorDark: "#064e3b",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      throw new Error("Pustaka QRCode tidak dimuatkan");
    }
  } catch (err) {
    console.warn("QRCode fallback digunakan:", err);
    qrContainer.innerHTML = `
      <div style="font-size:0.78rem; color:#065f46; word-break:break-all; max-width:220px;">
        QR tidak dapat dipaparkan. Kongsi pautan ini:<br/>
        <strong>${inviteUrl}</strong>
      </div>
    `;
  }
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.innerText = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}