import type * as FirebaseAppTypes from 'firebase/app';
import type * as FirebaseAuthTypes from 'firebase/auth';
import type * as FirebaseFirestoreTypes from 'firebase/firestore';
import defaultAppletConfig from '../../firebase-applet-config.json';

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
  updatedAt?: number;
}

export function getDefaultAppletFirebaseConfig(): FirebaseRuntimeConfig {
  return {
    apiKey: defaultAppletConfig.apiKey || '',
    authDomain: defaultAppletConfig.authDomain || '',
    projectId: defaultAppletConfig.projectId || '',
    storageBucket: defaultAppletConfig.storageBucket || '',
    messagingSenderId: defaultAppletConfig.messagingSenderId || '',
    appId: defaultAppletConfig.appId || '',
    firestoreDatabaseId: defaultAppletConfig.firestoreDatabaseId || '',
  };
}

export function getNormalizedDefaultAppletConfig(): FirebaseRuntimeConfig | null {
  const def = getDefaultAppletFirebaseConfig();
  if (!def.apiKey || !def.projectId || !def.appId) return null;
  return normalizeConfig(def);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseBundle {
  appMod: typeof FirebaseAppTypes;
  firestoreMod: typeof FirebaseFirestoreTypes;
  authMod: typeof FirebaseAuthTypes;
  app: FirebaseAppTypes.FirebaseApp;
  db: FirebaseFirestoreTypes.Firestore;
  auth: FirebaseAuthTypes.Auth;
  config: FirebaseRuntimeConfig;
  sdkSource: 'cdn-v10' | 'bundled';
}

const LOCAL_CONFIG_KEY = 'reino_unido_firebase_config_v1';
const CDN_VERSION = '10.14.1';
const CDN_APP_URL = `https://www.gstatic.com/firebasejs/${CDN_VERSION}/firebase-app.js`;
const CDN_FIRESTORE_URL = `https://www.gstatic.com/firebasejs/${CDN_VERSION}/firebase-firestore.js`;
const CDN_AUTH_URL = `https://www.gstatic.com/firebasejs/${CDN_VERSION}/firebase-auth.js`;

let cachedBundle: FirebaseBundle | null = null;
let cachedSignature = '';

function normalizeConfig(cfg: FirebaseRuntimeConfig): FirebaseRuntimeConfig {
  const projectId = cfg.projectId.trim();
  let dbId = (cfg.firestoreDatabaseId || '').trim();
  if (dbId === '(default)' || dbId === 'default') {
    dbId = '';
  }
  // Automatically apply the project's named Firestore database ID when matching the AI Studio project
  if (projectId && projectId === defaultAppletConfig.projectId && !dbId && defaultAppletConfig.firestoreDatabaseId) {
    dbId = defaultAppletConfig.firestoreDatabaseId;
  }
  return {
    apiKey: cfg.apiKey.trim(),
    authDomain: (cfg.authDomain || `${projectId}.firebaseapp.com`).trim(),
    projectId,
    storageBucket: (cfg.storageBucket || '').trim(),
    messagingSenderId: (cfg.messagingSenderId || '').trim(),
    appId: cfg.appId.trim(),
    firestoreDatabaseId: dbId,
  };
}

function configSignature(cfg: FirebaseRuntimeConfig): string {
  return `${cfg.projectId}|${cfg.apiKey}|${cfg.appId}|${cfg.firestoreDatabaseId || ''}`;
}

export function readLocalFirebaseConfig(): FirebaseRuntimeConfig | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseRuntimeConfig>;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return normalizeConfig({
      apiKey: String(parsed.apiKey),
      authDomain: String(parsed.authDomain || ''),
      projectId: String(parsed.projectId),
      storageBucket: String(parsed.storageBucket || ''),
      messagingSenderId: String(parsed.messagingSenderId || ''),
      appId: String(parsed.appId),
      firestoreDatabaseId: parsed.firestoreDatabaseId ? String(parsed.firestoreDatabaseId) : '',
    });
  } catch {
    return null;
  }
}

