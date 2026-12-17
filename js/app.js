window.addEventListener("DOMContentLoaded", () => {
  const savedKey = localStorage.getItem("roda_impian_gemini_key") || DEFAULT_GEMINI_API_KEY;
  if (savedKey) {
    document.getElementById("hostGeminiKeyInput").value = savedKey;
    document.getElementById("geminiApiKeyInput").value = savedKey;
  }

  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get("room");
  const passParam = params.get("passcode");
  const isQrParam = params.get("qr") === "1";
  const isTvParam = params.get("tv") === "1" || params.get("view") === "display";

  if (isQrParam || sessionStorage.getItem("roda_impian_qr_locked") === "1") {
    appState.joinedViaQR = true;
    appState.isTvDisplayTab = false;
    sessionStorage.setItem("roda_impian_qr_locked", "1");
    lockLobbyToPlayerOnly();

    if (roomParam) {
      document.getElementById("playerRoomCode").value = roomParam.trim().toUpperCase().slice(0, 12);
    }
    if (passParam) {
      document.getElementById("playerPasscode").value = passParam.trim().toUpperCase().slice(0, 8);
    }
    showToast("Pautan QR Code dikesan! Anda masuk sebagai Pemain.");
    return;
  }

  if (isTvParam && roomParam && passParam) {
    appState.isTvDisplayTab = true;
    appState.isHost = false;
    appState.currentRoom = roomParam.trim().toUpperCase().slice(0, 12);
    appState.currentPasscode = passParam.trim().toUpperCase().slice(0, 8);
    appState.myPlayerName = "Skrin TV";
    enterTvDisplayScreen();
  }
});

function lockLobbyToPlayerOnly() {
  document.getElementById("tabHost").classList.add("hidden");
  document.getElementById("hostLobbyForm").classList.add("hidden");
  document.getElementById("playerLobbyForm").classList.remove("hidden");
  document.getElementById("roleTabs").classList.add("single-mode");
  document.getElementById("qrLockedNotice").classList.remove("hidden");
}

function switchLobbyRole(role) {
  if (appState.joinedViaQR && role === "host") {
    showToast("Pemain yang menyertai melalui QR Code tidak dibenarkan ke Mod Hos!");
    return;
  }

  const isHostTab = role === "host";
  document.getElementById("tabHost").classList.toggle("active", isHostTab);
  document.getElementById("tabPlayer").classList.toggle("active", !isHostTab);
  document.getElementById("hostLobbyForm").classList.toggle("hidden", !isHostTab);
  document.getElementById("playerLobbyForm").classList.toggle("hidden", isHostTab);
}

function getTvDisplayUrl(roomCode, passcode) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("room", roomCode);
  url.searchParams.set("passcode", passcode);
  url.searchParams.set("tv", "1");
  url.searchParams.set("view", "display");
  return url.toString();
}

function getRoomInviteUrl(roomCode, passcode) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("room", roomCode);
  url.searchParams.set("passcode", passcode);
  url.searchParams.set("qr", "1");
  return url.toString();
}

function openTvDisplayTab() {
  if (!appState.currentRoom || !appState.currentPasscode) {
    showToast("Kod Bilik atau Passcode belum tersedia.");
    return;
  }
  const tvUrl = getTvDisplayUrl(appState.currentRoom, appState.currentPasscode);
  const win = window.open(tvUrl, "_blank", "noopener,noreferrer");
  if (!win) {
    showToast("Tab disekat pelayar. Benarkan pop-up atau buka pautan TV secara manual.");
  } else {
    showToast("📺 Tab tontonan TV / Monitor dibuka! Panel Hos kekal di tab ini.");
  }
}

