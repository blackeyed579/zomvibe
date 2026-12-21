import { REAL_TERRAIN_MAPS } from '../sim/RealTerrainData';
import { MAP_SPECS } from '../sim/SpecData';

export interface RouteMapOptions {
  activeMapIdx: number;
  interactive?: boolean;
  compact?: boolean;
  roadTripProgress?: { fromIdx: number; toIdx: number; t: number };
}

export function renderUsRouteMapSvg(opts: RouteMapOptions): string {
  const { activeMapIdx, interactive = false, compact = false, roadTripProgress } = opts;

  const pts = REAL_TERRAIN_MAPS.map((m) => `${m.svgPos.x},${m.svgPos.y}`).join(' ');
  const completedPts = REAL_TERRAIN_MAPS.slice(0, activeMapIdx + 1)
    .map((m) => `${m.svgPos.x},${m.svgPos.y}`)
    .join(' ');

  let movingDot = '';
  if (roadTripProgress) {
    const a = REAL_TERRAIN_MAPS[roadTripProgress.fromIdx]?.svgPos;
    const b = REAL_TERRAIN_MAPS[roadTripProgress.toIdx]?.svgPos;
    if (a && b) {
      const mx = a.x + (b.x - a.x) * roadTripProgress.t;
      const my = a.y + (b.y - a.y) * roadTripProgress.t;
      movingDot = `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="6" fill="#fbbf24" stroke="#050811" stroke-width="2" />`;
    }
  }

  const pins = REAL_TERRAIN_MAPS.map((m) => {
    const isActive = m.index === activeMapIdx;
    const isDone = m.index < activeMapIdx;
    const isLa = m.index === 9;
    const fill = isLa ? '#00f5ff' : isActive ? '#fbbf24' : isDone ? '#34d399' : '#1e293b';
    const stroke = isLa || isActive ? '#ffffff' : '#38bdf8';
    const r = isLa ? 7.2 : isActive ? 6.2 : 4.6;
    const cls = interactive ? 'route-pin clickable' : 'route-pin';
    const title = `M${m.index + 1}: ${MAP_SPECS[m.index].name} (${m.minElevM}–${m.maxElevM}m)`;
    return `<g class="${cls}" data-map-idx="${m.index}">
      <title>${title}</title>
      <circle cx="${m.svgPos.x}" cy="${m.svgPos.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${isActive || isLa ? 2 : 1.2}" />
      ${!compact ? `<text x="${m.svgPos.x}" y="${m.svgPos.y + 2.6}" text-anchor="middle" font-size="6.4" font-weight="800" fill="${isActive || isDone || isLa ? '#050811' : '#cbd5e1'}" font-family="JetBrains Mono, monospace">${m.index + 1}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg class="us-route-svg ${compact ? 'compact' : ''}" viewBox="0 0 300 205" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Real US Southwest route from Boulder City NV to Los Angeles Safe City">
    <defs>
      <linearGradient id="swBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0b1526" />
        <stop offset="100%" stop-color="#111d30" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="300" height="205" rx="8" fill="url(#swBg)" stroke="rgba(56,189,248,0.28)" />

    <!-- Subtle Pacific Ocean edge (SW corner) -->
    <path d="M 0,142 Q 26,162 42,190 L 42,205 L 0,205 Z" fill="rgba(14,116,144,0.34)" />
    <text x="6" y="166" font-size="5.3" fill="#38bdf8" opacity="0.72" font-family="JetBrains Mono, monospace">PACIFIC</text>

    <!-- Stylized CA / NV State Border & Mojave contour -->
    <path d="M 192,14 L 258,108 L 280,170" fill="none" stroke="rgba(148,163,184,0.35)" stroke-width="1.2" stroke-dasharray="4 3" />
    <text x="242" y="24" font-size="7" fill="#94a3b8" font-weight="700" font-family="JetBrains Mono, monospace">NV</text>
    <text x="100" y="34" font-size="7" fill="#94a3b8" font-weight="700" font-family="JetBrains Mono, monospace">CA • MOJAVE</text>

    <!-- San Gabriel Mountains contour cue -->
    <path d="M 62,144 Q 96,128 134,148 Q 112,162 68,158 Z" fill="rgba(100,116,139,0.22)" stroke="rgba(148,163,184,0.22)" stroke-width="0.8" />
    <text x="78" y="126" text-anchor="middle" font-size="5.3" fill="#94a3b8" font-family="JetBrains Mono, monospace">SAN GABRIEL MTNS</text>

    <!-- Colorado & Mojave Rivers -->
    <path d="M 258,14 Q 262,55 246,85 Q 252,125 272,188" fill="none" stroke="rgba(56,189,248,0.38)" stroke-width="2" />
    <path d="M 122,132 Q 145,112 174,98 Q 198,90 218,88" fill="none" stroke="rgba(56,189,248,0.32)" stroke-width="1.5" stroke-dasharray="3 2" />

    <!-- Real I-15 / SR-110 Convoy Route -->
    <polyline points="${pts}" fill="none" stroke="rgba(148,163,184,0.42)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    <polyline points="${completedPts}" fill="none" stroke="#00f0ff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />

    <!-- City Labels -->
    <text x="242" y="56" text-anchor="middle" font-size="6.2" fill="#fde68a" font-weight="700" font-family="JetBrains Mono, monospace">Hoover/Boulder</text>
    <text x="108" y="164" text-anchor="middle" font-size="5.8" fill="#cbd5e1" font-family="JetBrains Mono, monospace">Cajon 1.4km</text>
    <text x="58" y="196" text-anchor="middle" font-size="7.4" fill="#00f5ff" font-weight="800" font-family="Orbitron, sans-serif">LOS ANGELES</text>

    ${pins}
    ${movingDot}
  </svg>`;
}
