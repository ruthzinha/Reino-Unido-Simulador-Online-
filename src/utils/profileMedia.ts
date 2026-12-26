import type { Citizen } from '../types/game';

export const PROFILE_MEDIA_BACKUP_KEY = 'reino_unido_profile_media_backup_v1';
const INDEXED_DB_NAME = 'reino_unido_media_cache';
const INDEXED_DB_STORE = 'profile_media';

const LEGACY_AVATAR_KEYS = [
  'avatarUrl',
  'avatar_url',
  'photoUrl',
  'photoURL',
  'photo',
  'foto',
  'fotoUrl',
  'foto_url',
  'imagem',
  'imagemUrl',
  'imageUrl',
  'profileImage',
  'profilePicture',
  'profile_image',
  'avatarImg',
  'avatarDataUrl',
] as const;

const LEGACY_COVER_KEYS = [
  'coverUrl',
  'cover_url',
  'cover',
  'banner',
  'bannerUrl',
  'banner_url',
  'capa',
  'capaUrl',
  'capa_url',
  'headerImage',
  'header_image',
  'coverImage',
  'cover_image',
  'bannerImage',
  'banner_image',
] as const;

export interface ProfileMediaEntry {
  avatarUrl?: string;
  coverUrl?: string;
  updatedAt: number;
}

export function isValidProfileImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 900_000) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:image/') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('/assets/') ||
    lower.startsWith('/src/assets/')
  ) {
    return true;
  }
  return false;
}

export function extractLegacyProfileImages(raw: Record<string, unknown> | null | undefined): {
  avatarUrl: string;
  coverUrl: string;
  hadLegacyAvatarField: boolean;
  hadLegacyCoverField: boolean;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      avatarUrl: '',
      coverUrl: '',
      hadLegacyAvatarField: false,
      hadLegacyCoverField: false,
    };
  }

  let avatarUrl = '';
  let avatarSourceKey = '';
  for (const key of LEGACY_AVATAR_KEYS) {
    const val = raw[key];
    if (isValidProfileImageUrl(val)) {
      avatarUrl = val.trim();
      avatarSourceKey = key;
      break;
    }
  }
  if (!avatarUrl && isValidProfileImageUrl(raw.avatar)) {
    avatarUrl = raw.avatar.trim();
    avatarSourceKey = 'avatar';
  }
  if (!avatarUrl && raw.profile && typeof raw.profile === 'object') {
    const nested = extractLegacyProfileImages(raw.profile as Record<string, unknown>);
    if (nested.avatarUrl) {
      avatarUrl = nested.avatarUrl;
      avatarSourceKey = 'profile';
    }
  }

  let coverUrl = '';
  let coverSourceKey = '';
  for (const key of LEGACY_COVER_KEYS) {
    const val = raw[key];
    if (isValidProfileImageUrl(val)) {
      coverUrl = val.trim();
      coverSourceKey = key;
      break;
    }
  }
  if (!coverUrl && raw.profile && typeof raw.profile === 'object') {
    const nested = extractLegacyProfileImages(raw.profile as Record<string, unknown>);
    if (nested.coverUrl) {
      coverUrl = nested.coverUrl;
      coverSourceKey = 'profile';
    }
  }

  return {
    avatarUrl,
    coverUrl,
    hadLegacyAvatarField: Boolean(avatarUrl && !isValidProfileImageUrl(raw.avatarUrl) && avatarSourceKey !== ''),
    hadLegacyCoverField: Boolean(coverUrl && !isValidProfileImageUrl(raw.coverUrl) && coverSourceKey !== ''),
  };
}

function getLookupKeysForCitizen(citizen: {
  userId?: string;
  uid?: string;
  email?: string;
}): string[] {
  const keys: string[] = [];
  if (citizen.userId && citizen.userId.trim()) keys.push(`id:${citizen.userId.trim()}`);
  if (citizen.uid && citizen.uid.trim()) keys.push(`uid:${citizen.uid.trim()}`);
  if (citizen.email && citizen.email.trim()) keys.push(`email:${citizen.email.trim().toLowerCase()}`);
  return Array.from(new Set(keys));
}

function readBackupMap(): Record<string, ProfileMediaEntry> {
  try {
    const raw = window.localStorage.getItem(PROFILE_MEDIA_BACKUP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, ProfileMediaEntry>;
    }
  } catch {
    // ignore corrupted storage
  }
  return {};
}