export function writeLocalFirebaseConfig(cfg: FirebaseRuntimeConfig | null): void {
  try {
    if (cfg) {
      window.localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(cfg));
    } else {
      window.localStorage.removeItem(LOCAL_CONFIG_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function parseFirebaseConfigSnippet(raw: string): Partial<FirebaseRuntimeConfig> {
  const result: Partial<FirebaseRuntimeConfig> = {};
  const trimmed = raw.trim();
  if (!trimmed) return result;

  try {
    const jsonCandidate = JSON.parse(trimmed) as Record<string, unknown>;
    if (jsonCandidate && typeof jsonCandidate === 'object') {
      if (typeof jsonCandidate.apiKey === 'string') result.apiKey = jsonCandidate.apiKey.trim();
      if (typeof jsonCandidate.authDomain === 'string') result.authDomain = jsonCandidate.authDomain.trim();
      if (typeof jsonCandidate.projectId === 'string') result.projectId = jsonCandidate.projectId.trim();
      if (typeof jsonCandidate.storageBucket === 'string') result.storageBucket = jsonCandidate.storageBucket.trim();
      if (typeof jsonCandidate.messagingSenderId === 'string') result.messagingSenderId = String(jsonCandidate.messagingSenderId).trim();
      if (typeof jsonCandidate.appId === 'string') result.appId = jsonCandidate.appId.trim();
      if (typeof jsonCandidate.firestoreDatabaseId === 'string') {
        result.firestoreDatabaseId = jsonCandidate.firestoreDatabaseId.trim();
      }
      return result;
    }
  } catch {
    // parse JS object literal fields with regex
  }

  const keys: (keyof FirebaseRuntimeConfig)[] = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
    'firestoreDatabaseId',
  ];
  for (const key of keys) {
    const re = new RegExp(`["']?${key}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`, 'i');
    const match = trimmed.match(re);
    if (match?.[1]) {
      (result as Record<string, string>)[key] = match[1].trim();
    }
  }
  return result;
}

async function loadFirebaseModules(): Promise<{
  appMod: typeof FirebaseAppTypes;
  firestoreMod: typeof FirebaseFirestoreTypes;
  authMod: typeof FirebaseAuthTypes;
  sdkSource: 'cdn-v10' | 'bundled';
}> {
  try {
    const [appMod, firestoreMod, authMod] = await Promise.all([
      import(/* @vite-ignore */ CDN_APP_URL) as Promise<typeof FirebaseAppTypes>,
      import(/* @vite-ignore */ CDN_FIRESTORE_URL) as Promise<typeof FirebaseFirestoreTypes>,
      import(/* @vite-ignore */ CDN_AUTH_URL) as Promise<typeof FirebaseAuthTypes>,
    ]);
    return { appMod, firestoreMod, authMod, sdkSource: 'cdn-v10' };
  } catch {
    const [appMod, firestoreMod, authMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
      import('firebase/auth'),
    ]);
    return { appMod, firestoreMod, authMod, sdkSource: 'bundled' };
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = cachedBundle?.auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function probeFirestoreRest(cfg: FirebaseRuntimeConfig): Promise<{ ok: boolean; error?: string }> {
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(dbId)}/documents/test/connection?key=${encodeURIComponent(cfg.apiKey)}`;
  try {
    const res = await fetch(url);
    if (res.status === 200) {
      return { ok: true };
    }
    const errText = await res.text().catch(() => '');
    const lowerErr = errText.toLowerCase();

    if (res.status === 404) {
      if (lowerErr.includes('does not exist') || (lowerErr.includes('not_found') && lowerErr.includes('database'))) {
        return {
          ok: false,
          error: `Banco Firestore "${dbId}" ainda não foi criado no projeto "${cfg.projectId}". Crie o Firestore Database no Console do Firebase e tente novamente.`,
        };
      }
      // Document test/connection doesn't exist, meaning the database itself IS online and reachable!
      return { ok: true };
    }

    if (res.status === 403) {
      if (
        lowerErr.includes('permission denied on the service') ||
        lowerErr.includes('service_disabled') ||
        lowerErr.includes('has not been used') ||
        lowerErr.includes('access_denied')
      ) {
        return {
          ok: false,
          error: `O banco de dados Firestore ainda não foi criado ou a API do Firestore está desativada no projeto "${cfg.projectId}". Crie o Firestore Database no Console do Firebase primeiro.`,
        };
      }
      return {
        ok: false,
        error: 'As regras de segurança do Firestore neste projeto estão bloqueando o acesso. Publique regras permitindo leitura e escrita no Firestore antes de conectar.',
      };
    }

    if (errText.includes('API key not valid')) {
      return { ok: false, error: 'apiKey do Firebase inválida. Verifique o campo apiKey.' };
    }
    return { ok: false, error: `Falha ao validar Firestore (${res.status}).` };
  } catch {
    return { ok: false, error: 'Sem conexão com os servidores do Firebase. Verifique sua internet e as chaves.' };
  }
}

export async function testConnection(bundle?: FirebaseBundle | null): Promise<{ ok: boolean; error?: string }> {
  const target = bundle || cachedBundle;
  if (!target) return { ok: false, error: 'Firebase não inicializado.' };
  const { firestoreMod, db, config } = target;
  try {
    await firestoreMod.getDocFromServer(firestoreMod.doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const lower = msg.toLowerCase();
    if (
      lower.includes('permission') ||
      lower.includes('insufficient') ||
      lower.includes('the client is offline') ||
      lower.includes('offline') ||
      lower.includes('unavailable')
    ) {
      return probeFirestoreRest(config);
    }
    return { ok: false, error: msg };
  }
}

function createFirestoreInstance(
  firestoreMod: typeof FirebaseFirestoreTypes,
  app: FirebaseAppTypes.FirebaseApp,
  databaseId?: string
): FirebaseFirestoreTypes.Firestore {
  const settings = { experimentalForceLongPolling: true };
  try {
    if (typeof firestoreMod.initializeFirestore === 'function') {
      return databaseId
        ? firestoreMod.initializeFirestore(app, settings, databaseId)
        : firestoreMod.initializeFirestore(app, settings);
    }
  } catch {
    // Fallback if Firestore instance was already initialized on this app
  }
  return databaseId
    ? firestoreMod.getFirestore(app, databaseId)
    : firestoreMod.getFirestore(app);
}

export async function connectFirebaseWithConfig(cfg: FirebaseRuntimeConfig): Promise<FirebaseBundle> {
  const normalized = normalizeConfig(cfg);

  if (!normalized.apiKey || !normalized.projectId || !normalized.appId) {
    throw new Error('Preencha apiKey, projectId e appId para conectar ao Firebase.');
  }

  const sig = configSignature(normalized);
  if (cachedBundle && cachedSignature === sig) {
    return cachedBundle;
  }

  const { appMod, firestoreMod, authMod, sdkSource } = await loadFirebaseModules();

  const appName = 'reino-unido-live';
  const existing = appMod.getApps().find((a) => a.name === appName);
  if (existing) {
    await appMod.deleteApp(existing).catch(() => {});
  }

  const firebaseAppConfig: Record<string, string> = {
    apiKey: normalized.apiKey,
    authDomain: normalized.authDomain,
    projectId: normalized.projectId,
    appId: normalized.appId,
  };
  if (normalized.storageBucket) firebaseAppConfig.storageBucket = normalized.storageBucket;
  if (normalized.messagingSenderId) firebaseAppConfig.messagingSenderId = normalized.messagingSenderId;

  const app = appMod.initializeApp(firebaseAppConfig, appName);
  const db = createFirestoreInstance(firestoreMod, app, normalized.firestoreDatabaseId || undefined);
  const auth = authMod.getAuth(app);

  // Best-effort anonymous auth if enabled in user's Firebase console (non-blocking)
  try {
    if (!auth.currentUser && typeof authMod.signInAnonymously === 'function') {
      await authMod.signInAnonymously(auth).catch(() => {});
    }
  } catch {
    // ignore if anonymous auth is not enabled
  }

  const bundle: FirebaseBundle = {
    appMod,
    firestoreMod,
    authMod,
    app,
    db,
    auth,
    config: normalized,
    sdkSource,
  };

  const ping = await testConnection(bundle);
  if (!ping.ok) {
    await appMod.deleteApp(app).catch(() => {});
    throw new Error(ping.error || 'Não foi possível conectar ao Firestore.');
  }

  cachedBundle = bundle;
  cachedSignature = sig;
  writeLocalFirebaseConfig(normalized);
  return bundle;
}

export async function disconnectFirebase(): Promise<void> {
  if (cachedBundle) {
    try {
      await cachedBundle.appMod.deleteApp(cachedBundle.app);
    } catch {
      // ignore
    }
  }
  cachedBundle = null;
  cachedSignature = '';
  writeLocalFirebaseConfig(null);
}

export function getFirebaseBundle(): FirebaseBundle | null {
  return cachedBundle;
}

export function isFirebaseConnected(): boolean {
  return Boolean(cachedBundle);
}

export async function fetchServerFirebaseConfig(): Promise<FirebaseRuntimeConfig | null> {
  try {
    const res = await fetch('/api/firebase-config', { credentials: 'include' });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { configured?: boolean; config?: FirebaseRuntimeConfig | null };
      if (data?.configured && data.config?.apiKey && data.config?.projectId && data.config?.appId) {
        const normalized = normalizeConfig(data.config);
        writeLocalFirebaseConfig(normalized);
        return normalized;
      }
    }
  } catch {
    // Sem backend local (ex: hospedagem estática na Vercel): prosseguir para fallback local/applet
  }
  return readLocalFirebaseConfig() || getNormalizedDefaultAppletConfig();
}

export async function saveServerFirebaseConfig(
  cfg: FirebaseRuntimeConfig,
  sessionToken?: string | null
): Promise<FirebaseRuntimeConfig> {
  const normalized = normalizeConfig(cfg);
  writeLocalFirebaseConfig(normalized);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;

    const res = await fetch('/api/firebase-config', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(normalized),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return normalized;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 404) return normalized;
      throw new Error(typeof data?.error === 'string' ? data.error : 'Erro ao salvar configuração no servidor.');
    }
    return (data.config || normalized) as FirebaseRuntimeConfig;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Erro ao salvar configuração')) {
      throw err;
    }
    return normalized;
  }
}

export async function clearServerFirebaseConfig(sessionToken?: string | null): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;
  await fetch('/api/firebase-config', {
    method: 'DELETE',
    headers,
    credentials: 'include',
  }).catch(() => {});
}