function enterTvDisplayScreen() {
  document.body.classList.add("tv-mode");
  document.getElementById("lobbyView").classList.add("hidden");
  document.getElementById("gameView").classList.remove("hidden");
  document.getElementById("displayRoomCode").innerText = appState.currentRoom;
  document.getElementById("displayPasscode").innerText = appState.currentPasscode;
  document.getElementById("displayPlayerName").innerText = appState.myPlayerName;

  const roleBadge = document.getElementById("displayRoleBadge");
  roleBadge.innerText = "📺 PAPARAN TV";
  roleBadge.classList.add("host");

  document.getElementById("adminPanel").classList.add("hidden");
  document.getElementById("waitingQrSection").classList.add("hidden");
  document.getElementById("hostWaitingControls").classList.add("hidden");
  document.getElementById("playerKeyboardCard").classList.add("hidden");
  document.getElementById("spinBtn").classList.add("hidden");
  document.getElementById("openTvTabHeaderBtn").classList.add("hidden");
  document.getElementById("fullscreenBtn").classList.remove("hidden");
  document.getElementById("activePlayZone").classList.add("tv-grid");

  drawWheel();
  listenToRoomChanges();
  startLocalSpeedTimerLoop();
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function syncGeminiKey(sourceId) {
  const val = document.getElementById(sourceId).value.trim();
  localStorage.setItem("roda_impian_gemini_key", val);
  document.getElementById("hostGeminiKeyInput").value = val;
  document.getElementById("geminiApiKeyInput").value = val;
  showToast("Kunci API Gemini disimpan di pelayar ini.");
}

function getActiveGeminiKey() {
  return (
    document.getElementById("hostGeminiKeyInput").value.trim() ||
    document.getElementById("geminiApiKeyInput").value.trim() ||
    localStorage.getItem("roda_impian_gemini_key") ||
    DEFAULT_GEMINI_API_KEY
  );
}

function copyInviteLink() {
  if (!appState.currentRoom) return;
  const link = getRoomInviteUrl(appState.currentRoom, appState.currentPasscode);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(link)
      .then(() => showToast("Pautan jemputan & passcode disalin!"))
      .catch(() => fallbackCopy(link));
  } else {
    fallbackCopy(link);
  }
}

function fallbackCopy(text) {
  const temp = document.createElement("textarea");
  temp.value = text;
  document.body.appendChild(temp);
  temp.select();
  document.execCommand("copy");
  document.body.removeChild(temp);
  showToast("Pautan jemputan & passcode disalin!");
}

function joinAsHost() {
  if (appState.joinedViaQR) {
    showToast("Akses Mod Hos disekat untuk sesi QR Code.");
    return;
  }

  const codeInput = document.getElementById("hostRoomCode").value.trim().toUpperCase();
  const passInput = document.getElementById("hostPasscode").value.trim().toUpperCase();
  const maxPlayers = parseInt(document.getElementById("hostMaxPlayers").value, 10) || 8;
  const gameMode = document.getElementById("hostGameMode").value || "CLASSIC";
  const openTvOnStart = document.getElementById("openTvTabOnStartCheckbox").checked;

  if (!codeInput || !passInput) {
    showToast("Sila masukkan atau jana Kod Bilik dan Passcode dahulu!");
    return;
  }

  appState.isHost = true;
  appState.isTvDisplayTab = false;
  appState.currentRoom = codeInput;
  appState.currentPasscode = passInput;
  appState.myPlayerName = "Pengacara";

  const roomRef = db.ref("rooms/" + appState.currentRoom);
  roomRef.once("value").then((snapshot) => {
    const existing = snapshot.val() || {};
    const defaultWord = WORD_BANK["Makanan Malaysia"][0];
    const hideClueByDefault = gameMode === "NO_CLUE" || gameMode === "MIX";

    roomRef.update({
      hostActive: true,
      passcode: appState.currentPasscode,
      maxPlayers,
      gameMode,
      autoGenerateAi: existing.autoGenerateAi === true,
      usedWords: Array.isArray(existing.usedWords) ? existing.usedWords : [],
      clueRevealed: existing.clueRevealed !== undefined ? existing.clueRevealed : !hideClueByDefault,
      phase: "WAITING",
      status: existing.status || "PLAYING",
      category: existing.category || "Makanan Malaysia",
      level: existing.level || defaultWord.level,
      secretWord: existing.secretWord || defaultWord.word,
      clue: existing.clue || defaultWord.clue,
      guessedLetters: existing.guessedLetters || [],
      currentTurnPlayerId: existing.currentTurnPlayerId || "",
      turnStartedAt: existing.turnStartedAt || firebase.database.ServerValue.TIMESTAMP,
      currentSpinValue: null,
      hasSpun: false
    }).then(() => {
      document.getElementById("liveMaxPlayersSelect").value = String(maxPlayers);
      document.getElementById("liveGameModeSelect").value = gameMode;
      document.getElementById("adminGameModeSelect").value = gameMode;
      enterGameScreen();
      if (openTvOnStart) {
        openTvDisplayTab();
      }
    });
  });
}

