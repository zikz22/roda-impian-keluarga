function getOrderedPlayerIds(playersObj) {
  return Object.keys(playersObj || {}).sort((a, b) => {
    const timeA = playersObj[a]?.joinedAt || 0;
    const timeB = playersObj[b]?.joinedAt || 0;
    if (timeA !== timeB) return timeA - timeB;
    return a.localeCompare(b);
  });
}

function advanceTurnSafely(extraRoomUpdates = {}, resetPlayerScoreId = null) {
  if (!appState.currentRoom) return;

  if (resetPlayerScoreId) {
    db.ref(`rooms/${appState.currentRoom}/players/${resetPlayerScoreId}/score`).set(0);
  }

  const turnRef = db.ref(`rooms/${appState.currentRoom}/currentTurnPlayerId`);
  turnRef.transaction((currentTurnInDb) => {
    const playersObj = (appState.roomData && appState.roomData.players) || {};
    const orderedIds = getOrderedPlayerIds(playersObj);
    if (orderedIds.length === 0) return "";
    if (orderedIds.length === 1) return orderedIds[0];

    const activeId = currentTurnInDb && playersObj[currentTurnInDb]
      ? currentTurnInDb
      : (appState.roomData && appState.roomData.currentTurnPlayerId) || orderedIds[0];

    const currentIndex = orderedIds.indexOf(activeId);
    const mode = (appState.roomData && appState.roomData.gameMode) || "CLASSIC";
    const isTeamMode = mode === "TEAM" || mode === "MIX";

    if (isTeamMode && playersObj[activeId]) {
      const currentTeam = playersObj[activeId].team || "RED";
      const targetTeam = currentTeam === "RED" ? "BLUE" : "RED";

      for (let step = 1; step <= orderedIds.length; step++) {
        const candidateId = orderedIds[(currentIndex + step) % orderedIds.length];
        if (candidateId !== activeId && (playersObj[candidateId].team || "RED") === targetTeam) {
          return candidateId;
        }
      }
    }

    const startIdx = currentIndex >= 0 ? currentIndex : 0;
    for (let step = 1; step <= orderedIds.length; step++) {
      const candidateId = orderedIds[(startIdx + step) % orderedIds.length];
      if (candidateId !== activeId) {
        return candidateId;
      }
    }

    return orderedIds[0];
  }).then((result) => {
    if (result.committed) {
      db.ref("rooms/" + appState.currentRoom).update({
        hasSpun: false,
        currentSpinValue: null,
        turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
        ...extraRoomUpdates
      });
    }
  });
}

function startLocalSpeedTimerLoop() {
  if (appState.speedTimerInterval) clearInterval(appState.speedTimerInterval);

  appState.speedTimerInterval = setInterval(() => {
    const roomData = appState.roomData;
    if (!roomData || roomData.phase !== "PLAYING" || roomData.status === "SOLVED") return;

    const mode = roomData.gameMode || "CLASSIC";
    if (mode !== "SPEED" && mode !== "MIX") return;

    const limitSec = mode === "MIX" ? 30 : 25;
    const startedAt = roomData.turnStartedAt || Date.now();
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    const remaining = Math.max(0, limitSec - elapsed);

    const bar = document.getElementById("speedTimerBar");
    const disp = document.getElementById("speedTimerDisplay");
    if (disp) disp.innerText = `${remaining} saat`;
    if (bar) bar.classList.toggle("safe", remaining > 7);

    const turnKey = `${roomData.currentTurnPlayerId}_${startedAt}`;
    const playersObj = roomData.players || {};
    const isCurrentTurnPlayer = roomData.currentTurnPlayerId === appState.myPlayerId;
    const turnPlayerMissing = !playersObj[roomData.currentTurnPlayerId];

    if (
      remaining === 0 &&
      (isCurrentTurnPlayer || (appState.isHost && turnPlayerMissing)) &&
      appState.timeoutTriggeredForTurn !== turnKey &&
      !appState.isSpinning
    ) {
      appState.timeoutTriggeredForTurn = turnKey;
      const timedOutName = playersObj[roomData.currentTurnPlayerId]?.name || "Pemain";
      advanceTurnSafely({
        lastEventMessage: `⏰ MASA TAMAT untuk ${timedOutName}! Giliran bertukar.`
      });
    }
  }, 500);
}