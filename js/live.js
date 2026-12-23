// The one place that knows where the camera data comes from.
export const KIOSK = Number(new URLSearchParams(location.search).get('kiosk')) || 2;
const URL_ = `kiosks/${KIOSK}/guests`, KEY = `sf-kiosk-live-${KIOSK}`, SEEN = `sf-kiosk-seen-${KIOSK}`;
let server = null, camera = null; // camera: its address, only used on plain web hosting where there is no server of ours

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
/** The test scene picked in this browser. With a camera connected it counts for one guest, and only for 10 minutes. */
const scene = () => { const d = read(KEY); if (!d) return null; if (camera && !(Date.now() - d.set < 600000)) { localStorage.removeItem(KEY); return null; } const { set, ...rest } = d; return { ...rest, at: new Date().toISOString(), source: 'scene' }; };

/** Is there a server of ours? If not, find the camera's address. Runs once when a page opens; it does not ask the camera. */
const ready = fetch(`${URL_}?last`, { cache: 'no-store', signal: AbortSignal.timeout(2500) }).then((r) => r.ok, () => null).then(async (ok) => {
  server = ok ?? null;
  if (server) return;
  camera = await fetch('data/camera.json').then((r) => (r.ok ? r.json() : null)).then((c) => c?.url || null, () => null);
  if (camera) { const l = Object.assign(document.createElement('link'), { rel: 'preconnect', href: new URL(camera).origin, crossOrigin: '' }); document.head.append(l); } // the line is open before the tap
});
export const hasServer = async () => { await ready; return !!server; };

const whole = (v) => v === undefined || (Number.isInteger(v) && v >= 0);
async function askCamera(waitMs) {
  localStorage.removeItem(SEEN); // the last answer was for the guest before
  const r = await fetch(camera.replaceAll('{kiosk}', KIOSK), { cache: 'no-store', signal: AbortSignal.timeout(waitMs) });
  const b = r.ok ? await r.json() : null;
  if (!b || !Number.isInteger(b.guests) || !whole(b.kids) || !whole(b.line)) return null;
  const d = { kiosk: KIOSK, guests: b.guests, kids: b.kids ?? 0, line: b.line ?? 0, confidence: b.confidence ?? 1, at: b.at ?? new Date().toISOString(), source: 'camera' };
  localStorage.setItem(SEEN, JSON.stringify(d));
  return d;
}

/**
 * Camera reading, or null. Never throws and never takes longer than waitMs.
 * The guest's tap calls it plainly and the camera system is asked: by our server, or by this page on plain web hosting.
 * `last` only looks at the newest known reading.
 */
export async function readLive(waitMs = 2300, last = false) {
  try {
    if (server === null) await Promise.race([ready, new Promise((r) => setTimeout(r, waitMs))]);
    if (!server) {
      const s = scene();
      if (s && camera && !last) { localStorage.removeItem(KEY); localStorage.setItem(SEEN, JSON.stringify(s)); } // used up: the next guest gets the camera
      if (s) return s;
      if (last) return read(SEEN);
      if (camera) return await askCamera(waitMs);
      if (server === false) return null;
    }
    const r = await fetch(last ? `${URL_}?last` : URL_, { cache: 'no-store', signal: AbortSignal.timeout(waitMs) });
    return r.status === 200 ? await r.json() : null;
  } catch { return null; }
}

/** Presenter panel only: put a test scene in place of the cameras. */
export async function writeTest(data) {
  // Kept in this browser first, so the choice counts at once even when the network is slow. A server takes over when there is one.
  if (data) localStorage.setItem(KEY, JSON.stringify({ kiosk: KIOSK, confidence: 1, ...data, set: Date.now() })); else localStorage.removeItem(KEY);
  localStorage.removeItem(SEEN);
  if (server === false) return false;
  const r = await fetch(URL_, data ? { method: 'POST', body: JSON.stringify({ ...data, confidence: 1, test: true }) } : { method: 'DELETE' }).catch(() => null);
  if (r?.ok) localStorage.removeItem(KEY);
  return !!r?.ok;
}
