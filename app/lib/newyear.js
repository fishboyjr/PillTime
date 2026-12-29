// New Year's celebrations, played after a dose is logged:
//   newYearCountdown  a person with the household dog's face counts down with
//                     a crowd; the ball stops at the number of days left
//   newYearDrop       the ball drops all the way to zero, then the scene runs
//                     straight into happyNewYear
//   happyNewYear      the same person waves both arms under fireworks
// lib/celebration.js decides which one plays. Draws on a full-screen canvas
// that ignores taps and removes itself.
//
// Every scene is a pure function of time (seeded randomness, no stepping), so
// a slow phone skips frames instead of slowing down.

const HEAD_SRC = 'images/dog-head.webp';
// Limelight (SIL Open Font License), cut down to the characters used here.
const FONT_NAME = 'PillTime New Year';
const FONT_SRC = 'fonts/limelight-new-year.woff2';
const TAU = Math.PI * 2;
const GOLD = '#f7cf6b';
const COLORS = ['#f7cf6b', '#ff6b8b', '#6fd3ff', '#b693ff', '#8df0b0', '#ffffff'];

let headImg = null;
let fontReady = null;

export function preloadNewYear() {
  if (!headImg) {
    headImg = new Image();
    headImg.decoding = 'async';
    headImg.src = HEAD_SRC;
  }
  if (!fontReady && typeof FontFace !== 'undefined') {
    const face = new FontFace(FONT_NAME, `url(${FONT_SRC})`);
    fontReady = face.load().then((f) => { document.fonts.add(f); return true; }).catch(() => false);
  }
  return headImg;
}

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOut = (p) => 1 - (1 - p) ** 3;

// Small seeded random generator, so every frame sees the same scene.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ---------- pieces (local units; y up is negative) ----------

function text(ctx, str, x, y, size, maxWidth) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `${size}px "${FONT_NAME}", Georgia, serif`;
  const wide = ctx.measureText(str).width;
  ctx.translate(x, y);
  if (maxWidth && wide > maxWidth) ctx.scale(maxWidth / wide, maxWidth / wide);
  ctx.lineWidth = Math.max(4, size * 0.13);
  ctx.strokeStyle = '#1a1038';
  ctx.strokeText(str, 0, 0);
  const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  g.addColorStop(0, '#fff6d2');
  g.addColorStop(0.5, GOLD);
  g.addColorStop(1, '#e09a2c');
  ctx.fillStyle = g;
  ctx.fillText(str, 0, 0);
  ctx.restore();
}

// One arm from the shoulder. Angles are measured from straight up, outward.
function drawArm(ctx, side, upper, fore, pointing) {
  const sx = side * 33;
  const sy = -166;
  const ex = sx + side * Math.sin(upper) * 46;
  const ey = sy - Math.cos(upper) * 46;
  const hx = ex + side * Math.sin(fore) * 44;
  const hy = ey - Math.cos(fore) * 44;
  ctx.strokeStyle = '#4b2fa8';
  ctx.lineWidth = 21;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  // Hand, held in line with the forearm.
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(side * fore);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-10, -7, 20, 7);
  ctx.fillStyle = '#e8b48c';
  ctx.strokeStyle = '#e8b48c';
  dot(ctx, 0, -15, 10);
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  if (pointing) {
    ctx.moveTo(0, -18); ctx.lineTo(0, -37);
  } else {
    for (const f of [-0.5, -0.17, 0.17, 0.5]) {
      ctx.moveTo(Math.sin(f) * 9, -15 - Math.cos(f) * 8);
      ctx.lineTo(Math.sin(f) * 21, -15 - Math.cos(f) * 19);
    }
  }
  ctx.moveTo(-side * 6, -13); ctx.lineTo(-side * 15, -20);
  ctx.stroke();
  ctx.restore();
}