function writeBackupMap(map: Record<string, ProfileMediaEntry>): void {
  try {
    window.localStorage.setItem(PROFILE_MEDIA_BACKUP_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

function openMediaIndexedDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(INDEXED_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(INDEXED_DB_STORE)) {
          db.createObjectStore(INDEXED_DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDbBackup(keys: string[], entry: ProfileMediaEntry): Promise<void> {
  if (keys.length === 0) return;
  const idb = await openMediaIndexedDb();
  if (!idb) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(INDEXED_DB_STORE, 'readwrite');
      const store = tx.objectStore(INDEXED_DB_STORE);
      for (const k of keys) {
        store.put(entry, k);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore IndexedDB error
  } finally {
    try {
      idb.close();
    } catch {
      // ignore
    }
  }
}

/**
 * Salva uma cópia durável local das fotos do perfil/capa (sem apagar fotos existentes a menos que explícito).
 */
export function saveBrowserProfileMediaBackup(
  citizen: Partial<Citizen> | null | undefined,
  opts?: { allowClearAvatar?: boolean; allowClearCover?: boolean }
): void {
  if (!citizen || typeof window === 'undefined') return;
  const keys = getLookupKeysForCitizen(citizen);
  if (keys.length === 0) return;

  const hasValidAvatar = isValidProfileImageUrl(citizen.avatarUrl);
  const hasValidCover = isValidProfileImageUrl(citizen.coverUrl);
  if (!hasValidAvatar && !hasValidCover && !opts?.allowClearAvatar && !opts?.allowClearCover) {
    return;
  }

  const map = readBackupMap();
  let mergedAvatar = hasValidAvatar ? citizen.avatarUrl!.trim() : '';
  let mergedCover = hasValidCover ? citizen.coverUrl!.trim() : '';

  if (!mergedAvatar && !opts?.allowClearAvatar) {
    for (const k of keys) {
      if (isValidProfileImageUrl(map[k]?.avatarUrl)) {
        mergedAvatar = map[k].avatarUrl!;
        break;
      }
    }
  }
  if (!mergedCover && !opts?.allowClearCover) {
    for (const k of keys) {
      if (isValidProfileImageUrl(map[k]?.coverUrl)) {
        mergedCover = map[k].coverUrl!;
        break;
      }
    }
  }

  const entry: ProfileMediaEntry = {
    ...(mergedAvatar ? { avatarUrl: mergedAvatar } : {}),
    ...(mergedCover ? { coverUrl: mergedCover } : {}),
    updatedAt: Date.now(),
  };

  for (const k of keys) {
    map[k] = entry;
  }
  writeBackupMap(map);
  void writeIndexedDbBackup(keys, entry);
}

function recordMatchesCitizen(
  obj: Record<string, unknown>,
  citizen: { userId?: string; uid?: string; email?: string }
): boolean {
  const normEmail = (citizen.email || '').trim().toLowerCase();
  const objUid = String(obj.userId || obj.uid || obj.id || '').trim();
  const objEmail = String(obj.email || obj.Email || obj['e-mail'] || '').trim().toLowerCase();
  if (citizen.userId && objUid && objUid === citizen.userId) return true;
  if (citizen.uid && objUid && objUid === citizen.uid) return true;
  if (normEmail && objEmail && objEmail === normEmail) return true;
  return false;
}

function scanStorageForProfileMedia(
  storage: Storage | undefined,
  citizen: { userId?: string; uid?: string; email?: string }
): { avatarUrl?: string; coverUrl?: string } {
  if (!storage) return {};
  let foundAvatar: string | undefined;
  let foundCover: string | undefined;

  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || key === PROFILE_MEDIA_BACKUP_KEY) continue;
      if (key.startsWith('uk_last_access_hb_') || key.startsWith('firebase:')) continue;

      const raw = storage.getItem(key);
      if (!raw) continue;

      // Check direct image data URL stored under a user-keyed slot
      if (
        (citizen.userId && key.includes(citizen.userId)) ||
        (citizen.uid && key.includes(citizen.uid))
      ) {
        if (isValidProfileImageUrl(raw)) {
          if (key.toLowerCase().includes('cover') || key.toLowerCase().includes('banner') || key.toLowerCase().includes('capa')) {
            if (!foundCover) foundCover = raw.trim();
          } else if (key.toLowerCase().includes('avatar') || key.toLowerCase().includes('photo') || key.toLowerCase().includes('foto')) {
            if (!foundAvatar) foundAvatar = raw.trim();
          }
          continue;
        }
      }

      if (!raw.startsWith('{') && !raw.startsWith('[')) continue;
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const rec = parsed as Record<string, unknown>;
          const isExplicitCitizenSlot =
            key === 'reino_unido_local_citizen_v1' ||
            key === 'reino_unido_redirect_reg';
          if (isExplicitCitizenSlot || recordMatchesCitizen(rec, citizen)) {
            if (!isExplicitCitizenSlot || recordMatchesCitizen(rec, citizen) || (!rec.userId && !rec.email)) {
              const imgs = extractLegacyProfileImages(rec);
              if (!foundAvatar && imgs.avatarUrl) foundAvatar = imgs.avatarUrl;
              if (!foundCover && imgs.coverUrl) foundCover = imgs.coverUrl;
            }
          }
          // Also check snapshot-like object `{ currentUser, citizens }`
          if (rec.currentUser && typeof rec.currentUser === 'object') {
            const cu = rec.currentUser as Record<string, unknown>;
            if (recordMatchesCitizen(cu, citizen)) {
              const imgs = extractLegacyProfileImages(cu);
              if (!foundAvatar && imgs.avatarUrl) foundAvatar = imgs.avatarUrl;
              if (!foundCover && imgs.coverUrl) foundCover = imgs.coverUrl;
            }
          }
          if (Array.isArray(rec.citizens)) {
            for (const item of rec.citizens) {
              if (item && typeof item === 'object' && recordMatchesCitizen(item as Record<string, unknown>, citizen)) {
                const imgs = extractLegacyProfileImages(item as Record<string, unknown>);
                if (!foundAvatar && imgs.avatarUrl) foundAvatar = imgs.avatarUrl;
                if (!foundCover && imgs.coverUrl) foundCover = imgs.coverUrl;
              }
            }
          }
        }
      } catch {
        // ignore non-json
      }
      if (foundAvatar && foundCover) break;
    }
  } catch {
    // ignore storage access errors
  }

  return {
    ...(foundAvatar ? { avatarUrl: foundAvatar } : {}),
    ...(foundCover ? { coverUrl: foundCover } : {}),
  };
}

