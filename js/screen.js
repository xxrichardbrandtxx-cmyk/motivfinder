// Zeichnet den sichtbaren Ausschnitt des Kamerabilds selbst auf ein Canvas.
// So gibt es keine iOS-Fehler mit skalierten <video>-Elementen, und Bild + Rahmen passen immer genau.
export function drawScreen(canvas, video, reg) {
  if (!video.videoWidth) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.round(reg.cw * dpr), H = Math.round(reg.ch * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, reg.x * reg.vw, reg.y * reg.vh, reg.w * reg.vw, reg.h * reg.vh, 0, 0, W, H);
}
