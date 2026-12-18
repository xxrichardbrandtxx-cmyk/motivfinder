// Kamera starten, zoomen und Bildbereich berechnen.
export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
  });
  video.srcObject = stream;
  await video.play();
  const track = stream.getVideoTracks()[0];
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  // Bewusst nur Digitalzoom: so bleibt das Bild, in dem die Motive gesucht werden, beim Zoomen gleich
  // und das Motiv geht nicht verloren. (caps.zoom wird absichtlich nicht genutzt.)
  void caps;
  return { track, native: null, digital: 1 };
}

// Nutzt den echten Kamera-Zoom, wenn das Gerät ihn anbietet, sonst Digitalzoom.
export async function setZoom(cam, video, z) {
  if (cam.native && z >= cam.native.min && z <= cam.native.max) {
    try {
      await cam.track.applyConstraints({ advanced: [{ zoom: z }] });
      cam.digital = 1;
      return;
    } catch { /* weiter mit Digitalzoom */ }
  }
  cam.digital = z; // Digitalzoom: es wird nur ein kleinerer Ausschnitt gezeichnet
}

// Welcher Teil des Videobilds ist im Sucher sichtbar? (object-fit: cover + Digitalzoom)
export function visibleRegion(video, el, digital, pan = { x: 0.5, y: 0.5 }) {
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const cw = el.clientWidth, ch = el.clientHeight;
  const s = Math.max(cw / vw, ch / vh) * digital;
  const w = cw / (vw * s), h = ch / (vh * s);
  const cl = (v, m) => Math.min(Math.max(v, 0), Math.max(0, m));
  return { x: cl(pan.x - w / 2, 1 - w), y: cl(pan.y - h / 2, 1 - h), w, h, vw, vh, cw, ch };
}
