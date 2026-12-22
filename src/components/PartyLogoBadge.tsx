import React, { useId } from 'react';

interface PartyLogoBadgeProps {
  code: string;
  className?: string;
  variant?: 'badge' | 'banner';
}

const BANNER_BG: Record<string, string> = {
  LAB: 'linear-gradient(135deg, #ee1c25 0%, #cf1019 55%, #940910 100%)',
  CON: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%)',
  LD: 'linear-gradient(135deg, #ffd000 0%, #faa61a 55%, #d97706 100%)',
  REF: 'linear-gradient(135deg, #12b6cf 0%, #0880c4 55%, #0a3b7c 100%)',
  GRN: 'linear-gradient(135deg, #16a34a 0%, #0f803c 55%, #064e24 100%)',
  SNP: 'linear-gradient(135deg, #fff000 0%, #ffd700 60%, #e5a900 100%)',
  PC: 'linear-gradient(135deg, #00a651 0%, #007a3d 55%, #004422 100%)',
  DUP: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 70%, #e2e8f0 100%)',
  SF: 'linear-gradient(135deg, #0f9f4b 0%, #007a3d 55%, #004d26 100%)',
};

export function PartyLogoBadge({
  code,
  className,
  variant = 'badge',
}: PartyLogoBadgeProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const upper = (code || '').toUpperCase();
  const isBanner = variant === 'banner';
  const badgeClassName = className ?? 'w-full h-auto max-w-[260px]';

  const renderSvg = () => {
    const svgClass = isBanner
      ? 'block select-none h-full w-auto max-w-full'
      : `block select-none ${badgeClassName}`;

    if (upper === 'LAB') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Partido Trabalhista">
          <defs>
            <linearGradient id={`lab-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ee1c25" />
              <stop offset="55%" stopColor="#cf1019" />
              <stop offset="100%" stopColor="#940910" />
            </linearGradient>
            <linearGradient id={`lab-sheen-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="48%" stopColor="#ffffff" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <>
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#lab-bg-${uid})`} stroke="#ff6b72" strokeOpacity="0.55" strokeWidth="2" />
              <path d="M2 88 L220 2 L358 2 L358 34 L120 110 L2 110 Z" fill="#ffffff" fillOpacity="0.06" />
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#lab-sheen-${uid})`} />
            </>
          )}

          {/* Rosa estilizada branca com folha verde */}
          <g transform="translate(56, 56)">
            <path d="M-26,18 C-34,12 -36,0 -24,-2 C-16,-3 -8,6 -6,16 C-12,24 -20,24 -26,18 Z" fill="#16a34a" />
            <path d="M-28,15 C-22,12 -15,12 -9,15" stroke="#86efac" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            <path d="M-6,18 C-16,28 -4,34 6,28 C16,22 28,20 24,6 C32,-6 22,-22 10,-24 C4,-34 -12,-32 -18,-22 C-30,-20 -34,-6 -24,6 C-26,14 -16,18 -6,18 Z" fill="#ffffff" />
            <path d="M0,-14 C9,-14 14,-7 12,2 C10,11 1,15 -8,11 C-16,7 -17,-3 -11,-9 C-6,-14 1,-12 4,-7 C7,-2 3,4 -2,3 C-6,2 -7,-2 -4,-4" fill="none" stroke="#cf1019" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M-16,-14 C-10,-22 2,-24 11,-17" fill="none" stroke="#cf1019" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M18,-6 C22,4 18,16 7,20" fill="none" stroke="#cf1019" strokeWidth="2.4" strokeLinecap="round" />
          </g>

          <line x1="104" y1="24" x2="104" y2="88" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="2.6" strokeLinecap="round" />
          <text x="122" y="66" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="31" letterSpacing="-0.5">
            TRABALHISTA
          </text>
        </svg>
      );
    }

    if (upper === 'CON') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Partido Conservador">
          <defs>
            <linearGradient id={`con-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <clipPath id={`con-clip-${uid}`}>
              <rect x="2" y="2" width="356" height="108" rx="16" />
            </clipPath>
          </defs>
          {!isBanner && (
            <>
              <g clipPath={`url(#con-clip-${uid})`}>
                <rect x="2" y="2" width="356" height="108" fill={`url(#con-bg-${uid})`} />
                <path d="M110,110 Q250,94 360,64 L360,112 L110,112 Z" fill="#00338d" />
                <path d="M88,110 Q240,86 360,54 L360,66 Q248,96 110,112 Z" fill="#16a34a" />
                <path d="M260,78 Q312,64 360,50 L360,56 Q312,70 260,80 Z" fill="#eab308" />
              </g>
              <rect x="2" y="2" width="356" height="108" rx="16" fill="none" stroke="#94a3b8" strokeOpacity="0.6" strokeWidth="2" />
            </>
          )}

          {/* Carvalho estilizado azul e verde */}
          <g transform="translate(56, 54)">
            <path d="M-28,12 C-34,4 -28,-8 -18,-14 C-18,-26 -6,-32 6,-24 C10,-16 4,-2 -8,8 C-16,14 -24,18 -28,12 Z" fill="#0057b8" />
            <path d="M-24,4 C-16,-6 -6,-16 4,-20" stroke="#93c5fd" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M-22,10 C-12,0 -2,-8 6,-12" stroke="#002d72" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d="M-4,26 C-16,24 -22,20 -20,16 C-8,14 2,8 8,0 C10,-8 12,-18 20,-18 C28,-16 32,-2 26,10 C22,20 12,28 -4,26 Z" fill="#16a34a" />
            <path d="M2,18 C10,12 18,4 22,-8" stroke="#86efac" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d="M2,24 C0,14 -2,8 -6,2 C-8,-2 -2,-4 2,0 C6,4 8,14 8,24 Z" fill="#ffffff" />
          </g>

          <line x1="104" y1="24" x2="104" y2="86" stroke="#00338d" strokeWidth="2.6" strokeLinecap="round" />
          <text x="118" y="65" fill="#002d72" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="30" letterSpacing="-0.5">
            CONSERVADOR
          </text>
        </svg>
      );
    }

    if (upper === 'LD') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Liberais Democratas">
          <defs>
            <linearGradient id={`ld-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffd000" />
              <stop offset="55%" stopColor="#faa61a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <>
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#ld-bg-${uid})`} stroke="#fde68a" strokeOpacity="0.65" strokeWidth="2" />
              <path d="M180,110 L358,20 L358,110 Z" fill="#b45309" fillOpacity="0.16" />
            </>
          )}

          {/* Pássaro estilizado em voo branco */}
          <g transform="translate(56, 56)">
            <path d="M-36,-6 C-22,2 -10,12 2,16 C12,18 22,12 28,2 C32,-4 38,-4 42,-2 C34,-12 22,-12 16,-4 C12,2 8,6 2,4 C0,-12 -6,-26 -16,-36 C-12,-20 -12,-8 -14,2 C-22,-10 -30,-20 -38,-26 C-30,-10 -26,2 -22,10 C-28,6 -34,0 -36,-6 Z" fill="#ffffff" />
            <path d="M-34,26 C-18,22 -6,16 6,10 C-2,18 -14,26 -28,32 Z" fill="#ffffff" />
            <path d="M-16,12 C-8,10 -2,6 2,0" stroke="#faa61a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </g>

          <line x1="114" y1="24" x2="114" y2="88" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.6" strokeLinecap="round" />
          <text x="130" y="51" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="29" letterSpacing="0.5">
            LIBERAIS
          </text>
          <text x="130" y="81" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="29" letterSpacing="-0.5">
            DEMOCRATAS
          </text>
        </svg>
      );
    }

    if (upper === 'REF') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Reforma UK">
          <defs>
            <linearGradient id={`ref-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#12b6cf" />
              <stop offset="55%" stopColor="#0880c4" />
              <stop offset="100%" stopColor="#0a3b7c" />
            </linearGradient>
            <clipPath id={`ref-clip-${uid}`}>
              <rect x="2" y="2" width="356" height="108" rx="16" />
            </clipPath>
          </defs>
          {!isBanner && (
            <>
              <g clipPath={`url(#ref-clip-${uid})`}>
                <rect x="2" y="2" width="356" height="108" fill={`url(#ref-bg-${uid})`} />
                <g opacity="0.14" stroke="#ffffff" strokeWidth="12">
                  <line x1="250" y1="120" x2="370" y2="30" />
                  <line x1="295" y1="115" x2="295" y2="48" />
                  <line x1="245" y1="86" x2="365" y2="86" />
                </g>
              </g>
              <rect x="2" y="2" width="356" height="108" rx="16" fill="none" stroke="#67e8f9" strokeOpacity="0.55" strokeWidth="2" />
            </>
          )}

          {/* Seta branca para a direita */}
          <g transform="translate(54, 56)">
            <polygon points="-26,-32 -4,-32 28,0 -4,32 -26,32 6,0" fill="#ffffff" />
            <polygon points="-28,-16 -14,-16 2,0 -14,16 -28,16 -12,0" fill="#0a3b7c" fillOpacity="0.28" />
          </g>

          <line x1="104" y1="24" x2="104" y2="88" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.6" strokeLinecap="round" />
          <text x="122" y="53" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="33" letterSpacing="-0.5">
            REFORMA
          </text>
          <text x="122" y="84" fill="#bae6fd" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="30" letterSpacing="0.5">
            UK
          </text>
        </svg>
      );
    }

    if (upper === 'GRN') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Partido Verde">
          <defs>
            <linearGradient id={`grn-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#16a34a" />
              <stop offset="55%" stopColor="#0f803c" />
              <stop offset="100%" stopColor="#064e24" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <>
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#grn-bg-${uid})`} stroke="#4ade80" strokeOpacity="0.5" strokeWidth="2" />
              <path d="M240,110 C252,88 272,76 292,74 C284,92 272,104 252,110 Z" fill="#052e16" fillOpacity="0.32" />
              <path d="M292,110 C306,86 326,74 348,70 C340,92 326,104 306,110 Z" fill="#052e16" fillOpacity="0.32" />
            </>
          )}

          {/* Globo terrestre com folhas brancas */}
          <g transform="translate(56, 58)">
            <circle cx="0" cy="4" r="24" fill="none" stroke="#ffffff" strokeWidth="2.8" />
            <path d="M-12,-14 C-4,-12 2,-6 -2,0 C-6,6 -2,12 2,16 C-8,20 -18,14 -20,4 C-22,-4 -18,-10 -12,-14 Z" fill="#ffffff" />
            <path d="M10,-8 C16,-4 20,4 16,12 C12,18 6,16 6,8 C6,2 4,-4 10,-8 Z" fill="#ffffff" />
            <path d="M-6,-18 C-16,-20 -26,-26 -30,-34 C-18,-36 -8,-30 -4,-20 Z" fill="#ffffff" />
            <path d="M0,-18 C8,-24 18,-30 28,-28 C20,-18 10,-14 0,-18 Z" fill="#ffffff" />
            <path d="M-24,-30 C-16,-28 -10,-24 -6,-20" stroke="#0f803c" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </g>

          <line x1="106" y1="24" x2="106" y2="88" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.6" strokeLinecap="round" />
          <text x="128" y="69" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="40" letterSpacing="1">
            VERDES
          </text>
        </svg>
      );
    }

    if (upper === 'SNP') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="SNP">
          <defs>
            <linearGradient id={`snp-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff000" />
              <stop offset="60%" stopColor="#ffd700" />
              <stop offset="100%" stopColor="#e5a900" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#snp-bg-${uid})`} stroke="#fef08a" strokeOpacity="0.7" strokeWidth="2" />
          )}

          {/* Cardo/cruz geométrica preta */}
          <g transform="translate(64, 56)" fill="#0a0a0a" stroke="#0a0a0a" strokeLinecap="round">
            <path d="M-24,-22 C-8,-6 8,6 24,22" strokeWidth="5.5" fill="none" />
            <path d="M24,-22 C8,-6 -8,6 -24,22" strokeWidth="5.5" fill="none" />
            <polygon points="-28,-22 -14,-10 -22,-2" />
            <polygon points="28,-22 14,-10 22,-2" />
            <path d="M0,-28 L4,-14 L12,-24 L9,-8 L16,-12 L8,4 L-8,4 L-16,-12 L-9,-8 L-12,-24 L-4,-14 Z" strokeWidth="1" />
            <ellipse cx="0" cy="10" rx="11" ry="9" />
            <path d="M-4,18 C-16,18 -26,22 -30,28 C-18,30 -8,26 -2,20 Z" strokeWidth="1" />
            <path d="M4,18 C16,18 26,22 30,28 C18,30 8,26 2,20 Z" strokeWidth="1" />
            <line x1="0" y1="18" x2="0" y2="30" strokeWidth="4.5" />
          </g>

          <line x1="120" y1="22" x2="120" y2="90" stroke="#0a0a0a" strokeWidth="3.2" strokeLinecap="round" />
          <text x="144" y="80" fill="#0a0a0a" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="66" letterSpacing="-2">
            SNP
          </text>
        </svg>
      );
    }

    if (upper === 'PC') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Partido Galês">
          <defs>
            <linearGradient id={`pc-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#00a651" />
              <stop offset="55%" stopColor="#007a3d" />
              <stop offset="100%" stopColor="#004422" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <>
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#pc-bg-${uid})`} stroke="#34d399" strokeOpacity="0.45" strokeWidth="2" />
              <path d="M270,22 C292,16 314,24 328,44 C310,48 292,42 278,34 Z" fill="#052e16" fillOpacity="0.24" />
            </>
          )}

          {/* Narciso amarelo estilizado */}
          <g transform="translate(56, 56)">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path
                key={deg}
                transform={`rotate(${deg})`}
                d="M0,-4 C-9,-10 -9,-22 0,-30 C9,-22 9,-10 0,-4 Z"
                fill="#facc15"
                stroke="#854d0e"
                strokeWidth="1"
              />
            ))}
            <circle cx="0" cy="0" r="10" fill="#eab308" stroke="#713f12" strokeWidth="1.8" />
            <circle cx="0" cy="0" r="5" fill="#00522b" />
          </g>

          <line x1="106" y1="24" x2="106" y2="88" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.6" strokeLinecap="round" />
          <text x="128" y="52" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="31" letterSpacing="-0.5">
            PARTIDO
          </text>
          <text x="128" y="84" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="33" letterSpacing="-0.5">
            GALÊS
          </text>
        </svg>
      );
    }

    if (upper === 'DUP') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="DUP">
          <defs>
            <linearGradient id={`dup-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <clipPath id={`dup-clip-${uid}`}>
              <rect x="2" y="2" width="356" height="108" rx="16" />
            </clipPath>
          </defs>
          {!isBanner && (
            <>
              <g clipPath={`url(#dup-clip-${uid})`}>
                <rect x="2" y="2" width="356" height="108" fill={`url(#dup-bg-${uid})`} />
                <path d="M120,112 Q250,92 360,54 L360,112 Z" fill="#00338d" />
                <path d="M100,112 Q245,86 360,44 L360,56 Q250,94 120,112 Z" fill="#cc1622" />
                <path d="M2,2 L260,2 L252,8 L2,8 Z" fill="#00338d" />
                <path d="M260,2 L358,2 L358,8 L252,8 Z" fill="#cc1622" />
              </g>
              <rect x="2" y="2" width="356" height="108" rx="16" fill="none" stroke="#00338d" strokeOpacity="0.6" strokeWidth="2.4" />
            </>
          )}

          {/* Leão estilizado vermelho e azul */}
          <g transform="translate(58, 56)">
            <path d="M0,-32 C-16,-32 -28,-20 -30,-4 C-32,12 -18,26 0,34 C18,26 32,12 30,-4 C28,-20 16,-32 0,-32 Z" fill="#002d72" />
            <path d="M-24,-10 C-18,-22 -10,-26 -2,-26" stroke="#cc1622" strokeWidth="4.2" fill="none" strokeLinecap="round" />
            <path d="M24,-10 C18,-22 10,-26 2,-26" stroke="#cc1622" strokeWidth="4.2" fill="none" strokeLinecap="round" />
            <path d="M-24,4 C-22,16 -14,24 -4,28" stroke="#cc1622" strokeWidth="3.6" fill="none" strokeLinecap="round" />
            <path d="M24,4 C22,16 14,24 4,28" stroke="#cc1622" strokeWidth="3.6" fill="none" strokeLinecap="round" />
            <path d="M0,-20 C-11,-20 -18,-10 -16,4 C-14,14 -8,20 0,24 C8,20 14,14 16,4 C18,-10 11,-20 0,-20 Z" fill="#ffffff" />
            <circle cx="-6" cy="-5" r="2.2" fill="#002d72" />
            <circle cx="6" cy="-5" r="2.2" fill="#002d72" />
            <polygon points="-4,2 4,2 0,7" fill="#002d72" />
            <path d="M-7,12 C-4,9 4,9 7,12 C4,16 -4,16 -7,12 Z" fill="#002d72" />
            <path d="M-12,0 C-10,-4 -4,-4 -2,0" stroke="#002d72" strokeWidth="1.5" fill="none" />
            <path d="M12,0 C10,-4 4,-4 2,0" stroke="#002d72" strokeWidth="1.5" fill="none" />
          </g>

          <line x1="108" y1="22" x2="108" y2="88" stroke="#002d72" strokeWidth="3" strokeLinecap="round" />
          <text x="130" y="76" fill="#002466" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="60" letterSpacing="-2">
            DUP
          </text>
        </svg>
      );
    }

    if (upper === 'SF') {
      return (
        <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label="Sinn Féin">
          <defs>
            <linearGradient id={`sf-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f9f4b" />
              <stop offset="55%" stopColor="#007a3d" />
              <stop offset="100%" stopColor="#004d26" />
            </linearGradient>
          </defs>
          {!isBanner && (
            <>
              <rect x="2" y="2" width="356" height="108" rx="16" fill={`url(#sf-bg-${uid})`} stroke="#4ade80" strokeOpacity="0.45" strokeWidth="2" />
              <path d="M220,110 Q290,72 358,56 L358,110 Z" fill="#052e16" fillOpacity="0.22" />
            </>
          )}

          {/* Silhueta branca da ilha da Irlanda com trevo verde */}
          <g transform="translate(56, 56)">
            <path
              d="M4,-32 L14,-28 L18,-20 L24,-14 L22,-2 L18,6 L16,18 L8,26 L-4,28 L-16,32 L-24,26 L-18,16 L-22,8 L-16,-2 L-24,-8 L-18,-16 L-8,-18 L-6,-26 L0,-30 Z"
              fill="#ffffff"
            />
            <g transform="translate(-2, 0)" fill="#007a3d">
              <circle cx="0" cy="-6" r="4.8" />
              <circle cx="-5.5" cy="1.5" r="4.8" />
              <circle cx="5.5" cy="1.5" r="4.8" />
              <path d="M-1.5,3 L1.5,3 L2.5,11 L-0.5,11 Z" />
            </g>
          </g>

          <line x1="106" y1="24" x2="106" y2="88" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.6" strokeLinecap="round" />
          <text x="126" y="68" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="34" letterSpacing="-0.5">
            SINN FÉIN
          </text>
        </svg>
      );
    }

    return (
      <svg viewBox="0 0 360 112" className={svgClass} role="img" aria-label={upper || 'Partido'}>
        {!isBanner && (
          <rect x="2" y="2" width="356" height="108" rx="16" fill="#334155" stroke="#94a3b8" strokeOpacity="0.5" strokeWidth="2" />
        )}
        <text x="180" y="68" textAnchor="middle" fill="#ffffff" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="36">
          {upper || 'IND'}
        </text>
      </svg>
    );
  };

  if (isBanner) {
    return (
      <div
        className={`relative w-full h-[76px] sm:h-[80px] flex items-center justify-center px-3 overflow-hidden ${className ?? ''}`}
        style={{ background: BANNER_BG[upper] || 'linear-gradient(135deg, #334155 0%, #1e293b 100%)' }}
      >
        {/* Detalhes sutis de borda/faixa para CON e DUP igual aos escudos originais */}
        {upper === 'CON' && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#16a34a] via-[#eab308] to-[#00338d]" />
            <div className="pointer-events-none absolute right-0 bottom-0 w-1/3 h-full opacity-15 bg-[linear-gradient(160deg,transparent_52%,#00338d_52%)]" />
          </>
        )}
        {upper === 'DUP' && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00338d] via-[#00338d] to-[#cc1622]" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#cc1622] to-[#00338d]" />
          </>
        )}
        {upper === 'REF' && (
          <div className="pointer-events-none absolute inset-0 opacity-15 bg-[linear-gradient(145deg,transparent_60%,#ffffff_60%,#ffffff_66%,transparent_66%)]" />
        )}
        {upper !== 'CON' && upper !== 'DUP' && (
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0)_48%,rgba(0,0,0,0.12)_100%)]" />
        )}
        <div className="relative z-10 h-[62px] sm:h-[66px] w-full flex items-center justify-center">
          {renderSvg()}
        </div>
      </div>
    );
  }

  return renderSvg();
}
