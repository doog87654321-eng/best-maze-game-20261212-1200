// Rendering for Emberwick: a dusk garden drawn entirely with canvas paths.
// The play field is the left 880px; the right 400px panel carries the HUD
// and the explored map that fills in as the keeper walks.

import { cellHash } from "./maze.js";

export const VIEW = { width: 1280, height: 720, tile: 54 };
export const PANEL_X = 880;

const PALETTE = {
  ink: "#f6ecd7",
  dimInk: "#cbbfa5",
  gold: "#ffd166",
  amber: "#ffb054",
  panel: "#241737",
  panelEdge: "#4a356e",
  floorA: "#2c4a3c",
  floorB: "#264134",
  hedgeDark: "#142e24",
  hedge: "#1e4a36",
  hedgeLight: "#2f7350",
  crystal: "#8be9e2",
  gem: "#5eead4",
  thorn: "#3b2358",
  thornEdge: "#6d4aa0",
  heart: "#ff8fab",
  cloak: "#177e7a",
  cloakDark: "#0f5a58",
};

const FONT = {
  display: (size) => `700 ${size}px Georgia, "Times New Roman", serif`,
  body: (size) => `${size}px "Segoe UI", system-ui, sans-serif`,
  bodyBold: (size) => `700 ${size}px "Segoe UI", system-ui, sans-serif`,
};

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function minimapRect(maze) {
  const w = 352;
  const h = Math.min(202, (w * maze.rows) / maze.cols);
  return { x: PANEL_X + 24, y: 248, w, h };
}

// ------------------------------------------------------------------ the world

