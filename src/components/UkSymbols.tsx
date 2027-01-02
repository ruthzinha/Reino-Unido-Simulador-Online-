import React, { useState } from 'react';
import { resolveOfficialPortraitUrl } from '../utils/royalPortraitOverrides';
import { Award, Compass, Crown, Landmark, Scale, ScrollText, Shield, User } from 'lucide-react';

export function UnionJackSvg({
  className = 'w-7 h-5',
  circular = false,
}: {
  className?: string;
  circular?: boolean;
}) {
  const flagPaths = (
    <>
      <rect width="60" height="36" fill="#012169" />
      <path d="M0,0 L60,36 M60,0 L0,36" stroke="#FFFFFF" strokeWidth="7" />
      <path d="M0,0 L30,18 M60,36 L30,18 M60,0 L30,18 M0,36 L30,18" stroke="#C8102E" strokeWidth="3.2" />
      <path d="M30,0 V36 M0,18 H60" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M30,0 V36 M0,18 H60" stroke="#C8102E" strokeWidth="6" />
    </>
  );

  if (circular) {
    return (
      <svg
        viewBox="0 0 60 36"
        preserveAspectRatio="xMidYMid slice"
        className={`${className} w-full h-full object-cover shrink-0 block`}
        aria-label="Bandeira do Reino Unido (Union Jack)"
      >
        {flagPaths}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 60 36"
      className={`${className} rounded-[3px] shadow-xs shrink-0`}
      aria-label="Bandeira do Reino Unido (Union Jack)"
    >
      <clipPath id="ujClip">
        <rect width="60" height="36" rx="2" />
      </clipPath>
      <g clipPath="url(#ujClip)">{flagPaths}</g>
    </svg>
  );
}

/**
 * Dimensional UK National Emblem medallion:
 * Union Jack set inside an antique metallic gold rim flanked by discreet golden laurels.
 * Strictly national flag emblem (no Royal Family coat of arms, lion, or unicorn).
 */
export function UkNationalEmblemSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 88 80"
      className={`${className} shrink-0 block drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]`}
      aria-label="Emblema Nacional do Reino Unido"
    >
      <defs>
        <linearGradient id="ukEmblemGoldRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8E39A" />
          <stop offset="28%" stopColor="#D4AF37" />
          <stop offset="62%" stopColor="#9E761F" />
          <stop offset="86%" stopColor="#E6C567" />
          <stop offset="100%" stopColor="#7C5A12" />
        </linearGradient>
        <linearGradient id="ukEmblemGoldLeaf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F5DC8B" />
          <stop offset="55%" stopColor="#CFA538" />
          <stop offset="100%" stopColor="#8E6A1C" />
        </linearGradient>
        <radialGradient id="ukEmblemGlass" cx="35%" cy="24%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="78%" stopColor="#081433" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#060D24" stopOpacity="0.42" />
        </radialGradient>
        <clipPath id="ukEmblemShieldClip">
          <circle cx="44" cy="39" r="22.5" />
        </clipPath>
      </defs>

      {/* Discreet golden laurel wreath — left branch */}
      <g fill="url(#ukEmblemGoldLeaf)" stroke="#6B4D0F" strokeWidth="0.45" opacity="0.95">
        <path
          d="M41 68 C25 65, 13 52, 13 36 C13 28, 16 20, 21 15"
          fill="none"
          stroke="url(#ukEmblemGoldRim)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse cx="19" cy="18" rx="4.2" ry="1.8" transform="rotate(-68 19 18)" />
        <ellipse cx="15" cy="26" rx="4.6" ry="1.9" transform="rotate(-55 15 26)" />
        <ellipse cx="12.8" cy="35" rx="4.8" ry="2" transform="rotate(-38 12.8 35)" />
        <ellipse cx="13.5" cy="44" rx="4.8" ry="2" transform="rotate(-18 13.5 44)" />
        <ellipse cx="17" cy="53" rx="4.7" ry="1.9" transform="rotate(8 17 53)" />
        <ellipse cx="23.5" cy="60.5" rx="4.6" ry="1.9" transform="rotate(30 23.5 60.5)" />
        <ellipse cx="32" cy="66" rx="4.4" ry="1.8" transform="rotate(44 32 66)" />
      </g>

      {/* Discreet golden laurel wreath — right branch */}
      <g fill="url(#ukEmblemGoldLeaf)" stroke="#6B4D0F" strokeWidth="0.45" opacity="0.95">
        <path
          d="M47 68 C63 65, 75 52, 75 36 C75 28, 72 20, 67 15"
          fill="none"
          stroke="url(#ukEmblemGoldRim)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse cx="69" cy="18" rx="4.2" ry="1.8" transform="rotate(68 69 18)" />
        <ellipse cx="73" cy="26" rx="4.6" ry="1.9" transform="rotate(55 73 26)" />
        <ellipse cx="75.2" cy="35" rx="4.8" ry="2" transform="rotate(38 75.2 35)" />
        <ellipse cx="74.5" cy="44" rx="4.8" ry="2" transform="rotate(18 74.5 44)" />
        <ellipse cx="71" cy="53" rx="4.7" ry="1.9" transform="rotate(-8 71 53)" />
        <ellipse cx="64.5" cy="60.5" rx="4.6" ry="1.9" transform="rotate(-30 64.5 60.5)" />
        <ellipse cx="56" cy="66" rx="4.4" ry="1.8" transform="rotate(-44 56 66)" />
      </g>

      {/* Bottom antique gold tie clasp */}
      <path d="M39 67.5 L44 64.8 L49 67.5 L44 70.6 Z" fill="url(#ukEmblemGoldRim)" stroke="#6B4D0F" strokeWidth="0.6" />

      {/* Outer dimensional antique gold bezel */}
      <circle cx="44" cy="39" r="26.5" fill="url(#ukEmblemGoldRim)" stroke="#5E430D" strokeWidth="0.9" />
      <circle cx="44" cy="39" r="24.2" fill="#0B1B46" stroke="#F8E39A" strokeWidth="0.7" strokeOpacity="0.65" />

      {/* Crisp Union Jack flag clipped inside the circular medallion */}
      <g clipPath="url(#ukEmblemShieldClip)">
        <rect x="19" y="16" width="50" height="46" fill="#012169" />
        {/* St Andrew's white saltire */}
        <path d="M18,13 L70,65 M70,13 L18,65" stroke="#FFFFFF" strokeWidth="7.4" />
        {/* St Patrick's red saltire (counterchanged) */}
        <path d="M18,13 L44,39 M70,65 L44,39 M70,13 L44,39 M18,65 L44,39" stroke="#C8102E" strokeWidth="3.2" />
        {/* St George's white cross */}
        <path d="M44,14 V64 M19,39 H69" stroke="#FFFFFF" strokeWidth="10.4" />
        {/* St George's red cross */}
        <path d="M44,14 V64 M19,39 H69" stroke="#C8102E" strokeWidth="6.1" />
        {/* Dimensional convex medallion highlight & subtle inner rim shadow */}
        <circle cx="44" cy="39" r="22.5" fill="url(#ukEmblemGlass)" />
      </g>

      {/* Fine specular inner ring */}
      <circle cx="44" cy="39" r="22.5" fill="none" stroke="#F5DC8B" strokeWidth="0.9" strokeOpacity="0.75" />
    </svg>
  );
}

