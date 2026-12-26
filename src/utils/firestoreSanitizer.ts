export function sanitizeFirestorePayload<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined) {
      clean[k] = null;
    } else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      clean[k] = sanitizeFirestorePayload(v as Record<string, unknown>);
    } else if (Array.isArray(v)) {
      clean[k] = v.map((item) => {
        if (item === undefined) return null;
        if (item && typeof item === 'object' && !(item instanceof Date)) {
          return sanitizeFirestorePayload(item as Record<string, unknown>);
        }
        return item;
      });
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export function formatFriendlyFirestoreError(err: unknown, defaultMsg: string = 'Ocorreu um erro ao salvar dados no sistema.'): string {
  if (!err) return defaultMsg;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('insufficient-permissions') || msg.includes('permission-denied')) {
    return 'Permissão negada. Você não possui autorização para realizar esta operação.';
  }
  if (msg.includes('unsupported field value: undefined') || msg.includes('undefined')) {
    return 'Erro de validação: O objeto contém campos indefinidos. Por favor, tente novamente.';
  }
  if (msg.includes('not-found') || msg.includes('not found')) {
    return 'Registro não encontrado no banco de dados.';
  }
  if (msg.length > 120 || msg.includes('FirebaseError:') || msg.includes('Firestore')) {
    return defaultMsg;
  }
  return msg;
}