/**
 * Varredura síncrona em localStorage e sessionStorage por fotos salvas do usuário.
 */
export function recoverSyncBrowserProfileMedia(citizen: {
  userId?: string;
  uid?: string;
  email?: string;
}): { avatarUrl?: string; coverUrl?: string } {
  if (typeof window === 'undefined') return {};
  const keys = getLookupKeysForCitizen(citizen);
  const map = readBackupMap();

  let avatarUrl: string | undefined;
  let coverUrl: string | undefined;

  for (const k of keys) {
    const entry = map[k];
    if (!entry) continue;
    if (!avatarUrl && isValidProfileImageUrl(entry.avatarUrl)) avatarUrl = entry.avatarUrl.trim();
    if (!coverUrl && isValidProfileImageUrl(entry.coverUrl)) coverUrl = entry.coverUrl.trim();
  }

  if (!avatarUrl || !coverUrl) {
    const ls = scanStorageForProfileMedia(window.localStorage, citizen);
    if (!avatarUrl && ls.avatarUrl) avatarUrl = ls.avatarUrl;
    if (!coverUrl && ls.coverUrl) coverUrl = ls.coverUrl;
  }

  if (!avatarUrl || !coverUrl) {
    const ss = scanStorageForProfileMedia(window.sessionStorage, citizen);
    if (!avatarUrl && ss.avatarUrl) avatarUrl = ss.avatarUrl;
    if (!coverUrl && ss.coverUrl) coverUrl = ss.coverUrl;
  }

  return {
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

async function scanIndexedDbForProfileMedia(citizen: {
  userId?: string;
  uid?: string;
  email?: string;
}): Promise<{ avatarUrl?: string; coverUrl?: string }> {
  const keys = getLookupKeysForCitizen(citizen);
  if (keys.length === 0 || typeof indexedDB === 'undefined') return {};

  let avatarUrl: string | undefined;
  let coverUrl: string | undefined;

  const idb = await openMediaIndexedDb();
  if (idb) {
    try {
      await new Promise<void>((resolve) => {
        const tx = idb.transaction(INDEXED_DB_STORE, 'readonly');
        const store = tx.objectStore(INDEXED_DB_STORE);
        for (const k of keys) {
          const req = store.get(k);
          req.onsuccess = () => {
            const val = req.result as ProfileMediaEntry | undefined;
            if (val && typeof val === 'object') {
              if (!avatarUrl && isValidProfileImageUrl(val.avatarUrl)) avatarUrl = val.avatarUrl.trim();
              if (!coverUrl && isValidProfileImageUrl(val.coverUrl)) coverUrl = val.coverUrl.trim();
            }
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // ignore
    } finally {
      try {
        idb.close();
      } catch {
        // ignore
      }
    }
  }

  return {
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

/**
 * Varredura completa (localStorage, sessionStorage e IndexedDB) para restaurar avatar/capa perdidos.
 */
export async function recoverBrowserProfileMedia(citizen: {
  userId?: string;
  uid?: string;
  email?: string;
}): Promise<{ avatarUrl?: string; coverUrl?: string }> {
  const syncRes = recoverSyncBrowserProfileMedia(citizen);
  if (syncRes.avatarUrl && syncRes.coverUrl) {
    return syncRes;
  }
  const idbRes = await scanIndexedDbForProfileMedia(citizen);
  return {
    ...(syncRes.avatarUrl || idbRes.avatarUrl ? { avatarUrl: syncRes.avatarUrl || idbRes.avatarUrl } : {}),
    ...(syncRes.coverUrl || idbRes.coverUrl ? { coverUrl: syncRes.coverUrl || idbRes.coverUrl } : {}),
  };
}
