// Emberwick — The Sunken Garden Maze.
//
// You are the lantern keeper of a garden that sinks a little deeper every
// dusk. Each of the five gardens is a fresh hedge maze: gather every sun
// key, keep clear of the thorn sprites, and slip through the moon gate
// before your lantern burns down. The map in the side panel fills in as
// you explore, and every run is timed, stepped and scored.

import { generateMaze, placeLandmarks, makeRng } from "./maze.js";
import { GardenAudio } from "./audio.js";
import { drawGame, VIEW, PANEL_X, minimapRect } from "./render.js";

export const LEVELS = [
  { name: "Bramble Steps", cols: 15, rows: 11, keys: 1, gems: 10, hearts: 1, sprites: 1, seconds: 150, spriteSpeed: 1.55 },
  { name: "Crystal Hollow", cols: 19, rows: 13, keys: 2, gems: 14, hearts: 1, sprites: 2, seconds: 215, spriteSpeed: 1.75 },
  { name: "Mothlight Terraces", cols: 21, rows: 15, keys: 2, gems: 18, hearts: 2, sprites: 3, seconds: 265, spriteSpeed: 1.95 },
  { name: "Thornspire Court", cols: 25, rows: 17, keys: 3, gems: 22, hearts: 2, sprites: 4, seconds: 335, spriteSpeed: 2.12 },
  { name: "The Moon Gate", cols: 29, rows: 19, keys: 3, gems: 26, hearts: 2, sprites: 5, seconds: 425, spriteSpeed: 2.3 },
];

