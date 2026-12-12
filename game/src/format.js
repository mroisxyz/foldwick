// Small formatting helpers shared by the HUD and the screens: a clock with tenths, thousands
// separators and the ordinal names of floors.

export function pad2(value) {
  return value < 10 ? `0${value}` : String(value);
}

/** Seconds as m:ss.t, or h:mm:ss.t once a run passes an hour. */
export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const tenths = Math.floor((total * 10) % 10);
  const whole = Math.floor(total);
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}.${tenths}`;
  return `${m}:${pad2(s)}.${tenths}`;
}

export function formatNumber(value) {
  return Math.round(value).toLocaleString('en-US');
}

export function formatSigned(value) {
  const n = Math.round(value);
  return n >= 0 ? `+${formatNumber(n)}` : formatNumber(n);
}

export function percent(part, whole) {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

const SEED_ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** A short, human-copyable code for a run seed: seven base-32 characters, split 3-4. */
export function seedCode(seed) {
  let n = seed >>> 0;
  let out = '';
  for (let i = 0; i < 7; i += 1) {
    out = SEED_ALPHABET[n % 32] + out;
    n = Math.floor(n / 32);
  }
  return `${out.slice(0, 3)}-${out.slice(3)}`;
}
