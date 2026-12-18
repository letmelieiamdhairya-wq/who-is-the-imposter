// Deterministic cartoon blob character from a numeric seed.
const BODY = ['#ff5a4e', '#ff9a1f', '#ffd21f', '#5bd33a', '#22c3d6', '#3f8cff', '#8b5cf6', '#ff6fb5', '#a0e05a', '#ff8a65']
const HAT = ['#1b1b1b', '#ef3b2d', '#2c8de7', '#ffd21f', '#5bd33a', '#ffffff']
const K = '#1b1b1b'

function rng(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export default function Avatar({ seed = 1, size = 64, className = '' }) {
  const r = rng(Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ seed)
  for (let i = 0; i < 4; i++) r()
  const body = BODY[Math.floor(r() * BODY.length)]
  const hatC = HAT[Math.floor(r() * HAT.length)]
  const eyes = Math.floor(r() * 5)
  const mouth = Math.floor(r() * 5)
  const extra = Math.floor(r() * 6)
  const look = (r() - 0.5) * 2.4
  const s = { stroke: K, strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }

  const eye = (cx) => {
    if (eyes === 0) return <g key={cx}><ellipse cx={cx} cy="31" rx="5.2" ry="6" fill="#fff" stroke={K} strokeWidth="2.2" /><circle cx={cx + look} cy="32" r="2.6" fill={K} /></g>
    if (eyes === 1) return <path key={cx} d={`M${cx - 4} 32 q4 -5 8 0`} {...s} />
    if (eyes === 2) return <g key={cx}><circle cx={cx} cy="32" r="2.8" fill={K} /><circle cx={cx + 1} cy="31" r=".9" fill="#fff" /></g>
    if (eyes === 3) return <g key={cx}><ellipse cx={cx} cy="31" rx="5" ry="5.5" fill="#fff" stroke={K} strokeWidth="2.2" /><circle cx={cx + look} cy="32" r="2.4" fill={K} /><line x1={cx - 5} x2={cx + 5} y1={cx < 32 ? 23 : 25} y2={cx < 32 ? 25 : 23} {...s} /></g>
    return <g key={cx}><path d={`M${cx - 4} 31 h8`} {...s} /></g>
  }

  return (
    <svg className={'avatar ' + className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="60" rx="17" ry="2.6" fill="#000" opacity=".12" />
      <path d="M10 38 C10 18 20 10 32 10 C44 10 54 18 54 38 C54 52 46 58 32 58 C18 58 10 52 10 38Z" fill={body} stroke={K} strokeWidth="2.6" />
      <path d="M16 30 C17 20 23 15 30 14" stroke="#fff" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" fill="none" />
      {eye(25)}{eye(39)}
      <circle cx="19" cy="41" r="3" fill="#ff3d6e" opacity=".28" /><circle cx="45" cy="41" r="3" fill="#ff3d6e" opacity=".28" />
      {mouth === 0 && <path d="M26 42 q6 6 12 0" {...s} />}
      {mouth === 1 && <path d="M26 41 q6 9 12 0 Z" fill={K} stroke={K} strokeWidth="2" strokeLinejoin="round" />}
      {mouth === 2 && <path d="M28 44 h8" {...s} />}
      {mouth === 3 && <g><path d="M26 42 q6 6 12 0" {...s} /><path d="M33 45 q2 4 4 0" fill="#ff6f8f" stroke={K} strokeWidth="1.8" /></g>}
      {mouth === 4 && <ellipse cx="32" cy="44" rx="3" ry="3.6" fill={K} />}
      {extra === 0 && <g><path d="M22 14 L32 2 L42 14Z" fill={hatC} stroke={K} strokeWidth="2.4" strokeLinejoin="round" /><circle cx="32" cy="3" r="3" fill="#ffd21f" stroke={K} strokeWidth="2" /></g>}
      {extra === 1 && <g><path d="M15 19 C17 8 47 8 49 19 Z" fill={hatC} stroke={K} strokeWidth="2.4" strokeLinejoin="round" /><path d="M46 18 h12" stroke={K} strokeWidth="4" strokeLinecap="round" /></g>}
      {extra === 2 && <g><path d="M32 13 l-9 -6 v12 Z M32 13 l9 -6 v12 Z" fill="#ff4f8b" stroke={K} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="32" cy="13" r="2.6" fill="#ff4f8b" stroke={K} strokeWidth="2" /></g>}
      {extra === 3 && <g {...s} strokeWidth="2.2"><circle cx="25" cy="31" r="7" /><circle cx="39" cy="31" r="7" /><path d="M32 31 h0" /></g>}
      {extra === 4 && <path d="M24 12 q2 -8 8 -4 q3 -7 8 2" {...s} strokeWidth="3" />}
    </svg>
  )
}
