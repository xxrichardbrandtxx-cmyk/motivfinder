// Hauptlogik: Kamera, Erkennungs-Schleife, Motiv verfolgen, Tipps, Auslösen.
import { startCamera, setZoom, visibleRegion } from "./camera.js?v=6";
import { loadModel, detectObjects, saliency } from "./detect.js?v=6";
import { requestMotion, startLevel } from "./level.js?v=6";
import { coach, resetCoach } from "./coach.js?v=6";
import { drawOverlay } from "./overlay.js?v=6";
import { drawScreen } from "./screen.js?v=6";
import { createAutoZoom } from "./autozoom.js?v=6";

{
  const $ = id => document.getElementById(id);
  const video = $("video"), finder = $("finder"), canvas = $("overlay");
  const ZOOMS = [1, 2, 4];
  const az = createAutoZoom();
  const regNow = () => visibleRegion(video, finder, st.cam?.digital || 1, az.pan);

  const st = {
    cam: null, zoom: 1, tilt: null, showLevel: true,
    cands: [], locked: null, lostAt: 0, disp: null, tip: null, lastHint: 0, shot: null,
  };

  const status = t => { $("status").textContent = t; $("aiState").textContent = t; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const area = b => b.w * b.h;
  function iou(a, b) {
    const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const i = x * y; return i / (area(a) + area(b) - i || 1);
  }

  // Video-Koordinaten -> Sucher-Koordinaten (abgeschnitten auf 0..1)
  function toView(box, reg) {
    let x0 = (box.x - reg.x) / reg.w, y0 = (box.y - reg.y) / reg.h;
    let x1 = (box.x + box.w - reg.x) / reg.w, y1 = (box.y + box.h - reg.y) / reg.h;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  // ---------- Motiv wählen und verfolgen ----------
  function pickBest(cands) {
    const objs = cands.filter(c => c.kind === "obj" && c.score > 0.62)
      .sort((a, b) => b.score * (0.5 + Math.sqrt(area(b.box))) - a.score * (0.5 + Math.sqrt(area(a.box))));
    return objs[0] || cands.find(c => c.kind === "sal") || null;
  }

  // Gleiches Motiv? (überlappt, oder gleiche Art und Mitte nah beieinander)
  const center = b => [b.x + b.w / 2, b.y + b.h / 2];
  function same(a, b) {
    if (iou(a.box, b.box) > 0.25) return true;
    const [ax, ay] = center(a.box), [bx, by] = center(b.box);
    return a.kind === b.kind && Math.hypot(ax - bx, ay - by) < 0.15;
  }

  let pending = null; // Kandidat, der sich erst bestätigen muss
  function track(cands, localSal) {
    st.cands = cands;
    const now = performance.now();
    if (st.locked) {
      // Farb-Motive werden gezielt in ihrer Umgebung verfolgt, Objekte über die Überlappung
      const hit = st.locked.kind === "sal" ? localSal : cands.find(c => same(c, st.locked));
      if (hit) { st.locked = { ...hit, manual: st.locked.manual }; st.lostAt = 0; return; }
      if (!st.lostAt) st.lostAt = now;
      if (now - st.lostAt < (st.locked.manual ? 4000 : 2500)) return; // Motiv kurz weg? festhalten
      st.locked = null; st.disp = null;
    }
    // Neues Motiv erst nehmen, wenn es ~0,8 s stabil an derselben Stelle ist
    const best = pickBest(cands);
    if (!best) { pending = null; return; }
    if (pending && same(best, pending.c)) {
      pending.c = best;
      if (now - pending.since > 800) { st.locked = { ...best }; pending = null; resetCoach(); }
    } else pending = { c: best, since: now };
  }

  // Zwei getrennte Schleifen: Farberkennung läuft sofort, Objekterkennung sobald die KI bereit ist.
  let objs = [], sal = null, modelReady = false;
  const live = () => video.readyState >= 2 && $("viewer").hidden;
  async function salLoop() {
    for (;;) {
      if (live()) {
        let r = { global: null, local: null };
        try { r = saliency(video, st.locked?.kind === "sal" ? st.locked : null); } catch { /* weiter */ }
        sal = r.global;
        track(sal ? [...objs, sal] : objs, r.local);
      }
      await sleep(150);
    }
  }
  async function objLoop() {
    for (;;) {
      if (modelReady && live()) { try { objs = await detectObjects(video); } catch { objs = []; } }
      await sleep(modelReady ? 100 : 500);
    }
  }
  async function bootModel() {
    try {
      const be = await loadModel(t => status(t));
      modelReady = true;
      status(be === "cpu" ? "KI bereit (langsamer Modus)" : "KI bereit");
      setTimeout(() => status(""), 2500);
    } catch (e) {
      status("Nur Farb-Erkennung: " + (e?.message || "KI-Fehler"));
    }
  }

  // ---------- Zeichnen + Tipps ----------
  function frame() {
    const now0 = performance.now();
    if (st.cam) az.step(st.cam, st.locked?.box, st.tip?.target, visibleRegion(video, finder, 1), now0);
    const reg = regNow();
    drawScreen($("screen"), video, reg);
    let subject = null;
    if (st.locked) {
      const vb = toView(st.locked.box, reg);
      if (vb) {
        st.disp = st.disp && st.disp.label === st.locked.label
          ? { label: st.locked.label, box: lerp(st.disp.box, vb, 0.15) }
          : { label: st.locked.label, box: vb };
        subject = st.disp;
      }
    } else st.disp = null;

    const others = st.cands.filter(c => c !== st.locked && !(st.locked && iou(c.box, st.locked.box) > 0.5))
      .map(c => ({ label: c.label, box: toView(c.box, reg) })).filter(c => c.box).slice(0, 3);

    st.tip = coach(subject, st.showLevel ? st.tilt : null, az.on ? 99 : st.zoom);
    // Motiv ist festgelegt, aber gerade außerhalb des Ausschnitts (z. B. nach dem Zoomen): Richtung sagen
    if (st.locked && !subject) {
      const b = st.locked.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const dx = cx - (reg.x + reg.w / 2), dy = cy - (reg.y + reg.h / 2);
      const dir = Math.abs(dx) / reg.w >= Math.abs(dy) / reg.h ? (dx > 0 ? "nach rechts" : "nach links") : (dy > 0 ? "nach unten" : "nach oben");
      st.tip = { msg: `${st.locked.label} ist außerhalb – schwenk ${dir} oder tippe auf Auto-Zoom`, good: false, target: null };
    }
    const ab = $("autoBtn");
    if (ab) {
      ab.hidden = !st.locked && !az.on;
      ab.textContent = az.on ? `Auto ${st.cam.digital.toFixed(1)}x ✕` : "Auto-Zoom";
      ab.setAttribute("aria-pressed", String(az.on));
    }
    drawOverlay(canvas, { subject, others, tip: st.tip, tilt: st.tilt, showLevel: st.showLevel });
    st.others = others;

    const now = performance.now();
    if (now - st.lastHint > 600 || st.tip.good) {
      const h = $("hint");
      if (h.textContent !== st.tip.msg) { h.textContent = st.tip.msg; st.lastHint = now; }
      h.classList.toggle("good", st.tip.good);
      $("shutter").classList.toggle("ready", st.tip.good);
    }
    requestAnimationFrame(frame);
  }
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });

  // ---------- Zoom ----------
  function drawZooms() {
    $("zooms").innerHTML = "";
    for (const z of ZOOMS) {
      const b = document.createElement("button");
      b.textContent = z + "x"; b.setAttribute("aria-pressed", String(!az.on && z === st.zoom));
      b.addEventListener("click", async () => { az.reset(st.cam); st.zoom = z; await setZoom(st.cam, video, z); drawZooms(); });
      $("zooms").appendChild(b);
    }
    const a = document.createElement("button");
    a.id = "autoBtn"; a.className = "auto"; a.hidden = true; a.textContent = "Auto-Zoom";
    a.addEventListener("click", toggleAuto);
    $("zooms").appendChild(a);
  }

  async function toggleAuto() {
    const now = performance.now();
    if (az.on) { az.stop(st.cam, now); st.zoom = 1; drawZooms(); return; }
    if (!st.locked) return;
    if (st.zoom !== 1) { st.zoom = 1; await setZoom(st.cam, video, 1); } // echten Kamera-Zoom zurücksetzen
    az.start(st.cam, st.locked.box, visibleRegion(video, finder, 1), now);
    st.locked.manual = true; // Motiv beim Auto-Zoom länger festhalten
    resetCoach(); drawZooms();
  }

  // ---------- Auslösen ----------
  function capture() {
    if (!video.videoWidth) return;
    const reg = regNow();
    const sx = reg.x * reg.vw, sy = reg.y * reg.vh, sw = reg.w * reg.vw, sh = reg.h * reg.vh;
    const c = document.createElement("canvas");
    c.width = Math.round(sw); c.height = Math.round(sh);
    c.getContext("2d").drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
    $("flash").classList.add("on"); setTimeout(() => $("flash").classList.remove("on"), 60);
    c.toBlob(b => {
      if (!b) return;
      if (st.shot) URL.revokeObjectURL(st.shot.url);
      st.shot = { blob: b, url: URL.createObjectURL(b) };
      $("thumb").style.backgroundImage = `url(${st.shot.url})`;
    }, "image/jpeg", 0.92);
  }

  async function shareShot() {
    if (!st.shot) return;
    const file = new File([st.shot.blob], `motivfinder-${Date.now()}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch { /* abgebrochen */ }
    } else {
      const a = document.createElement("a"); a.href = st.shot.url; a.download = file.name; a.click();
    }
  }

  // ---------- Start ----------
  async function start() {
    $("startErr").textContent = "";
    const motionOk = await requestMotion();
    try {
      st.cam = await startCamera(video);
    } catch (e) {
      $("startErr").textContent = location.protocol !== "https:" && location.hostname !== "localhost"
        ? "Die Kamera geht nur über https://. Öffne die App über ihren https-Link."
        : "Kein Kamerazugriff. Erlaube die Kamera in den Einstellungen (Safari → Kamera).";
      return;
    }
    $("start").hidden = true;
    if (motionOk) startLevel(a => (st.tilt = a)); else $("levelBtn").classList.add("off");
    drawZooms();
    requestAnimationFrame(frame);
    salLoop(); objLoop();
  }
  bootModel(); // KI schon laden, während der Startbildschirm zu sehen ist

  $("startBtn").addEventListener("click", start);
  $("shutter").addEventListener("click", capture);
  $("scan").addEventListener("click", () => {
    const s = $("scan"); s.classList.remove("spin"); void s.offsetWidth; s.classList.add("spin");
    // nächstes Motiv nehmen, das nicht das aktuelle ist
    const next = st.cands.find(c => !st.locked || iou(c.box, st.locked.box) < 0.3);
    const n2 = next || pickBest(st.cands); st.locked = n2 ? { ...n2, manual: true } : null; st.disp = null; resetCoach();
  });
  finder.addEventListener("click", e => {
    const r = finder.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    const reg = regNow();
    const hit = st.cands.map(c => ({ c, b: toView(c.box, reg) }))
      .filter(o => o.b && px >= o.b.x && px <= o.b.x + o.b.w && py >= o.b.y && py <= o.b.y + o.b.h)
      .sort((a, b) => area(a.b) - area(b.b))[0];
    if (hit) { st.locked = { ...hit.c, manual: true }; st.disp = null; resetCoach(); }
  });
  $("levelBtn").addEventListener("click", () => { st.showLevel = !st.showLevel; $("levelBtn").classList.toggle("off", !st.showLevel); });
  $("thumb").addEventListener("click", () => { if (!st.shot) return; $("shot").src = st.shot.url; $("viewer").hidden = false; });
  $("closeV").addEventListener("click", () => ($("viewer").hidden = true));
  $("shareV").addEventListener("click", shareShot);
}
