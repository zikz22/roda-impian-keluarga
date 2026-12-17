function getUsedWordsList() {
  const fromRoom = Array.isArray(appState.roomData?.usedWords) ? appState.roomData.usedWords : [];
  const currentWord = (appState.roomData?.secretWord || "").toUpperCase().trim();
  const merged = [...fromRoom];
  if (currentWord && !merged.includes(currentWord)) {
    merged.push(currentWord);
  }
  return merged;
}

function updateAutoGenerateAiSetting() {
  const toggleEl = document.getElementById("autoGenerateAiToggle");
  const badgeEl = document.getElementById("autoAiStatusBadge");
  const enabled = Boolean(toggleEl && toggleEl.checked);

  if (badgeEl) {
    badgeEl.innerText = enabled ? "ON" : "OFF";
    badgeEl.style.background = enabled ? "#dcfce7" : "#ede9fe";
    badgeEl.style.color = enabled ? "#166534" : "#5b21b6";
  }

  if (!appState.isHost || !appState.currentRoom) return;
  db.ref(`rooms/${appState.currentRoom}/autoGenerateAi`).set(enabled);
  showToast(enabled ? "🤖 Auto-Jana Soalan AI: ON" : "✋ Auto-Jana Soalan AI: OFF (Manual)");
}

async function fetchPuzzlePayloadFromGemini(apiKey, topic, level, excludedWords, randomSeed) {
  const levelRuleText =
    level === "Mudah"
      ? `TAHAP MUDAH:
- Perkataan rahsia: 1 hingga 2 patah perkataan yang biasa dikenali.
- Gaya clue: Jelas, langsung, dan mudah difahami.`
      : level === "Sederhana"
      ? `TAHAP SEDERHANA:
- Perkataan rahsia: 2 hingga 3 patah perkataan.
- Gaya clue: Separa jelas / berlapik tanpa membocorkan ciri paling ketara secara terus.`
      : `TAHAP SUKAR:
- Perkataan rahsia: 3 hingga 5 patah perkataan, peribahasa, frasa panjang, atau istilah mencabar.
- Gaya clue: Samar/berkias atau metafora. JANGAN sebut nama penyanyi/tokoh/tahun yang terlalu jelas.`;

  const avoidedText = excludedWords.length > 0 ? excludedWords.slice(-15).join(", ") : "TIADA";

  const promptText = `Anda ialah pengacara rancangan permainan Roda Impian (Wheel of Fortune) di Malaysia.
Jana SATU teka perkataan baharu yang UNIK dan BERBEZA dalam Bahasa Melayu (Seed rawak: ${randomSeed}).
- Tahap dipilih: ${level}
- Tema/Kategori: ${topic ? topic : 'Pilih kategori menarik Malaysia seperti Makanan, Filem Klasik, Tempat Menarik, Sukan, Budaya, Sains, atau Peribahasa'}.
- JANGAN sesekali gunakan perkataan/frasa ini yang sudah keluar: [${avoidedText}].
- Jika tema sama digunakan, pilih sudut kisah, tokoh, tempat, atau peristiwa yang berlainan sepenuhnya.

${levelRuleText}

SYARAT KETAT:
1. "secretWord" MESTI menggunakan huruf besar A-Z dan ruang jarak sahaja (TIADA tanda baca, TIADA nombor, TIADA simbol).
2. "clue" MESTI benar-benar merujuk kepada "secretWord" yang sebenar dan patuh pada peraturan tahap ${level}.
3. Balas dalam format JSON sah sahaja tanpa markdown:
{"category": "NAMA KATEGORI", "level": "${level}", "secretWord": "PERKATAAN RAHSIA", "clue": "Petunjuk mengikut tahap di sini"}`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: level === "Sukar" ? 0.92 : 0.85,
          responseMimeType: "application/json"
        }
      })
    }
  );

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error?.message || "Ralat sambungan ke Gemini API");
  }

  const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const parsed = JSON.parse(rawText);

  const cleanWord = (parsed.secretWord || "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const categoryLabel = (parsed.category || topic || "KATEGORI AI").toUpperCase().trim();
  const clueText = (parsed.clue || "").trim();

  if (!cleanWord || !clueText) {
    throw new Error("Respons AI tidak mengandungi perkataan atau petunjuk lengkap");
  }

  return {
    category: categoryLabel,
    level,
    secretWord: cleanWord,
    clue: clueText
  };
}

