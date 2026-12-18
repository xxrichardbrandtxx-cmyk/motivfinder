// Wasserwaage über den Beschleunigungssensor (Schwerkraft).
export async function requestMotion() {
  const DM = self.DeviceMotionEvent;
  if (DM && typeof DM.requestPermission === "function") {
    try { return (await DM.requestPermission()) === "granted"; } catch { return false; }
  }
  return !!DM;
}

export function startLevel(onAngle) {
  let a = 0;
  addEventListener("devicemotion", e => {
    const g = e.accelerationIncludingGravity;
    if (!g || g.x == null) return;
    // Handy liegt flach -> keine sinnvolle Neigung
    if (Math.abs(g.z) > 8) { onAngle(null); return; }
    const raw = (Math.atan2(g.x, -g.y) * 180) / Math.PI;
    a = a * 0.8 + raw * 0.2;
    onAngle(a);
  });
}