function drawFloor(ctx, game, cam) {
  const tile = VIEW.tile;
  const x0 = Math.max(0, Math.floor(cam.x));
  const y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(game.maze.cols - 1, Math.ceil(cam.x + PANEL_X / tile));
  const y1 = Math.min(game.maze.rows - 1, Math.ceil(cam.y + VIEW.height / tile));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = (x - cam.x) * tile;
      const py = (y - cam.y) * tile;
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
      ctx.fillRect(px, py, tile + 1, tile + 1);
      // Moss speckles and the odd dusk flower, fixed per cell.
      for (let i = 0; i < 3; i += 1) {
        const hx = cellHash(x, y, i * 3 + 1);
        const hy = cellHash(x, y, i * 3 + 2);
        ctx.fillStyle = i === 0 ? "rgba(140, 220, 170, 0.20)" : "rgba(10, 26, 18, 0.25)";
        ctx.beginPath();
        ctx.ellipse(px + 8 + hx * (tile - 16), py + 8 + hy * (tile - 16), 4.5, 2.6, hx * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (cellHash(x, y, 77) > 0.82) {
        const fx = px + 12 + cellHash(x, y, 78) * (tile - 24);
        const fy = py + 12 + cellHash(x, y, 79) * (tile - 24);
        ctx.fillStyle = cellHash(x, y, 80) > 0.5 ? "#f2a7c3" : "#ffd9a0";
        for (let petal = 0; petal < 5; petal += 1) {
          const angle = (petal / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(angle) * 3.4, fy + Math.sin(angle) * 3.4, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#fff3c4";
        ctx.beginPath();
        ctx.arc(fx, fy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawHedges(ctx, game, cam) {
  const tile = VIEW.tile;
  const segments = [];
  for (const cell of game.maze.cells) {
    if (cell.walls.n) segments.push([cell.x, cell.y, cell.x + 1, cell.y]);
    if (cell.walls.w) segments.push([cell.x, cell.y, cell.x, cell.y + 1]);
    if (cell.x === game.maze.cols - 1 && cell.walls.e) segments.push([cell.x + 1, cell.y, cell.x + 1, cell.y + 1]);
    if (cell.y === game.maze.rows - 1 && cell.walls.s) segments.push([cell.x, cell.y + 1, cell.x + 1, cell.y + 1]);
  }
  const passes = [
    { width: 17, color: "rgba(6, 18, 12, 0.55)", dy: 5 },
    { width: 15, color: PALETTE.hedgeDark, dy: 0 },
    { width: 11, color: PALETTE.hedge, dy: -1.5 },
    { width: 5, color: PALETTE.hedgeLight, dy: -3.5 },
  ];
  ctx.lineCap = "round";
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo((x1 - cam.x) * tile, (y1 - cam.y) * tile + pass.dy);
      ctx.lineTo((x2 - cam.x) * tile, (y2 - cam.y) * tile + pass.dy);
    }
    ctx.stroke();
  }
  // Crystal buds glinting on hedge corners.
  for (const cell of game.maze.cells) {
    if (cellHash(cell.x, cell.y, 41) > 0.86) {
      const px = (cell.x - cam.x) * tile;
      const py = (cell.y - cam.y) * tile;
      if (px < -20 || py < -20 || px > PANEL_X + 20 || py > VIEW.height + 20) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(game.now * 2.4 + cell.x * 1.7 + cell.y);
      ctx.save();
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = PALETTE.crystal;
      ctx.beginPath();
      ctx.moveTo(px, py - 7);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px, py + 7);
      ctx.lineTo(px - 4, py);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawSunKey(ctx, x, y, scale, now, bob) {
  const lift = Math.sin(now * 2.6 + bob) * 3;
  ctx.save();
  ctx.translate(x, y + lift);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  glow.addColorStop(0, "rgba(255, 209, 102, 0.55)");
  glow.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  // Sun disc with rays.
  for (let ray = 0; ray < 8; ray += 1) {
    const angle = (ray / 8) * Math.PI * 2 + now * 0.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 10, Math.sin(angle) * 10);
    ctx.lineTo(Math.cos(angle) * 15, Math.sin(angle) * 15);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a5a12";
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Key shaft and teeth.
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(17, 17);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(13, 13);
  ctx.lineTo(18, 10);
  ctx.moveTo(17, 17);
  ctx.lineTo(21, 13);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, x, y, now, hue) {
  const lift = Math.sin(now * 3 + hue * 9) * 2.5;
  ctx.save();
  ctx.translate(x, y + lift);
  ctx.fillStyle = hue > 0.5 ? PALETTE.gem : "#a5b4fc";
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, -2);
  ctx.lineTo(0, 12);
  ctx.lineTo(-8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(8, -2);
  ctx.moveTo(0, -11);
  ctx.lineTo(0, 12);
  ctx.strokeStyle = "rgba(10, 60, 55, 0.35)";
  ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, x, y, scale = 1, color = PALETTE.heart) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -2, -8, -11, -3.5, -11);
  ctx.bezierCurveTo(-1, -11, 0, -8.5, 0, -6.5);
  ctx.bezierCurveTo(0, -8.5, 1, -11, 3.5, -11);
  ctx.bezierCurveTo(8, -11, 11, -2, 0, 7);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.arc(-3.6, -6, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMoonGate(ctx, game, cam) {
  const tile = VIEW.tile;
  const cx = (game.exit.x + 0.5 - cam.x) * tile;
  const cy = (game.exit.y + 0.5 - cam.y) * tile;
  if (cx < -90 || cy < -90 || cx > PANEL_X + 90 || cy > VIEW.height + 90) return;
  const open = game.keysHeld >= game.config.keys;
  const pulse = 0.6 + 0.4 * Math.sin(game.now * 2.2);
  ctx.save();
  ctx.translate(cx, cy);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
  glow.addColorStop(0, open ? "rgba(255, 233, 168, 0.75)" : "rgba(165, 180, 252, 0.42)");
  glow.addColorStop(1, "rgba(255, 233, 168, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch.
  ctx.strokeStyle = "#5b4a7d";
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(0, 6, 27, Math.PI, 0);
  ctx.stroke();
  ctx.strokeStyle = "#7d68a8";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 6, 27, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = "#5b4a7d";
  ctx.fillRect(-34, 2, 13, 30);
  ctx.fillRect(21, 2, 13, 30);
  ctx.fillStyle = "#7d68a8";
  ctx.fillRect(-34, 2, 13, 6);
  ctx.fillRect(21, 2, 13, 6);
  // Doorway light or chained dark.
  ctx.fillStyle = open ? `rgba(255, 240, 190, ${0.75 + pulse * 0.25})` : "rgba(24, 16, 44, 0.92)";
  ctx.beginPath();
  ctx.moveTo(-20, 32);
  ctx.lineTo(-20, 6);
  ctx.arc(0, 6, 20, Math.PI, 0);
  ctx.lineTo(20, 32);
  ctx.closePath();
  ctx.fill();
  if (!open) {
    ctx.strokeStyle = "#9aa3b8";
    ctx.lineWidth = 3.4;
    for (const offset of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.moveTo(offset - 14, -6 + Math.abs(offset));
      ctx.lineTo(offset + 14, 24 - Math.abs(offset));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    roundedRect(ctx, -6, 8, 12, 11, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 8, 5, Math.PI, 0);
    ctx.stroke();
  }
  // Crescent moon crest.
  ctx.fillStyle = open ? "#fff3c4" : "#c7d2fe";
  ctx.beginPath();
  ctx.arc(0, -34, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20392e";
  ctx.beginPath();
  ctx.arc(4.5, -37, 8.6, 0, Math.PI * 2);
  ctx.fill();
  // Label so the way out reads at a glance, even shrunk.
  ctx.font = FONT.bodyBold(13);
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(16, 10, 30, 0.72)";
  const label = open ? "MOON GATE · OPEN" : "MOON GATE · LOCKED";
  const width = ctx.measureText(label).width + 18;
  const labelX = Math.max(width / 2 + 6 - cx, Math.min(0, PANEL_X - width / 2 - 6 - cx));
  roundedRect(ctx, labelX - width / 2, 38, width, 22, 11);
  ctx.fill();
  ctx.fillStyle = open ? "#ffe9a8" : "#c7d2fe";
  ctx.fillText(label, labelX, 53);
  ctx.restore();
}

function drawThornSprite(ctx, sprite, cam, now) {
  const tile = VIEW.tile;
  const x = (sprite.x - cam.x) * tile;
  const y = (sprite.y - cam.y) * tile + Math.sin(sprite.phase) * 2.5;
  if (x < -50 || y < -50 || x > PANEL_X + 50 || y > VIEW.height + 50) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(8, 4, 18, 0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 17, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (sprite.chasing) {
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
    glow.addColorStop(0, "rgba(255, 90, 120, 0.4)");
    glow.addColorStop(1, "rgba(255, 90, 120, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
  }
  // Spiky thorn body.
  ctx.fillStyle = PALETTE.thorn;
  ctx.strokeStyle = PALETTE.thornEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const spikes = 11;
  for (let i = 0; i < spikes * 2; i += 1) {
    const angle = (i / (spikes * 2)) * Math.PI * 2 + Math.sin(now * 3 + sprite.phase) * 0.08;
    const radius = i % 2 === 0 ? 21 : 13.5;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#4c2f74";
  ctx.beginPath();
  ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: amber while patrolling, red while hunting.
  ctx.fillStyle = sprite.chasing ? "#ff5a6e" : "#ffb054";
  ctx.beginPath();
  ctx.arc(-4.6, -2, 2.7, 0, Math.PI * 2);
  ctx.arc(4.6, -2, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#e9d5ff";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 4.5, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawKeeper(ctx, game, cam) {
  const tile = VIEW.tile;
  const player = game.player;
  const x = (player.x - cam.x) * tile;
  const y = (player.y - cam.y) * tile;
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 3.2 : Math.sin(game.now * 2) * 1.1;
  const invulnerable = game.now < player.invulnerableUntil;
  ctx.save();
  ctx.translate(x, y);
  if (invulnerable && Math.floor(game.now * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = "rgba(8, 18, 12, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, 19, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -bob);
  ctx.scale(player.facing, 1);
  // Cloak.
  ctx.fillStyle = PALETTE.cloak;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.bezierCurveTo(13, -14, 16, 4, 13, 19);
  ctx.bezierCurveTo(6, 15, -6, 15, -13, 19);
  ctx.bezierCurveTo(-16, 4, -13, -14, 0, -17);
  ctx.fill();
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.bezierCurveTo(-13, -14, -16, 4, -13, 19);
  ctx.bezierCurveTo(-7, 16, -4, 8, -4, -6);
  ctx.bezierCurveTo(-4, -12, -2, -16, 0, -17);
  ctx.fill();
  // Amber scarf.
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.ellipse(1, -8, 8.5, 4.2, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-11, -7, 5, 13);
  // Hood and face.
  ctx.fillStyle = "#0d4f4d";
  ctx.beginPath();
  ctx.arc(1, -16, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f6cfa5";
  ctx.beginPath();
  ctx.arc(3, -15, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2118";
  ctx.beginPath();
  ctx.arc(6.2, -16, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#b06a3b";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(5.4, -11.6, 2.6, 0.1 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  // Lantern arm.
  const swing = player.moving ? Math.sin(player.walkPhase) * 3 : Math.sin(game.now * 2.2) * 1.4;
  ctx.strokeStyle = PALETTE.cloakDark;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(9, -4);
  ctx.lineTo(19, 3 + swing * 0.4);
  ctx.stroke();
  ctx.translate(21, 6 + swing * 0.4);
  const lanternGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  lanternGlow.addColorStop(0, "rgba(255, 196, 86, 0.85)");
  lanternGlow.addColorStop(1, "rgba(255, 196, 86, 0)");
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#6b4a1f";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-6, -7, 12, 15);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(-4.5, -5, 9, 11);
  ctx.fillStyle = "#fff7d6";
  ctx.beginPath();
  ctx.ellipse(0, 0.5, 2.6, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -9.5, 3.6, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function drawHintPath(ctx, game, cam) {
  if (!game.hintPath || game.hintPath.length < 2) return;
  const tile = VIEW.tile;
  const fade = Math.min(1, (game.hintUntil - game.now) / 0.8);
  ctx.save();
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.setLineDash([2, 13]);
  ctx.lineDashOffset = -game.now * 42;
  ctx.beginPath();
  game.hintPath.forEach((cell, i) => {
    const x = (cell.x + 0.5 - cam.x) * tile;
    const y = (cell.y + 0.5 - cam.y) * tile;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawWorld(ctx, game) {
  const cam = game.camera();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PANEL_X, VIEW.height);
  ctx.clip();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 16, (Math.random() - 0.5) * game.shake * 16);
  }
  // Dusk sky showing past the garden edge.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#2a1c4e");
  sky.addColorStop(0.55, "#1d2f3d");
  sky.addColorStop(1, "#16281f");
  ctx.fillStyle = sky;
  ctx.fillRect(-24, -24, PANEL_X + 48, VIEW.height + 48);
  drawFloor(ctx, game, cam);
  drawHintPath(ctx, game, cam);
  drawHedges(ctx, game, cam);
  drawMoonGate(ctx, game, cam);
  const tile = VIEW.tile;
  for (const gem of game.gems) {
    if (!gem.taken) drawGem(ctx, (gem.cell.x + 0.5 - cam.x) * tile, (gem.cell.y + 0.5 - cam.y) * tile, game.now, gem.hue);
  }
  for (const heart of game.heartPickups) {
    if (!heart.taken) {
      drawHeart(ctx, (heart.cell.x + 0.5 - cam.x) * tile, (heart.cell.y + 0.5 - cam.y) * tile + Math.sin(game.now * 3) * 2.5, 1.15);
    }
  }
  for (const key of game.keys) {
    if (!key.taken) drawSunKey(ctx, (key.cell.x + 0.5 - cam.x) * tile, (key.cell.y + 0.5 - cam.y) * tile, 1, game.now, key.bob);
  }
  for (const sprite of game.sprites) drawThornSprite(ctx, sprite, cam, game.now);
  drawKeeper(ctx, game, cam);
  // Particles and floating score text.
  for (const particle of game.particles) {
    ctx.save();
    ctx.globalAlpha = 1 - particle.age / particle.life;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc((particle.x - cam.x) * tile, (particle.y - cam.y) * tile, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.font = FONT.bodyBold(17);
  ctx.textAlign = "center";
  for (const floater of game.floaters) {
    ctx.save();
    ctx.globalAlpha = 1 - floater.age / 1.4;
    ctx.fillStyle = floater.color;
    ctx.strokeStyle = "rgba(16,10,30,0.8)";
    ctx.lineWidth = 4;
    const fx = (floater.x - cam.x) * tile;
    const fy = (floater.y - cam.y) * tile - floater.age * 34;
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillText(floater.text, fx, fy);
    ctx.restore();
  }
  // Lantern light: the garden darkens away from the keeper, but the maze
  // stays readable — this is dusk, not a blackout.
  const px = (game.player.x - cam.x) * tile;
  const py = (game.player.y - cam.y) * tile;
  const dark = ctx.createRadialGradient(px, py, 130, px, py, 560);
  dark.addColorStop(0, "rgba(12, 7, 28, 0)");
  dark.addColorStop(0.62, "rgba(12, 7, 28, 0.22)");
  dark.addColorStop(1, "rgba(10, 6, 26, 0.58)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, PANEL_X, VIEW.height);
  const warm = ctx.createRadialGradient(px, py, 8, px, py, 210);
  warm.addColorStop(0, "rgba(255, 190, 92, 0.20)");
  warm.addColorStop(1, "rgba(255, 190, 92, 0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, PANEL_X, VIEW.height);
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 70, 95, ${game.flash * 0.32})`;
    ctx.fillRect(0, 0, PANEL_X, VIEW.height);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ side panel

function drawMinimap(ctx, game) {
  const rect = minimapRect(game.maze);
  ctx.fillStyle = "#180f2c";
  roundedRect(ctx, rect.x - 6, rect.y - 6, rect.w + 12, rect.h + 12, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cellW = rect.w / game.maze.cols;
  const cellH = rect.h / game.maze.rows;
  for (const cell of game.maze.cells) {
    const px = rect.x + cell.x * cellW;
    const py = rect.y + cell.y * cellH;
    if (!game.explored.has(cell.y * game.maze.cols + cell.x)) {
      ctx.fillStyle = "#221640";
      ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
      continue;
    }
    ctx.fillStyle = "#3d6b52";
    ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
    ctx.strokeStyle = "#12291e";
    ctx.lineWidth = Math.max(1.6, cellW * 0.22);
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cellW, py); }
    if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cellH); }
    if (cell.x === game.maze.cols - 1 && cell.walls.e) { ctx.moveTo(px + cellW, py); ctx.lineTo(px + cellW, py + cellH); }
    if (cell.y === game.maze.rows - 1 && cell.walls.s) { ctx.moveTo(px, py + cellH); ctx.lineTo(px + cellW, py + cellH); }
    ctx.stroke();
  }
  const dot = (cell, color, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rect.x + (cell.x + 0.5) * cellW, rect.y + (cell.y + 0.5) * cellH, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gem of game.gems) {
    if (!gem.taken && game.explored.has(gem.cell.y * game.maze.cols + gem.cell.x)) dot(gem.cell, "#5eead4", 2.2);
  }
  for (const key of game.keys) {
    if (!key.taken && game.explored.has(key.cell.y * game.maze.cols + key.cell.x)) dot(key.cell, PALETTE.gold, 4.4);
  }
  // The gate's moon always glows faintly on the map: worth finding.
  const gateX = rect.x + (game.exit.x + 0.5) * cellW;
  const gateY = rect.y + (game.exit.y + 0.5) * cellH;
  ctx.fillStyle = game.keysHeld >= game.config.keys ? "#ffe9a8" : "#a5b4fc";
  ctx.beginPath();
  ctx.arc(gateX, gateY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#180f2c";
  ctx.beginPath();
  ctx.arc(gateX + 2.6, gateY - 1.8, 5, 0, Math.PI * 2);
  ctx.fill();
  // Keeper.
  const kx = rect.x + game.player.x * cellW;
  const ky = rect.y + game.player.y * cellH;
  ctx.fillStyle = "#fff7d6";
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(kx, ky, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawStat(ctx, label, value, x, y, color = PALETTE.ink) {
  ctx.textAlign = "left";
  ctx.font = FONT.bodyBold(12);
  ctx.fillStyle = "#a893c4";
  ctx.fillText(label, x, y);
  ctx.font = FONT.bodyBold(27);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y + 30);
}

function drawPanel(ctx, game) {
  const panel = ctx.createLinearGradient(PANEL_X, 0, VIEW.width, VIEW.height);
  panel.addColorStop(0, "#2b1a47");
  panel.addColorStop(1, PALETTE.panel);
  ctx.fillStyle = panel;
  ctx.fillRect(PANEL_X, 0, VIEW.width - PANEL_X, VIEW.height);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(PANEL_X, 0, 3, VIEW.height);

  ctx.textAlign = "left";
  ctx.font = FONT.display(31);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText("EMBERWICK", PANEL_X + 24, 46);
  ctx.font = FONT.body(14.5);
  ctx.fillStyle = PALETTE.dimInk;
  ctx.fillText(`Garden ${game.levelIndex + 1} of 5 · ${game.config.name}`, PANEL_X + 24, 72);

  // Hearts and sun keys as icons, readable without words.
  for (let i = 0; i < game.maxHearts; i += 1) {
    drawHeart(ctx, PANEL_X + 38 + i * 34, 104, 1.25, i < game.hearts ? PALETTE.heart : "#4a3a63");
  }
  for (let i = 0; i < game.config.keys; i += 1) {
    ctx.save();
    if (i >= game.keysHeld) ctx.globalAlpha = 0.32;
    drawSunKey(ctx, PANEL_X + 252 + i * 46, 102, 0.78, game.now, i * 1.3);
    ctx.restore();
  }
  ctx.font = FONT.bodyBold(13);
  ctx.fillStyle = "#a893c4";
  ctx.fillText("SUN KEYS", PANEL_X + 228, 84);

  const lowTime = game.timeLeft <= 30 && game.screen === "playing";
  drawStat(ctx, "LANTERN TIME", formatTime(game.timeLeft), PANEL_X + 24, 140, lowTime ? "#ff8fab" : PALETTE.ink);
  drawStat(ctx, "SCORE", String(game.score), PANEL_X + 196, 140, PALETTE.gold);
  drawStat(ctx, "STEPS", String(Math.floor(game.levelSteps)), PANEL_X + 24, 198);
  drawStat(ctx, "MAP FOUND", `${Math.round(game.exploredFraction() * 100)}%`, PANEL_X + 196, 198, "#8be9e2");

  drawMinimap(ctx, game);
  const rect = minimapRect(game.maze);
  ctx.font = FONT.body(13.5);
  ctx.fillStyle = PALETTE.dimInk;
  ctx.fillText("☾ moon gate    ☀ sun key    ◆ gem    ● you", rect.x, rect.y + rect.h + 30);
  ctx.fillText("WASD / arrows walk · click maze or map to stroll there", rect.x, rect.y + rect.h + 54);
  ctx.fillText("H hint · P pause · R restart · M sound", rect.x, rect.y + rect.h + 76);

  // Objective card: what the keeper is hunting right now.
  const keysLeft = game.config.keys - game.keysHeld;
  ctx.fillStyle = "rgba(255, 209, 102, 0.10)";
  roundedRect(ctx, PANEL_X + 24, 540, 352, 72, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.45)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.font = FONT.bodyBold(12);
  ctx.fillStyle = "#a893c4";
  ctx.fillText("OBJECTIVE", PANEL_X + 42, 566);
  ctx.font = FONT.bodyBold(18);
  ctx.fillStyle = keysLeft > 0 ? "#ffeec9" : "#ffe9a8";
  ctx.fillText(
    keysLeft > 0
      ? `☀ Find ${keysLeft} sun key${keysLeft > 1 ? "s" : ""}, then the gate`
      : "☾ Moon gate open — run for it!",
    PANEL_X + 42,
    594,
  );
}

// -------------------------------------------------------------------- overlays

function drawButton(ctx, button, now) {
  const gradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  if (button.big) {
    gradient.addColorStop(0, "#ffb054");
    gradient.addColorStop(1, "#e07f2e");
  } else {
    gradient.addColorStop(0, "#3d2a63");
    gradient.addColorStop(1, "#2c1c4c");
  }
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = gradient;
  roundedRect(ctx, button.x, button.y, button.w, button.h, 14);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = button.big ? "#ffe0ae" : "#6d55a3";
  ctx.lineWidth = 2;
  roundedRect(ctx, button.x, button.y, button.w, button.h, 14);
  ctx.stroke();
  ctx.font = FONT.bodyBold(button.big ? 21 : 18);
  ctx.textAlign = "center";
  ctx.fillStyle = button.big ? "#3a1f05" : PALETTE.ink;
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 7);
  void now;
}

function drawMessage(ctx, game) {
  if (!game.message || game.now > game.messageUntil || game.screen !== "playing") return;
  ctx.font = FONT.bodyBold(19);
  const width = ctx.measureText(game.message).width + 44;
  const x = (PANEL_X - width) / 2;
  ctx.fillStyle = "rgba(22, 13, 42, 0.86)";
  roundedRect(ctx, x, 18, width, 44, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffeec9";
  ctx.fillText(game.message, PANEL_X / 2, 47);
}

function overlayCard(ctx, title, subtitle, lines) {
  ctx.fillStyle = "rgba(13, 8, 28, 0.62)";
  ctx.fillRect(0, 0, PANEL_X, VIEW.height);
  const cardX = 120;
  const cardY = 92;
  const cardW = PANEL_X - 240;
  const cardH = 520;
  const gradient = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  gradient.addColorStop(0, "rgba(46, 29, 82, 0.97)");
  gradient.addColorStop(1, "rgba(28, 17, 54, 0.97)");
  ctx.fillStyle = gradient;
  roundedRect(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fill();
  ctx.strokeStyle = "#6d55a3";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = FONT.display(46);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(title, PANEL_X / 2, cardY + 74);
  if (subtitle) {
    ctx.font = FONT.body(19);
    ctx.fillStyle = PALETTE.dimInk;
    ctx.fillText(subtitle, PANEL_X / 2, cardY + 110);
  }
  ctx.font = FONT.body(19.5);
  ctx.fillStyle = PALETTE.ink;
  lines.forEach((line, i) => ctx.fillText(line, PANEL_X / 2, cardY + 162 + i * 34));
}

function drawTitle(ctx, game) {
  ctx.fillStyle = "rgba(13, 8, 28, 0.44)";
  ctx.fillRect(0, 0, PANEL_X, VIEW.height);
  ctx.textAlign = "left";
  ctx.font = FONT.display(76);
  ctx.fillStyle = "rgba(10, 6, 24, 0.65)";
  ctx.fillText("EMBERWICK", 83, 163);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText("EMBERWICK", 80, 160);
  ctx.font = FONT.display(29);
  ctx.fillStyle = "#ffeec9";
  ctx.fillText("The Sunken Garden Maze", 84, 204);
  ctx.font = FONT.body(20);
  ctx.fillStyle = PALETTE.ink;
  const lines = [
    "Five hedge mazes sink deeper at dusk. Gather every",
    "sun key, dodge the thorn sprites, and slip through",
    "the moon gate before your lantern burns down.",
    "",
    "➤  WASD / arrows — or click the maze to stroll there",
    "▦  Your map fills in as you explore (right panel)",
    "✦  H asks the lantern for a hint · P pauses · M mutes",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 84, 258 + i * 33));
  drawSunKey(ctx, 772, 128, 1.5, game.now, 0);
}

function drawOverlay(ctx, game) {
  if (game.screen === "title") drawTitle(ctx, game);
  else if (game.screen === "paused") {
    overlayCard(ctx, "Paused", "The garden holds its breath.", [
      `Garden ${game.levelIndex + 1}: ${game.config.name}`,
      `Score ${game.score} · Steps ${Math.floor(game.levelSteps)} · Lantern ${formatTime(game.timeLeft)}`,
      "",
      "Press P or Enter to keep walking.",
    ]);
  } else if (game.screen === "levelComplete") {
    const clear = game.lastClear ?? { timeBonus: 0, heartBonus: 0, seconds: 0, steps: 0 };
    overlayCard(ctx, "Gate Open!", `${game.config.name} is behind you.`, [
      `☾  Moon gate bonus        +500`,
      `⏳  Lantern time bonus     +${clear.timeBonus}`,
      `♥  Hearts kept bonus      +${clear.heartBonus}`,
      "",
      `Time ${formatTime(clear.seconds)} · Steps ${clear.steps} · Map ${Math.round(game.exploredFraction() * 100)}%`,
      `Total score  ${game.score}`,
    ]);
  } else if (game.screen === "gameOver") {
    overlayCard(ctx, "The Light Fades", game.gameOverReason ?? "", [
      `You reached garden ${game.levelIndex + 1}: ${game.config.name}`,
      `Score ${game.score} · Gems ${game.gemsCollected} · Steps ${Math.floor(game.totalSteps)}`,
      "",
      "The garden will grow a new maze for you.",
    ]);
  } else if (game.screen === "victory") {
    overlayCard(ctx, "Dawn Breaks", "Every moon gate opened. The garden rests.", [
      `Final score  ${game.score}`,
      `Total time ${formatTime(game.totalSeconds)} · Total steps ${Math.floor(game.totalSteps)}`,
      `Gems gathered ${game.gemsCollected}`,
      "",
      "Walk it again, or grow a brand-new garden.",
    ]);
  }
}

export function drawGame(ctx, game) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawWorld(ctx, game);
  drawPanel(ctx, game);
  drawMessage(ctx, game);
  drawOverlay(ctx, game);
  for (const button of game.buttons) drawButton(ctx, button, game.now);
}
