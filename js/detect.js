// Motiv-Erkennung direkt auf dem Gerät: Objekte (COCO-SSD) + auffällige Bereiche (Saliency).
const DE = {
  person: "Person", bicycle: "Fahrrad", car: "Auto", motorcycle: "Motorrad", bus: "Bus", truck: "Lkw",
  boat: "Boot", "traffic light": "Ampel", bench: "Bank", bird: "Vogel", cat: "Katze", dog: "Hund",
  horse: "Pferd", sheep: "Schaf", cow: "Kuh", umbrella: "Schirm", backpack: "Rucksack", bottle: "Flasche",
  "wine glass": "Weinglas", cup: "Tasse", bowl: "Schüssel", banana: "Banane", apple: "Apfel",
  orange: "Orange", pizza: "Pizza", cake: "Kuchen", donut: "Donut", sandwich: "Sandwich", chair: "Stuhl",
  couch: "Sofa", "potted plant": "Pflanze", bed: "Bett", "dining table": "Tisch", tv: "Fernseher",
  laptop: "Laptop", "cell phone": "Handy", book: "Buch", clock: "Uhr", vase: "Vase", train: "Zug",
  airplane: "Flugzeug", "fire hydrant": "Hydrant", "stop sign": "Stoppschild", kite: "Drachen",
  skateboard: "Skateboard", surfboard: "Surfbrett", "teddy bear": "Teddy", bear: "Bär", elephant: "Elefant",
  zebra: "Zebra", giraffe: "Giraffe", "sports ball": "Ball", frisbee: "Frisbee", broccoli: "Brokkoli",
};

let model = null;
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what + " dauert zu lange")), ms))]);

// Lädt das Modell. Fällt auf die CPU zurück, wenn WebGL auf dem Gerät streikt.
export async function loadModel(onStep = () => {}) {
  if (!self.tf || !self.cocoSsd) throw new Error("KI-Bibliothek nicht geladen (Internet?)");
  for (const backend of ["webgl", "cpu"]) {
    try {
      onStep(`KI startet (${backend}) …`);
      await self.tf.setBackend(backend); await self.tf.ready();
      onStep("KI-Modell wird geladen …");
      const m = await withTimeout(self.cocoSsd.load({ base: "lite_mobilenet_v2" }), 30000, "Modell laden");
      onStep("KI wärmt auf …");
      const c = document.createElement("canvas"); c.width = c.height = 64;
      await withTimeout(m.detect(c), 20000, "Aufwärmen");
      model = m;
      return backend;
    } catch (e) {
      if (backend === "cpu") throw e;
    }
  }
}

export async function detectObjects(video) {
  if (!model || !video.videoWidth) return [];
  const vw = video.videoWidth, vh = video.videoHeight;
  const res = await model.detect(video, 6, 0.6);
  return res.map(r => {
    const [x, y, w, h] = r.bbox;
    return { kind: "obj", label: DE[r.class] || r.class, score: r.score, box: { x: x / vw, y: y / vh, w: w / vw, h: h / vh } };
  }).filter(o => o.box.w * o.box.h < 0.85 && o.box.w * o.box.h > 0.004);
}

// ---------- Saliency: findet farblich auffällige Stellen (Blüten, Schilder, Licht …) ----------
const small = document.createElement("canvas");
let acc = null; // gemittelte Saliency-Karte über mehrere Frames
const sctx = small.getContext("2d", { willReadFrequently: true });

function colorName(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
  if (sat < 0.22) return mx > 170 ? "Heller Bereich" : "Dunkler Bereich";
  let h;
  if (mx === r) h = ((g - b) / (mx - mn)) % 6; else if (mx === g) h = (b - r) / (mx - mn) + 2; else h = (r - g) / (mx - mn) + 4;
  h = (h * 60 + 360) % 360;
  const names = [[15, "Rotes"], [40, "Oranges"], [70, "Gelbes"], [160, "Grünes"], [200, "Türkises"], [255, "Blaues"], [290, "Lila"], [335, "Pinkes"], [361, "Rotes"]];
  return names.find(n => h < n[0])[1] + " Detail";
}

