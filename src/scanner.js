// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
import jsQR from 'jsqr';

// Starts the rear camera in `video` and calls onCode(text) once a QR code is read.
// Returns a stop() function. Throws if the camera cannot be opened.
export async function startScanner(video, onCode) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  await video.play();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let running = true;
  let last = 0;

  const tick = (now) => {
    if (!running) return;
    if (now - last > 150 && video.readyState >= 2) {
      last = now;
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code && code.data) { stop(); onCode(code.data); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  function stop() {
    running = false;
    stream.getTracks().forEach((tr) => tr.stop());
    video.srcObject = null;
  }
  return stop;
}

export async function scanImageFile(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return code ? code.data : null;
}
