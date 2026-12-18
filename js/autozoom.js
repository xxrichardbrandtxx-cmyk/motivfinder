// Auto-Zoom: zoomt weich auf das Motiv, setzt es auf eine Drittel-Linie und führt den Ausschnitt nach.
const MAX_ZOOM = 4;      // darüber wird das Bild zu unscharf
const FILL = 0.22;       // Motiv soll ca. 22 % der Bildfläche füllen
const DURATION = 650;    // ms für die Zoom-Animation

export function createAutoZoom() {
  const s = { on: false, anim: null, pan: { x: 0.5, y: 0.5 } };
  const ease = p => 1 - (1 - p) ** 3;

  // Ziel-Zoom, damit das Motiv gut ins Bild passt. base = sichtbarer Bereich bei 1x.
  function targetZoom(box, base) {
    let z = Math.sqrt((FILL * base.w * base.h) / (box.w * box.h));
    z = Math.min(z, (0.75 * base.w) / box.w, (0.75 * base.h) / box.h);
    return Math.max(1, Math.min(MAX_ZOOM, z));
  }

  return {
    get on() { return s.on; },
    get pan() { return s.pan; },

    start(cam, box, base, now) {
      s.on = true;
      s.anim = { from: cam.digital, to: targetZoom(box, base), t0: now };
    },
    stop(cam, now) {
      s.on = false;
      s.anim = { from: cam.digital, to: 1, t0: now };
    },
    reset(cam) { s.on = false; s.anim = null; s.pan = { x: 0.5, y: 0.5 }; cam.digital = 1; },

    // Pro Bild aufrufen. box: Motiv in Video-Koordinaten, target: Drittel-Punkt im Sucher (0..1)
    step(cam, box, target, base, now) {
      if (s.anim) {
        const p = Math.min(1, (now - s.anim.t0) / DURATION);
        cam.digital = s.anim.from + (s.anim.to - s.anim.from) * ease(p);
        if (p >= 1) s.anim = null;
      }
      let ideal = { x: 0.5, y: 0.5 };
      if (s.on && box) {
        const w = base.w / cam.digital, h = base.h / cam.digital;
        const t = target || { x: 0.5, y: 0.5 };
        ideal = { x: box.x + box.w / 2 - t.x * w + w / 2, y: box.y + box.h / 2 - t.y * h + h / 2 };
      }
      const k = s.on ? 0.1 : 0.18; // weich nachführen
      s.pan = { x: s.pan.x + (ideal.x - s.pan.x) * k, y: s.pan.y + (ideal.y - s.pan.y) * k };
    },
  };
}
