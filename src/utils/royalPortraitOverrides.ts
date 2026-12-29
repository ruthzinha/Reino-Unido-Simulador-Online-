/**
 * Retratos oficiais anexados localmente pelo administrador para personagens específicos
 * da Casa Real e vínculos familiares (garante exibição em árvore, perfis e documentos).
 */
export const OFFICIAL_AVATAR_OVERRIDES = {
  paulaWindsor: '/assets/aistudio/IMG_8f22bd73-759e-4ef7-b6a1-39e7960c5360_2bd98998.jpg',
  nicolasSarkozy: '/assets/aistudio/IMG_3f0eef94-1ada-4459-88b8-478e29d35d0f_ee8a2f32.jpg',
} as const;

function normPortraitName(name?: string | null): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveOfficialPortraitUrl(
  name?: string | null,
  currentUrl?: string | null
): string | undefined {
  const n = normPortraitName(name);
  if (n) {
    if (n.includes('paula') && n.includes('windsor')) {
      return OFFICIAL_AVATAR_OVERRIDES.paulaWindsor;
    }
    if (n.includes('nicolas') && n.includes('sarkozy')) {
      return OFFICIAL_AVATAR_OVERRIDES.nicolasSarkozy;
    }
  }
  const clean = (currentUrl || '').trim();
  return clean || undefined;
}
