import { jsonResponse, requireOwner } from '../../_lib/security.js';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

async function sha1Hex(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function optimizeCloudinaryUrl(url) {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) {
    return url;
  }
  if (url.includes('/upload/f_auto')) return url;
  return url.replace('/upload/', '/upload/f_auto,q_auto/');
}

export async function onRequestGet({ request, env }) {
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const cloudName = String(env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();
  const configured = Boolean(cloudName && apiKey && apiSecret);
  return jsonResponse({
    configured,
    cloud_name: configured ? cloudName : null,
  });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }

  const cloudName = String(env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return jsonResponse(
      {
        error:
          'Cloudinary not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Cloudflare Pages Environment Variables and redeploy.',
      },
      503
    );
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid upload request.' }, 400);
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string') {
    return jsonResponse({ error: 'Please select an image file.' }, 400);
  }

  const fileType = String(file.type || '').toLowerCase();
  if (fileType && !ALLOWED_TYPES.has(fileType)) {
    return jsonResponse(
      { error: 'Only JPG, PNG, WebP, AVIF, or GIF images are allowed.' },
      400
    );
  }

  if (file.size > MAX_BYTES) {
    return jsonResponse({ error: 'Image must be 10 MB or smaller.' }, 400);
  }

  const rawFolder = String(formData.get('folder') || 'dwa-lahore').trim();
  const folder = rawFolder.replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 64) || 'dwa-lahore';
  const timestamp = String(Math.floor(Date.now() / 1000));

  // Cloudinary signed upload string (alphabetical parameter order)
  const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = await sha1Hex(signatureBase);

  const cloudBody = new FormData();
  cloudBody.append('file', file);
  cloudBody.append('api_key', apiKey);
  cloudBody.append('timestamp', timestamp);
  cloudBody.append('folder', folder);
  cloudBody.append('signature', signature);

  let uploadRes;
  try {
    uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: 'POST',
        body: cloudBody,
      }
    );
  } catch {
    return jsonResponse({ error: 'Could not reach Cloudinary. Please try again.' }, 502);
  }

  const result = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || !result.secure_url) {
    return jsonResponse(
      {
        error: result?.error?.message || 'Cloudinary upload failed. Check your API credentials.',
      },
      uploadRes.status >= 400 && uploadRes.status < 600 ? uploadRes.status : 502
    );
  }

  return jsonResponse({
    ok: true,
    url: optimizeCloudinaryUrl(result.secure_url),
    public_id: result.public_id,
    width: result.width,
    height: result.height,
  });
}