// The person, standing on y = 0. pose: { left, right: [upper, fore],
// pointing, tilt (head), kick (legs apart, 0-1) }.
function drawPerson(ctx, img, pose) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs and shoes.
  for (const side of [-1, 1]) {
    const fx = side * (15 + 22 * pose.kick);
    const fy = -8 - 10 * pose.kick;
    ctx.strokeStyle = '#1d1838';
    ctx.lineWidth = 25;
    ctx.beginPath();
    ctx.moveTo(side * 15, -88);
    ctx.quadraticCurveTo(side * (17 + 20 * pose.kick), -50, fx, fy - 6);
    ctx.stroke();
    ctx.fillStyle = '#0c0a18';
    ctx.beginPath();
    ctx.ellipse(fx + side * 7, fy, 19, 9, side * 0.25 * pose.kick, 0, TAU);
    ctx.fill();
  }

  // Arms go behind the jacket so the shoulders look joined.
  drawArm(ctx, -1, pose.left[0], pose.left[1], false);
  drawArm(ctx, 1, pose.right[0], pose.right[1], pose.pointing);

  // Jacket, shirt, lapels, buttons.
  ctx.fillStyle = '#5b3cc4';
  ctx.beginPath();
  ctx.moveTo(-26, -180);
  ctx.quadraticCurveTo(-46, -178, -43, -156);
  ctx.lineTo(-37, -78);
  ctx.quadraticCurveTo(0, -68, 37, -78);
  ctx.lineTo(43, -156);
  ctx.quadraticCurveTo(46, -178, 26, -180);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-17, -182);
  ctx.lineTo(17, -182);
  ctx.lineTo(0, -112);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2391';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 16, -183);
    ctx.lineTo(side * 31, -160);
    ctx.lineTo(side * 22, -150);
    ctx.lineTo(0, -108);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = GOLD;
  dot(ctx, 0, -98, 3);
  dot(ctx, 0, -86, 3);

  // Dog face and party hat, turning together from the neck.
  ctx.save();
  ctx.translate(0, -172);
  ctx.rotate(pose.tilt);
  const hh = 128;
  if (img && img.complete && img.naturalWidth) {
    const hw = hh * (img.naturalWidth / img.naturalHeight);
    ctx.drawImage(img, -hw / 2, -hh + 12, hw, hh);
  }
  ctx.translate(1, -hh + 40);
  ctx.rotate(-0.04);
  const cone = ctx.createLinearGradient(-22, 0, 22, 0);
  cone.addColorStop(0, '#ff5d86');
  cone.addColorStop(1, '#d92c60');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(0, 7, 22, 0);
  ctx.lineTo(0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = GOLD;
  for (const [x, y] of [[-10, -8], [7, -5], [-2, -21], [7, -26], [-1, -38]]) dot(ctx, x, y, 3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ctx.fillStyle = i % 2 ? '#ffffff' : GOLD;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 6, -58 + Math.sin(a) * 6, 6, 2.4, a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Bow tie, over the chin's lower edge.
  ctx.fillStyle = '#e63762';
  ctx.beginPath();
  ctx.moveTo(0, -156);
  ctx.lineTo(-16, -164); ctx.lineTo(-16, -147);
  ctx.lineTo(0, -154);
  ctx.lineTo(16, -147); ctx.lineTo(16, -164);
  ctx.closePath();
  ctx.fill();
  dot(ctx, 0, -155, 4);
  ctx.restore();
}

function drawBall(ctx, x, y, r, t, bright) {
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * (2.1 + bright));
  glow.addColorStop(0, `rgba(255, 226, 150, ${0.5 + 0.35 * bright})`);
  glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = glow;
  dot(ctx, x, y, r * (2.1 + bright));
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.45, '#cfe3ff');
  body.addColorStop(1, '#6d7fd0');
  ctx.fillStyle = body;
  dot(ctx, x, y, r);
  // Facets, with lights that twinkle at their own pace.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.strokeStyle = 'rgba(60, 60, 140, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    ctx.moveTo(x - r * 2 + i * r * 0.5, y - r); ctx.lineTo(x + i * r * 0.5, y + r);
    ctx.moveTo(x + r * 2 + i * r * 0.5, y - r); ctx.lineTo(x + i * r * 0.5, y + r);
  }
  ctx.stroke();
  const rand = seeded(5);
  for (let i = 0; i < 26; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand()) * r * 0.92;
    const on = 0.5 + 0.5 * Math.sin(t / 130 + rand() * TAU);
    ctx.globalAlpha = on;
    ctx.fillStyle = COLORS[i % COLORS.length];
    dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.085);
  }
  ctx.restore();
}