function joinAsPlayer() {
  const nameInput = document.getElementById("playerName").value.trim();
  const codeInput = document.getElementById("playerRoomCode").value.trim().toUpperCase();
  const passInput = document.getElementById("playerPasscode").value.trim().toUpperCase();

  if (!nameInput || !codeInput || !passInput) {
    showToast("Sila masukkan Nama Panggilan, Kod Bilik dan Passcode!");
    return;
  }

  const roomRef = db.ref("rooms/" + codeInput);
  roomRef.once("value").then((snapshot) => {
    if (!snapshot.exists()) {
      showToast("Bilik tidak dijumpai! Semak Kod Bilik anda.");
      return;
    }

    const data = snapshot.val();
    if ((data.passcode || "").toUpperCase() !== passInput) {
      showToast("Passcode salah! Sila semak semula passcode bilik.");
      return;
    }

    const existingPlayers = data.players || {};
    const maxPlayers = parseInt(data.maxPlayers, 10) || 8;
    if (Object.keys(existingPlayers).length >= maxPlayers) {
      showToast(`Maaf, bilik sudah penuh! Had maksimum ialah ${maxPlayers} pemain.`);
      return;
    }

    const redCount = Object.values(existingPlayers).filter((p) => p.team === "RED").length;
    const blueCount = Object.values(existingPlayers).filter((p) => p.team === "BLUE").length;
    const defaultTeam = redCount <= blueCount ? "RED" : "BLUE";

    appState.isHost = false;
    appState.isTvDisplayTab = false;
    appState.myPlayerName = nameInput;
    appState.currentRoom = codeInput;
    appState.currentPasscode = passInput;

    const playerRef = db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}`);
    playerRef.set({
      name: appState.myPlayerName,
      score: 0,
      team: defaultTeam,
      joinedViaQR: appState.joinedViaQR,
      joinedAt: Date.now()
    });

    playerRef.onDisconnect().remove();

    if (!data.currentTurnPlayerId) {
      roomRef.update({
        currentTurnPlayerId: appState.myPlayerId,
        turnStartedAt: firebase.database.ServerValue.TIMESTAMP
      });
    }

    enterGameScreen();
  });
}

function selectPlayerTeam(team) {
  if (appState.isHost || appState.isTvDisplayTab || !appState.currentRoom) return;
  db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/team`).set(team);
  showToast(team === "RED" ? "Anda menyertai 🔴 Tim Merah!" : "Anda menyertai 🔵 Tim Biru!");
}

function enterGameScreen() {
  document.body.classList.remove("tv-mode");
  document.getElementById("lobbyView").classList.add("hidden");
  document.getElementById("gameView").classList.remove("hidden");
  document.getElementById("activePlayZone").classList.remove("tv-grid");
  document.getElementById("displayRoomCode").innerText = appState.currentRoom;
  document.getElementById("displayPasscode").innerText = appState.currentPasscode;
  document.getElementById("displayPlayerName").innerText = appState.myPlayerName;

  const roleBadge = document.getElementById("displayRoleBadge");
  if (appState.isHost) {
    roleBadge.innerText = "👑 HOS";
    roleBadge.classList.add("host");
    document.getElementById("adminPanel").classList.remove("hidden");
    document.getElementById("waitingQrSection").classList.remove("hidden");
    document.getElementById("hostWaitingControls").classList.remove("hidden");
    document.getElementById("playerKeyboardCard").classList.add("hidden");
    document.getElementById("spinBtn").classList.add("hidden");
    document.getElementById("openTvTabHeaderBtn").classList.remove("hidden");
    document.getElementById("fullscreenBtn").classList.add("hidden");
    renderRoomQRCode(appState.currentRoom, appState.currentPasscode);
    populatePresetWords();
  } else {
    roleBadge.innerText = appState.joinedViaQR ? "🎮 PEMAIN (QR)" : "🎮 PEMAIN";
    roleBadge.classList.remove("host");
    document.getElementById("adminPanel").classList.add("hidden");
    document.getElementById("waitingQrSection").classList.add("hidden");
    document.getElementById("hostWaitingControls").classList.add("hidden");
    document.getElementById("playerKeyboardCard").classList.remove("hidden");
    document.getElementById("spinBtn").classList.remove("hidden");
    document.getElementById("openTvTabHeaderBtn").classList.add("hidden");
    document.getElementById("fullscreenBtn").classList.add("hidden");
  }

  buildKeyboard();
  drawWheel();
  listenToRoomChanges();
  startLocalSpeedTimerLoop();
}

