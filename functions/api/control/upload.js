import { jsonResponse, requireOwner, verifyCsrf } from '../../_lib/security.js';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

async function sha1Hex(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const configured = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
  return jsonResponse({ configured });
}

export async function onRequestPost({ request, env }) {
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const cloudName = String(env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return jsonResponse({ error: 'Media upload storage is not configured.' }, 500);
  }

  let form;
  try { form = await request.formData(); } catch { return jsonResponse({ error: 'Invalid upload request.' }, 400); }
  const file = form.get('file');
  if (!file || typeof file === 'string') return jsonResponse({ error: 'Image file required.' }, 400);
  if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) {
    return jsonResponse({ error: 'Only JPEG, PNG, WebP, or AVIF images are allowed (SVG/scripts blocked).' }, 400);
  }
  if (file.size > MAX_BYTES) {
    return jsonResponse({ error: 'Image exceeds 5 MB limit.' }, 400);
  }

  const publicId = `clinic_${crypto.randomUUID().replace(/-/g, '')}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = 'clinic_media';
  const sig = await sha1Hex(`folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`);

  const uploadForm = new FormData();
  uploadForm.append('file', file);
  uploadForm.append('api_key', apiKey);
  uploadForm.append('timestamp', timestamp);
  uploadForm.append('folder', folder);
  uploadForm.append('public_id', publicId);
  uploadForm.append('signature', sig);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    body: uploadForm,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.secure_url) {
    return jsonResponse({ error: 'Image upload failed.' }, 502);
  }
  const optimized = data.secure_url.includes('/upload/f_auto')
    ? data.secure_url
    : data.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
  return jsonResponse({ ok: true, url: optimized });
}
