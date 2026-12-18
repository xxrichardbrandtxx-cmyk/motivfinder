// Zeichnet Raster, Wasserwaage, Motivrahmen, Beschriftung und Zielpunkt.
const ACC = "#ffd60a", OK = "#34d399";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function pill(ctx, text, x, y, W, H) {
  ctx.font = "600 14px -apple-system, system-ui, sans-serif";
  const w = ctx.measureText(text).width + 24, h = 30;
  const px = Math.min(Math.max(x, 6), W - w - 6), py = Math.min(Math.max(y, 6), H - h - 6);
  ctx.fillStyle = "rgba(20,20,22,.85)"; rr(ctx, px, py, w, h, 15); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(text, px + 12, py + h / 2);
}

// s: { subject, others[], tip, tilt, showLevel } – alle Boxen in Sucher-Koordinaten 0..1
export function drawOverlay(canvas, s) {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Raster
  ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1; ctx.beginPath();
  for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); }
  ctx.stroke();

  // Wasserwaage
  if (s.showLevel && s.tilt != null) {
    const ok = Math.abs(s.tilt) < 1;
    ctx.save(); ctx.translate(W / 2, H / 2);
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-W * 0.22, 0); ctx.lineTo(-W * 0.14, 0); ctx.moveTo(W * 0.14, 0); ctx.lineTo(W * 0.22, 0); ctx.stroke();
    ctx.rotate((-s.tilt * Math.PI) / 180);
    ctx.strokeStyle = ok ? OK : ACC; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-W * 0.12, 0); ctx.lineTo(W * 0.12, 0); ctx.stroke();
    ctx.restore();
  }

  // andere Kandidaten (antippbar)
  ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 5]);
  for (const o of s.others) { const b = o.box; rr(ctx, b.x * W, b.y * H, b.w * W, b.h * H, 8); ctx.stroke(); }
  ctx.setLineDash([]);

  const sub = s.subject;
  if (!sub) return;
  const b = sub.box, col = s.tip?.good ? OK : ACC;
  const cx = (b.x + b.w / 2) * W, cy = (b.y + b.h / 2) * H;

  // Zielpunkt + gestrichelte Linie dorthin
  if (s.tip?.target && !s.tip.good) {
    const tx = s.tip.target.x * W, ty = s.tip.target.y * H;
    ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(tx, ty, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 14, ty); ctx.lineTo(tx + 14, ty); ctx.moveTo(tx, ty - 14); ctx.lineTo(tx, ty + 14); ctx.stroke();
  }

  ctx.strokeStyle = col; ctx.lineWidth = 3;
  rr(ctx, b.x * W, b.y * H, b.w * W, b.h * H, Math.min(b.w * W, b.h * H) * 0.1);
  ctx.stroke();
  pill(ctx, sub.label, b.x * W, (b.y + b.h) * H + 8, W, H);
}
