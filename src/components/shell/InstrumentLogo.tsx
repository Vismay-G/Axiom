import { useMemo } from 'react';
import type { AssetWorkspace } from '../../types/valuation';

interface InstrumentLogoProps {
  symbol: string;
  name?: string;
  assetClass?: AssetWorkspace;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const NEUTRAL_TONES_LIGHT = [
  'bg-[#171717] text-white',
  'bg-[#27272a] text-white',
  'bg-[#3f3f46] text-white',
  'bg-[#15803d] text-white',
  'bg-[#b45309] text-white',
  'bg-[#52525b] text-white',
  'bg-[#991b1b] text-white',
  'bg-[#374151] text-white',
] as const;

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getMonogram(symbol: string, name?: string, assetClass?: AssetWorkspace): string {
  const cleanSym = symbol
    .replace(/\.(NS|BO|TO|L|HK|T|PA|DE)$/i, '')
    .replace(/-USD$/i, '')
    .replace(/^AMFI:/i, '');
  if (assetClass === 'mutual_funds' && name) {
    const words = name.split(/\s+/).filter(Boolean);
    return ((words[0]?.[0] || '') + (words[1]?.[0] || words[0]?.[1] || '')).toUpperCase();
  }
  if (cleanSym.length <= 2) return cleanSym.toUpperCase();
  return cleanSym.slice(0, 2).toUpperCase();
}

export function InstrumentLogo({
  symbol,
  name,
  assetClass,
  size = 'sm',
  className = '',
}: InstrumentLogoProps) {
  const tone = useMemo(
    () => NEUTRAL_TONES_LIGHT[hashString(symbol.toUpperCase()) % NEUTRAL_TONES_LIGHT.length],
    [symbol],
  );
  const monogram = useMemo(
    () => getMonogram(symbol, name, assetClass),
    [symbol, name, assetClass],
  );

  const dims =
    size === 'xs'
      ? 'h-[18px] w-[18px] rounded-[4px] text-[8.5px]'
      : size === 'sm'
        ? 'h-5 w-5 rounded-[5px] text-[9px]'
        : size === 'md'
          ? 'h-7 w-7 rounded-[6px] text-[10.5px]'
          : 'h-10 w-10 rounded-[9px] text-[13px]';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-mono font-bold tracking-tight ${dims} ${tone} ${className}`}
    >
      {monogram}
    </span>
  );
}