function updateMaxPlayersLive() {
  if (!appState.isHost || !appState.currentRoom) return;
  const newMax = parseInt(document.getElementById("liveMaxPlayersSelect").value, 10) || 8;
  db.ref(`rooms/${appState.currentRoom}/maxPlayers`).set(newMax);
  showToast(`Had maksimum pemain dikemas kini kepada ${newMax} pemain.`);
}

function updateGameModeLive() {
  if (!appState.isHost || !appState.currentRoom) return;
  applyGameModeChange(document.getElementById("liveGameModeSelect").value);
}

function updateGameModeFromAdmin() {
  if (!appState.isHost || !appState.currentRoom) return;
  applyGameModeChange(document.getElementById("adminGameModeSelect").value);
}

function applyGameModeChange(mode) {
  const hideClue = mode === "NO_CLUE" || mode === "MIX";
  db.ref("rooms/" + appState.currentRoom).update({
    gameMode: mode,
    clueRevealed: !hideClue,
    turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
    lastEventMessage: `🔄 Hos menukar mod permainan kepada ${GAME_MODES[mode].name}`
  });
  showToast(`Mod ditukar: ${GAME_MODES[mode].name}`);
}

function startGameFromWaitingRoom() {
  if (!appState.isHost || !appState.currentRoom) return;
  const roomData = appState.roomData || {};
  const playersObj = roomData.players || {};
  const orderedIds = getOrderedPlayerIds(playersObj);
  if (orderedIds.length < 1) {
    showToast("Tunggu sekurang-kurangnya 1 pemain masuk ke ruang menunggu!");
    return;
  }

  const mode = roomData.gameMode || "CLASSIC";
  const hideClue = mode === "NO_CLUE" || mode === "MIX";
  const firstPlayerId = orderedIds[0];

  db.ref("rooms/" + appState.currentRoom).update({
    phase: "PLAYING",
    status: "PLAYING",
    clueRevealed: !hideClue,
    currentTurnPlayerId: roomData.currentTurnPlayerId && playersObj[roomData.currentTurnPlayerId]
      ? roomData.currentTurnPlayerId
      : firstPlayerId,
    turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
    lastEventMessage: `🚀 Permainan bermula (${GAME_MODES[mode].name})!`
  });
  showToast("Permainan bermula!");
}

function returnToWaitingRoom() {
  if (!appState.isHost || !appState.currentRoom) return;
  db.ref("rooms/" + appState.currentRoom).update({
    phase: "WAITING",
    hasSpun: false,
    currentSpinValue: null
  });
  showToast("Kembali ke Ruang Menunggu.");
}

