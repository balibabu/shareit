import QRCode from 'qrcode';
import jsQR from 'jsqr';

export function drawQr(canvas, text) {
  return QRCode.toCanvas(canvas, text, { errorCorrectionLevel: 'M', margin: 4, width: 480 }).then(() => {
    canvas.style.width = '';
    canvas.style.height = '';
  });
}

export async function scanCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 1280 } },
  });
  video.srcObject = stream;
  await video.play();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let cancel = () => {};
  const result = new Promise((resolve) => {
    let stopped = false;
    const finish = (value) => {
      if (stopped) return;
      stopped = true;
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      resolve(value);
    };
    cancel = () => finish(null);
    const tick = () => {
      if (stopped) return;
      if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth) {
        const width = Math.min(video.videoWidth, 640);
        canvas.width = width;
        canvas.height = Math.round((video.videoHeight * width) / video.videoWidth);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
        if (code) {
          finish(code.data);
          return;
        }
      }
      setTimeout(tick, 120);
    };
    tick();
  });
  return { result, cancel };
}