export function CrownSvg({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.5 17.5L2.5 8.5L7.5 12L12 5L16.5 12L21.5 8.5L20.5 17.5H3.5Z"
        fill="#E0AE49"
        stroke="#8F620E"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="3.5" y="18.5" width="17" height="2.2" rx="1" fill="#C68A1A" />
      <circle cx="12" cy="4.2" r="1.2" fill="#E0AE49" />
      <circle cx="2.5" cy="7.8" r="1" fill="#E0AE49" />
      <circle cx="21.5" cy="7.8" r="1" fill="#E0AE49" />
      <circle cx="12" cy="14" r="1.3" fill="#C8102E" />
      <circle cx="7.5" cy="15" r="1" fill="#012169" />
      <circle cx="16.5" cy="15" r="1" fill="#012169" />
    </svg>
  );
}

export function PortcullisSvg({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5l4-2.5L16 5l-1 2.5H9L8 5z" />
      <path d="M5 9v10M9.5 9v10M14.5 9v10M19 9v10" />
      <path d="M4 11h16M4 15h16" />
      <path d="M5 19l-1 2M9.5 19l0 2M14.5 19l0 2M19 19l1 2" />
    </svg>
  );
}

export function SantaHatSvg({ className = 'w-14 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 34" className={className} aria-hidden="true">
      <path d="M6 26 Q12 6 29 5 Q40 5 40 16 L37 18 Q34 11 28 13 Q22 16 26 26 Z" fill="#C8102E" />
      <path d="M18 24 Q19 13 28 12 Q32 12 34 15 Q30 9 25 10 Q15 13 14 25 Z" fill="#9E1A22" opacity="0.55" />
      <rect x="3" y="22" width="27" height="8" rx="4" fill="#FFFFFF" />
      <rect x="3" y="26.5" width="27" height="3.5" rx="1.75" fill="#DCE3EE" />
      <circle cx="38" cy="18" r="4.8" fill="#FFFFFF" />
      <circle cx="39.2" cy="19.2" r="2.2" fill="#DCE3EE" />
    </svg>
  );
}

export function GiftBoxSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="5" y="13" width="26" height="19" rx="3" fill="#C8102E" />
      <rect x="3" y="9" width="30" height="6" rx="2" fill="#A10D25" />
      <rect x="16" y="9" width="4" height="23" fill="#E8B84B" />
      <rect x="5" y="19" width="26" height="3.5" fill="#E8B84B" />
      <path d="M18 9 C13 3 8 6 12 9 Z" fill="#E8B84B" />
      <path d="M18 9 C23 3 28 6 24 9 Z" fill="#E8B84B" />
    </svg>
  );
}

export function InstitutionBanner({
  src,
  alt,
  title,
  eyebrow,
  subtitle,
  heightClass = 'min-h-[11.5rem] sm:min-h-[13.5rem]',
  badge,
}: {
  src: string;
  alt: string;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  heightClass?: string;
  badge?: React.ReactNode;
}) {
  const [imgError, setImgError] = useState(false);
  const topLabel = eyebrow || subtitle;

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[#d4af37]/40 bg-[#182C61]/85 flex flex-col justify-end shadow-md`}
    >
      {!imgError ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#182C61] via-[#1e3a8a] to-[#6b1426] flex items-center justify-center">
          <CrownSvg className="w-12 h-12 opacity-40" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#122354]/95 via-[#182C61]/55 to-transparent" />
      <div className="relative z-10 p-4 sm:p-5 flex flex-wrap sm:flex-nowrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          {topLabel && (
            <div className="text-[11px] sm:text-xs font-bold text-[#d4af37] tracking-wide uppercase drop-shadow-sm">
              {topLabel}
            </div>
          )}
          <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug break-words drop-shadow">
            {title}
          </h2>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
    </div>
  );
}

export function VectorAvatarIcon({
  code,
  className = 'w-5 h-5 text-[#D4AF37]',
}: {
  code?: string;
  className?: string;
}) {
  const key = (code || '').trim().toLowerCase();
  if (key === 'crown' || code === '👑' || code === '🎩') {
    return <Crown className={className} strokeWidth={1.75} />;
  }
  if (key === 'shield' || code === '🦁' || code === '🐉') {
    return <Shield className={className} strokeWidth={1.75} />;
  }
  if (key === 'landmark' || code === '🏛️' || code === '🏛') {
    return <Landmark className={className} strokeWidth={1.75} />;
  }
  if (key === 'scale' || code === '⚖️' || code === '⚖') {
    return <Scale className={className} strokeWidth={1.75} />;
  }
  if (key === 'award' || code === '🌹' || code === '☘️' || code === '☘') {
    return <Award className={className} strokeWidth={1.75} />;
  }
  if (key === 'scroll' || code === '📜' || code === '🫖') {
    return <ScrollText className={className} strokeWidth={1.75} />;
  }
  if (key === 'compass' || code === '🏴󠁧󠁢󠁳󠁣󠁴󠁿') {
    return <Compass className={className} strokeWidth={1.75} />;
  }
  return <User className={className} strokeWidth={1.75} />;
}

