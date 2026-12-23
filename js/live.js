// The one place that knows where the camera data comes from.
export const KIOSK = Number(new URLSearchParams(location.search).get('kiosk')) || 2;
const URL_ = `kiosks/${KIOSK}/guests`, KEY = `sf-kiosk-live-${KIOSK}`;

const local = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && { ...d, at: new Date().toISOString() }; } catch { return null; } };

/** Latest camera reading, or null. Never throws and never takes longer than waitMs. */
export async function readLive(waitMs = 400) {
  try {
    const r = await fetch(URL_, { cache: 'no-store', signal: AbortSignal.timeout(waitMs) });
    if (r.status === 204) return null;
    if (r.ok) return await r.json();
    return r.status === 404 ? local() : null; // 404: plain static hosting, no server
  } catch { return local(); } // offline: a test scene saved on this device, if any
}

/** False on plain web hosting: there the test scene lives in this browser only. */
export const hasServer = () => fetch(URL_, { cache: 'no-store', signal: AbortSignal.timeout(2500) }).then((r) => r.ok, () => false);

/** Presenter panel only: put a test scene in place of the cameras. */
export async function writeTest(data) {
  const r = await fetch(URL_, data ? { method: 'POST', body: JSON.stringify({ ...data, confidence: 1, test: true }) } : { method: 'DELETE' }).catch(() => null);
  if (r?.ok) { localStorage.removeItem(KEY); return true; }
  if (data) localStorage.setItem(KEY, JSON.stringify({ kiosk: KIOSK, confidence: 1, ...data })); else localStorage.removeItem(KEY);
  return false;
}