function leaveRoom() {
  if (appState.speedTimerInterval) clearInterval(appState.speedTimerInterval);
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
  if (db && appState.currentRoom) {
    if (!appState.isHost && !appState.isTvDisplayTab) {
      db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}`).remove();
    }
    db.ref("rooms/" + appState.currentRoom).off();
  }
  if (appState.isTvDisplayTab) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = "";
    window.location.href = cleanUrl.toString();
  } else {
    location.reload();
  }
}

function listenToRoomChanges() {
  const roomRef = db.ref("rooms/" + appState.currentRoom);
  roomRef.off();
  roomRef.on("value", (snapshot) => {
    const data = snapshot.val();
    if (!data) return;
    appState.roomData = data;
    if (data.passcode) {
      appState.currentPasscode = data.passcode;
      document.getElementById("displayPasscode").innerText = appState.currentPasscode;
    }
    renderGameUI();
  });
}

function revealClueWithPenalty() {
  const roomData = appState.roomData;
  if (appState.isHost || appState.isTvDisplayTab || !roomData || roomData.currentTurnPlayerId !== appState.myPlayerId) return;
  const myScore = roomData.players[appState.myPlayerId]?.score || 0;
  if (myScore < CLUE_PENALTY) {
    showToast(`Markah tidak mencukupi (perlu ${CLUE_PENALTY} mata).`);
    return;
  }

  db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(myScore - CLUE_PENALTY);
  db.ref("rooms/" + appState.currentRoom).update({
    clueRevealed: true,
    lastEventMessage: `💡 ${appState.myPlayerName} menebus Petunjuk dengan -${CLUE_PENALTY} mata!`
  });
}

function hostRevealClueFree() {
  if (!appState.isHost || !appState.currentRoom) return;
  db.ref("rooms/" + appState.currentRoom).update({
    clueRevealed: true,
    lastEventMessage: "💡 Hos telah membuka Petunjuk untuk semua pemain!"
  });
}

function spinWheel() {
  const roomData = appState.roomData;
  if (
    appState.isHost ||
    appState.isTvDisplayTab ||
    appState.isSpinning ||
    !roomData ||
    roomData.currentTurnPlayerId !== appState.myPlayerId ||
    roomData.hasSpun
  ) return;

  appState.isSpinning = true;
  document.getElementById("spinBtn").disabled = true;

  const segments = getActiveWheelSegments();
  const randomIndex = Math.floor(Math.random() * segments.length);
  const selectedSegment = segments[randomIndex];
  const segmentAngle = 360 / segments.length;

  const targetAngle = 360 - (randomIndex * segmentAngle + segmentAngle / 2);
  const extraSpins = 360 * 5;
  appState.currentWheelRotation += extraSpins + ((targetAngle - (appState.currentWheelRotation % 360) + 360) % 360);

  const canvas = document.getElementById("wheelCanvas");
  canvas.style.transform = `rotate(${appState.currentWheelRotation}deg)`;

  setTimeout(() => {
    handleWheelOutcome(selectedSegment);
  }, 3300);
}

function handleWheelOutcome(segment) {
  const roomData = appState.roomData;
  if (!roomData || !appState.currentRoom) return;

  appState.isSpinning = false;
  const roomRef = db.ref("rooms/" + appState.currentRoom);
  const playersObj = roomData.players || {};
  const myScore = playersObj[appState.myPlayerId]?.score || 0;

  if (segment.value === "BANKRUPT") {
    advanceTurnSafely(
      { lastEventMessage: `💥 ALAMAK! ${appState.myPlayerName} terkena MUFLIS! Markah kembali 0.` },
      appState.myPlayerId
    );
  } else if (segment.value === "LOSE_TURN") {
    advanceTurnSafely({
      lastEventMessage: `⛔ ${appState.myPlayerName} terkena HILANG GILIRAN!`
    });
  } else if (segment.value === "STEAL_200") {
    let victimId = null;
    let maxVictimScore = 0;
    Object.keys(playersObj).forEach((pid) => {
      if (pid !== appState.myPlayerId && (playersObj[pid].score || 0) > maxVictimScore) {
        maxVictimScore = playersObj[pid].score || 0;
        victimId = pid;
      }
    });

    const stolen = victimId ? Math.min(200, maxVictimScore) : 0;
    if (victimId && stolen > 0) {
      db.ref(`rooms/${appState.currentRoom}/players/${victimId}/score`).set(maxVictimScore - stolen);
      db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(myScore + stolen);
    }

    const victimName = victimId ? playersObj[victimId].name : "";
    roomRef.update({
      hasSpun: true,
      currentSpinValue: 200,
      lastEventMessage:
        stolen > 0
          ? `🦹 ${appState.myPlayerName} mencuri ${stolen} mata daripada ${victimName}! Pilih huruf (nilai 200).`
          : `🦹 ${appState.myPlayerName} dapat CURI 200, tetapi tiada mangsa bermarkah! Pilih huruf (nilai 200).`
    });
  } else if (segment.value === "DOUBLE") {
    roomRef.update({
      hasSpun: true,
      currentSpinValue: "DOUBLE",
      lastEventMessage: `🔥 ${appState.myPlayerName} memutar 2X GANDA! Jika huruf betul, markah semasa digandakan!`
    });
  } else {
    roomRef.update({
      hasSpun: true,
      currentSpinValue: segment.value,
      lastEventMessage: `✨ ${appState.myPlayerName} memutar ${segment.value} mata! Sila pilih satu huruf.`
    });
  }
}

function guessLetter(letter) {
  const roomData = appState.roomData;
  if (appState.isHost || appState.isTvDisplayTab || !roomData || roomData.currentTurnPlayerId !== appState.myPlayerId) return;

  const mode = roomData.gameMode || "CLASSIC";
  const isVowelPurchaseMode = mode === "VOWEL_PLUS" || mode === "MIX";
  const isVowel = VOWELS.includes(letter);

  if (!(isVowelPurchaseMode && isVowel) && !roomData.hasSpun) return;

  const secretWord = roomData.secretWord.toUpperCase();
  const guessed = roomData.guessedLetters || [];
  if (guessed.includes(letter)) return;

  let currentScore = roomData.players[appState.myPlayerId]?.score || 0;

  if (isVowelPurchaseMode && isVowel) {
    if (currentScore < VOWEL_COST) {
      showToast(`Markah tidak mencukupi untuk beli vokal (${VOWEL_COST} mata)!`);
      return;
    }
    currentScore -= VOWEL_COST;
    db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(currentScore);
  }

  const updatedGuessed = [...guessed, letter];
  const occurrences = secretWord.split("").filter((c) => c === letter).length;
  const spinValue = roomData.currentSpinValue;
  const roomRef = db.ref("rooms/" + appState.currentRoom);

  const allLettersRevealed = secretWord
    .split("")
    .filter((c) => /^[A-Z]$/.test(c))
    .every((c) => updatedGuessed.includes(c));

  if (occurrences > 0) {
    let newScore = currentScore;
    let rewardText = "";

    if (isVowelPurchaseMode && isVowel) {
      rewardText = `💎 ${appState.myPlayerName} membeli vokal '${letter}' (-${VOWEL_COST} mata) dan terdapat ${occurrences} huruf!`;
    } else if (spinValue === "DOUBLE") {
      newScore = Math.max(200, currentScore * 2);
      db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(newScore);
      rewardText = `🔥 2X GANDA! ${appState.myPlayerName} menemui ${occurrences} huruf '${letter}' — markah naik ke ${newScore}!`;
    } else {
      const pts = occurrences * (Number(spinValue) || 100);
      newScore = currentScore + pts;
      db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(newScore);
      rewardText = `✅ Syabas ${appState.myPlayerName}! Ada ${occurrences} huruf '${letter}' (+${pts} mata). Putar lagi!`;
    }

    if (allLettersRevealed) {
      roomRef.update({
        guessedLetters: updatedGuessed,
        status: "SOLVED",
        hasSpun: false,
        lastEventMessage: `🏆 TAHNIAH! ${appState.myPlayerName} melengkapkan jawapan "${secretWord}"!`
      });
    } else {
      roomRef.update({
        guessedLetters: updatedGuessed,
        hasSpun: isVowelPurchaseMode && isVowel ? roomData.hasSpun : false,
        currentSpinValue: isVowelPurchaseMode && isVowel ? roomData.currentSpinValue : null,
        turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
        lastEventMessage: rewardText
      });
    }
  } else {
    roomRef.update({
      guessedLetters: updatedGuessed
    });
    advanceTurnSafely({
      lastEventMessage: `❌ Tiada huruf '${letter}'. Giliran bertukar!`
    });
  }
}

function solvePuzzle() {
  const roomData = appState.roomData;
  if (appState.isHost || appState.isTvDisplayTab || !roomData || roomData.currentTurnPlayerId !== appState.myPlayerId) return;

  const attempt = document.getElementById("solveInput").value.trim().toUpperCase().replace(/\s+/g, " ");
  if (!attempt) return;

  const secretWord = roomData.secretWord.toUpperCase().trim();
  const roomRef = db.ref("rooms/" + appState.currentRoom);
  document.getElementById("solveInput").value = "";

  if (attempt === secretWord) {
    const bonus = 500;
    const currentScore = roomData.players[appState.myPlayerId].score || 0;
    db.ref(`rooms/${appState.currentRoom}/players/${appState.myPlayerId}/score`).set(currentScore + bonus);

    roomRef.update({
      status: "SOLVED",
      hasSpun: false,
      lastEventMessage: `🎊 JAWAPAN TEPAT! ${appState.myPlayerName} berjaya meneka "${secretWord}" (+${bonus} bonus)!`
    });
  } else {
    advanceTurnSafely({
      lastEventMessage: `❌ Tekaan "${attempt}" oleh ${appState.myPlayerName} kurang tepat! Giliran bertukar.`
    });
  }
}

function populatePresetWords() {
  const category = document.getElementById("presetCategory").value;
  const wordSelectGroup = document.getElementById("presetWordGroup");
  const wordSelect = document.getElementById("presetWordSelect");

  if (category === "CUSTOM") {
    wordSelectGroup.classList.add("hidden");
    return;
  }

  wordSelectGroup.classList.remove("hidden");
  wordSelect.innerHTML = "";
  WORD_BANK[category].forEach((item, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.innerText = `${item.word} (${item.level})`;
    wordSelect.appendChild(opt);
  });

  applyPresetSelection();
}

function applyPresetSelection() {
  const category = document.getElementById("presetCategory").value;
  if (category === "CUSTOM") return;
  const idx = document.getElementById("presetWordSelect").value;
  const selected = WORD_BANK[category][idx];
  if (selected) {
    document.getElementById("categoryInput").value = category.toUpperCase();
    document.getElementById("levelInput").value = selected.level;
    document.getElementById("secretWordInput").value = selected.word;
    document.getElementById("secretClueInput").value = selected.clue;
  }
}

function startNewRound() {
  if (!appState.isHost) return;

  const categoryLabel = document.getElementById("categoryInput").value.trim().toUpperCase() || "UMUM";
  const levelLabel = document.getElementById("levelInput").value || "Sederhana";
  const secretWord = document.getElementById("secretWordInput").value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .replace(/\s+/g, " ");
  const clue = document.getElementById("secretClueInput").value.trim();

  if (!secretWord || !clue) {
    showToast("Sila masukkan Perkataan Rahsia dan Petunjuk!");
    return;
  }

  const roomData = appState.roomData;
  const mode = (roomData && roomData.gameMode) || document.getElementById("adminGameModeSelect").value || "CLASSIC";
  const hideClue = mode === "NO_CLUE" || mode === "MIX";
  const usedWords = getUsedWordsList();
  if (!usedWords.includes(secretWord)) {
    usedWords.push(secretWord);
  }

  db.ref("rooms/" + appState.currentRoom).update({
    phase: "PLAYING",
    status: "PLAYING",
    category: categoryLabel,
    level: levelLabel,
    secretWord,
    clue,
    clueRevealed: !hideClue,
    guessedLetters: [],
    usedWords: usedWords.slice(-25),
    hasSpun: false,
    currentSpinValue: null,
    turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
    lastEventMessage: `🆕 Pusingan baharu (${levelLabel} • ${GAME_MODES[mode].short}) dimulakan oleh Hos!`
  });

  showToast("Soalan baharu dihantar ke papan permainan!");
}

function nextTurnManual() {
  if (!appState.isHost || !appState.roomData) return;
  const playerIds = Object.keys(appState.roomData.players || {});
  if (playerIds.length === 0) {
    showToast("Belum ada pemain dalam bilik.");
    return;
  }
  advanceTurnSafely({
    lastEventMessage: "⏭️ Hos melangkau giliran ke pemain seterusnya."
  });
}

function resetAllScores() {
  if (!appState.isHost || !appState.roomData || !appState.roomData.players) return;
  const updates = {};
  Object.keys(appState.roomData.players).forEach((pid) => {
    updates[`rooms/${appState.currentRoom}/players/${pid}/score`] = 0;
  });
  db.ref().update(updates);
  showToast("Semua markah pemain telah ditetapkan semula ke 0.");
}