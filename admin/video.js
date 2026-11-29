// Videos cortos para la galería.
// No se recomprimen (en el celular sería lento y poco fiable): se revisa que no sean muy largos
// ni muy pesados, y se saca una imagen de portada para que la galería cargue rápido.

export const MAX_VIDEO_MB = 40;
export const MAX_VIDEO_SECONDS = 30;

const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm', '3gp'];
const TYPE_EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp', 'video/x-m4v': 'm4v' };

const extOfName = (n) => String(n).split('.').pop().toLowerCase();
export const isVideoName = (n) => VIDEO_EXT.includes(extOfName(n));
export const isVideoFile = (f) => String(f.type || '').startsWith('video/') || isVideoName(f.name || '');
/** La portada de 'video-….mp4' se guarda como 'video-….mp4.jpg'. */
export const posterName = (n) => n + '.jpg';

/** Error con un mensaje para mostrar tal cual. */
export class VideoError extends Error {}

function extOf(file) {
  const e = extOfName(file.name || '');
  if (VIDEO_EXT.includes(e)) return e;
  return TYPE_EXT[file.type] || 'mp4';
}

function waitFor(el, event, ms) {
  return new Promise((ok, fail) => {
    const t = setTimeout(() => done(fail, new Error('tiempo agotado')), ms);
    const onOk = () => done(ok);
    const onErr = () => done(fail, new Error('error'));
    function done(fn, arg) {
      clearTimeout(t);
      el.removeEventListener(event, onOk);
      el.removeEventListener('error', onErr);
      fn(arg);
    }
    el.addEventListener(event, onOk);
    el.addEventListener('error', onErr);
  });
}

const toBlob = (canvas) => new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('portada'))), 'image/jpeg', 0.8));

function toBase64(blob) {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => fail(new VideoError('No se pudo leer el video.'));
    r.readAsDataURL(blob);
  });
}

/** Un cuadro del video como JPEG (máx. 960 px). */
async function frame(video) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) throw new Error('sin imagen');
  const k = Math.min(1, 960 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  return toBlob(canvas);
}

/** Portada genérica si el navegador no puede sacar un cuadro del video. */
function placeholder() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, 960, 540);
  ctx.fillStyle = '#d67a2a';
  ctx.beginPath();
  ctx.arc(480, 270, 80, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath();
  ctx.moveTo(455, 225);
  ctx.lineTo(455, 315);
  ctx.lineTo(530, 270);
  ctx.closePath();
  ctx.fill();
  return toBlob(canvas);
}

/** Devuelve { id, kind: 'video', url (portada), base64, poster, ext, duration, bytes } */
export async function prepareVideo(file) {
  const mb = file.size / (1024 * 1024);
  if (mb > MAX_VIDEO_MB) {
    throw new VideoError(
      `El video pesa ${Math.round(mb)} MB y el máximo es ${MAX_VIDEO_MB} MB. Recórtalo en la galería del celular o grábalo en menor calidad (1080p o 720p).`,
    );
  }
  const src = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = src;
  try {
    try {
      await waitFor(video, 'loadedmetadata', 15000);
    } catch {
      throw new VideoError(
        'No se pudo abrir el video. Prueba con un video MP4 (en iPhone: Ajustes → Cámara → Formatos → "Más compatible").',
      );
    }
    const duration = video.duration;
    if (Number.isFinite(duration) && duration > MAX_VIDEO_SECONDS + 0.5) {
      throw new VideoError(
        `El video dura ${Math.round(duration)} segundos y el máximo es ${MAX_VIDEO_SECONDS}. Recórtalo en la galería del celular y vuelve a elegirlo.`,
      );
    }
    let poster = null;
    try {
      video.currentTime = Math.min(1, (Number.isFinite(duration) ? duration : 2) / 2);
      await waitFor(video, 'seeked', 8000);
      poster = await frame(video);
    } catch {
      poster = await placeholder();
    }
    const [base64, posterB64] = await Promise.all([toBase64(file), toBase64(poster)]);
    return {
      id: crypto.randomUUID(),
      kind: 'video',
      url: URL.createObjectURL(poster),
      base64,
      poster: posterB64,
      ext: extOf(file),
      duration: Number.isFinite(duration) ? duration : 0,
      bytes: file.size,
    };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(src);
  }
}

const pad = (n) => String(n).padStart(2, '0');

/** video-AAAAMMDD-HHMMSS-n.mp4 */
export function videoName(index, ext, now = new Date()) {
  const d = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const t = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `video-${d}-${t}-${index + 1}.${ext}`;
}

/** "3 fotos y 1 video" */
export function describe(names) {
  const nv = names.filter(isVideoName).length;
  const np = names.length - nv;
  return [np && (np === 1 ? '1 foto' : np + ' fotos'), nv && (nv === 1 ? '1 video' : nv + ' videos')].filter(Boolean).join(' y ') || 'nada';
}
