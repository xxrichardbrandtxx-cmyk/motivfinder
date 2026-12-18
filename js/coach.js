// Gibt Live-Anweisungen anhand von Motivposition, Größe und Neigung.
const THIRDS = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
let target = null;

export function resetCoach() { target = null; }

// box: Motiv in Sucher-Koordinaten (0..1), tilt: Grad oder null, zoom: aktueller Zoom
export function coach(sub, tilt, zoom) {
  if (!sub) { target = null; return { msg: "Kein klares Motiv hier – schwenk langsam weiter", good: false, target: null }; }
  const b = sub.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2, area = b.w * b.h;

  // Zielpunkt auf einer Drittel-Linie, mit etwas Trägheit damit er nicht springt
  const near = THIRDS.reduce((p, t) => (Math.hypot(t[0] - cx, t[1] - cy) < Math.hypot(p[0] - cx, p[1] - cy) ? t : p));
  if (!target || Math.hypot(target[0] - cx, target[1] - cy) > Math.hypot(near[0] - cx, near[1] - cy) + 0.12) target = near;
  // Große Motive dürfen mittig sein
  const t = area > 0.3 ? [0.5, Math.min(target[1], 0.5)] : target;
  const out = (msg, good = false) => ({ msg, good, target: { x: t[0], y: t[1] } });

  if (tilt != null && Math.abs(tilt) > 2.5) return out("Halte das Handy gerade");
  if (area < 0.7) {
    if (b.x < 0.01) return out(`${sub.label} wird angeschnitten – schwenk nach links`);
    if (b.x + b.w > 0.99) return out(`${sub.label} wird angeschnitten – schwenk nach rechts`);
    if (b.y < 0.01) return out(`${sub.label} wird angeschnitten – neig die Kamera nach oben`);
    if (b.y + b.h > 0.99) return out(`${sub.label} wird angeschnitten – neig die Kamera nach unten`);
  }
  if (area < 0.035) return out(zoom < 4 ? `Zu klein – tippe auf ${zoom * 2}x oder geh näher ran` : "Geh näher an das Motiv ran");
  if (area > 0.6) return out("Geh einen Schritt zurück");

  const dx = t[0] - cx, dy = t[1] - cy;
  if (Math.abs(dx) > 0.07 || Math.abs(dy) > 0.07) {
    if (Math.abs(dx) >= Math.abs(dy)) return out(dx > 0 ? "Schwenk ein Stück nach links" : "Schwenk ein Stück nach rechts");
    return out(dy > 0 ? "Neig die Kamera etwas nach oben" : "Neig die Kamera etwas nach unten");
  }
  return out("Perfekt – jetzt auslösen!", true);
}