export function CitizenAvatar({
  avatarUrl,
  avatar,
  name,
  partyColor = '#D4AF37',
  sizeClass = 'w-12 h-12',
  textClass = 'text-xl',
  roundedClass = 'rounded-full',
  hideBorder = false,
  imgPositionClass = 'object-top',
}: {
  avatarUrl?: string;
  avatar?: string;
  name?: string;
  partyColor?: string;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
  hideBorder?: boolean;
  imgPositionClass?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  const resolvedAvatarUrl = resolveOfficialPortraitUrl(name, avatarUrl);

  React.useEffect(() => {
    setImgErr(false);
  }, [resolvedAvatarUrl]);

  if (resolvedAvatarUrl && !imgErr) {
    return (
      <img
        src={resolvedAvatarUrl}
        alt={name || 'Foto de perfil'}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${sizeClass} ${roundedClass} object-cover ${imgPositionClass} shrink-0 ${hideBorder ? '' : 'border-2'} shadow-xs bg-[#122354]`}
        style={hideBorder ? undefined : { borderColor: partyColor }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${textClass} flex items-center justify-center shrink-0 ${hideBorder ? '' : 'border-2'} bg-gradient-to-br from-[#182C61] to-[#182C61] text-[#D4AF37] select-none shadow-xs`}
      style={hideBorder ? undefined : { borderColor: partyColor }}
    >
      <VectorAvatarIcon code={avatar} className="w-[52%] h-[52%] text-[#D4AF37]" />
    </div>
  );
}

export function ChristmasLightsSvg() {
  const bulbs = [
    { x: 6, c: '#F43F5E', delay: '0s' },
    { x: 16, c: '#FBBF24', delay: '0.35s' },
    { x: 26, c: '#34D399', delay: '0.7s' },
    { x: 36, c: '#60A5FA', delay: '0.2s' },
    { x: 46, c: '#F43F5E', delay: '0.55s' },
    { x: 56, c: '#FBBF24', delay: '0.9s' },
    { x: 66, c: '#34D399', delay: '0.15s' },
    { x: 76, c: '#60A5FA', delay: '0.6s' },
    { x: 86, c: '#F43F5E', delay: '0.4s' },
    { x: 95, c: '#FBBF24', delay: '0.8s' },
  ];

  return (
    <div className="pointer-events-none relative h-3 w-full overflow-hidden" aria-hidden="true">
      <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="w-full h-3">
        <path
          d="M0,1 Q12,9 25,2 T50,2 T75,2 T100,1"
          fill="none"
          stroke="#1E3A5F"
          strokeWidth="0.9"
        />
      </svg>
      {bulbs.map((b) => (
        <span
          key={b.x}
          className="natal-bulb absolute top-[4px] w-2 h-2.5 rounded-full"
          style={{
            left: `${b.x}%`,
            backgroundColor: b.c,
            boxShadow: `0 0 8px 1px ${b.c}`,
            animationDelay: b.delay,
          }}
        />
      ))}
    </div>
  );
}

export function NewYearLightsSvg() {
  const sparkles = [
    { x: 5, c: '#FBBF24', delay: '0s' },
    { x: 14, c: '#E2E8F0', delay: '0.25s' },
    { x: 24, c: '#F59E0B', delay: '0.5s' },
    { x: 34, c: '#38BDF8', delay: '0.15s' },
    { x: 44, c: '#FDE68A', delay: '0.45s' },
    { x: 54, c: '#FBBF24', delay: '0.7s' },
    { x: 64, c: '#E2E8F0', delay: '0.2s' },
    { x: 74, c: '#38BDF8', delay: '0.55s' },
    { x: 84, c: '#F59E0B', delay: '0.35s' },
    { x: 94, c: '#FDE68A', delay: '0.65s' },
  ];

  return (
    <div className="pointer-events-none relative h-3 w-full overflow-hidden" aria-hidden="true">
      <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="w-full h-3">
        <path
          d="M0,2 Q25,8 50,2 T100,2"
          fill="none"
          stroke="#E0AE49"
          strokeOpacity="0.45"
          strokeWidth="0.7"
        />
      </svg>
      {sparkles.map((s) => (
        <span
          key={s.x}
          className="natal-bulb absolute top-[3px] w-2 h-2 rotate-45"
          style={{
            left: `${s.x}%`,
            backgroundColor: s.c,
            boxShadow: `0 0 10px 2px ${s.c}`,
            animationDelay: s.delay,
          }}
        />
      ))}
    </div>
  );
}

export function NewYearFireworksSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="2.6" fill="#FDE68A" />
      <path d="M18 4V11M18 25V32M4 18H11M25 18H32" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 8.5L13 13M23 23L27.5 27.5M27.5 8.5L23 13M13 23L8.5 27.5" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="18" cy="3.5" r="1.3" fill="#F43F5E" />
      <circle cx="32.5" cy="18" r="1.3" fill="#FBBF24" />
      <circle cx="18" cy="32.5" r="1.3" fill="#38BDF8" />
      <circle cx="3.5" cy="18" r="1.3" fill="#FDE68A" />
    </svg>
  );
}

export function RoyalBritishSealSvg({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" aria-label="Selo Real Dourado da Coroa Britânica">
      <defs>
        <radialGradient id="royalGoldGrad" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#EAB308" />
          <stop offset="85%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#78350F" />
        </radialGradient>
        <linearGradient id="royalBandGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <path id="sealTopArc" d="M 20 60 A 40 40 0 1 1 100 60" />
        <path id="sealBottomArc" d="M 102 62 A 42 42 0 1 1 18 62" />
      </defs>
      {/* Serrated outer wax/gold border */}
      <circle cx="60" cy="60" r="56" fill="url(#royalGoldGrad)" opacity="0.22" />
      <circle cx="60" cy="60" r="52" stroke="url(#royalBandGrad)" strokeWidth="2.8" strokeDasharray="4 2.5" />
      <circle cx="60" cy="60" r="46" stroke="#FCD34D" strokeWidth="1.4" />
      <circle cx="60" cy="60" r="32" stroke="#F59E0B" strokeWidth="1.1" strokeOpacity="0.7" />
      {/* Curved Portuguese & Royal inscriptions */}
      <text fill="#FDE68A" fontSize="7.4" fontWeight="800" letterSpacing="1.6">
        <textPath href="#sealTopArc" startOffset="50%" textAnchor="middle">
          COROA BRITÂNICA
        </textPath>
      </text>
      <text fill="#FBBF24" fontSize="6.6" fontWeight="700" letterSpacing="1.4">
        <textPath href="#sealBottomArc" startOffset="50%" textAnchor="middle">
          SELO REAL · REINO UNIDO
        </textPath>
      </text>
      {/* St Edward's Crown emblem in the center */}
      <g transform="translate(36, 36)">
        {/* Cross atop */}
        <path d="M24 4V11M20.5 7.5H27.5" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
        {/* Globe (monde) */}
        <circle cx="24" cy="13.2" r="2.8" fill="url(#royalGoldGrad)" stroke="#FEF08A" strokeWidth="1" />
        {/* Crown arches & crosses */}
        <path
          d="M11 30L8 19L16 23L24 15L32 23L40 19L37 30H11Z"
          fill="url(#royalGoldGrad)"
          stroke="#FEF08A"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Crown jewels */}
        <circle cx="24" cy="24" r="2.2" fill="#C8102E" stroke="#FDE68A" strokeWidth="0.8" />
        <circle cx="15.5" cy="25.5" r="1.6" fill="#1D4ED8" stroke="#FDE68A" strokeWidth="0.7" />
        <circle cx="32.5" cy="25.5" r="1.6" fill="#1D4ED8" stroke="#FDE68A" strokeWidth="0.7" />
        {/* Ermine headband */}
        <rect x="10.5" y="30.5" width="27" height="4.5" rx="2" fill="#FDE68A" stroke="#92400E" strokeWidth="1" />
        <circle cx="15" cy="32.7" r="0.9" fill="#78350F" />
        <circle cx="24" cy="32.7" r="0.9" fill="#78350F" />
        <circle cx="33" cy="32.7" r="0.9" fill="#78350F" />
      </g>
    </svg>
  );
}

export function RoyalCoatOfArmsSvg({
  className = 'w-12 h-12',
  style,
  variant = 'color',
}: {
  className?: string;
  style?: React.CSSProperties;
  variant?: 'color' | 'gold' | 'watermark';
}) {
  const [imgErr, setImgErr] = useState(false);

  const src =
    variant === 'gold'
      ? '/assets/royal-coat-of-arms-gold.svg'
      : variant === 'watermark'
      ? '/assets/royal-coat-of-arms-watermark.svg'
      : '/assets/royal-coat-of-arms-uk.svg';

  if (!imgErr) {
    return (
      <img
        src={src}
        alt="Brasão Real do Reino Unido (Royal Coat of Arms)"
        className={`${className} object-contain select-none pointer-events-none`}
        style={style}
        draggable={false}
        onError={() => setImgErr(true)}
      />
    );
  }

  return (
    <svg viewBox="0 0 120 110" className={className} style={style} fill="none" aria-label="Brasão Real do Reino Unido (Royal Coat of Arms)">
      <path d="M51 11C51 7 55 5 60 5C65 5 69 7 69 11L66 16H54L51 11Z" fill="#E8B84B" stroke="#78350F" strokeWidth="1.2" />
      <circle cx="60" cy="4" r="1.8" fill="#C8102E" />
      <path d="M49 16H71L68 23H52L49 16Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
      <ellipse cx="60" cy="52" rx="22" ry="26" fill="#012169" stroke="#E8B84B" strokeWidth="2" />
      <path d="M42 32H78V57C78 69 60 76 60 76C60 76 42 69 42 57V32Z" fill="#B91C1C" stroke="#FBBF24" strokeWidth="2" />
      <path d="M60 32H78V52H60V32Z" fill="#F59E0B" />
      <path d="M42 52H60V76C50 71 42 64 42 57V52Z" fill="#012169" />
      <path d="M60 32V76M42 52H78" stroke="#FDE68A" strokeWidth="1.4" />
      <path d="M18 82H102C106 82 108 93 102 96H18C12 93 14 82 18 82Z" fill="#0F172A" stroke="#E8B84B" strokeWidth="1.6" />
      <text x="60" y="91.5" fill="#FDE68A" fontSize="6.1" fontWeight="800" letterSpacing="0.8" textAnchor="middle">
        REINO UNIDO · COROA
      </text>
    </svg>
  );
}

export function UniversityCrestSvg({
  className = 'w-16 h-16',
  universityName = 'Universidade',
  logoUrl,
}: {
  className?: string;
  universityName?: string;
  logoUrl?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  if (logoUrl && !imgErr) {
    return (
      <img
        src={logoUrl}
        alt={`Brasão de ${universityName}`}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${className} object-contain shrink-0`}
      />
    );
  }

  const words = universityName
    .replace(/^universidade\s+(de|da|do)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const monogram =
    words.length >= 2
      ? `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase()
      : (words[0] || 'RU').slice(0, 3).toUpperCase();

  return (
    <svg viewBox="0 0 120 112" className={className} fill="none" aria-label={`Brasão acadêmico de ${universityName}`}>
      {/* Gold laurel wreath left */}
      <g stroke="#B88E38" strokeWidth="1.5" fill="#C9A24B" fillOpacity="0.85">
        <path d="M58 98 C30 92, 16 70, 20 42 C22 28, 30 16, 39 10" fill="none" stroke="#9B7524" strokeWidth="2.2" />
        <ellipse cx="22" cy="40" rx="5.5" ry="2.4" transform="rotate(-55 22 40)" />
        <ellipse cx="20" cy="52" rx="6" ry="2.4" transform="rotate(-38 20 52)" />
        <ellipse cx="22" cy="64" rx="6" ry="2.4" transform="rotate(-18 22 64)" />
        <ellipse cx="28" cy="76" rx="6" ry="2.4" transform="rotate(8 28 76)" />
        <ellipse cx="37" cy="86" rx="6" ry="2.4" transform="rotate(28 37 86)" />
        <ellipse cx="48" cy="94" rx="5.5" ry="2.2" transform="rotate(42 48 94)" />
        <ellipse cx="28" cy="28" rx="5.2" ry="2.2" transform="rotate(-70 28 28)" />
        <ellipse cx="36" cy="18" rx="4.6" ry="2" transform="rotate(-82 36 18)" />
      </g>
      {/* Gold laurel wreath right */}
      <g stroke="#B88E38" strokeWidth="1.5" fill="#C9A24B" fillOpacity="0.85">
        <path d="M62 98 C90 92, 104 70, 100 42 C98 28, 90 16, 81 10" fill="none" stroke="#9B7524" strokeWidth="2.2" />
        <ellipse cx="98" cy="40" rx="5.5" ry="2.4" transform="rotate(55 98 40)" />
        <ellipse cx="100" cy="52" rx="6" ry="2.4" transform="rotate(38 100 52)" />
        <ellipse cx="98" cy="64" rx="6" ry="2.4" transform="rotate(18 98 64)" />
        <ellipse cx="92" cy="76" rx="6" ry="2.4" transform="rotate(-8 92 76)" />
        <ellipse cx="83" cy="86" rx="6" ry="2.4" transform="rotate(-28 83 86)" />
        <ellipse cx="72" cy="94" rx="5.5" ry="2.2" transform="rotate(-42 72 94)" />
        <ellipse cx="92" cy="28" rx="5.2" ry="2.2" transform="rotate(70 92 28)" />
        <ellipse cx="84" cy="18" rx="4.6" ry="2" transform="rotate(82 84 18)" />
      </g>
      {/* Bottom ribbon knot */}
      <path d="M52 96L60 101L68 96" stroke="#9B7524" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* Royal Navy Academic Shield */}
      <path
        d="M35 20 H85 V55 C85 74 60 88 60 88 C60 88 35 74 35 55 Z"
        fill="#132548"
        stroke="#C5A059"
        strokeWidth="3"
      />
      <path
        d="M38.5 23.5 H81.5 V54 C81.5 70.5 60 83.2 60 83.2 C60 83.2 38.5 70.5 38.5 54 Z"
        fill="#10203E"
        stroke="#E6C982"
        strokeWidth="0.9"
        strokeOpacity="0.65"
      />
      {/* Top two small academic crowns */}
      <path d="M43 32 L42 27 L45 29.2 L47 26.5 L49 29.2 L52 27 L51 32 Z" fill="#E3BE6C" />
      <path d="M69 32 L68 27 L71 29.2 L73 26.5 L75 29.2 L78 27 L77 32 Z" fill="#E3BE6C" />
      {/* Bottom small academic crown */}
      <path d="M55 72 L54 67.5 L57 69.5 L60 66.8 L63 69.5 L66 67.5 L65 72 Z" fill="#E3BE6C" />
      {/* Open parchment book in center */}
      <path
        d="M42 40 Q51 38 60 42 Q69 38 78 40 L78 60 Q69 57.5 60 61.5 Q51 57.5 42 60 Z"
        fill="#FBF7EC"
        stroke="#C5A059"
        strokeWidth="1.2"
      />
      <path d="M60 42 V61.5" stroke="#8C6D2F" strokeWidth="1" />
      {/* Book monogram lines */}
      <text
        x="51"
        y="53"
        fill="#132548"
        fontSize="6.8"
        fontWeight="800"
        textAnchor="middle"
        fontFamily="Georgia, serif"
      >
        {monogram.slice(0, 2)}
      </text>
      <path d="M64 46 H74 M64 49.5 H74 M64 53 H72 M64 56 H71" stroke="#334155" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

export function CrimsonWaxSealSvg({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 132 132" className={className} fill="none" aria-label="Selo Real de Lacre da Chancelaria da Coroa">
      <defs>
        <radialGradient id="crimsonWaxOuter" cx="35%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#C43B35" />
          <stop offset="48%" stopColor="#9E2A2B" />
          <stop offset="86%" stopColor="#6E1618" />
          <stop offset="100%" stopColor="#4B0D0F" />
        </radialGradient>
        <radialGradient id="crimsonWaxInner" cx="42%" cy="34%" r="68%">
          <stop offset="0%" stopColor="#8E2022" />
          <stop offset="70%" stopColor="#6B1315" />
          <stop offset="100%" stopColor="#4D0B0C" />
        </radialGradient>
        <path id="cwTopArc" d="M 22 66 A 44 44 0 1 1 110 66" />
        <path id="cwBottomArc" d="M 112 68 A 46 46 0 1 1 20 68" />
      </defs>
      {/* Organic wax seal wavy perimeter */}
      <path
        d="M66 5 C77 4, 83 10, 94 12 C105 14, 111 22, 116 32 C121 42, 127 50, 126 62 C125 74, 122 84, 116 94 C110 104, 102 113, 91 119 C80 124, 70 128, 59 125 C48 123, 38 119, 29 111 C20 104, 13 94, 9 82 C5 70, 5 57, 10 45 C14 33, 21 23, 32 16 C42 9, 55 6, 66 5 Z"
        fill="url(#crimsonWaxOuter)"
        stroke="#4D0E10"
        strokeWidth="1.5"
      />
      <circle cx="66" cy="66" r="52" stroke="#E5B95C" strokeWidth="1.2" strokeOpacity="0.65" />
      <circle cx="66" cy="66" r="48" fill="url(#crimsonWaxInner)" stroke="#D9A74A" strokeWidth="1.6" />
      <circle cx="66" cy="66" r="35" stroke="#E5C068" strokeWidth="1" strokeDasharray="2.5 2" strokeOpacity="0.7" />
      <text fill="#F6DBA0" fontSize="6.7" fontWeight="700" letterSpacing="1.3">
        <textPath href="#cwTopArc" startOffset="50%" textAnchor="middle">
          SELO REAL · CHANCELARIA
        </textPath>
      </text>
      <text fill="#F6DBA0" fontSize="6.6" fontWeight="700" letterSpacing="1.3">
        <textPath href="#cwBottomArc" startOffset="50%" textAnchor="middle">
          VALIDADO
        </textPath>
      </text>
      {/* Embossed gold crown & shield in center */}
      <g transform="translate(42, 42)">
        <path d="M24 3V9M21 6H27" stroke="#F6DBA0" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M12 20 L10 12 L17 16 L24 9.5 L31 16 L38 12 L36 20 Z"
          fill="#D4A64B"
          stroke="#FCE7B2"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <path
          d="M13 23 H35 V34 C35 41 24 46 24 46 C24 46 13 41 13 34 Z"
          fill="#9E2A2B"
          stroke="#F6DBA0"
          strokeWidth="1.3"
        />
        <path d="M24 23 V46 M13 33.5 H35" stroke="#F6DBA0" strokeWidth="1" strokeOpacity="0.85" />
      </g>
    </svg>
  );
}

export function NavyAcademicSealSvg({
  className = 'w-24 h-24',
  universityName = 'Universidade',
  logoUrl,
}: {
  className?: string;
  universityName?: string;
  logoUrl?: string;
}) {
  const shortUni = universityName
    .replace(/^universidade\s+(de|da|do)\s+/i, '')
    .toUpperCase()
    .slice(0, 18);

  return (
    <svg viewBox="0 0 132 132" className={className} fill="none" aria-label={`Selo Acadêmico de ${universityName}`}>
      <defs>
        <radialGradient id="navySealGrad" cx="35%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#1D3566" />
          <stop offset="55%" stopColor="#112240" />
          <stop offset="100%" stopColor="#091326" />
        </radialGradient>
        <path id="naTopArc" d="M 22 66 A 44 44 0 1 1 110 66" />
        <path id="naBottomArc" d="M 112 68 A 46 46 0 1 1 20 68" />
      </defs>
      {/* Serrated edge */}
      <circle cx="66" cy="66" r="61" fill="url(#navySealGrad)" stroke="#091326" strokeWidth="1.5" />
      <circle cx="66" cy="66" r="57" stroke="#C5A059" strokeWidth="2.4" strokeDasharray="3.5 2.5" />
      <circle cx="66" cy="66" r="52" stroke="#E5C068" strokeWidth="1.2" strokeOpacity="0.8" />
      <circle cx="66" cy="66" r="35" stroke="#C5A059" strokeWidth="1.1" strokeOpacity="0.7" />
      <text fill="#EED28C" fontSize="6.1" fontWeight="700" letterSpacing="1.05">
        <textPath href="#naTopArc" startOffset="50%" textAnchor="middle">
          {`SELO ACADÊMICO · ${shortUni}`}
        </textPath>
      </text>
      <text fill="#EED28C" fontSize="6.4" fontWeight="700" letterSpacing="1.4">
        <textPath href="#naBottomArc" startOffset="50%" textAnchor="middle">
          VALIDADO
        </textPath>
      </text>
      {logoUrl ? (
        <image href={logoUrl} x="42" y="42" width="48" height="48" preserveAspectRatio="xMidYMid meet" />
      ) : (
        <g transform="translate(42, 41)">
          <path
            d="M8 8 H40 V26 C40 37 24 45 24 45 C24 45 8 37 8 26 Z"
            fill="#1B3464"
            stroke="#E5C068"
            strokeWidth="1.6"
          />
          <path d="M13 18 Q18.5 16.5 24 19 Q29.5 16.5 35 18 V30 Q29.5 28.5 24 31 Q18.5 28.5 13 30 Z" fill="#FBF7EC" />
          <path d="M24 19 V31" stroke="#112240" strokeWidth="0.9" />
          <path d="M18 14 L17.5 11 L20.5 12.6 L24 10.2 L27.5 12.6 L30.5 11 L30 14 Z" fill="#E5C068" />
        </g>
      )}
    </svg>
  );
}

export function RoyalSealBadge({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <div className={`relative flex flex-col items-center justify-center p-2 rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-amber-700 shadow-lg border-2 border-amber-300 ${className}`}>
      <div className="absolute inset-1 rounded-full border border-dashed border-amber-900/40 pointer-events-none" />
      <RoyalCoatOfArmsSvg className="w-11 h-11 drop-shadow-sm z-10" />
      <span className="text-[7px] font-extrabold text-amber-950 tracking-wider uppercase mt-0.5 z-10">Selo Real</span>
    </div>
  );
}

export function HollyBranchSvg({ className = 'w-8 h-5 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 24" className={className} fill="none" aria-hidden="true">
      <path d="M4 20C12 20 20 12 36 4M12 20C16 14 24 10 36 4" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 16C12 12 18 10 22 14C18 16 14 16 14 16Z" fill="#16A34A" />
      <path d="M22 10C20 6 26 4 30 8C26 10 22 10 22 10Z" fill="#16A34A" />
      <circle cx="18" cy="12" r="2.5" fill="#DC2626" />
      <circle cx="21" cy="14" r="2" fill="#FBBF24" />
      <circle cx="25" cy="8" r="2.5" fill="#DC2626" />
    </svg>
  );
}

export function LondonNewYearHeaderFireworks() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10 select-none" aria-hidden="true">
      {/* Burst 1: Royal Gold (Left 18%) */}
      <div className="absolute left-[16%] top-[30%] -translate-x-1/2 -translate-y-1/2 animate-firework-burst-1">
        <svg viewBox="0 0 60 60" className="w-12 h-12">
          <circle cx="30" cy="30" r="1.5" fill="#FEF08A" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="30"
              y1="30"
              x2={30 + 15 * Math.cos((deg * Math.PI) / 180)}
              y2={30 + 15 * Math.sin((deg * Math.PI) / 180)}
              stroke="#FBBF24"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeDasharray="2 3"
            />
          ))}
          <circle cx="17" cy="19" r="1" fill="#D4AF37" />
          <circle cx="43" cy="20" r="1" fill="#FEF08A" />
          <circle cx="20" cy="41" r="1" fill="#FBBF24" />
          <circle cx="41" cy="40" r="1" fill="#D4AF37" />
        </svg>
      </div>

      {/* Burst 2: Elegant Silver (Center 50%) */}
      <div className="absolute left-[50%] top-[35%] -translate-x-1/2 -translate-y-1/2 animate-firework-burst-2">
        <svg viewBox="0 0 60 60" className="w-14 h-14">
          <circle cx="30" cy="30" r="1.5" fill="#FFFFFF" />
          {[22, 67, 112, 157, 202, 247, 292, 337].map((deg) => (
            <line
              key={deg}
              x1="30"
              y1="30"
              x2={30 + 16 * Math.cos((deg * Math.PI) / 180)}
              y2={30 + 16 * Math.sin((deg * Math.PI) / 180)}
              stroke="#E2E8F0"
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeDasharray="2 2"
            />
          ))}
          <circle cx="19" cy="21" r="1" fill="#F8FAFC" />
          <circle cx="41" cy="19" r="1" fill="#E2E8F0" />
          <circle cx="22" cy="41" r="1" fill="#F8FAFC" />
          <circle cx="39" cy="39" r="1" fill="#CBD5E1" />
        </svg>
      </div>

      {/* Burst 3: Royal Blue (Right 80%) */}
      <div className="absolute left-[80%] top-[30%] -translate-x-1/2 -translate-y-1/2 animate-firework-burst-3">
        <svg viewBox="0 0 60 60" className="w-12 h-12">
          <circle cx="30" cy="30" r="1.5" fill="#38BDF8" />
          {[10, 55, 100, 145, 190, 235, 280, 325].map((deg) => (
            <line
              key={deg}
              x1="30"
              y1="30"
              x2={30 + 14 * Math.cos((deg * Math.PI) / 180)}
              y2={30 + 14 * Math.sin((deg * Math.PI) / 180)}
              stroke="#60A5FA"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeDasharray="2 3"
            />
          ))}
          <circle cx="19" cy="19" r="1" fill="#38BDF8" />
          <circle cx="41" cy="22" r="1" fill="#93C5FD" />
          <circle cx="22" cy="39" r="1" fill="#60A5FA" />
          <circle cx="39" cy="38" r="1" fill="#38BDF8" />
        </svg>
      </div>

      <style>{`
        @keyframes fireworkBurst1 {
          0% { transform: scale(0.2); opacity: 0; }
          25% { transform: scale(1); opacity: 0.95; }
          50% { transform: scale(1.15) translateY(2px); opacity: 0.6; }
          75% { transform: scale(1.25) translateY(4px); opacity: 0; }
          100% { opacity: 0; }
        }
        @keyframes fireworkBurst2 {
          0% { opacity: 0; }
          30% { transform: scale(0.2); opacity: 0; }
          50% { transform: scale(1); opacity: 0.95; }
          75% { transform: scale(1.2) translateY(2px); opacity: 0.5; }
          90% { transform: scale(1.3) translateY(4px); opacity: 0; }
          100% { opacity: 0; }
        }
        @keyframes fireworkBurst3 {
          0% { opacity: 0; }
          60% { transform: scale(0.2); opacity: 0; }
          75% { transform: scale(1); opacity: 0.95; }
          90% { transform: scale(1.15) translateY(2px); opacity: 0.5; }
          100% { transform: scale(1.25) translateY(4px); opacity: 0; }
        }
        .animate-firework-burst-1 { animation: fireworkBurst1 2.8s infinite ease-out; }
        .animate-firework-burst-2 { animation: fireworkBurst2 2.8s infinite ease-out; }
        .animate-firework-burst-3 { animation: fireworkBurst3 2.8s infinite ease-out; }
      `}</style>
    </div>
  );
}

export function SnowEffectOverlay() {
  const flakes = Array.from({ length: 22 }, (_, i) => ({
    id: i,
    left: `${(i * 4.5) % 100}%`,
    size: `${Math.max(3, (i % 4) + 3)}px`,
    duration: `${6 + (i % 7)}s`,
    delay: `${(i * 0.4) % 5}s`,
    opacity: 0.4 + (i % 5) * 0.12,
  }));

  return (
    <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden" aria-hidden="true">
      {flakes.map((f) => (
        <div
          key={f.id}
          className="absolute bg-white rounded-full animate-snow-fall"
          style={{
            left: f.left,
            top: '-20px',
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: f.duration,
            animationDelay: f.delay,
            animationIterationCount: 'infinite',
            animationTimingFunction: 'linear',
          }}
        />
      ))}
      <style>{`
        @keyframes snowFall {
          0% { transform: translateY(-10px) translateX(0px); }
          50% { transform: translateY(50vh) translateX(15px); }
          100% { transform: translateY(105vh) translateX(-10px); }
        }
        .animate-snow-fall {
          animation-name: snowFall;
        }
      `}</style>
    </div>
  );
}

export function GoldenSparklesEffectOverlay() {
  const sparkles = Array.from({ length: 22 }, (_, i) => ({
    id: i,
    left: `${(i * 4.5) % 100}%`,
    size: `${Math.max(4, (i % 4) + 4)}px`,
    color: i % 2 === 0 ? '#FBBF24' : '#E2E8F0',
    duration: `${5 + (i % 6)}s`,
    delay: `${(i * 0.35) % 4}s`,
    opacity: 0.5 + (i % 4) * 0.12,
  }));

  return (
    <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden" aria-hidden="true">
      {sparkles.map((s) => (
        <div
          key={s.id}
          className="absolute rotate-45 animate-sparkle-fall"
          style={{
            left: s.left,
            top: '-20px',
            width: s.size,
            height: s.size,
            backgroundColor: s.color,
            boxShadow: `0 0 8px 1px ${s.color}`,
            opacity: s.opacity,
            animationDuration: s.duration,
            animationDelay: s.delay,
            animationIterationCount: 'infinite',
            animationTimingFunction: 'linear',
          }}
        />
      ))}
      <style>{`
        @keyframes sparkleFall {
          0% { transform: translateY(-10px) rotate(0deg) scale(0.8); }
          50% { transform: translateY(50vh) rotate(180deg) scale(1.2); }
          100% { transform: translateY(105vh) rotate(360deg) scale(0.9); }
        }
        .animate-sparkle-fall {
          animation-name: sparkleFall;
        }
      `}</style>
    </div>
  );
}

/**
 * Lateral-only New Year 2027 festive overlay (strictly left & right screen margins).
 * Renders subtle metallic gold/silver serpentine ribbons, champagne sparkles, and fine confetti
 * without any fireworks or vertical space consumed.
 */
export function NewYear2027SideMarginsOverlay() {
  const confetti = [
    // Left rail
    { id: 'l1', left: '12%', size: 4, color: '#F5D77A', shape: 'rect', dur: '7.5s', delay: '0s', op: 0.65 },
    { id: 'l2', left: '42%', size: 3, color: '#E2E8F0', shape: 'dot', dur: '9s', delay: '1.2s', op: 0.55 },
    { id: 'l3', left: '68%', size: 4, color: '#D4AF37', shape: 'rect', dur: '8.2s', delay: '2.4s', op: 0.6 },
    { id: 'l4', left: '26%', size: 3, color: '#FFF3C4', shape: 'dot', dur: '10s', delay: '3.6s', op: 0.5 },
    { id: 'l5', left: '54%', size: 5, color: '#C0C8D4', shape: 'diamond', dur: '8.8s', delay: '0.7s', op: 0.55 },
    { id: 'l6', left: '80%', size: 3, color: '#FBBF24', shape: 'dot', dur: '9.6s', delay: '4.1s', op: 0.55 },
    { id: 'l7', left: '20%', size: 4, color: '#FDE68A', shape: 'rect', dur: '11s', delay: '2.0s', op: 0.45 },
    { id: 'l8', left: '60%', size: 3, color: '#E5E7EB', shape: 'dot', dur: '8.4s', delay: '5.0s', op: 0.5 },
  ];

  const sparkles = [
    { id: 's1', left: '18%', top: '14%', size: 11, color: '#FDE68A', delay: '0s' },
    { id: 's2', left: '64%', top: '28%', size: 8, color: '#E2E8F0', delay: '1.1s' },
    { id: 's3', left: '34%', top: '52%', size: 10, color: '#F5D77A', delay: '2.2s' },
    { id: 's4', left: '72%', top: '68%', size: 9, color: '#FFF8DC', delay: '0.6s' },
    { id: 's5', left: '24%', top: '84%', size: 8, color: '#D4AF37', delay: '1.7s' },
  ];

  const renderRail = (side: 'left' | 'right') => (
    <div
      className={`fixed inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} w-5 sm:w-10 xl:w-20 pointer-events-none z-10 overflow-hidden select-none opacity-45 xl:opacity-65`}
      aria-hidden="true"
    >
      {/* Subtle vertical metallic gold & silver serpentine ribbons hugging the outer margin */}
      <svg
        viewBox="0 0 80 600"
        preserveAspectRatio="none"
        className={`absolute inset-y-0 ${side === 'left' ? 'left-0' : 'right-0 -scale-x-100'} w-10 sm:w-14 lg:w-20 h-full opacity-55`}
      >
        <defs>
          <linearGradient id={`nyGoldRibbon_${side}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.9" />
            <stop offset="35%" stopColor="#D4AF37" stopOpacity="0.7" />
            <stop offset="70%" stopColor="#F5D77A" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`nySilverRibbon_${side}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.75" />
            <stop offset="45%" stopColor="#CBD5E1" stopOpacity="0.45" />
            <stop offset="85%" stopColor="#94A3B8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M14,0 C28,55 4,110 18,165 C32,220 6,280 20,340 C32,400 8,465 16,530 C20,565 12,585 10,600"
          fill="none"
          stroke={`url(#nyGoldRibbon_${side})`}
          strokeWidth="2.4"
          strokeLinecap="round"
          className="animate-ny-sway"
        />
        <path
          d="M34,0 C20,65 44,125 28,185 C14,245 40,305 26,370 C14,430 36,485 24,545 L20,600"
          fill="none"
          stroke={`url(#nySilverRibbon_${side})`}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="6 3"
          className="animate-ny-sway-slow"
        />
        <path
          d="M4,0 C16,75 2,145 12,215 C22,285 2,355 10,430 L6,520"
          fill="none"
          stroke={`url(#nyGoldRibbon_${side})`}
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>

      {/* Champagne sparkles shimmering along the side margins */}
      {sparkles.map((sp) => (
        <svg
          key={`${side}_${sp.id}`}
          viewBox="0 0 24 24"
          className="absolute animate-ny-twinkle"
          style={{
            left: sp.left,
            top: sp.top,
            width: sp.size,
            height: sp.size,
            animationDelay: sp.delay,
          }}
        >
          <path
            d="M12 0 L14.2 9.8 L24 12 L14.2 14.2 L12 24 L9.8 14.2 L0 12 L9.8 9.8 Z"
            fill={sp.color}
          />
        </svg>
      ))}

      {/* Fine metallic gold & silver confetti falling softly down the edges */}
      {confetti.map((c, idx) => (
        <span
          key={`${side}_${c.id}`}
          className={`absolute animate-ny-confetti ${
            c.shape === 'dot' ? 'rounded-full' : c.shape === 'diamond' ? 'rotate-45 rounded-[1px]' : 'rounded-[1px]'
          }`}
          style={{
            left: c.left,
            top: '-14px',
            width: c.shape === 'rect' ? `${c.size + 3}px` : `${c.size}px`,
            height: `${c.size}px`,
            backgroundColor: c.color,
            boxShadow: `0 0 6px ${c.color}66`,
            opacity: c.op,
            animationDuration: c.dur,
            animationDelay: side === 'right' ? `${(idx * 0.55 + 0.9).toFixed(2)}s` : c.delay,
          }}
        />
      ))}
    </div>
  );

  return (
    <>
      {renderRail('left')}
      {renderRail('right')}
      <style>{`
        @keyframes nyConfettiFall {
          0% { transform: translateY(-16px) translateX(0px) rotate(0deg); opacity: 0; }
          10% { opacity: 0.7; }
          50% { transform: translateY(50vh) translateX(6px) rotate(180deg); opacity: 0.65; }
          90% { opacity: 0.5; }
          100% { transform: translateY(105vh) translateX(-4px) rotate(360deg); opacity: 0; }
        }
        @keyframes nySway {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(2.5px); }
        }
        @keyframes nyTwinkle {
          0%, 100% { transform: scale(0.55); opacity: 0.25; }
          50% { transform: scale(1.1); opacity: 0.85; }
        }
        .animate-ny-confetti {
          animation-name: nyConfettiFall;
          animation-iteration-count: infinite;
          animation-timing-function: linear;
        }
        .animate-ny-sway {
          animation: nySway 7s ease-in-out infinite;
          transform-origin: top center;
        }
        .animate-ny-sway-slow {
          animation: nySway 10s ease-in-out infinite reverse;
          transform-origin: top center;
        }
        .animate-ny-twinkle {
          animation: nyTwinkle 3.8s ease-in-out infinite;
        }
      `}</style>
    </>
  );
}

/**
 * British Art Déco gold side frame overlay with tiny crown ornaments and discreet "2027" corner seals.
 * Pure pointer-events-none overlay so zero vertical space is added to existing cards.
 */
export function ArtDecoGoldFrame({ compact = false }: { compact?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 rounded-[inherit] z-10 overflow-hidden select-none" aria-hidden="true">
      {/* Left & Right stepped Art Déco gold vertical borders */}
      <div className="absolute inset-y-4 left-[3px] w-[2px] bg-gradient-to-b from-[#F5D77A]/80 via-[#D4AF37]/30 to-[#F5D77A]/70 rounded-full" />
      <div className="absolute inset-y-7 left-[7px] w-px bg-gradient-to-b from-[#F5D77A]/45 via-transparent to-[#F5D77A]/45" />
      <div className="absolute inset-y-4 right-[3px] w-[2px] bg-gradient-to-b from-[#F5D77A]/80 via-[#D4AF37]/30 to-[#F5D77A]/70 rounded-full" />
      <div className="absolute inset-y-7 right-[7px] w-px bg-gradient-to-b from-[#F5D77A]/45 via-transparent to-[#F5D77A]/45" />

      {/* Top-Left Art Déco stepped bracket */}
      <svg viewBox="0 0 44 44" className={`absolute top-0 left-0 ${compact ? 'w-7 h-7' : 'w-9 h-9'} opacity-85`}>
        <path d="M2 22 L2 6 Q2 2 6 2 L24 2" fill="none" stroke="#F5D77A" strokeWidth="1.8" />
        <path d="M6 16 L6 8 Q6 6 8 6 L18 6" fill="none" stroke="#D4AF37" strokeWidth="1" opacity="0.75" />
        <circle cx="10" cy="10" r="1.4" fill="#FFF3C4" />
      </svg>

      {/* Top-Right Art Déco stepped bracket */}
      <svg viewBox="0 0 44 44" className={`absolute top-0 right-0 ${compact ? 'w-7 h-7' : 'w-9 h-9'} opacity-85 -scale-x-100`}>
        <path d="M2 22 L2 6 Q2 2 6 2 L24 2" fill="none" stroke="#F5D77A" strokeWidth="1.8" />
        <path d="M6 16 L6 8 Q6 6 8 6 L18 6" fill="none" stroke="#D4AF37" strokeWidth="1" opacity="0.75" />
        <circle cx="10" cy="10" r="1.4" fill="#FFF3C4" />
      </svg>

      {/* Bottom-Left & Bottom-Right subtle gold brackets */}
      <svg viewBox="0 0 32 32" className="absolute bottom-0 left-0 w-6 h-6 opacity-65 -scale-y-100">
        <path d="M2 16 L2 5 Q2 2 5 2 L16 2" fill="none" stroke="#D4AF37" strokeWidth="1.5" />
      </svg>
      <svg viewBox="0 0 32 32" className="absolute bottom-0 right-0 w-6 h-6 opacity-65 -scale-x-100 -scale-y-100">
        <path d="M2 16 L2 5 Q2 2 5 2 L16 2" fill="none" stroke="#D4AF37" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

export function QueenOfficialSignature({
  monarchName = 'Elizabeth II, Regina',
  label = 'Assinatura Oficial da Monarca & Selo Real',
  dark = false,
  className = '',
}: {
  monarchName?: string;
  label?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        dark
          ? 'bg-[#122354] border-[#D4AF37]/35 text-[#F5E6B3]'
          : 'bg-[#FDF8EB] border-[#D4AF37]/40 text-[#4A3805]'
      } ${className}`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
            dark
              ? 'bg-[#182C61]/85 border-[#D4AF37]/50 text-[#D4AF37]'
              : 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#7C5808]'
          }`}
        >
          <CrownSvg className="w-5 h-5" />
        </div>
        <div>
          <div className="text-[10px] uppercase font-bold tracking-wider opacity-75">
            {label}
          </div>
          <div className="font-serif italic text-base font-bold tracking-wide">
            {monarchName}
          </div>
        </div>
      </div>
      <div className="text-right shrink-0">
        <span
          className={`px-2.5 py-1 rounded text-[10px] font-mono-num font-bold border uppercase ${
            dark
              ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#D4AF37]'
              : 'bg-[#D4AF37]/25 border-[#D4AF37]/50 text-[#7C5808]'
          }`}
        >
          SELO REAL · VALIDADO
        </span>
      </div>
    </div>
  );
}




