import React, { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import type { Company } from '../types/game';
import {
  type InstitutionCrestKey,
  resolveInstitutionLogo,
} from '../utils/institutionLogos';

/**
 * Detailed vector heraldic crests used as reliable high-fidelity fallbacks
 * when an external Wikimedia Commons URL cannot load.
 */
export function OfficialInstitutionCrestSvg({
  crestKey,
  className = 'w-full h-full',
}: {
  crestKey: InstitutionCrestKey;
  className?: string;
}) {
  if (crestKey === 'oxford') {
    return (
      <svg viewBox="0 0 100 112" className={className} role="img" aria-label="Brasão de Oxford">
        <path
          d="M12 10 H88 V52 C88 80 50 104 50 104 C50 104 12 80 12 52 Z"
          fill="#002147"
          stroke="#D4AF37"
          strokeWidth="3.5"
        />
        {/* Three golden crowns */}
        {[
          [32, 26],
          [68, 26],
          [50, 81],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx - 10}, ${cy - 7})`} fill="#EAB308" stroke="#8A6300" strokeWidth="0.9">
            <path d="M2 12 L1 4 L6 8 L10 2 L14 8 L19 4 L18 12 Z" />
            <rect x="2" y="12" width="16" height="3" rx="0.8" />
          </g>
        ))}
        {/* Open book */}
        <g transform="translate(24, 42)">
          <path d="M2 4 Q14 0 26 5 Q38 0 50 4 V25 Q38 21 26 26 Q14 21 2 25 Z" fill="#FFFDF7" stroke="#D4AF37" strokeWidth="1.5" />
          <line x1="26" y1="5" x2="26" y2="26" stroke="#002147" strokeWidth="1.3" />
          <path d="M7 10 H21 M7 14 H21 M7 18 H20 M31 10 H45 M31 14 H45 M32 18 H45" stroke="#002147" strokeWidth="1.2" opacity="0.65" />
        </g>
      </svg>
    );
  }

  if (crestKey === 'cambridge') {
    return (
      <svg viewBox="0 0 100 112" className={className} role="img" aria-label="Brasão de Cambridge">
        <path
          d="M12 10 H88 V52 C88 80 50 104 50 104 C50 104 12 80 12 52 Z"
          fill="#A31F34"
          stroke="#D4AF37"
          strokeWidth="3.5"
        />
        {/* Ermine cross */}
        <rect x="42" y="11" width="16" height="90" fill="#F8F5EC" />
        <rect x="13" y="42" width="74" height="16" fill="#F8F5EC" />
        {/* Ermine spots */}
        {[
          [50, 22],
          [50, 32],
          [50, 68],
          [50, 80],
          [26, 50],
          [74, 50],
        ].map(([x, y], i) => (
          <path key={i} d={`M${x} ${y - 3} L${x - 2} ${y + 3} L${x + 2} ${y + 3} Z`} fill="#1E293B" />
        ))}
        {/* Four golden lions */}
        {[
          [27, 26],
          [73, 26],
          [28, 74],
          [72, 74],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx - 9}, ${cy - 7})`} fill="#EAB308" stroke="#78350F" strokeWidth="0.7">
            <path d="M2 10 Q4 3 10 4 L15 2 L17 6 L13 8 L15 13 H12 L10 9 L6 10 L5 13 H2 Z" />
            <circle cx="13.5" cy="4.2" r="0.9" fill="#78350F" />
          </g>
        ))}
        {/* Closed red book with gold clasps */}
        <g transform="translate(36, 40)">
          <rect x="0" y="0" width="28" height="20" rx="2" fill="#991B1B" stroke="#EAB308" strokeWidth="2" />
          <line x1="6" y1="1" x2="6" y2="19" stroke="#EAB308" strokeWidth="1.2" />
          <rect x="24" y="4" width="4" height="3" fill="#EAB308" />
          <rect x="24" y="13" width="4" height="3" fill="#EAB308" />
        </g>
      </svg>
    );
  }

  if (crestKey === 'lse') {
    return (
      <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Logotipo LSE">
        <rect x="4" y="4" width="92" height="92" rx="12" fill="#E4002B" />
        <rect x="10" y="10" width="80" height="80" rx="8" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.3" />
        <text
          x="50"
          y="59"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="36"
          fontWeight="900"
          fontFamily="Georgia, serif"
          letterSpacing="-1"
        >
          LSE
        </text>
        <text
          x="50"
          y="76"
          textAnchor="middle"
          fill="#FEE2E2"
          fontSize="7.5"
          fontWeight="700"
          letterSpacing="1.6"
        >
          LONDON
        </text>
      </svg>
    );
  }

  if (crestKey === 'edinburgh') {
    return (
      <svg viewBox="0 0 100 112" className={className} role="img" aria-label="Brasão de Edimburgo">
        <path
          d="M12 10 H88 V52 C88 80 50 104 50 104 C50 104 12 80 12 52 Z"
          fill="#003865"
          stroke="#D4AF37"
          strokeWidth="3.5"
        />
        {/* Scottish Saltire */}
        <path d="M16 14 L84 86 M84 14 L16 86" stroke="#FFFFFF" strokeWidth="12" strokeLinecap="square" />
        {/* Inner red shield / castle */}
        <path d="M32 32 H68 V58 C68 70 50 80 50 80 C50 80 32 70 32 58 Z" fill="#A6192E" stroke="#D4AF37" strokeWidth="1.5" />
        <path d="M38 62 V46 H43 V50 H48 V46 H52 V50 H57 V46 H62 V62 Z" fill="#FFFDF7" />
        <rect x="47" y="54" width="6" height="8" rx="3" fill="#003865" />
        {/* Thistle crown top */}
        <circle cx="50" cy="21" r="5" fill="#7E22CE" stroke="#D4AF37" strokeWidth="1.2" />
        <path d="M44 24 Q50 28 56 24" stroke="#15803D" strokeWidth="2.5" fill="none" />
      </svg>
    );
  }

  // City of London / London Stock Exchange
  return (
    <svg viewBox="0 0 100 112" className={className} role="img" aria-label="Brasão da City of London / LSE">
      <path
        d="M12 10 H88 V52 C88 80 50 104 50 104 C50 104 12 80 12 52 Z"
        fill="#FFFFFF"
        stroke="#B48A28"
        strokeWidth="3.5"
      />
      {/* Cross of St George */}
      <rect x="42" y="12" width="16" height="88" fill="#C8102E" />
      <rect x="14" y="42" width="72" height="16" fill="#C8102E" />
      {/* Red Sword of St Paul in top-left canton */}
      <g transform="translate(26, 26)">
        <line x1="0" y1="-10" x2="0" y2="8" stroke="#C8102E" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="-6" y1="3" x2="6" y2="3" stroke="#C8102E" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="0" cy="10" r="2.2" fill="#D4AF37" stroke="#C8102E" strokeWidth="1" />
      </g>
      {/* Golden crest coin accent */}
      <circle cx="50" cy="50" r="10.5" fill="#0B1936" stroke="#D4AF37" strokeWidth="2" />
      <text x="50" y="53.5" textAnchor="middle" fill="#F5D77A" fontSize="8" fontWeight="800" fontFamily="Georgia, serif">
        LSE
      </text>
    </svg>
  );
}

