import React, { useState } from 'react';

export function UnionJackSvg({ className = 'w-7 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 60 36"
      className={`${className} rounded-[3px] shadow-xs shrink-0`}
      aria-label="Bandeira do Reino Unido (Union Jack)"
    >
      <clipPath id="ujClip">
        <rect width="60" height="36" rx="2" />
      </clipPath>
      <g clipPath="url(#ujClip)">
        <rect width="60" height="36" fill="#012169" />
        <path d="M0,0 L60,36 M60,0 L0,36" stroke="#FFFFFF" strokeWidth="7" />
        <path d="M0,0 L30,18 M60,36 L30,18 M60,0 L30,18 M0,36 L30,18" stroke="#C8102E" strokeWidth="3.2" />
        <path d="M30,0 V36 M0,18 H60" stroke="#FFFFFF" strokeWidth="10" />
        <path d="M30,0 V36 M0,18 H60" stroke="#C8102E" strokeWidth="6" />
      </g>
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
  subtitle,
  heightClass = 'h-44 sm:h-52',
  badge,
}: {
  src: string;
  alt: string;
  title: string;
  subtitle: string;
  heightClass?: string;
  badge?: React.ReactNode;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--line)] bg-[#0B1A33]`}>
      {!imgError ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#0B1A33] via-[#012169] to-[#4A0F1D] flex items-center justify-center">
          <CrownSvg className="w-12 h-12 opacity-40" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <UnionJackSvg className="w-5 h-3.5" />
            <span className="text-xs font-medium text-amber-300 truncate">{subtitle}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white leading-tight truncate">
            {title}
          </h2>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
    </div>
  );
}

export function CitizenAvatar({
  avatarUrl,
  avatar,
  name,
  partyColor = '#012169',
  sizeClass = 'w-12 h-12',
  textClass = 'text-xl',
  roundedClass = 'rounded-full',
}: {
  avatarUrl?: string;
  avatar?: string;
  name?: string;
  partyColor?: string;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  if (avatarUrl && !imgErr) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Foto de perfil'}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${sizeClass} ${roundedClass} object-cover shrink-0 border-2 shadow-xs bg-[#081530]`}
        style={{ borderColor: partyColor }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${textClass} flex items-center justify-center shrink-0 border-2 bg-gradient-to-br from-[#132954] to-[#0B1B3B] text-white select-none shadow-xs`}
      style={{ borderColor: partyColor }}
    >
      {avatar || '🇬🇧'}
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

export function RoyalCoatOfArmsSvg({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" aria-label="Brasão Real do Reino Unido">
      <path d="M50 8L62 18H38Z" fill="#E8B84B" stroke="#92400E" strokeWidth="1.5" />
      <circle cx="50" cy="8" r="2.5" fill="#C8102E" />
      <path d="M30 22H70V58C70 72 50 82 50 82C50 82 30 72 30 58V22Z" fill="#012169" stroke="#E8B84B" strokeWidth="2.5" />
      <path d="M50 22V82M30 42H70" stroke="#E8B84B" strokeWidth="1.5" />
      <path d="M37 30H43M37 34H43M37 38H43" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M57 50H63M57 54H63M57 58H63" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="60" cy="32" r="4" fill="#C8102E" />
      <path d="M37 54C37 50 43 50 43 54V66H39" stroke="#FDE68A" strokeWidth="1.5" fill="none" />
      <path d="M39 58H43M39 62H43" stroke="#FDE68A" strokeWidth="1" />
      <path d="M18 35C12 35 10 45 14 55C18 65 24 70 24 75" stroke="#E8B84B" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="15" cy="32" r="3.5" fill="#E8B84B" />
      <path d="M82 35C88 35 90 45 86 55C82 65 76 70 76 75" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M88 28L92 20" stroke="#E8B84B" strokeWidth="2" strokeLinecap="round" />
      <circle cx="85" cy="32" r="3" fill="#CBD5E1" />
      <path d="M42 16L50 10L58 16L56 22H44Z" fill="#FBBF24" stroke="#92400E" strokeWidth="1" />
      <circle cx="50" cy="8" r="1.5" fill="#C8102E" />
      <path d="M22 86H78C82 86 84 92 78 94H22C16 92 18 86 22 86Z" fill="#C8102E" stroke="#E8B84B" strokeWidth="1" />
      <text x="50" y="92" fill="#FDE68A" fontSize="5" fontWeight="800" textAnchor="middle">DIEU ET MON DROIT</text>
    </svg>
  );
}

export function RoyalSealBadge({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <div className={`relative flex flex-col items-center justify-center p-2 rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-amber-700 shadow-lg border-2 border-amber-300 ${className}`}>
      <div className="absolute inset-1 rounded-full border border-dashed border-amber-900/40 pointer-events-none" />
      <RoyalCoatOfArmsSvg className="w-10 h-10 drop-shadow-sm z-10" />
      <span className="text-[7px] font-extrabold text-amber-950 tracking-wider uppercase mt-0.5 z-10">Selo Real · Sancionado</span>
    </div>
  );
}


