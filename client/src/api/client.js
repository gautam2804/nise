const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getStoredToken() {
  return localStorage.getItem('nise_token');
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('nise_token', token);
  else localStorage.removeItem('nise_token');
}

export function getDeviceFingerprint() {
  let fp = localStorage.getItem('nise_device_fp');
  if (!fp) {
    fp = `nise_dev_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    localStorage.setItem('nise_device_fp', fp);
  }
  return fp;
}

export function getDeviceType() {
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet|Nexus 7|Nexus 10/i.test(ua)) return 'Tablet';
  if (/Android|iPhone|Mobile/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

export function getDeviceHardwareSig() {
  const ua = navigator.userAgent || '';
  const platform = (navigator.platform || 'unknown').trim();
  const cores = String(navigator.hardwareConcurrency || '0');
  const devType = getDeviceType();
  let browserFamily = 'Other';
  if (/Edg\//i.test(ua)) browserFamily = 'Edge';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browserFamily = 'Chrome';
  else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) browserFamily = 'Firefox';
  else if (/Safari\//i.test(ua)) browserFamily = 'Safari';
  return `${platform}|${devType}|${cores}|${browserFamily}`;
}

export function getDeviceLabel() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Chrome / Browser (Android Mobile)';
  if (/iPhone/i.test(ua)) return 'Safari / Browser (iPhone)';
  if (/iPad/i.test(ua)) return 'Safari / Browser (iPad Tablet)';
  if (/Edg/i.test(ua)) return 'Microsoft Edge (Desktop)';
  if (/Chrome/i.test(ua)) return 'Google Chrome (Desktop)';
  if (/Firefox/i.test(ua)) return 'Firefox (Desktop)';
  if (/Macintosh/i.test(ua)) return 'Safari (Mac Desktop)';
  return `Web Browser (${getDeviceType()})`;
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'X-Device-Fingerprint': getDeviceFingerprint(),
    'X-Device-Hw': getDeviceHardwareSig(),
    ...(options.headers || {})
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  if (options.rawResponse) {
    if (!res.ok) {
      let msg = 'Request failed';
      try {
        const j = await res.json();
        msg = j.error || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data?.code === 'SESSION_REVOKED') {
      setStoredToken(null);
    }
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export { API_BASE };
