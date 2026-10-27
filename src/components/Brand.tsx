import { useId } from 'react';

export function CityWinMark() {
  const goldId = useId();
  return (
    <svg viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <path d="M15 45a17 17 0 1 1 26 0l-6-5a9 9 0 1 0-14 0z" fill="#F5F3EF" />
      <path d="m12 7 7 7 9-9 9 9 7-7-6 17-10-7-10 7z" fill={`url(#${goldId})`} />
      <defs>
        <linearGradient id={goldId} x1="12" y1="5" x2="44" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE5A0" />
          <stop offset=".5" stopColor="#B88923" />
          <stop offset="1" stopColor="#FFD76A" />
        </linearGradient>
      </defs>
    </svg>
  );
}
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? 'brand-compact' : ''}`} href="/" aria-label="CityWin, inicio">
      <span className="brand-mark" aria-hidden="true">
        <CityWinMark />
      </span>
      <span className="brand-name">
        CITY <span>WIN</span>
        <small>ATENCIÓN AL JUGADOR</small>
      </span>
    </a>
  );
}
