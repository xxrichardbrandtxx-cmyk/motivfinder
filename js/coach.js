// Gibt Live-Anweisungen anhand von Motivposition, Größe und Neigung.
// Grün ("Perfekt") wird es, sobald das Motiv ganz im Bild, groß genug und das Handy gerade ist.
// Die Position ist nur ein Tipp, kein Muss.
const THIRDS = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
let target = null;

export function resetCoach() { target = null; }

// sub.box: Motiv in Sucher-Koordinaten (0..1), tilt: Grad oder null, zoom: aktueller Zoom (99 = Auto-Zoom aktiv)
export function coach(sub, tilt, zoom) {
  if (!sub) { target = null; return { msg: "Kein klares Motiv hier – schwenk langsam weiter", good: false, target: null }; }
  const b = sub.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2, area = b.w * b.h;

  // Zielpunkt (für den Auto-Zoom): nächster Drittel-Punkt, mit Trägheit; große Motive mittig
  const near = THIRDS.reduce((p, t) => (Math.hypot(t[0] - cx, t[1] - cy) < Math.hypot(p[0] - cx, p[1] - cy) ? t : p));
  if (!target || Math.hypot(target[0] - cx, target[1] - cy) > Math.hypot(near[0] - cx, near[1] - cy) + 0.15) target = near;
  const t = area > 0.3 ? [0.5, 0.5] : target;
  const out = (msg, good = false) => ({ msg, good, target: { x: t[0], y: t[1] } });

  if (tilt != null && Math.abs(tilt) > 4) return out("Halte das Handy etwas gerader");
  if (area < 0.7) {
    const e = 0.005;
    if (b.x < e) return out(`${sub.label} ist angeschnitten – schwenk etwas nach links`);
    if (b.x + b.w > 1 - e) return out(`${sub.label} ist angeschnitten – schwenk etwas nach rechts`);
    if (b.y < e) return out(`${sub.label} ist angeschnitten – Kamera etwas höher`);
    if (b.y + b.h > 1 - e) return out(`${sub.label} ist angeschnitten – Kamera etwas tiefer`);
  }
  if (area < 0.02) return out(zoom < 99 ? "Zu klein – tippe auf Auto-Zoom oder geh näher ran" : "Geh noch näher an das Motiv ran");
  if (area > 0.75) return out("Geh einen Schritt zurück");

  // Nur wenn das Motiv sehr ungünstig sitzt, einen Hinweis geben – trotzdem grün
  const dx = t[0] - cx, dy = t[1] - cy;
  if (Math.hypot(dx, dy) > 0.28) {
    const hint = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "schwenk etwas nach links" : "schwenk etwas nach rechts") : (dy > 0 ? "Kamera etwas höher" : "Kamera etwas tiefer");
    return out(`Gut! Noch schöner: ${hint}`, true);
  }
  return out("Perfekt – jetzt auslösen!", true);
}