function drawConfetti(ctx, vw, vh, t, count, seed) {
  const rand = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x0 = rand() * vw;
    const delay = rand() * 1400;
    const speed = 0.11 + rand() * 0.13;
    const sway = rand() * TAU;
    const size = 4 + rand() * 5;
    const y = -20 + (t - delay) * speed;
    if (t < delay || y > vh + 20) continue;
    ctx.save();
    ctx.translate(x0 + Math.sin(t / 420 + sway) * 16, y);
    ctx.rotate(t / 300 + sway);
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.fillRect(-size / 2, (-size / 2) * Math.cos(t / 170 + sway), size, size * 0.6);
    ctx.restore();
  }
}

// One firework: [start ms, x 0-1, y 0-1, color index].
function drawFirework(ctx, vw, vh, t, [at, fx, fy, ci]) {
  const age = t - at;
  if (age < 0 || age > 1900) return;
  const x = fx * vw;
  const y = fy * vh;
  if (age < 450) {
    const p = easeOut(age / 450);
    ctx.fillStyle = '#ffe9b0';
    dot(ctx, x, lerp(vh, y, p), 2.4);
    return;
  }
  const p = (age - 450) / 1450;
  const reach = 88 * easeOut(p);
  ctx.strokeStyle = COLORS[ci];
  ctx.lineWidth = 2.6 * (1 - p) + 0.4;
  ctx.lineCap = 'round';
  ctx.save();
  ctx.globalAlpha *= 1 - p * p;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const r = reach * (i % 2 ? 1 : 0.66);
    const fall = 26 * p * p;
    ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72 + fall * 0.6);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r + fall);
  }
  ctx.stroke();
  ctx.restore();
}

// ---------- scenes ----------

// Night sky and skyline never change, so they are drawn once and reused.
function makeBackdrop(vw, vh, scale) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(vw * scale);
  c.height = Math.ceil(vh * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const rand = seeded(2027);
  const sky = ctx.createLinearGradient(0, 0, 0, vh);
  sky.addColorStop(0, '#0b0a2a');
  sky.addColorStop(0.6, '#2a1a5e');
  sky.addColorStop(1, '#6b2f7c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vw, vh);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 80; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.6;
    dot(ctx, rand() * vw, rand() * vh * 0.55, 0.5 + rand() * 1.1);
  }
  ctx.globalAlpha = 1;
  for (let x = -10; x < vw;) {
    const bw = 34 + rand() * 34;
    const bh = vh * (0.24 + rand() * 0.24);
    ctx.fillStyle = '#150f38';
    ctx.fillRect(x, vh - bh, bw, bh);
    for (let wy = vh - bh + 9; wy < vh; wy += 13) {
      for (let wx = x + 6; wx < x + bw - 8; wx += 10) {
        if (rand() < 0.42) {
          ctx.fillStyle = rand() < 0.8 ? 'rgba(255, 214, 130, 0.55)' : 'rgba(140, 200, 255, 0.5)';
          ctx.fillRect(wx, wy, 4.5, 6);
        }
      }
    }
    x += bw + 3;
  }
  return c;
}

function drawCrowd(ctx, vw, vh, beat) {
  const rand = seeded(77);
  for (let x = -6, i = 0; x < vw + 20; x += 31, i++) {
    const hop = Math.abs(Math.sin(beat * Math.PI + i * 1.3)) * 6;
    const y = vh - 34 - rand() * 14 - hop;
    ctx.fillStyle = i % 2 ? '#1f1552' : '#281b66';
    dot(ctx, x, y, 13);
    ctx.beginPath();
    ctx.ellipse(x, y + 38, 22, 27, 0, 0, TAU);
    ctx.fill();
    if (i % 3 === 1) {
      ctx.fillStyle = COLORS[i % 4];
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 9); ctx.lineTo(x + 9, y - 9); ctx.lineTo(x, y - 34);
      ctx.fill();
    }
  }
}