export function saliency(video, near = null) {
  if (!video.videoWidth) return { global: null, local: null };
  const portrait = video.videoHeight > video.videoWidth;
  const W = portrait ? 48 : 64, H = portrait ? 64 : 48;
  small.width = W; small.height = H;
  sctx.drawImage(video, 0, 0, W, H);
  const px = sctx.getImageData(0, 0, W, H).data;
  const n = W * H, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), S = new Float32Array(n);
  let mL = 0, mA = 0, mB = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    L[i] = (r + g + b) / 3; A[i] = r - g; B[i] = (r + g) / 2 - b;
    mL += L[i]; mA += A[i]; mB += B[i];
  }
  mL /= n; mA /= n; mB /= n;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    S[i] = Math.sqrt(0.4 * (L[i] - mL) ** 2 + (A[i] - mA) ** 2 + (B[i] - mB) ** 2) + 0.35 * sat;
  }
  if (!acc || acc.length !== n) acc = Float32Array.from(S);
  for (let i = 0; i < n; i++) { acc[i] = acc[i] * 0.7 + S[i] * 0.3; S[i] = acc[i]; }
  // Integralbild für schnelle Fenster-Summen
  const I = new Float32Array((W + 1) * (H + 1));
  for (let y = 1; y <= H; y++) {
    let row = 0;
    for (let x = 1; x <= W; x++) { row += S[(y - 1) * W + x - 1]; I[y * (W + 1) + x] = I[(y - 1) * (W + 1) + x] + row; }
  }
  const sum = (x0, y0, x1, y1) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    return { s: I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0], a: Math.max(1, (x1 - x0) * (y1 - y0)) };
  };
  const m = Math.min(W, H);
  const winScore = (x, y, w, h) => {
    const inn = sum(x, y, x + w, y + h);
    const pw = Math.round(w * 0.35), ph = Math.round(h * 0.35);
    const out = sum(x - pw, y - ph, x + w + pw, y + h + ph);
    const ring = (out.s - inn.s) / Math.max(1, out.a - inn.a);
    return { score: inn.s / inn.a - ring, ratio: (inn.s / inn.a) / Math.max(1, ring) };
  };
  const colorOf = (x, y, w, h) => {
    let r = 0, g = 0, b = 0, c = 0;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const j = yy * W + xx, i = j * 4, wt = S[j] * S[j] + 1e-3; r += px[i] * wt; g += px[i + 1] * wt; b += px[i + 2] * wt; c += wt;
    }
    return [r / c, g / c, b / c];
  };
  const make = (bw, score) => {
    const rgb = colorOf(bw.x, bw.y, bw.w, bw.h);
    return { kind: "sal", label: colorName(...rgb), rgb, score: Math.min(1, score / 80), box: { x: bw.x / W, y: bw.y / H, w: bw.w / W, h: bw.h / H } };
  };
  let meanS = 0; for (let i = 0; i < n; i++) meanS += S[i]; meanS /= n;

  // 1) Verfolgen: in der Nähe des festgelegten Motivs mit ähnlicher Größe und Farbe suchen
  let local = null;
  if (near) {
    const nw = near.box.w * W, nh = near.box.h * H, ncx = (near.box.x + near.box.w / 2) * W, ncy = (near.box.y + near.box.h / 2) * H;
    let bestL = null;
    for (const f of [0.85, 1, 1.18]) {
      const w = Math.max(3, Math.round(nw * f)), h = Math.max(3, Math.round(nh * f));
      const rx = Math.max(2, Math.round(W * 0.14)), ry = Math.max(2, Math.round(H * 0.14));
      for (let y = Math.round(ncy - h / 2 - ry); y <= ncy - h / 2 + ry; y++) for (let x = Math.round(ncx - w / 2 - rx); x <= ncx - w / 2 + rx; x++) {
        if (x < 0 || y < 0 || x + w > W || y + h > H) continue;
        const ws = winScore(x, y, w, h);
        const dist = Math.hypot(x + w / 2 - ncx, y + h / 2 - ncy) / m; // bevorzugt kleine Bewegungen
        const sc = ws.score * (1 - dist * 1.5);
        if (!bestL || sc > bestL.sc) bestL = { sc, ...ws, x, y, w, h };
      }
    }
    if (bestL && bestL.ratio > 1.25 && bestL.score > meanS * 0.25) {
      const cand = make(bestL, bestL.score);
      const cd = Math.hypot(cand.rgb[0] - near.rgb[0], cand.rgb[1] - near.rgb[1], cand.rgb[2] - near.rgb[2]);
      if (cd < 90) { cand.label = near.label; local = cand; } // gleiche Farbe -> gleiches Motiv, Name bleibt
    }
  }

  // 2) Neues Motiv im ganzen Bild suchen
  let best = null;
  for (const f of [0.22, 0.32, 0.45]) for (const k of [0.8, 1.25]) {
    const w = Math.round(f * m * k), h = Math.round(f * m / k);
    for (let y = 0; y + h <= H; y += 2) for (let x = 0; x + w <= W; x += 2) {
      const ws = winScore(x, y, w, h);
      if (!best || ws.score > best.score) best = { ...ws, x, y, w, h };
    }
  }
  // Nur melden, wenn die Stelle deutlich heraussticht (sonst gibt es hier kein echtes Motiv)
  const global = best && best.ratio >= 1.8 && best.score >= Math.max(12, meanS * 0.6) ? make(best, best.score) : null;
  return { global, local };
}
