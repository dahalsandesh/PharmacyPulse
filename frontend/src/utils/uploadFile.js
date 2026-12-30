import { toast } from 'react-hot-toast';
import api from '@/services/api';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function formatBytes(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Uploads an image (PNG/JPG/WebP) or PDF (up to 5 MB) to Cloudflare R2 via /api/uploads/image.
 * Falls back to inline base64 (<= 200 KB) only for images when allowBase64Fallback is true.
 */
export function uploadFileToR2(file, { folder = 'general', allowPdf = false, allowBase64Fallback = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);

    if (!ALLOWED_TYPES.has(file.type) || (!allowPdf && file.type === 'application/pdf')) {
      const msg = allowPdf ? 'Use PNG, JPG, WebP, or PDF.' : 'Use a PNG, JPG, or WebP image.';
      toast.error(msg);
      return reject(new Error(msg));
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      const msg = 'File must be 5 MB or smaller.';
      toast.error(msg);
      return reject(new Error(msg));
    }

    const reader = new FileReader();
    reader.onerror = () => {
      toast.error('Could not read file.');
      reject(new Error('File read error'));
    };
    reader.onload = async () => {
      const dataUrl = reader.result;
      try {
        const res = await api.post('/uploads/image', { dataUrl, folder });
        if (res?.data?.url) {
          return resolve({ url: res.data.url, key: res.data.key, name: file.name });
        }
        throw new Error('Upload response missing URL');
      } catch (err) {
        if (allowBase64Fallback && file.type !== 'application/pdf' && file.size <= 200 * 1024) {
          return resolve({ url: dataUrl, key: '', name: file.name, fallback: true });
        }
        const msg = err?.message || 'Cloud upload failed. Try a smaller file.';
        toast.error(msg);
        return reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}