function pickFallbackPuzzle(level, excludedWords) {
  const candidates = FALLBACK_AUTO_PUZZLES.filter((item) => !excludedWords.includes(item.secretWord));
  const pool = candidates.length > 0 ? candidates : FALLBACK_AUTO_PUZZLES;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    category: chosen.category,
    level: level || chosen.level,
    secretWord: chosen.secretWord,
    clue: chosen.clue
  };
}

function triggerAutoGenerateNextRoundIfEnabled() {
  const roomData = appState.roomData;
  if (!appState.isHost || !roomData || !appState.currentRoom) return;
  if (roomData.autoGenerateAi !== true) return;
  if (roomData.status !== "SOLVED") return;
  if (appState.isAutoGeneratingRound) return;

  const solvedWord = (roomData.secretWord || "").toUpperCase().trim();
  const roundKey = `${solvedWord}_${(roomData.guessedLetters || []).length}`;
  if (!solvedWord || appState.attemptedAutoGenerateRoundKey === roundKey) return;

  appState.attemptedAutoGenerateRoundKey = roundKey;
  appState.isAutoGeneratingRound = true;

  db.ref("rooms/" + appState.currentRoom).update({
    lastEventMessage: "🎉 Pusingan tamat! Menjana soalan baharu secara automatik dalam 4 saat..."
  });

  setTimeout(async () => {
    try {
      const topic = document.getElementById("aiTopicInput").value.trim();
      const level = document.getElementById("aiLevelSelect").value || roomData.level || "Sederhana";
      const usedWords = getUsedWordsList();
      const apiKey = getActiveGeminiKey();

      let nextPuzzle = null;

      if (apiKey) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const candidate = await fetchPuzzlePayloadFromGemini(
              apiKey,
              topic,
              level,
              usedWords,
              `${Date.now()}_${attempt}_${Math.random().toString(36).slice(2, 6)}`
            );
            if (!usedWords.includes(candidate.secretWord)) {
              nextPuzzle = candidate;
              break;
            }
          } catch (e) {
            console.warn(`Percubaan Auto-Jana AI #${attempt} gagal:`, e);
          }
        }
      }

      if (!nextPuzzle) {
        nextPuzzle = pickFallbackPuzzle(level, usedWords);
      }

      document.getElementById("presetCategory").value = "CUSTOM";
      document.getElementById("presetWordGroup").classList.add("hidden");
      document.getElementById("categoryInput").value = nextPuzzle.category;
      document.getElementById("levelInput").value = nextPuzzle.level;
      document.getElementById("secretWordInput").value = nextPuzzle.secretWord;
      document.getElementById("secretClueInput").value = nextPuzzle.clue;

      const updatedUsedWords = [...usedWords];
      if (!updatedUsedWords.includes(nextPuzzle.secretWord)) {
        updatedUsedWords.push(nextPuzzle.secretWord);
      }

      const mode = roomData.gameMode || "CLASSIC";
      const hideClue = mode === "NO_CLUE" || mode === "MIX";

      await db.ref("rooms/" + appState.currentRoom).update({
        phase: "PLAYING",
        status: "PLAYING",
        category: nextPuzzle.category,
        level: nextPuzzle.level,
        secretWord: nextPuzzle.secretWord,
        clue: nextPuzzle.clue,
        clueRevealed: !hideClue,
        guessedLetters: [],
        usedWords: updatedUsedWords.slice(-25),
        hasSpun: false,
        currentSpinValue: null,
        turnStartedAt: firebase.database.ServerValue.TIMESTAMP,
        lastEventMessage: `🤖 Soalan baharu (${nextPuzzle.level}) dimulakan secara automatik!`
      });

      showToast("🤖 Soalan baharu dihantar ke papan secara automatik!");
    } catch (err) {
      console.error(err);
      showToast("Ralat auto-jana soalan: " + err.message);
    } finally {
      appState.isAutoGeneratingRound = false;
    }
  }, 4000);
}

