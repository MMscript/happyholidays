(() => {
  "use strict";

  const TILE = 48;
  const COLS = 11;
  const ROWS = 11;

  // Compact 11x11 maze — huge faces on phone screens, fast & fun
  const MAZE_TEMPLATE = [
    "###########",
    "#o...#...o#",
    "#.##.#.##.#",
    "#.........#",
    "##.##-##.##",
    "...#GGG#...",
    "##.#####.##",
    "#.........#",
    "#.##.P.##.#",
    "#o.......o#",
    "###########",
  ];

  const DIRS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 },
  };
  const DIR_KEYS = ["up", "left", "down", "right"];
  const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

  const cfg = window.GAME_CONFIG || {};
  const playerCfg = cfg.player || { name: "Ja", imagePath: null, santaHat: true };
  const enemiesCfg =
    Array.isArray(cfg.enemies) && cfg.enemies.length > 0
      ? cfg.enemies
      : [
          { name: "Znajomy 1", imagePath: null, color: "#ff5c7c" },
          { name: "Znajomy 2", imagePath: null, color: "#38bdf8" },
          { name: "Znajomy 3", imagePath: null, color: "#fbbf24" },
        ];
  const cardCfg = cfg.card || {};

  // Preload face images
  function loadFaceImage(path) {
    if (!path) return { img: null, ready: false };
    const entry = { img: new Image(), ready: false };
    entry.img.onload = () => {
      entry.ready = true;
      renderOverlayFaces();
    };
    entry.img.onerror = () => {
      entry.ready = false;
    };
    entry.img.src = path;
    return entry;
  }

  const playerFace = loadFaceImage(playerCfg.imagePath);
  const enemyFaces = enemiesCfg.map((e) => loadFaceImage(e.imagePath));

  // DOM elements
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const snowCanvas = document.getElementById("snow-canvas");
  const snowCtx = snowCanvas.getContext("2d");

  const dotsLeftEl = document.getElementById("dots-left");
  const livesEl = document.getElementById("lives");
  const soundBtn = document.getElementById("sound-btn");

  const overlay = document.getElementById("overlay");
  const overlayFaces = document.getElementById("overlay-faces");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDesc = document.getElementById("overlay-desc");
  const startBtn = document.getElementById("start-btn");
  const peekCardBtn = document.getElementById("peek-card-btn");
  const toastEl = document.getElementById("toast");

  const cardModal = document.getElementById("card-modal");
  const envelopeStage = document.getElementById("envelope-stage");
  const openEnvelopeBtn = document.getElementById("open-envelope-btn");
  const christmasCard = document.getElementById("christmas-card");
  const cardImageWrap = document.getElementById("card-image-wrap");
  const cardImage = document.getElementById("card-image");
  const cardTextWrap = document.getElementById("card-text-wrap");
  const cardBadge = document.getElementById("card-badge");
  const cardTitle = document.getElementById("card-title");
  const cardMessage = document.getElementById("card-message");
  const cardSignature = document.getElementById("card-signature");
  const cardFooter = document.getElementById("card-footer");
  const replayBtn = document.getElementById("replay-btn");

  function renderOverlayFaces() {
    if (!overlayFaces) return;
    overlayFaces.innerHTML = "";

    const makeCircle = (name, faceEntry, borderColor) => {
      const wrap = document.createElement("div");
      wrap.className = "face-item";

      const div = document.createElement("div");
      div.className = "face-preview";
      div.style.borderColor = borderColor;
      if (faceEntry.ready && faceEntry.img) {
        const img = document.createElement("img");
        img.src = faceEntry.img.src;
        img.alt = name;
        div.appendChild(img);
      } else {
        div.textContent = (name || "?").slice(0, 2).toUpperCase();
      }

      const caption = document.createElement("span");
      caption.className = "face-name";
      caption.textContent = name || "";

      wrap.appendChild(div);
      wrap.appendChild(caption);
      return wrap;
    };

    overlayFaces.appendChild(makeCircle(playerCfg.name || "Ja", playerFace, "#facc15"));
    const vs = document.createElement("span");
    vs.className = "face-vs";
    vs.textContent = "vs";
    overlayFaces.appendChild(vs);

    enemiesCfg.forEach((enemy, idx) => {
      overlayFaces.appendChild(
        makeCircle(enemy.name || `Z${idx + 1}`, enemyFaces[idx], enemy.color || "#ff5c7c")
      );
    });
  }

  // Audio synthesizer (Web Audio API)
  let audioCtx = null;
  let muted = false;
  let dotToneFlip = false;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playDotSfx() {
    dotToneFlip = !dotToneFlip;
    playTone(dotToneFlip ? 520 : 620, 0.05, "triangle", 0.045);
  }

  function playPowerSfx() {
    playTone(440, 0.09, "square", 0.06, 0);
    playTone(554, 0.09, "square", 0.06, 0.07);
    playTone(659, 0.14, "square", 0.07, 0.14);
    playTone(880, 0.22, "triangle", 0.08, 0.22);
  }

  function playEatGhostSfx() {
    playTone(587, 0.08, "sawtooth", 0.07, 0);
    playTone(880, 0.14, "triangle", 0.08, 0.07);
  }

  function playHitSfx() {
    playTone(320, 0.14, "sawtooth", 0.08, 0);
    playTone(240, 0.16, "sawtooth", 0.08, 0.13);
    playTone(170, 0.26, "sawtooth", 0.08, 0.27);
  }

  function playWinJingle() {
    const notes = [
      [659, 0.14, 0.0],
      [659, 0.14, 0.16],
      [659, 0.28, 0.32],
      [659, 0.14, 0.64],
      [659, 0.14, 0.80],
      [659, 0.28, 0.96],
      [659, 0.14, 1.28],
      [784, 0.14, 1.44],
      [523, 0.18, 1.60],
      [587, 0.12, 1.80],
      [659, 0.42, 1.94],
    ];
    for (const [freq, dur, delay] of notes) {
      playTone(freq, dur, "triangle", 0.09, delay);
    }
  }

  let toastTimer = null;
  function showToast(msg, duration = 2400) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, duration);
  }

  // Game state
  let grid = [];
  let dotsLeft = 0;
  let lives = 3;
  let state = "ready"; // ready | playing | hitPause | gameover | won
  let stateTimer = 0;
  let frightenedTimer = 0;
  let elapsed = 0;
  let popups = [];
  let confetti = [];

  const player = {
    x: 5,
    y: 8,
    dir: "left",
    nextDir: "left",
    speed: 5.2,
  };

  let ghosts = [];

  function parseMaze() {
    grid = MAZE_TEMPLATE.map((row) => row.split(""));
    dotsLeft = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === "." || grid[r][c] === "o") dotsLeft++;
      }
    }
  }

  function resetPositions() {
    player.x = 5;
    player.y = 8;
    player.dir = "left";
    player.nextDir = "left";

    const spawnCols = [5, 4, 6, 4, 6];
    ghosts = enemiesCfg.map((def, idx) => ({
      name: (def.name || `ZIOMEK ${idx + 1}`).toUpperCase(),
      color: def.color || "#ff5c7c",
      catchLine: def.catchLine || `Złapał Cię ${def.name || "znajomy"}!`,
      face: enemyFaces[idx],
      idx,
      x: spawnCols[idx % spawnCols.length],
      y: 5,
      dir: idx % 2 === 0 ? "left" : "right",
      mode: "house",
      houseTimer: 0.25 + idx * 1.25,
    }));
    frightenedTimer = 0;
  }

  function initGame() {
    parseMaze();
    lives = 3;
    elapsed = 0;
    popups = [];
    resetPositions();
    updateHud();
  }

  function updateHud() {
    dotsLeftEl.textContent = String(dotsLeft);
    livesEl.textContent = lives > 0 ? "❤️".repeat(lives) : "💔";
  }

  function isWallTile(col, row, allowGate = false) {
    if (row === 5 && (col < 0 || col >= COLS)) {
      return false; // horizontal side tunnel
    }
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
      return true;
    }
    const ch = grid[row][col];
    if (ch === "#") return true;
    if (ch === "-" && !allowGate) return true;
    return false;
  }

  function wrapCoordX(x) {
    if (x < -0.5) return COLS - 0.5;
    if (x >= COLS - 0.5) return -0.5;
    return x;
  }

  function movePlayer(dt) {
    const step = player.speed * dt;

    if (player.nextDir && player.nextDir === OPPOSITE[player.dir]) {
      player.dir = player.nextDir;
    }

    let remaining = step;
    let safety = 0;
    while (remaining > 0.0001 && safety++ < 4) {
      const cx = Math.round(player.x);
      const cy = Math.round(player.y);

      if (Math.hypot(player.x - cx, player.y - cy) < 0.09 && player.nextDir && player.nextDir !== player.dir) {
        const nd = DIRS[player.nextDir];
        if (!isWallTile(cx + nd.dx, cy + nd.dy, false)) {
          player.x = cx;
          player.y = cy;
          player.dir = player.nextDir;
        }
      }

      const cur = DIRS[player.dir];
      if (cur.dx !== 0) {
        player.y = Math.round(player.y);
        const nextCenter =
          cur.dx > 0 ? Math.floor(player.x + 1e-6) + 1 : Math.ceil(player.x - 1e-6) - 1;
        const dist = Math.abs(nextCenter - player.x);

        if (Math.abs(player.x - Math.round(player.x)) < 1e-5) {
          const curCol = Math.round(player.x);
          if (isWallTile(curCol + cur.dx, player.y, false)) {
            player.x = curCol;
            break;
          }
        }

        if (remaining >= dist) {
          player.x = wrapCoordX(nextCenter);
          remaining -= dist;
          const snappedCol = Math.round(player.x);
          if (player.nextDir && player.nextDir !== player.dir) {
            const nd = DIRS[player.nextDir];
            if (!isWallTile(snappedCol + nd.dx, player.y + nd.dy, false)) {
              player.dir = player.nextDir;
              continue;
            }
          }
          if (isWallTile(snappedCol + cur.dx, player.y, false)) {
            player.x = snappedCol;
            break;
          }
        } else {
          player.x = wrapCoordX(player.x + cur.dx * remaining);
          remaining = 0;
        }
      } else {
        player.x = Math.round(player.x);
        const nextCenter =
          cur.dy > 0 ? Math.floor(player.y + 1e-6) + 1 : Math.ceil(player.y - 1e-6) - 1;
        const dist = Math.abs(nextCenter - player.y);

        if (Math.abs(player.y - Math.round(player.y)) < 1e-5) {
          const curRow = Math.round(player.y);
          if (isWallTile(player.x, curRow + cur.dy, false)) {
            player.y = curRow;
            break;
          }
        }

        if (remaining >= dist) {
          player.y = nextCenter;
          remaining -= dist;
          const snappedRow = Math.round(player.y);
          if (player.nextDir && player.nextDir !== player.dir) {
            const nd = DIRS[player.nextDir];
            if (!isWallTile(player.x + nd.dx, snappedRow + nd.dy, false)) {
              player.dir = player.nextDir;
              continue;
            }
          }
          if (isWallTile(player.x, snappedRow + cur.dy, false)) {
            player.y = snappedRow;
            break;
          }
        } else {
          player.y += cur.dy * remaining;
          remaining = 0;
        }
      }
    }

    const col = Math.round(player.x);
    const row = Math.round(player.y);
    if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
      const cell = grid[row][col];
      if (cell === "." || cell === "o") {
        grid[row][col] = " ";
        dotsLeft--;
        if (cell === ".") {
          playDotSfx();
        } else {
          frightenedTimer = 6.5;
          playPowerSfx();
          showToast("🔥 Barszczyk! Teraz to TY ich gonisz!");
          popups.push({ x: col, y: row, text: "BARSZCZ!", life: 0.95, color: "#ff6b6b" });
          for (const g of ghosts) {
            if (g.mode === "chase") {
              g.mode = "frightened";
              g.dir = OPPOSITE[g.dir];
            }
          }
        }
        updateHud();
        if (dotsLeft <= 0) {
          handleWin();
        }
      }
    }
  }

  function getGhostTarget(ghost) {
    if (ghost.mode === "eaten") return { x: 5, y: 5 };
    if (ghost.mode === "frightened") {
      return {
        x: player.x < 5 ? 9 : 1,
        y: player.y < 5 ? 9 : 1,
      };
    }
    const pd = DIRS[player.dir];
    const role = ghost.idx % 4;
    if (role === 0) return { x: player.x, y: player.y };
    if (role === 1) {
      return {
        x: Math.max(1, Math.min(COLS - 2, player.x + pd.dx * 2)),
        y: Math.max(1, Math.min(ROWS - 2, player.y + pd.dy * 2)),
      };
    }
    if (role === 2 && Math.hypot(ghost.x - player.x, ghost.y - player.y) > 4.0) {
      return { x: player.x, y: player.y };
    }
    return Math.hypot(ghost.x - player.x, ghost.y - player.y) < 5.0
      ? { x: player.x, y: player.y }
      : { x: ghost.idx % 2 === 0 ? 9 : 1, y: 9 };
  }

  function chooseGhostDirection(ghost, col, row) {
    const allowGate =
      ghost.mode === "eaten" ||
      (row === 5 && col === 5) ||
      (row === 4 && col === 5 && ghost.dir === "up");
    const candidates = [];
    for (const key of DIR_KEYS) {
      if (key === OPPOSITE[ghost.dir]) continue;
      const d = DIRS[key];
      const nc = col + d.dx;
      const nr = row + d.dy;
      if (!isWallTile(nc, nr, allowGate)) {
        if (ghost.mode !== "eaten" && row === 3 && nr === 4 && nc === 5) {
          continue;
        }
        candidates.push(key);
      }
    }

    if (candidates.length === 0) return OPPOSITE[ghost.dir];
    if (candidates.length === 1) return candidates[0];

    const target =
      ghost.mode !== "eaten" && row === 5 && col >= 4 && col <= 6
        ? { x: 5, y: 3 }
        : getGhostTarget(ghost);

    if (ghost.mode === "frightened" && Math.random() < 0.35) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    let bestDir = candidates[0];
    let bestDist = Infinity;
    for (const key of candidates) {
      const d = DIRS[key];
      const dist = Math.hypot(col + d.dx - target.x, row + d.dy - target.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestDir = key;
      }
    }
    return bestDir;
  }

  function moveGhosts(dt) {
    for (const ghost of ghosts) {
      if (ghost.mode === "house") {
        ghost.houseTimer -= dt;
        ghost.y = 5 + Math.sin(elapsed * 5 + ghost.idx) * 0.1;
        if (ghost.houseTimer <= 0) {
          ghost.x = 5;
          ghost.y = 5;
          ghost.dir = "up";
          ghost.mode = frightenedTimer > 0 ? "frightened" : "chase";
        }
        continue;
      }

      const speed = ghost.mode === "eaten" ? 7.0 : ghost.mode === "frightened" ? 2.4 : 3.15;
      let remaining = speed * dt;
      let safety = 0;

      while (remaining > 0.0001 && safety++ < 4) {
        const cur = DIRS[ghost.dir];
        if (cur.dx !== 0) {
          ghost.y = Math.round(ghost.y);
          const nextCenter =
            cur.dx > 0 ? Math.floor(ghost.x + 1e-6) + 1 : Math.ceil(ghost.x - 1e-6) - 1;
          const dist = Math.abs(nextCenter - ghost.x);

          if (remaining >= dist) {
            ghost.x = wrapCoordX(nextCenter);
            remaining -= dist;
            ghost.dir = chooseGhostDirection(ghost, Math.round(ghost.x), Math.round(ghost.y));
          } else {
            ghost.x = wrapCoordX(ghost.x + cur.dx * remaining);
            remaining = 0;
          }
        } else {
          ghost.x = Math.round(ghost.x);
          const nextCenter =
            cur.dy > 0 ? Math.floor(ghost.y + 1e-6) + 1 : Math.ceil(ghost.y - 1e-6) - 1;
          const dist = Math.abs(nextCenter - ghost.y);

          if (remaining >= dist) {
            ghost.y = nextCenter;
            remaining -= dist;
            ghost.dir = chooseGhostDirection(ghost, Math.round(ghost.x), Math.round(ghost.y));
          } else {
            ghost.y += cur.dy * remaining;
            remaining = 0;
          }
        }

        if (ghost.mode === "eaten" && Math.hypot(ghost.x - 5, ghost.y - 5) < 0.25) {
          ghost.x = 5;
          ghost.y = 5;
          ghost.mode = "chase";
          ghost.dir = "up";
        }
      }

      if (Math.hypot(ghost.x - player.x, ghost.y - player.y) < 0.6) {
        if (ghost.mode === "frightened") {
          ghost.mode = "eaten";
          playEatGhostSfx();
          showToast(`${ghost.name} wraca na start!`);
          popups.push({ x: ghost.x, y: ghost.y, text: "BUM!", life: 0.85, color: "#f6c453" });
        } else if (ghost.mode === "chase") {
          handlePlayerCaught(ghost);
          return;
        }
      }
    }
  }

  function handlePlayerCaught(ghost) {
    lives--;
    playHitSfx();
    updateHud();
    showToast(ghost.catchLine, 2600);

    if (lives <= 0) {
      state = "gameover";
      overlayTitle.textContent = "Złapali Cię!";
      overlayDesc.textContent = ghost.catchLine;
      startBtn.textContent = "Jeszcze raz 🔄";
      peekCardBtn.classList.remove("hidden");
      overlay.classList.remove("hidden");
    } else {
      state = "hitPause";
      stateTimer = 0.85;
    }
  }

  function handleWin() {
    state = "won";
    playWinJingle();
    spawnConfetti();
    openCardModal();
  }

  function setupCardContent() {
    cardBadge.textContent = cardCfg.badge || "WESOŁYCH ŚWIĄT! 🎄";
    cardTitle.textContent = cardCfg.title || "Udało Ci się uciec!";
    cardMessage.textContent =
      cardCfg.message || "Wszystkiego najlepszego na Święta!";
    cardSignature.textContent = cardCfg.signature || "Wesołych Świąt! 🎅✨";
    cardFooter.textContent = cardCfg.footerNote || "";

    if (cardCfg.imagePath) {
      const revealImage = () => {
        cardImageWrap.classList.remove("hidden");
        if (cardCfg.showTextWithImage === false) {
          cardTextWrap.classList.add("hidden");
        }
      };
      cardImage.onload = revealImage;
      cardImage.onerror = () => {
        cardImageWrap.classList.add("hidden");
        cardTextWrap.classList.remove("hidden");
      };
      cardImage.src = cardCfg.imagePath;
      if (cardImage.complete && cardImage.naturalWidth > 0) {
        revealImage();
      }
    } else {
      cardImageWrap.classList.add("hidden");
      cardTextWrap.classList.remove("hidden");
    }
  }

  function openCardModal() {
    setupCardContent();
    envelopeStage.classList.remove("hidden");
    christmasCard.classList.add("hidden");
    cardModal.classList.remove("hidden");
  }

  openEnvelopeBtn.addEventListener("click", () => {
    ensureAudio();
    playPowerSfx();
    envelopeStage.classList.add("hidden");
    christmasCard.classList.remove("hidden");
    spawnConfetti();
  });

  replayBtn.addEventListener("click", () => {
    cardModal.classList.add("hidden");
    initGame();
    state = "playing";
    overlay.classList.add("hidden");
  });

  peekCardBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    openCardModal();
  });

  startBtn.addEventListener("click", () => {
    ensureAudio();
    if (state === "gameover" || state === "won") {
      initGame();
    }
    overlay.classList.add("hidden");
    peekCardBtn.classList.add("hidden");
    state = "playing";
    showToast("Zbierz pierniczki i uciekaj! 🍪", 2000);
  });

  soundBtn.addEventListener("click", () => {
    muted = !muted;
    soundBtn.textContent = muted ? "🔇" : "🔊";
    if (!muted) ensureAudio();
  });

  // Controls: keyboard, D-pad & swipe anywhere on the stage
  function setDirection(dir) {
    if (!DIRS[dir]) return;
    player.nextDir = dir;
  }

  window.addEventListener("keydown", (e) => {
    const map = {
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
    };
    const dir = map[e.code];
    if (dir) {
      e.preventDefault();
      setDirection(dir);
    }
  });

  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    const handler = (e) => {
      e.preventDefault();
      ensureAudio();
      setDirection(btn.dataset.dir);
    };
    btn.addEventListener("touchstart", handler, { passive: false });
    btn.addEventListener("mousedown", handler);
  });

  let touchStartX = 0;
  let touchStartY = 0;
  canvas.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    },
    { passive: true }
  );
  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (!e.touches.length) return;
      const t = e.touches[0];
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      if (Math.hypot(dx, dy) > 18) {
        if (Math.abs(dx) > Math.abs(dy)) {
          setDirection(dx > 0 ? "right" : "left");
        } else {
          setDirection(dy > 0 ? "down" : "up");
        }
        touchStartX = t.clientX;
        touchStartY = t.clientY;
      }
    },
    { passive: true }
  );

  // Rendering helpers
  function drawCircularAvatar(cx, cy, r, faceEntry, borderColor, label, opts = {}) {
    ctx.save();
    ctx.translate(cx, cy);

    if (opts.faded) {
      ctx.globalAlpha = 0.48;
    }

    // Drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.arc(0, 2, r + 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Circular clipped portrait (cover crop) or clean placeholder
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    if (faceEntry && faceEntry.ready && faceEntry.img) {
      const img = faceEntry.img;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.max((r * 2) / iw, (r * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.fillStyle = opts.fillColor || "#1f4e5f";
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.round(r * 0.78)}px Fredoka, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((label || "?").slice(0, 2).toUpperCase(), 0, 1);
    }

    if (opts.scared) {
      ctx.fillStyle = "rgba(37, 99, 235, 0.45)";
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();

    // Outer ring
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Optional Santa hat on player
    if (opts.santaHat) {
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(-11, -r + 3);
      ctx.lineTo(11, -r + 3);
      ctx.lineTo(-2, -r - 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(-12, -r + 1, 24, 4.8, 2.5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2, -r - 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (opts.scared) {
      ctx.font = "15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("😱", 0, -r - 3);
    }

    // Name label pill below avatar (clamped so long names never clip off canvas)
    if (label && !opts.faded) {
      const upper = String(label).toUpperCase();
      ctx.font = "800 10px Nunito, system-ui, sans-serif";
      const tw = ctx.measureText(upper).width;
      const pw = tw + 10;
      const ph = 15;
      const py = r + 7;
      const minX = -cx + pw / 2 + 2;
      const maxX = canvas.width - cx - pw / 2 - 2;
      const px = Math.max(minX, Math.min(maxX, 0));

      ctx.fillStyle = "rgba(7, 19, 26, 0.92)";
      ctx.beginPath();
      ctx.roundRect(px - pw / 2, py - ph / 2, pw, ph, 7.5);
      ctx.fill();

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = "#fff8eb";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(upper, px, py + 0.5);
    }

    ctx.restore();
  }

  function drawMaze() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        const px = c * TILE;
        const py = r * TILE;

        if (ch === "#") {
          ctx.fillStyle = "#144938";
          ctx.beginPath();
          ctx.roundRect(px + 2, py + 2, TILE - 4, TILE - 4, 9);
          ctx.fill();

          ctx.strokeStyle = "#2b8a6b";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (r === 0 || grid[r - 1][c] !== "#") {
            ctx.fillStyle = "rgba(240, 249, 255, 0.85)";
            ctx.beginPath();
            ctx.roundRect(px + 4, py + 2, TILE - 8, 5, 3);
            ctx.fill();
          }

          if ((r + c) % 4 === 0) {
            const colors = ["#ff4d4d", "#fbbf24", "#38bdf8", "#4ade80"];
            const color = colors[(r * 3 + c) % colors.length];
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.55 + 0.45 * Math.sin(elapsed * 4 + r + c);
            ctx.beginPath();
            ctx.arc(px + TILE / 2, py + TILE / 2 + 2, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        } else if (ch === "-") {
          ctx.strokeStyle = "#f6c453";
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(px + 3, py + TILE / 2);
          ctx.lineTo(px + TILE - 3, py + TILE / 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (ch === ".") {
          const cx = px + TILE / 2;
          const cy = py + TILE / 2;
          ctx.fillStyle = "#d98a4e";
          ctx.beginPath();
          ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff4df";
          ctx.beginPath();
          ctx.arc(cx - 1.3, cy - 1.3, 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch === "o") {
          const cx = px + TILE / 2;
          const cy = py + TILE / 2;
          const pulse = 1 + 0.14 * Math.sin(elapsed * 6);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(pulse, pulse);

          ctx.fillStyle = "rgba(239, 68, 68, 0.28)";
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(0, 2, 9, 0, Math.PI, false);
          ctx.fill();

          ctx.fillStyle = "#dc2626";
          ctx.beginPath();
          ctx.ellipse(0, 1.5, 9, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(-2, 1.5, 2.1, 0, Math.PI * 2);
          ctx.arc(2.5, 1.5, 1.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  function drawPlayer() {
    const cx = (player.x + 0.5) * TILE;
    const cy = (player.y + 0.5) * TILE;
    drawCircularAvatar(cx, cy, TILE * 0.58, playerFace, "#facc15", playerCfg.name || "MIKO", {
      fillColor: "#b45309",
      santaHat: playerCfg.santaHat !== false,
    });
  }

  function drawGhosts() {
    for (const ghost of ghosts) {
      const cx = (ghost.x + 0.5) * TILE;
      const cy = (ghost.y + 0.5) * TILE;
      const isFrightened = ghost.mode === "frightened";
      const isFlash = isFrightened && frightenedTimer < 2.0 && Math.floor(elapsed * 8) % 2 === 0;
      const ring = isFrightened ? (isFlash ? "#f8fafc" : "#3b82f6") : ghost.color;

      drawCircularAvatar(cx, cy, TILE * 0.56, ghost.face, ring, ghost.name, {
        fillColor: ghost.color,
        scared: isFrightened,
        faded: ghost.mode === "eaten",
      });
    }
  }

  function drawPopups(dt) {
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.life -= dt;
      p.y -= dt * 0.9;
      if (p.life <= 0) {
        popups.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = "bold 14px Fredoka, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, (p.x + 0.5) * TILE, (p.y + 0.3) * TILE);
      ctx.restore();
    }
  }

  // Snow & Confetti
  const snowflakes = Array.from({ length: 45 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.4,
    speed: 0.03 + Math.random() * 0.06,
    drift: (Math.random() - 0.5) * 0.03,
  }));

  function spawnConfetti() {
    const colors = ["#d9383a", "#f6c453", "#22c55e", "#38bdf8", "#ffffff"];
    for (let i = 0; i < 75; i++) {
      confetti.push({
        x: Math.random() * snowCanvas.width,
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 180,
        vy: 110 + Math.random() * 200,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        life: 3.8 + Math.random() * 1.5,
      });
    }
  }

  function resizeSnow() {
    snowCanvas.width = window.innerWidth;
    snowCanvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeSnow);
  resizeSnow();

  function drawSnowAndConfetti(dt) {
    snowCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);

    snowCtx.fillStyle = "rgba(255, 255, 255, 0.65)";
    for (const f of snowflakes) {
      f.y += f.speed * dt;
      f.x += f.drift * dt;
      if (f.y > 1) {
        f.y = -0.02;
        f.x = Math.random();
      }
      if (f.x < 0) f.x = 1;
      if (f.x > 1) f.x = 0;
      snowCtx.beginPath();
      snowCtx.arc(f.x * snowCanvas.width, f.y * snowCanvas.height, f.r, 0, Math.PI * 2);
      snowCtx.fill();
    }

    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += dt * 5;
      if (c.life <= 0) {
        confetti.splice(i, 1);
        continue;
      }
      snowCtx.save();
      snowCtx.translate(c.x, c.y);
      snowCtx.rotate(c.rot);
      snowCtx.fillStyle = c.color;
      snowCtx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      snowCtx.restore();
    }
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    if (state === "playing") {
      if (frightenedTimer > 0) {
        frightenedTimer -= dt;
        if (frightenedTimer <= 0) {
          frightenedTimer = 0;
          for (const g of ghosts) {
            if (g.mode === "frightened") g.mode = "chase";
          }
        }
      }
      movePlayer(dt);
      if (state === "playing") {
        moveGhosts(dt);
      }
    } else if (state === "hitPause") {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        resetPositions();
        state = "playing";
      }
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMaze();
    drawPlayer();
    drawGhosts();
    drawPopups(dt);

    drawSnowAndConfetti(dt);
    requestAnimationFrame(loop);
  }

  renderOverlayFaces();
  initGame();
  requestAnimationFrame(loop);
})();
