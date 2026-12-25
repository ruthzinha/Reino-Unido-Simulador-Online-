export const DEVICE_ID_STORAGE_KEY = 'reino_unido_device_id_v1';
export const MASTER_ADMIN_EMAIL = 'ruthzinha2002@gmail.com';

export const DEVICE_ALREADY_REGISTERED_MESSAGE =
  'Já existe uma conta vinculada a este dispositivo. Para manter a justiça no jogo, é permitida apenas 1 conta por aparelho. Caso já possua uma conta, volte e entre com o seu e-mail cadastrado.';

export function isValidDeviceId(value?: string | null): value is string {
  if (!value || typeof value !== 'string') return false;
  return /^dev_[a-zA-Z0-9]{10,48}$/.test(value.trim());
}

export function sanitizeDeviceId(raw?: string | null): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_]/g, '');
  if (/^dev_[a-zA-Z0-9]{10,48}$/.test(cleaned)) return cleaned;
  return '';
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function buildLightweightFingerprint(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'dev_ssr000000000000';
  }
  const scr = window.screen;
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  const ua = (navigator.userAgent || '').slice(0, 120);
  const parts = [
    scr?.width || 0,
    scr?.height || 0,
    scr?.colorDepth || 0,
    Math.round((window.devicePixelRatio || 1) * 100),
    tz,
    navigator.language || '',
    navigator.platform || '',
    navigator.hardwareConcurrency || 0,
    navigator.maxTouchPoints || 0,
    ua,
  ].join('|');

  const h1 = fnv1aHex(parts, 0x811c9dc5);
  const h2 = fnv1aHex(parts.split('').reverse().join(''), 0x01000193);
  return `dev_${h1}${h2}`;
}

/**
 * Gera ou recupera um identificador curto único do dispositivo.
 * Combina fingerprint leve do aparelho com cache local para evitar leituras desnecessárias.
 */
export function getOrCreateDeviceId(): string {
  const fingerprint = buildLightweightFingerprint();
  if (typeof window === 'undefined') return fingerprint;

  try {
    const saved = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (isValidDeviceId(saved)) {
      return saved.trim();
    }
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, fingerprint);
  } catch {
    // Caso localStorage esteja bloqueado (ex.: aba anônima restrita), usa o fingerprint leve determinístico
  }
  return fingerprint;
}
