// Holiday celebration: Santa's sleigh, pulled by reindeer, flies across a
// night sky after a dose is logged. Santa's face is the household dog.
// Draws on a full-screen canvas that ignores taps and removes itself.

const HEAD_SRC = 'images/dog-head.webp';
// Mountains of Christmas (SIL Open Font License), cut down to the letters
// of "Pills delivered" so it stays tiny and works offline.
const FONT_NAME = 'PillTime Christmas';
const FONT_SRC = 'fonts/mountains-of-christmas-pills.woff2';
const HEADER = 'Pills delivered';
let headImg = null;
let fontReady = null;

export function preloadSanta() {
  if (!headImg) {
    headImg = new Image();
    headImg.decoding = 'async';
    headImg.src = HEAD_SRC;
  }
  if (!fontReady && typeof FontFace !== 'undefined') {
    const face = new FontFace(FONT_NAME, `url(${FONT_SRC})`, { weight: '700' });
    fontReady = face.load().then((f) => { document.fonts.add(f); return true; }).catch(() => false);
  }
  return headImg;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---------- drawing pieces (local units; the train faces right, y up is negative) ----------

function drawReindeer(ctx, x, y, phase, rudolph) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs: a galloping swing, front and back pairs out of step.
  const legs = [[-14, 0], [-8, Math.PI], [12, Math.PI * 0.5], [18, Math.PI * 1.5]];
  ctx.strokeStyle = '#5a3818';
  ctx.lineWidth = 4;
  for (const [lx, off] of legs) {
    const a = Math.sin(phase + off) * 0.7 + (lx < 0 ? 0.5 : -0.5);
    ctx.beginPath();
    ctx.moveTo(lx, 4);
    ctx.lineTo(lx + Math.sin(a) * 20, 4 + Math.cos(a) * 20);
    ctx.stroke();
  }

  // Tail.
  ctx.fillStyle = '#f4ead8';
  ctx.beginPath();
  ctx.ellipse(-25, -6, 5, 3.5, -0.5, 0, TAU);
  ctx.fill();

  // Body and belly.
  ctx.fillStyle = '#8b5a2b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 25, 11, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#b07a45';
  ctx.beginPath();
  ctx.ellipse(2, 5, 17, 5, 0, 0, TAU);
  ctx.fill();

  // Neck.
  ctx.fillStyle = '#8b5a2b';
  ctx.beginPath();
  ctx.moveTo(12, -8);
  ctx.lineTo(24, -26);
  ctx.lineTo(33, -22);
  ctx.lineTo(24, 2);
  ctx.closePath();
  ctx.fill();

  // Collar with a bell.
  ctx.strokeStyle = '#c8102e';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(20, -16);
  ctx.lineTo(29, -12);
  ctx.stroke();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(26, -9, 2.6, 0, TAU);
  ctx.fill();

  // Antlers.
  ctx.strokeStyle = '#e2c08f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(28, -31);
  ctx.quadraticCurveTo(22, -46, 12, -50);
  ctx.moveTo(24, -41); ctx.lineTo(28, -49);
  ctx.moveTo(18, -47); ctx.lineTo(19, -55);
  ctx.moveTo(31, -31);
  ctx.quadraticCurveTo(30, -44, 22, -52);
  ctx.moveTo(29, -41); ctx.lineTo(35, -47);
  ctx.stroke();

  // Head, snout, ear, eye.
  ctx.fillStyle = '#8b5a2b';
  ctx.beginPath();
  ctx.ellipse(31, -27, 9, 7, -0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#9c6838';
  ctx.beginPath();
  ctx.ellipse(40, -24, 7, 5, -0.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6e4420';
  ctx.beginPath();
  ctx.ellipse(25, -32, 5, 2.4, -0.9, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1b1b1b';
  ctx.beginPath();
  ctx.arc(33, -29, 1.6, 0, TAU);
  ctx.fill();

  // Nose: Rudolph's glows.
  if (rudolph) {
    const g = ctx.createRadialGradient(46, -24, 0, 46, -24, 14);
    g.addColorStop(0, 'rgba(255, 60, 60, 0.9)');
    g.addColorStop(1, 'rgba(255, 60, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(46, -24, 14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff2a2a';
  } else {
    ctx.fillStyle = '#2a1a10';
  }
  ctx.beginPath();
  ctx.arc(46, -24, rudolph ? 3.6 : 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// The classic amber pharmacy bottle with a white cap and label.
function drawPillBottle(ctx, x, y, rot) {
  ctx.save();
  ctx.translate(x + 6, y + 10);
  ctx.rotate(rot);
  const w = 12;
  const h = 18;
  const body = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  body.addColorStop(0, '#d9650f');
  body.addColorStop(0.45, '#f7923a');
  body.addColorStop(1, '#c45608');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2 + 4, w, h, 2.5);
  ctx.fill();
  // Label.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-w / 2 + 1, -h / 2 + 9, w - 2, 7);
  ctx.fillStyle = '#9aa1a8';
  ctx.fillRect(-w / 2 + 2.5, -h / 2 + 11, w - 5, 1);
  ctx.fillRect(-w / 2 + 2.5, -h / 2 + 13.5, w - 7, 1);
  // White child-proof cap with ridges.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 1.5, -h / 2 - 2, w + 3, 7, 2);
  ctx.fill();
  ctx.strokeStyle = '#d8dce0';
  ctx.lineWidth = 0.8;
  for (let i = -w / 2 + 1; i < w / 2 + 1; i += 2.5) {
    ctx.beginPath(); ctx.moveTo(i, -h / 2 - 1.5); ctx.lineTo(i, -h / 2 + 4.5); ctx.stroke();
  }
  ctx.restore();
}

function drawSleigh(ctx) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Runners and struts.
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, 16);
  ctx.lineTo(112, 16);
  ctx.quadraticCurveTo(134, 14, 130, -2);
  ctx.quadraticCurveTo(127, -10, 120, -6);
  for (const sx of [18, 58, 96]) { ctx.moveTo(sx, 2); ctx.lineTo(sx, 16); }
  ctx.stroke();

  // Santa's sack, full of pill bottles.
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.ellipse(20, -36, 19, 22, -0.15, 0, TAU);
  ctx.fill();
  for (const [bx, by, rot] of [[2, -70, -0.25], [16, -76, 0.05], [30, -68, 0.3]]) drawPillBottle(ctx, bx, by, rot);

  // Sleigh body.
  ctx.fillStyle = '#c8102e';
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -34);
  ctx.quadraticCurveTo(-8, 2, 14, 2);
  ctx.lineTo(100, 2);
  ctx.quadraticCurveTo(124, 0, 122, -26);
  ctx.quadraticCurveTo(121, -38, 110, -36);
  ctx.quadraticCurveTo(104, -18, 80, -18);
  ctx.lineTo(30, -18);
  ctx.quadraticCurveTo(14, -18, 10, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Decorative swirl.
  ctx.beginPath();
  ctx.moveTo(40, -8);
  ctx.quadraticCurveTo(60, -16, 82, -8);
  ctx.stroke();
}

function drawSanta(ctx, img, wobble) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Coat.
  ctx.fillStyle = '#d4122f';
  ctx.beginPath();
  ctx.moveTo(44, -20);
  ctx.quadraticCurveTo(40, -60, 62, -64);
  ctx.quadraticCurveTo(86, -60, 84, -20);
  ctx.closePath();
  ctx.fill();
  // Fur trim and belt.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(60, -62, 5, 40);
  ctx.fillStyle = '#1b1b1b';
  ctx.fillRect(45, -38, 38, 6);
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 2;
  ctx.strokeRect(58, -38.5, 9, 7);

  // Arm holding the reins.
  ctx.strokeStyle = '#d4122f';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(76, -54);
  ctx.quadraticCurveTo(90, -50, 98, -42 + wobble);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(97, -42 + wobble, 4.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1b1b1b';
  ctx.beginPath();
  ctx.arc(101, -42 + wobble, 4.2, 0, TAU);
  ctx.fill();

  // Dog face.
  const hh = 74;
  let hw = hh * 0.93;
  if (img && img.complete && img.naturalWidth) {
    hw = hh * (img.naturalWidth / img.naturalHeight);
    ctx.drawImage(img, 63 - hw / 2, -66 - hh + 6, hw, hh);
  }

  // Santa hat, sitting between the ears and flopping back.
  const top = -66 - hh + 14;
  ctx.fillStyle = '#d4122f';
  ctx.beginPath();
  ctx.moveTo(48, top + 4);
  ctx.quadraticCurveTo(56, top - 30, 40, top - 34);
  ctx.quadraticCurveTo(34, top - 33, 33, top - 26);
  ctx.quadraticCurveTo(46, top - 26, 78, top + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(63, top + 4, 17, 5.5, 0.05, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(33, top - 28, 5.5, 0, TAU);
  ctx.fill();
}

// ---------- the animation ----------

export function santaSleigh({ duration = 4600 } = {}) {
  const img = preloadSanta();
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
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const TRAIN = 400;                       // train length in local units
  const s = Math.min(w, h * 0.8) / 400;     // local unit -> CSS px
  const reindeerX = [168, 228, 288, 350];   // last one leads (Rudolph)
  const starList = Array.from({ length: 70 }, () => ({ x: rnd(0, 1), y: rnd(0, 0.75), r: rnd(0.4, 1.6), tw: rnd(0, TAU) }));
  const snow = Array.from({ length: 80 }, () => ({ x: rnd(0, 1), y: rnd(-0.1, 1), r: rnd(1, 2.8), v: rnd(0.04, 0.12), sway: rnd(0, TAU) }));
  const sparkles = [];

  function sky(alpha, t) {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgba(8, 18, 48, ${alpha})`);
    g.addColorStop(1, `rgba(28, 44, 92, ${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Moon.
    const mx = w * 0.78;
    const my = h * 0.27;
    const mr = Math.min(w, h) * 0.08;
    const glow = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 2.6);
    glow.addColorStop(0, `rgba(255, 248, 220, ${0.35 * alpha})`);
    glow.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, mr * 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255, 249, 228, ${alpha})`;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    // Stars.
    for (const st of starList) {
      const a = (0.5 + 0.5 * Math.sin(t / 300 + st.tw)) * alpha;
      ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
      ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, TAU); ctx.fill();
    }
  }

  // "Pills delivered" across the top, in a festive script.
  function header(alpha, t) {
    const size = Math.min(w * 0.15, 64);
    const y = h * 0.13;
    const rise = (1 - Math.min(1, t / 600)) * 12;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size}px "${FONT_NAME}", Georgia, serif`;
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255, 215, 120, 0.7)';
    ctx.shadowBlur = 18;
    ctx.lineWidth = Math.max(3, size * 0.09);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(HEADER, w / 2, y + rise);
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    g.addColorStop(0, '#e8283f');
    g.addColorStop(1, '#a50d22');
    ctx.fillStyle = g;
    ctx.fillText(HEADER, w / 2, y + rise);
    ctx.restore();
  }

  function drawTrain(t, gallop) {
    // Harness: one gold line from the sleigh through every reindeer.
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(116, -20);
    reindeerX.forEach((rx, i) => ctx.lineTo(rx + 22, -12 + Math.sin(t / 180 + i) * 3));
    ctx.stroke();
    // Reins from Santa's hands to the nearest reindeer's head.
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(100, -42 + Math.sin(t / 160) * 2);
    ctx.quadraticCurveTo(140, -30, reindeerX[0] + 36, -26 + Math.sin(t / 180) * 3);
    ctx.stroke();

    drawSleigh(ctx);
    drawSanta(ctx, img, Math.sin(t / 160) * 2);
    reindeerX.forEach((rx, i) => {
      drawReindeer(ctx, rx, Math.sin(t / 180 + i) * 3, gallop + i * 0.9, i === reindeerX.length - 1);
    });
  }

  // Reduce Motion: the sleigh appears in the middle and fades, no flying.
  if (reduce) {
    return new Promise((resolve) => {
      const start = performance.now();
      function frame(now) {
        const t = now - start;
        const p = t / 2200;
        if (p >= 1) { canvas.remove(); resolve(); return; }
        const a = Math.sin(Math.PI * p);
        sky(a, 0);
        header(a, 600);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(w / 2 - (TRAIN * s) / 2, h * 0.55);
        ctx.scale(s, s);
        drawTrain(0, 0);
        ctx.restore();
        ctx.globalAlpha = 1;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  return new Promise((resolve) => {
    const start = performance.now();
    let last = start;
    function frame(now) {
      const t = now - start;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (t >= duration) { canvas.remove(); resolve(); return; }

      const alpha = Math.min(1, t / 350) * Math.max(0, Math.min(1, (duration - t) / 450));
      sky(alpha, t);

      // Snow.
      for (const f of snow) {
        f.y += f.v * dt;
        if (f.y > 1.05) { f.y = -0.05; f.x = rnd(0, 1); }
        const x = f.x * w + Math.sin(t / 700 + f.sway) * 10;
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * alpha})`;
        ctx.beginPath(); ctx.arc(x, f.y * h, f.r, 0, TAU); ctx.fill();
      }

      header(alpha, t);

      // Path: in from the lower left, climbing gently, out at the upper right.
      const travel = duration - 400;
      const p = Math.min(1, t / travel);
      const startX = -TRAIN * s - 30;
      const endX = w + 30;
      const ox = startX + (endX - startX) * p;
      const oy = h * (0.66 - 0.3 * p) + Math.sin(p * Math.PI * 3) * 10 * s;
      const tilt = -0.12 + Math.cos(p * Math.PI * 3) * 0.04;

      // Magic dust from the back of the sleigh.
      const backX = ox + 6 * s * Math.cos(tilt) - 16 * s * Math.sin(tilt);
      const backY = oy + 6 * s * Math.sin(tilt) + 16 * s * Math.cos(tilt);
      for (let i = 0; i < 3; i++) {
        sparkles.push({ x: backX + rnd(-4, 4), y: backY + rnd(-6, 6), vx: rnd(-30, -10), vy: rnd(-10, 25), life: 1, r: rnd(1, 2.6) });
      }
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.life -= dt * 1.1;
        if (sp.life <= 0) { sparkles.splice(i, 1); continue; }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        ctx.fillStyle = `rgba(255, ${200 + Math.round(55 * sp.life)}, 120, ${sp.life * alpha})`;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * (0.5 + sp.life), 0, TAU); ctx.fill();
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ox, oy);
      ctx.rotate(tilt);
      ctx.scale(s, s);
      drawTrain(t, t / 90);
      ctx.restore();
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