const PLAYER_SPEED = 4.35; // cells per second
const PLAYER_RADIUS = 0.3;
const REVEAL_RADIUS = 3.6;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const distance = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export class EmberwickGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.audio = new GardenAudio();
    this.screen = "title"; // title | playing | paused | levelComplete | gameOver | victory
    this.runSeed = 20261212;
    this.levelIndex = 0;
    this.score = 0;
    this.totalSteps = 0;
    this.totalSeconds = 0;
    this.gemsCollected = 0;
    this.keysHeld = 0;
    this.hearts = 3;
    this.maxHearts = 5;
    this.keysDown = new Set();
    this.buttons = [];
    this.message = "";
    this.messageUntil = 0;
    this.hintPath = null;
    this.hintUntil = 0;
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.now = 0;
    this.lastFrame = performance.now();
    this.loadLevel(0, { keepScore: false });
    this.bindInput();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ------------------------------------------------------------- level setup

  loadLevel(index, { keepScore = true } = {}) {
    const config = LEVELS[index];
    this.levelIndex = index;
    this.config = config;
    if (!keepScore) {
      this.score = 0;
      this.totalSteps = 0;
      this.totalSeconds = 0;
      this.gemsCollected = 0;
      this.hearts = 3;
    }
    const rng = makeRng(this.runSeed + index * 7919);
    this.maze = generateMaze(config.cols, config.rows, rng);
    // Small gardens fit the whole maze on screen; larger ones scroll.
    VIEW.tile = Math.max(46, Math.min(PANEL_X / config.cols, VIEW.height / config.rows));
    const placed = placeLandmarks(this.maze, rng, config);
    this.entrance = placed.entrance;
    this.exit = placed.exit;
    this.keys = placed.keys.map((cell) => ({ cell, taken: false, bob: rng() * 6.28 }));
    this.gems = placed.gems.map((cell) => ({ cell, taken: false, hue: rng() }));
    this.heartPickups = placed.hearts.map((cell) => ({ cell, taken: false }));
    this.sprites = placed.spriteSpawns.map((cell, i) => ({
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      home: cell,
      path: [],
      repathAt: i * 0.35,
      phase: rng() * 6.28,
      speed: config.spriteSpeed * (1.15 + rng() * 0.3),
      chasing: false,
    }));
    this.player = {
      x: this.entrance.x + 0.5,
      y: this.entrance.y + 0.5,
      facing: 1,
      moving: false,
      walkPhase: 0,
      invulnerableUntil: 0,
      stepDistance: 0,
    };
    this.keysHeld = 0;
    this.levelSteps = 0;
    this.levelSeconds = 0;
    this.timeLeft = config.seconds;
    this.explored = new Set();
    this.autoPath = [];
    this.hintPath = null;
    this.particles = [];
    this.floaters = [];
    this.gateWarnedAt = -10;
    this.revealAroundPlayer();
    this.updateButtons();
  }

  startRun() {
    this.audio.unlock();
    this.loadLevel(0, { keepScore: false });
    this.screen = "playing";
    this.say("Find the sun key, then reach the moon gate.");
    this.updateButtons();
  }

  restartLevel() {
    this.audio.unlock();
    const score = this.score;
    const hearts = Math.max(3, this.hearts);
    this.loadLevel(this.levelIndex, { keepScore: true });
    this.score = score;
    this.hearts = hearts;
    this.screen = "playing";
    this.say(`${this.config.name} — try again, keeper.`);
    this.updateButtons();
  }

  nextLevel() {
    this.audio.unlock();
    if (this.levelIndex >= LEVELS.length - 1) {
      this.screen = "victory";
    } else {
      this.hearts = clamp(this.hearts + 1, 1, this.maxHearts);
      this.loadLevel(this.levelIndex + 1, { keepScore: true });
      this.screen = "playing";
      this.say(`Garden ${this.levelIndex + 1}: ${this.config.name}`);
    }
    this.updateButtons();
  }

  newGardenSeed() {
    this.runSeed = (Math.random() * 0xffffffff) >>> 0;
    this.startRun();
  }

  // ------------------------------------------------------------------- input

  bindInput() {
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
        event.preventDefault();
      }
      this.audio.unlock();
      this.keysDown.add(key);
      if (event.repeat) return;
      if (key === "m") this.audio.toggleMute();
      if (key === "h" && this.screen === "playing") this.showHint();
      if ((key === "p" || key === "escape") && this.screen === "playing") this.pause();
      else if ((key === "p" || key === "escape") && this.screen === "paused") this.resume();
      if (key === "r" && ["playing", "paused", "gameOver"].includes(this.screen)) this.restartLevel();
      if (key === "enter" || key === " ") this.confirmScreen();
    });
    window.addEventListener("keyup", (event) => this.keysDown.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => this.keysDown.clear());

    this.canvas.addEventListener("pointerdown", (event) => {
      this.audio.unlock();
      const point = this.canvasPoint(event);
      const button = this.buttons.find(
        (b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h,
      );
      if (button) {
        this.audio.uiClick();
        this.pressButton(button.id);
        return;
      }
      if (this.screen !== "playing") return;
      // Click the maze (or the explored map) and the keeper walks there.
      const cell = this.cellFromScreenPoint(point);
      if (cell) this.walkTo(cell);
    });

    // Touch swipe steers the keeper in the swipe direction.
    let touchStart = null;
    this.canvas.addEventListener("touchstart", (event) => {
      const touch = event.changedTouches[0];
      touchStart = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    this.canvas.addEventListener("touchmove", (event) => {
      if (!touchStart || this.screen !== "playing") return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - touchStart.x;
      const dy = touch.clientY - touchStart.y;
      if (Math.hypot(dx, dy) < 24) return;
      this.autoPath = [];
      this.swipeDirection = Math.abs(dx) > Math.abs(dy)
        ? { x: Math.sign(dx), y: 0 }
        : { x: 0, y: Math.sign(dy) };
      touchStart = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    this.canvas.addEventListener("touchend", () => {
      touchStart = null;
      this.swipeDirection = null;
    });
  }

  canvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  cellFromScreenPoint(point) {
    if (point.x < PANEL_X) {
      const cam = this.camera();
      const cellX = Math.floor(cam.x + point.x / VIEW.tile);
      const cellY = Math.floor(cam.y + point.y / VIEW.tile);
      return this.maze.cellAt(cellX, cellY);
    }
    const rect = minimapRect(this.maze);
    if (point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h) {
      const cellX = Math.floor(((point.x - rect.x) / rect.w) * this.maze.cols);
      const cellY = Math.floor(((point.y - rect.y) / rect.h) * this.maze.rows);
      const cell = this.maze.cellAt(cellX, cellY);
      if (cell && this.explored.has(cell.y * this.maze.cols + cell.x)) return cell;
    }
    return null;
  }

  walkTo(cell) {
    const from = this.maze.cellAt(Math.floor(this.player.x), Math.floor(this.player.y));
    const path = this.maze.findPath(from, cell);
    if (path && path.length > 1) {
      this.autoPath = path.slice(1);
      this.say("");
    }
  }

  confirmScreen() {
    if (this.screen === "title") this.startRun();
    else if (this.screen === "levelComplete") this.nextLevel();
    else if (this.screen === "gameOver") this.restartLevel();
    else if (this.screen === "victory") this.startRun();
    else if (this.screen === "paused") this.resume();
  }

  pause() {
    this.screen = "paused";
    this.updateButtons();
  }

  resume() {
    this.screen = "playing";
    this.updateButtons();
  }

  pressButton(id) {
    if (id === "start") this.startRun();
    else if (id === "new-seed") this.newGardenSeed();
    else if (id === "hint") this.showHint();
    else if (id === "pause") this.pause();
    else if (id === "resume") this.resume();
    else if (id === "restart") this.restartLevel();
    else if (id === "next") this.nextLevel();
    else if (id === "sound") this.audio.toggleMute();
    else if (id === "title") {
      this.screen = "title";
      this.loadLevel(0, { keepScore: false });
      this.updateButtons();
    }
  }

  updateButtons() {
    const panelButton = (id, label, x, y, w = 168) => ({ id, label, x, y, w, h: 40 });
    if (this.screen === "title") {
      this.buttons = [
        { id: "start", label: "▶  Light the lantern", x: 150, y: 520, w: 300, h: 56, big: true },
        { id: "new-seed", label: "↻  New garden seed", x: 470, y: 520, w: 250, h: 56 },
      ];
    } else if (this.screen === "playing") {
      this.buttons = [
        panelButton("hint", "✦ Hint  (H)", PANEL_X + 24, 632),
        panelButton("pause", "❚❚ Pause  (P)", PANEL_X + 208, 632),
      ];
    } else if (this.screen === "paused") {
      this.buttons = [
        { id: "resume", label: "▶  Keep walking", x: 330, y: 420, w: 260, h: 54, big: true },
        { id: "restart", label: "↻  Restart garden", x: 330, y: 490, w: 260, h: 54 },
      ];
    } else if (this.screen === "levelComplete") {
      this.buttons = [
        {
          id: "next",
          label: this.levelIndex >= LEVELS.length - 1 ? "☾  Face the dawn" : "▶  Next garden",
          x: 330, y: 500, w: 260, h: 56, big: true,
        },
      ];
    } else if (this.screen === "gameOver") {
      this.buttons = [
        { id: "restart", label: "↻  Relight & retry", x: 330, y: 470, w: 260, h: 56, big: true },
        { id: "title", label: "⌂  Title", x: 330, y: 540, w: 260, h: 50 },
      ];
    } else if (this.screen === "victory") {
      this.buttons = [
        { id: "start", label: "▶  Walk it again", x: 330, y: 520, w: 260, h: 56, big: true },
        { id: "new-seed", label: "↻  New garden seed", x: 330, y: 590, w: 260, h: 50 },
      ];
    }
  }

  // ---------------------------------------------------------------- gameplay

  say(text, seconds = 4.5) {
    this.message = text;
    this.messageUntil = this.now + seconds;
  }

  showHint() {
    if (this.screen !== "playing") return;
    const from = this.maze.cellAt(Math.floor(this.player.x), Math.floor(this.player.y));
    const targets = this.keys.filter((k) => !k.taken).map((k) => k.cell);
    const goal = targets.length > 0
      ? targets.sort((a, b) =>
          (this.maze.findPath(from, a)?.length ?? 1e9) - (this.maze.findPath(from, b)?.length ?? 1e9))[0]
      : this.exit;
    this.hintPath = this.maze.findPath(from, goal);
    this.hintUntil = this.now + 4;
    this.score = Math.max(0, this.score - 25);
    this.say(targets.length > 0 ? "The lantern leans toward a sun key… (−25)" : "The lantern leans toward the moon gate… (−25)");
    this.audio.pluck(1174.66, { length: 0.4, volume: 0.12, type: "sine" });
  }

  camera() {
    const viewCols = PANEL_X / VIEW.tile;
    const viewRows = VIEW.height / VIEW.tile;
    // Gardens smaller than the view sit centred in the dusk; larger
    // gardens scroll, clamped so the hedge edge never leaves the frame.
    const axis = (playerAt, cells, view) =>
      cells <= view ? (cells - view) / 2 : clamp(playerAt - view / 2, 0, cells - view);
    return {
      x: axis(this.player.x, this.maze.cols, viewCols),
      y: axis(this.player.y, this.maze.rows, viewRows),
    };
  }

  revealAroundPlayer() {
    const cx = Math.floor(this.player.x);
    const cy = Math.floor(this.player.y);
    const reach = Math.ceil(REVEAL_RADIUS);
    for (let y = cy - reach; y <= cy + reach; y += 1) {
      for (let x = cx - reach; x <= cx + reach; x += 1) {
        const cell = this.maze.cellAt(x, y);
        if (cell && distance(this.player.x, this.player.y, x + 0.5, y + 0.5) <= REVEAL_RADIUS) {
          this.explored.add(y * this.maze.cols + x);
        }
      }
    }
  }

  /** Wall segments near a point, as [x1, y1, x2, y2] in cell coordinates. */
  nearbyWalls(x, y) {
    const segments = [];
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let j = cy - 1; j <= cy + 1; j += 1) {
      for (let i = cx - 1; i <= cx + 1; i += 1) {
        const cell = this.maze.cellAt(i, j);
        if (!cell) continue;
        if (cell.walls.n) segments.push([i, j, i + 1, j]);
        if (cell.walls.w) segments.push([i, j, i, j + 1]);
        if (i === this.maze.cols - 1 && cell.walls.e) segments.push([i + 1, j, i + 1, j + 1]);
        if (j === this.maze.rows - 1 && cell.walls.s) segments.push([i, j + 1, i + 1, j + 1]);
      }
    }
    return segments;
  }

  collidesAt(x, y) {
    for (const [x1, y1, x2, y2] of this.nearbyWalls(x, y)) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy), 0, 1);
      if (distance(x, y, x1 + t * dx, y1 + t * dy) < PLAYER_RADIUS) return true;
    }
    return false;
  }

  movePlayer(dt) {
    let vx = 0;
    let vy = 0;
    const keys = this.keysDown;
    if (keys.has("arrowleft") || keys.has("a")) vx -= 1;
    if (keys.has("arrowright") || keys.has("d")) vx += 1;
    if (keys.has("arrowup") || keys.has("w")) vy -= 1;
    if (keys.has("arrowdown") || keys.has("s")) vy += 1;
    if (vx !== 0 || vy !== 0) this.autoPath = [];
    else if (this.swipeDirection) {
      vx = this.swipeDirection.x;
      vy = this.swipeDirection.y;
    } else if (this.autoPath.length > 0) {
      const target = this.autoPath[0];
      const dx = target.x + 0.5 - this.player.x;
      const dy = target.y + 0.5 - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) this.autoPath.shift();
      else {
        vx = dx;
        vy = dy;
      }
    }

    const length = Math.hypot(vx, vy);
    this.player.moving = length > 0;
    if (length === 0) return;
    vx = (vx / length) * PLAYER_SPEED * dt;
    vy = (vy / length) * PLAYER_SPEED * dt;
    if (vx !== 0) this.player.facing = Math.sign(vx);

    const startX = this.player.x;
    const startY = this.player.y;
    // Corner assist: while walking one axis, drift toward the corridor
    // centre so turns never snag on a hedge end.
    if (Math.abs(vx) > Math.abs(vy)) {
      const centreY = Math.floor(this.player.y) + 0.5;
      const drift = clamp(centreY - this.player.y, -2.6 * dt, 2.6 * dt);
      if (!this.collidesAt(this.player.x, this.player.y + drift)) this.player.y += drift;
    } else if (Math.abs(vy) > Math.abs(vx)) {
      const centreX = Math.floor(this.player.x) + 0.5;
      const drift = clamp(centreX - this.player.x, -2.6 * dt, 2.6 * dt);
      if (!this.collidesAt(this.player.x + drift, this.player.y)) this.player.x += drift;
    }
    if (!this.collidesAt(this.player.x + vx, this.player.y)) this.player.x += vx;
    if (!this.collidesAt(this.player.x, this.player.y + vy)) this.player.y += vy;
    const travelled = distance(startX, startY, this.player.x, this.player.y);
    this.levelSteps += travelled;
    this.totalSteps += travelled;
    this.player.walkPhase += travelled * 6;
    this.player.stepDistance += travelled;
    if (this.player.stepDistance > 0.55) {
      this.player.stepDistance = 0;
      this.audio.footstep();
      this.spawnParticles(this.player.x, this.player.y + 0.25, 2, "#9fd8b4", 0.35);
    }
    this.revealAroundPlayer();
  }

  moveSprites(dt) {
    const playerCell = this.maze.cellAt(Math.floor(this.player.x), Math.floor(this.player.y));
    for (const sprite of this.sprites) {
      sprite.phase += dt * 5;
      if (this.now >= sprite.repathAt) {
        sprite.repathAt = this.now + 0.55;
        const spriteCell = this.maze.cellAt(Math.floor(sprite.x), Math.floor(sprite.y));
        const huntPath = this.maze.findPath(spriteCell, playerCell);
        sprite.chasing = Boolean(huntPath && huntPath.length <= 8);
        if (sprite.chasing) {
          sprite.path = huntPath.slice(1);
        } else if (sprite.path.length === 0) {
          // Wander toward a random nearby cell so patrols feel alive.
          const wander = this.maze.cellAt(
            clamp(spriteCell.x + Math.floor(Math.random() * 9) - 4, 0, this.maze.cols - 1),
            clamp(spriteCell.y + Math.floor(Math.random() * 9) - 4, 0, this.maze.rows - 1),
          );
          sprite.path = (this.maze.findPath(spriteCell, wander) ?? []).slice(1);
        }
      }
      if (sprite.path.length > 0) {
        const target = sprite.path[0];
        const dx = target.x + 0.5 - sprite.x;
        const dy = target.y + 0.5 - sprite.y;
        const dist = Math.hypot(dx, dy);
        const speed = sprite.speed * (sprite.chasing ? 1.18 : 0.72);
        if (dist < 0.08) sprite.path.shift();
        else {
          sprite.x += (dx / dist) * speed * dt;
          sprite.y += (dy / dist) * speed * dt;
        }
      }
      if (
        distance(sprite.x, sprite.y, this.player.x, this.player.y) < 0.52 &&
        this.now >= this.player.invulnerableUntil
      ) {
        this.stingPlayer(sprite);
      }
    }
  }

  stingPlayer(sprite) {
    this.hearts -= 1;
    this.player.invulnerableUntil = this.now + 1.6;
    this.shake = 0.45;
    this.flash = 0.5;
    this.audio.sting();
    this.spawnParticles(this.player.x, this.player.y, 18, "#ff7a90", 1.6);
    this.addFloater(this.player.x, this.player.y - 0.6, "Ouch! −1 ♥", "#ff9db0");
    // Knock the keeper away from the thorns.
    const dx = this.player.x - sprite.x;
    const dy = this.player.y - sprite.y;
    const length = Math.max(0.2, Math.hypot(dx, dy));
    const nx = this.player.x + (dx / length) * 0.7;
    const ny = this.player.y + (dy / length) * 0.7;
    if (!this.collidesAt(nx, ny)) {
      this.player.x = nx;
      this.player.y = ny;
    }
    this.autoPath = [];
    if (this.hearts <= 0) this.endRun("The thorn sprites snuffed your lantern.");
    else this.say("A thorn sprite stung you! Keep your distance.");
  }

  collectPickups() {
    for (const gem of this.gems) {
      if (!gem.taken && distance(this.player.x, this.player.y, gem.cell.x + 0.5, gem.cell.y + 0.5) < 0.48) {
        gem.taken = true;
        this.gemsCollected += 1;
        this.score += 50;
        this.audio.gem(this.gemsCollected % 6);
        this.spawnParticles(gem.cell.x + 0.5, gem.cell.y + 0.5, 10, "#7ef0d4", 1.1);
        this.addFloater(gem.cell.x + 0.5, gem.cell.y + 0.1, "+50", "#a7f3e3");
      }
    }
    for (const key of this.keys) {
      if (!key.taken && distance(this.player.x, this.player.y, key.cell.x + 0.5, key.cell.y + 0.5) < 0.55) {
        key.taken = true;
        this.keysHeld += 1;
        this.score += 300;
        this.audio.keyFound();
        this.spawnParticles(key.cell.x + 0.5, key.cell.y + 0.5, 26, "#ffd166", 1.8);
        const left = this.config.keys - this.keysHeld;
        this.say(left > 0 ? `Sun key found! ${left} more to go.` : "Every sun key found — the moon gate is open!");
        this.addFloater(key.cell.x + 0.5, key.cell.y, "SUN KEY +300", "#ffd166");
      }
    }
    for (const heart of this.heartPickups) {
      if (!heart.taken && distance(this.player.x, this.player.y, heart.cell.x + 0.5, heart.cell.y + 0.5) < 0.5) {
        heart.taken = true;
        this.hearts = clamp(this.hearts + 1, 0, this.maxHearts);
        this.score += 100;
        this.audio.heartFound();
        this.spawnParticles(heart.cell.x + 0.5, heart.cell.y + 0.5, 14, "#ff9db0", 1.2);
        this.addFloater(heart.cell.x + 0.5, heart.cell.y, "+1 ♥", "#ffb3c2");
      }
    }
  }

  checkGate() {
    const atGate = distance(this.player.x, this.player.y, this.exit.x + 0.5, this.exit.y + 0.5) < 0.55;
    if (!atGate) return;
    if (this.keysHeld < this.config.keys) {
      if (this.now - this.gateWarnedAt > 2.5) {
        this.gateWarnedAt = this.now;
        this.audio.gateLocked();
        const left = this.config.keys - this.keysHeld;
        this.say(`The moon gate is chained — ${left} sun key${left > 1 ? "s" : ""} still missing.`);
      }
      return;
    }
    const timeBonus = Math.round(this.timeLeft) * 5;
    const heartBonus = this.hearts * 100;
    this.score += 500 + timeBonus + heartBonus;
    this.lastClear = {
      timeBonus,
      heartBonus,
      seconds: this.levelSeconds,
      steps: Math.floor(this.levelSteps),
    };
    this.audio.gateOpen();
    this.audio.levelComplete();
    this.spawnParticles(this.exit.x + 0.5, this.exit.y + 0.5, 60, "#ffe9a8", 2.6);
    this.screen = "levelComplete";
    this.updateButtons();
  }

  endRun(reason) {
    this.gameOverReason = reason;
    this.audio.gameOver();
    this.screen = "gameOver";
    this.updateButtons();
  }

  spawnParticles(x, y, count, color, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.5,
        life: 0.55 + Math.random() * 0.6,
        age: 0,
        color,
        size: 2 + Math.random() * 3.5,
      });
    }
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, age: 0 });
  }

  // -------------------------------------------------------------------- loop

  frame(timestamp) {
    const dt = clamp((timestamp - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = timestamp;
    this.now += dt;
    if (this.screen === "playing") this.update(dt);
    this.updateEffects(dt);
    drawGame(this.ctx, this);
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    this.levelSeconds += dt;
    this.totalSeconds += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endRun("Your lantern burned down in the dark.");
      return;
    }
    this.movePlayer(dt);
    this.moveSprites(dt);
    this.collectPickups();
    this.checkGate();
    if (this.hintPath && this.now > this.hintUntil) this.hintPath = null;
  }

  updateEffects(dt) {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.flash = Math.max(0, this.flash - dt * 1.8);
    for (const particle of this.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 1.4 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const floater of this.floaters) floater.age += dt;
    this.floaters = this.floaters.filter((f) => f.age < 1.4);
  }

  /** Explored fraction of the current garden, 0..1, for the HUD. */
  exploredFraction() {
    return this.explored.size / (this.maze.cols * this.maze.rows);
  }
}

const canvas = document.getElementById("game-canvas");
if (canvas && canvas.getContext) {
  const game = new EmberwickGame(canvas);
  // Exposed for curious keepers (and automated play-tests) in the console.
  window.emberwick = game;
} else {
  document.body.classList.add("no-canvas");
}
