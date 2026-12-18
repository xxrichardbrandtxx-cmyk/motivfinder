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
  return { track, native: caps.zoom ? { min: caps.zoom.min, max: caps.zoom.max } : null, digital: 1 };
}

// Nutzt den echten Kamera-Zoom, wenn das Gerät ihn anbietet, sonst Digitalzoom.
export async function setZoom(cam, video, z) {
  if (cam.native && z >= cam.native.min && z <= cam.native.max) {
    try {
      await cam.track.applyConstraints({ advanced: [{ zoom: z }] });
      cam.digital = 1; video.style.transform = "";
      return;
    } catch { /* weiter mit Digitalzoom */ }
  }
  cam.digital = z;
  video.style.transform = z === 1 ? "" : `scale(${z})`;
}

// Welcher Teil des Videobilds ist im Sucher sichtbar? (object-fit: cover + Digitalzoom)
export function visibleRegion(video, el, digital) {
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const cw = el.clientWidth, ch = el.clientHeight;
  const s = Math.max(cw / vw, ch / vh) * digital;
  const w = cw / (vw * s), h = ch / (vh * s);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h, vw, vh, cw, ch };
}