// The square with the ball. n: number showing; since: ms since it changed;
// drop: ball height, 0 at the top of the pole to 1 at the bottom.
function drawSquare(ctx, img, vw, vh, t, { n, since, drop, header, year }) {
  const cx = vw / 2;
  const poleX = cx + 98;
  const top = vh * 0.23;
  const bottom = vh * 0.6;
  const zero = n === 0;
  const pop = easeOut(clamp(since / 260));

  // Tower, with the new year on a sign that lights up at zero.
  ctx.fillStyle = '#0f0a2c';
  ctx.fillRect(poleX - 52, bottom + 26, 104, vh);
  ctx.fillStyle = zero ? '#fff3c4' : '#2b2160';
  ctx.beginPath();
  ctx.roundRect(poleX - 47, bottom + 32, 94, 40, 6);
  ctx.fill();
  ctx.font = `30px "${FONT_NAME}", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = zero ? '#c02456' : '#6d60b8';
  ctx.fillText(String(year), poleX, bottom + 53);

  // Pole with a mark for each number.
  ctx.fillStyle = '#b9bfe6';
  ctx.fillRect(poleX - 2.5, top - 26, 5, bottom - top + 54);
  ctx.fillStyle = GOLD;
  for (let i = 0; i <= 10; i++) ctx.fillRect(poleX - 8, lerp(top, bottom, i / 10) - 1, 16, 2);
  drawBall(ctx, poleX, lerp(top, bottom, drop), 25, t, zero ? 1 : 0);

  if (header) text(ctx, header, cx, vh * 0.105, 46, vw - 40);
  if (!zero || since < 1100) {
    ctx.save();
    ctx.translate(cx - 78, vh * 0.3);
    ctx.scale(1.35 - 0.35 * pop, 1.35 - 0.35 * pop);
    text(ctx, String(n), 0, 0, 138, 170);
    ctx.restore();
  }

  // Arm pumps toward the ball on every number.
  const pump = zero ? 0 : 1 - pop;
  const cheer = zero ? easeOut(clamp(since / 300)) : 0;
  const wave = Math.sin(t / 95) * 0.28 * cheer;
  ctx.save();
  ctx.translate(cx - 62, vh + 62 - 9 * pump - Math.abs(Math.sin(t / 150)) * 14 * cheer);
  ctx.scale(1.18, 1.18);
  drawPerson(ctx, img, {
    left: [lerp(2.75, 0.75, cheer) + wave, lerp(0.7 - 0.4 * pump, 0.25, cheer) + wave],
    right: [lerp(0.85 + 0.35 * pump, 0.75, cheer) + wave, lerp(0.16 - 0.2 * pump, 0.25, cheer) + wave],
    pointing: !zero, tilt: Math.sin(t / 260) * 0.05 - 0.05 * pump, kick: 0
  });
  ctx.restore();
  drawCrowd(ctx, vw, vh, t / 420);
}

const FINALE = [
  [0, 0.2, 0.3, 0], [250, 0.82, 0.24, 1], [750, 0.5, 0.2, 2], [1200, 0.14, 0.42, 3],
  [1500, 0.86, 0.4, 4], [2000, 0.3, 0.22, 1], [2400, 0.72, 0.27, 0], [2900, 0.16, 0.3, 2],
  [3200, 0.85, 0.34, 3]
];

function drawHappy(ctx, img, vw, vh, t, year) {
  const cx = vw / 2;
  for (const f of FINALE) drawFirework(ctx, vw, vh, t, f);
  const pop = easeOut(clamp(t / 420));
  const pulse = 1 + Math.sin(t / 210) * 0.025;
  ctx.save();
  ctx.translate(cx, vh * 0.115);
  ctx.scale(pop * pulse, pop * pulse);
  text(ctx, 'Happy New Year!', 0, 0, 52, vw - 28);
  text(ctx, String(year), 0, 60, 62);
  ctx.restore();

  // Jumping, with both arms sweeping overhead.
  const jump = Math.abs(Math.sin(t / 230));
  const wave = Math.sin(t / 115);
  const floor = vh - 52;
  ctx.fillStyle = '#4a2c86';
  ctx.beginPath();
  ctx.ellipse(cx, floor + 50, vw * 0.9, 110, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.5 - 0.25 * jump})`;
  ctx.beginPath();
  ctx.ellipse(cx, floor + 2, 58 - 16 * jump, 9, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, floor - 40 * jump);
  ctx.scale(1.3, 1.3);
  drawPerson(ctx, img, {
    left: [0.9 + wave * 0.2, 0.45 + wave * 0.4],
    right: [0.9 - wave * 0.2, 0.45 - wave * 0.4],
    pointing: false, tilt: Math.sin(t / 230) * 0.09, kick: jump
  });
  ctx.restore();
  drawConfetti(ctx, vw, vh, t, 90, 11);
}

