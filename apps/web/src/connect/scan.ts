/* global window, document, navigator */
// Skaner kodu QR na telefonie i tablecie jak w poprzednim projekcie: obraz z aparatu na całym ekranie z X w rogu,
// BarcodeDetector (Android, Chrome), a gdzie go nie ma (iOS) jsQR pobierany dopiero przy skanowaniu.
// Bez dostępu do aparatu: zdjęcie z aparatu albo galerii przez pole pliku.

type Detector = {detect: (src: CanvasImageSource) => Promise<{rawValue: string}[]>};
type DetectorCtor = new (o: {formats: string[]}) => Detector;

async function decodeFrame(canvas: HTMLCanvasElement): Promise<string | null> {
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return null;
  const {default: jsQR} = await import('jsqr');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(img.data, img.width, img.height)?.data ?? null;
}

/** Zdjęcie z pola pliku (zmniejszone do 1500 px). */
async function scanFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return decodeFrame(canvas);
}

export function pickPhoto(): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.hidden = true;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) { resolve(null); return; }
      scanFile(file).then(resolve, () => resolve(null));
    });
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Skanowanie z aparatu do pierwszego kodu. `video` to element podglądu, `signal` przerywa (X albo opuszczenie strony).
 * Zwraca treść kodu, null po przerwaniu; wyjątek, gdy aparat jest niedostępny.
 */
export async function scanCamera(video: HTMLVideoElement, signal: AbortSignal): Promise<string | null> {
  const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
  const stop = () => stream.getTracks().forEach(tr => tr.stop());
  signal.addEventListener('abort', stop, {once: true});
  try {
    video.srcObject = stream;
    await video.play();
    const Ctor = (window as {BarcodeDetector?: DetectorCtor}).BarcodeDetector;
    const detector = Ctor ? new Ctor({formats: ['qr_code']}) : null;
    const canvas = document.createElement('canvas');
    while (!signal.aborted) {
      await new Promise(r => window.requestAnimationFrame(r));
      if (video.readyState < video.HAVE_ENOUGH_DATA) continue;
      let value: string | null = null;
      if (detector) value = (await detector.detect(video).catch(() => []))[0]?.rawValue ?? null;
      else {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d', {willReadFrequently: true})?.drawImage(video, 0, 0);
        value = await decodeFrame(canvas);
      }
      if (value) return value;
    }
    return null;
  } finally {
    stop();
  }
}