function generateFallbackRoomCredentials() {
  const words = ["RAYA", "KELUARGA", "IMPIAN", "CAHAYA", "GEMILANG", "BERSATU", "JAYA"];
  const prefix = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(10 + Math.random() * 90);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let pass = "";
  for (let i = 0; i < 5; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return { roomCode: `${prefix}${num}`, passcode: pass };
}

async function generateRoomAndPasscodeWithAI() {
  const btn = document.getElementById("genRoomAiBtn");
  const apiKey = getActiveGeminiKey();

  btn.disabled = true;
  btn.innerText = "⏳ Menjana Kod Bilik & Passcode...";

  if (!apiKey) {
    const fb = generateFallbackRoomCredentials();
    document.getElementById("hostRoomCode").value = fb.roomCode;
    document.getElementById("hostPasscode").value = fb.passcode;
    btn.disabled = false;
    btn.innerText = "✨ Jana Kod Bilik & Passcode Guna AI";
    showToast("Kod Bilik & Passcode dijana.");
    return;
  }

  const promptText = `Anda ialah pembantu permainan keluarga "Roda Impian Keluarga".
Jana SATU Kod Bilik yang ceria & pendek (maksimum 10 huruf/nombor A-Z, tanpa ruang) dan SATU Passcode bilik (5 aksara huruf besar & nombor).
Balas dalam format JSON sah sahaja tanpa markdown:
{"roomCode": "KODBILIK", "passcode": "PASS5"}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: "application/json"
          }
        })
      }
    );

    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || "Ralat AI");

    const parsed = JSON.parse(result.candidates[0].content.parts[0].text);
    const cleanRoom = (parsed.roomCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const cleanPass = (parsed.passcode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    const fb = generateFallbackRoomCredentials();

    document.getElementById("hostRoomCode").value = cleanRoom || fb.roomCode;
    document.getElementById("hostPasscode").value = cleanPass || fb.passcode;
    showToast("✨ Kod Bilik & Passcode berjaya dijana oleh AI!");
  } catch (err) {
    const fb = generateFallbackRoomCredentials();
    document.getElementById("hostRoomCode").value = fb.roomCode;
    document.getElementById("hostPasscode").value = fb.passcode;
    showToast("AI gagal dihubungi. Kod sandaran dijana.");
  } finally {
    btn.disabled = false;
    btn.innerText = "✨ Jana Kod Bilik & Passcode Guna AI";
  }
}

async function generatePuzzleWithAI() {
  const apiKey = getActiveGeminiKey();
  if (!apiKey) {
    showToast("Sila masukkan Kunci API Gemini dahulu!");
    return;
  }

  const topic = document.getElementById("aiTopicInput").value.trim();
  const level = document.getElementById("aiLevelSelect").value;
  const btn = document.getElementById("aiGenerateBtn");
  const usedWords = getUsedWordsList();

  btn.disabled = true;
  btn.innerText = "⏳ AI sedang menjana soalan...";

  try {
    const puzzle = await fetchPuzzlePayloadFromGemini(
      apiKey,
      topic,
      level,
      usedWords,
      `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    );

    document.getElementById("presetCategory").value = "CUSTOM";
    document.getElementById("presetWordGroup").classList.add("hidden");
    document.getElementById("categoryInput").value = puzzle.category;
    document.getElementById("levelInput").value = puzzle.level;
    document.getElementById("secretWordInput").value = puzzle.secretWord;
    document.getElementById("secretClueInput").value = puzzle.clue;

    showToast(`✨ Soalan tahap ${level} berjaya dijana! Semak & klik 'Hantar ke Papan'.`);
  } catch (err) {
    console.error(err);
    showToast("Gagal jana AI: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerText = "✨ Jana Soalan Baharu Guna AI";
  }
}