// ---------- timing ----------

const COUNT_MS = 430;
const HOLD_MS = 2100;
const HAPPY_MS = 5600;
const ZERO_MS = 1500;
// How long 10, 9, 8 ... 1 stay up on the real drop: the last three linger.
const DROP_STEPS = [330, 330, 330, 330, 330, 380, 450, 650, 750, 850];

// Each number's moment, given how long each one stays up.
function countAt(t, steps) {
  let start = 0;
  let i = 0;
  while (i < steps.length && t >= start + steps[i]) { start += steps[i]; i++; }
  const since = t - start;
  // The ball slides to its mark as each number appears.
  const drop = i === 0 ? 0 : (i - 1 + easeOut(clamp(since / 280))) / 10;
  return { n: 10 - i, since, drop };
}

// Each scene: { duration, still (time shown for Reduce Motion), draw }.
export function countdownScene({ daysLeft, year }) {
  const days = clamp(Math.round(daysLeft), 1, 9); // never zero
  const steps = Array(10 - days).fill(COUNT_MS);
  const duration = steps.length * COUNT_MS + HOLD_MS;
  const header = days === 1 ? 'Almost there!' : `${days} days to go!`;
  return {
    duration, still: duration - 1,
    draw(ctx, img, vw, vh, t) {
      drawSquare(ctx, img, vw, vh, t, { ...countAt(t, steps), header, year });
    }
  };
}

export function happyScene({ year }) {
  return {
    duration: HAPPY_MS, still: 1100,
    draw(ctx, img, vw, vh, t) { drawHappy(ctx, img, vw, vh, t, year); }
  };
}

export function dropScene({ year }) {
  const zeroAt = DROP_STEPS.reduce((a, b) => a + b, 0);
  const happyAt = zeroAt + ZERO_MS;
  return {
    duration: happyAt + HAPPY_MS, still: happyAt + 1100,
    draw(ctx, img, vw, vh, t) {
      if (t < happyAt) {
        const after = t - zeroAt;
        for (const f of FINALE) drawFirework(ctx, vw, vh, after, f);
        drawSquare(ctx, img, vw, vh, t, { ...countAt(t, DROP_STEPS), year });
        if (after > 0) drawConfetti(ctx, vw, vh, after, 90, 23);
      } else drawHappy(ctx, img, vw, vh, t - happyAt, year);
      // A quick dip through night blue hides the change of scene.
      const dip = 1 - Math.abs(t - happyAt) / 260;
      if (dip > 0) {
        ctx.globalAlpha = dip;
        ctx.fillStyle = '#0b0a2a';
        ctx.fillRect(0, 0, vw, vh);
        ctx.globalAlpha = 1;
      }
    }
  };
}

function play(scene) {
  const img = preloadNewYear();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'hyperspace';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  // Scenes are laid out for a 390 x 700 stage, centred on wider screens.
  const s = Math.min(w / 390, h / 700);
  const vw = w / s;
  const vh = h / s;
  const sky = makeBackdrop(vw, vh, s * dpr);
  // Reduce Motion: one still picture fades in and out.
  const duration = reduce ? 2600 : scene.duration;

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, vw, vh);
    scene.draw(ctx, img, vw, vh, reduce ? scene.still : t);
    // Fade the finished picture as a whole, so nothing shows through.
    canvas.style.opacity = String(clamp(t / 350) * clamp((duration - t) / 450));
  }

  return new Promise((resolve) => {
    const start = performance.now();
    function frame(now) {
      const t = Math.max(0, now - start);
      if (t >= duration) { canvas.remove(); resolve(); return; }
      render(t);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

export const newYearCountdown = (opts) => play(countdownScene(opts));
export const newYearDrop = (opts) => play(dropScene(opts));
export const happyNewYear = (opts) => play(happyScene(opts));
