# Motivfinder

Live-KI-Kamera-Coach als Web-App fürs iPhone. Erkennt beim Filmen Motive (Objekte + farblich auffällige Details), rahmt sie ein und gibt Live-Tipps zu Bildaufbau, Abstand, Zoom und Neigung.

- Läuft komplett auf dem Gerät (TensorFlow.js COCO-SSD + eigene Saliency-Erkennung), kein Account, keine Kosten.
- Öffnen über https, dann in Safari: Teilen → „Zum Home-Bildschirm“.

Dateien: `js/camera.js` (Kamera/Zoom), `js/detect.js` (Erkennung), `js/coach.js` (Tipps), `js/level.js` (Wasserwaage), `js/overlay.js` (Zeichnen), `js/main.js` (Ablauf).