interface InstitutionLogoProps {
  company: Pick<Company, 'id' | 'companyNumber' | 'name' | 'sector' | 'logoUrl' | 'isPublicSavingsInstitution'>;
  sizeClass?: string;
  roundedClass?: string;
  borderClass?: string;
  textClass?: string;
  showShadow?: boolean;
}

export function InstitutionLogo({
  company,
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-xl',
  borderClass = 'border border-[#d4af37]/50',
  textClass = 'text-lg',
  showShadow = false,
}: InstitutionLogoProps) {
  const resolved = resolveInstitutionLogo(company);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolved.url]);

  const initials = (company.name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  if (resolved.url && !imgFailed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} ${borderClass} ${resolved.bgClass} ${
          showShadow ? 'shadow-md' : ''
        } flex items-center justify-center overflow-hidden shrink-0 ${
          resolved.isOfficialCrest ? 'p-1' : ''
        }`}
      >
        <img
          src={resolved.url}
          alt={company.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${resolved.isOfficialCrest ? 'object-contain' : 'object-cover'}`}
        />
      </div>
    );
  }

  if (resolved.crestKey) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} ${borderClass} bg-[#f8f5ec] ${
          showShadow ? 'shadow-md' : ''
        } flex items-center justify-center overflow-hidden shrink-0 p-1`}
      >
        <OfficialInstitutionCrestSvg crestKey={resolved.crestKey} className="w-full h-full object-contain" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${borderClass} bg-gradient-to-br from-[#13295b] to-[#08132d] ${
        showShadow ? 'shadow-md' : ''
      } flex items-center justify-center shrink-0 text-[#d4af37] font-display font-bold ${textClass}`}
    >
      {initials || <Building2 className="w-5 h-5" />}
    </div>
  );
}
