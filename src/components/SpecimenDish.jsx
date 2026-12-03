import { useEffect, useId, useMemo, useState } from 'react'
import { composeOtherMontageDataUrl } from '../utils/otherMontage'

function tapeAngle(id = '') {
  let n = 0
  for (let i = 0; i < id.length; i += 1) n += id.charCodeAt(i)
  return ((n % 41) / 41) * 4 - 2
}

/**
 * Borosilicate petri dish — CSS + SVG optics only.
 * Click / data contract is unchanged.
 */
export default function SpecimenDish({
  specimen,
  source = 'mine',
  isNew = false,
  selected = false,
  onClick,
}) {
  const [thumb, setThumb] = useState(specimen?.thumbnailUrl || null)
  const angle = useMemo(
    () => tapeAngle(specimen?.id || specimen?.specimenCode),
    [specimen],
  )
  const uid = useId().replace(/:/g, '')
  const filterId = `tape-crepe-${uid}`

  useEffect(() => {
    let cancelled = false
    if (specimen?.thumbnailUrl) {
      setThumb(specimen.thumbnailUrl)
      return undefined
    }
    composeOtherMontageDataUrl(specimen, { width: 640, height: 640 })
      .then((url) => {
        if (!cancelled) setThumb(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [specimen])

  const tapeFill =
    source === 'mine' ? 'rgba(244, 240, 226, 0.92)' : 'rgba(232, 236, 238, 0.92)'
  const dots = (specimen?.items || []).map((it) => it.accentColor || '#181818')

  function trackLight(event) {
    const el = event.currentTarget
    const rect = el.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * 100
    const y = ((event.clientY - rect.top) / rect.height) * 100
    el.style.setProperty('--mx', `${x}%`)
    el.style.setProperty('--my', `${y}%`)
    el.style.setProperty('--dx', `${((x - 42) * 0.08).toFixed(2)}px`)
    el.style.setProperty('--dy', `${((y - 28) * 0.08).toFixed(2)}px`)
  }

  function resetLight(event) {
    const el = event.currentTarget
    el.style.setProperty('--mx', '34%')
    el.style.setProperty('--my', '26%')
    el.style.setProperty('--dx', '0px')
    el.style.setProperty('--dy', '0px')
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerMove={trackLight}
      onPointerLeave={resetLight}
      className="group relative mx-auto block w-[min(248px,74vw)] bg-transparent text-left"
      style={{ '--mx': '34%', '--my': '26%', '--dx': '0px', '--dy': '0px' }}
      aria-label={`${specimen?.specimenCode || ''} ${specimen?.createdAt || ''}`}
    >
      {isNew && (
        <span className="absolute -top-2 left-1/2 z-30 -translate-x-1/2 border border-[#181818] bg-white px-1 py-0.5 font-display text-[9px] tracking-[0.14em]">
          NEW
        </span>
      )}

      <div
        className={[
          'relative aspect-square w-full transition-transform duration-500 ease-out',
          'group-hover:-translate-y-1',
          selected ? '-translate-y-0.5' : '',
        ].join(' ')}
      >
        {/* Layer 1 — contact shadow + caustic ring */}
        <div
          className="pointer-events-none absolute inset-[6%] z-0 rounded-full"
          style={{
            transform: 'translate(6px, 14px) scale(0.96)',
            background: `
              radial-gradient(circle at 50% 46%, transparent 54%, rgba(255,255,255,0.95) 60%, rgba(195,212,218,0.55) 64%, transparent 70%),
              radial-gradient(ellipse at 58% 72%, rgba(17,17,17,0.14), transparent 62%)
            `,
            boxShadow:
              '0 16px 18px rgba(17,17,17,0.05), 0 28px 36px rgba(40,55,65,0.07)',
            filter: 'blur(0.4px)',
          }}
        />

        {/* Layer 2 — floor + inner wall */}
        <div
          className="pointer-events-none absolute inset-[3.5%] z-[1] rounded-full"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.02) 0%, rgba(255,255,255,0.02) 62%, rgba(195,212,218,0.18) 100%)',
            boxShadow:
              'inset 0 0 0 1px rgba(195,212,218,0.28), inset 0 -10px 16px rgba(150,170,180,0.08)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-[4.5%] z-[1] rounded-full"
          style={{
            boxShadow:
              'inset 0 0 0 1px rgba(30,45,55,0.10), inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -8px 14px rgba(140,160,170,0.16)',
          }}
        />

        {/* Layer 3 — sealed montage */}
        <div className="absolute inset-[13%] z-[2] overflow-hidden rounded-full">
          {thumb ? (
            <img
              src={thumb}
              alt=""
              draggable={false}
              className="h-full w-full object-contain"
              style={{ filter: 'drop-shadow(0 2px 2px rgba(30,45,55,0.18))' }}
            />
          ) : (
            <span className="flex h-full items-center justify-center font-display text-[10px] text-[#CCCCCC]">
              …
            </span>
          )}
        </div>

        {/* Layer 4 — lid rim, specular arcs, diagonal sheen (above specimen) */}
        <svg
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <defs>
            <filter id={`${filterId}-blur`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="0.55" />
            </filter>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="47.2"
            fill="none"
            stroke="rgba(30,45,55,0.22)"
            strokeWidth="0.45"
          />
          <circle
            cx="50"
            cy="50"
            r="46.55"
            fill="none"
            stroke="rgba(170,195,205,0.45)"
            strokeWidth="1.55"
          />
          <circle
            cx="50"
            cy="50"
            r="45.55"
            fill="none"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="0.28"
          />
          <g
            style={{
              transform: 'translate(var(--dx), var(--dy))',
            }}
          >
            <path
              d="M22 34 C 30 18, 46 12, 64 16 C 72 18, 78 24, 80 30"
              fill="none"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.7"
              strokeLinecap="round"
              filter={`url(#${filterId}-blur)`}
            />
            <path
              d="M24 33 C 32 19, 47 14, 63 17.5 C 71 19.5, 76 24, 78 29"
              fill="none"
              stroke="rgba(255,255,255,0.96)"
              strokeWidth="0.55"
              strokeLinecap="round"
            />
            <path
              d="M74 66 C 82 74, 80 84, 68 88"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.15"
              strokeLinecap="round"
              filter={`url(#${filterId}-blur)`}
            />
            <path
              d="M75 67 C 81 74, 79 82, 69 86"
              fill="none"
              stroke="rgba(220,232,236,0.55)"
              strokeWidth="0.35"
              strokeLinecap="round"
            />
          </g>
        </svg>
        <div
          className="pointer-events-none absolute inset-[8%] z-[3] rounded-full"
          style={{
            background:
              'linear-gradient(118deg, transparent 36%, rgba(255,255,255,0.42) 48%, rgba(255,255,255,0.08) 54%, transparent 66%)',
            mixBlendMode: 'screen',
            opacity: 0.55,
            transform: 'translate(var(--dx), var(--dy))',
          }}
        />

        {/* Layer 5 — cursor-tracked gloss */}
        <div
          className="pointer-events-none absolute inset-[6%] z-[4] rounded-full opacity-80 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              'radial-gradient(circle at var(--mx) var(--my), rgba(255,255,255,0.62), rgba(255,255,255,0.12) 16%, transparent 34%)',
            mixBlendMode: 'screen',
          }}
        />
      </div>

      {/* Masking tape — above the lid */}
      <div
        className="absolute bottom-[2%] left-1/2 z-[5] w-[76%] origin-center"
        style={{
          transform: `translateX(-50%) rotate(${angle}deg)`,
          filter: 'drop-shadow(0 1px 0 rgba(30,45,55,0.22)) drop-shadow(0 2px 2px rgba(17,17,17,0.06))',
        }}
      >
        <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <filter id={filterId} x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.85 1.35"
                numOctaves="2"
                seed="4"
                result="noise"
              />
              <feColorMatrix
                in="noise"
                type="matrix"
                values="0 0 0 0 0.45  0 0 0 0 0.42  0 0 0 0 0.36  0 0 0 0.22 0"
                result="grain"
              />
              <feBlend in="SourceGraphic" in2="grain" mode="multiply" />
            </filter>
            <clipPath id={`${filterId}-clip`} clipPathUnits="objectBoundingBox">
              <polygon points="0.015,0.18 0.04,0.06 0.09,0.14 0.16,0.04 0.24,0.12 0.33,0.03 0.42,0.11 0.51,0.05 0.60,0.13 0.69,0.04 0.78,0.12 0.86,0.06 0.93,0.14 0.985,0.08 1,0.22 0.97,0.48 1,0.74 0.96,0.92 0.88,0.84 0.78,0.96 0.66,0.86 0.54,0.97 0.42,0.85 0.30,0.96 0.18,0.86 0.08,0.97 0,0.82 0.03,0.58 0,0.36" />
            </clipPath>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill={tapeFill}
            clipPath={`url(#${filterId}-clip)`}
            filter={`url(#${filterId})`}
          />
        </svg>
        <div
          className="relative px-3 py-1.5"
          style={{
            clipPath:
              'polygon(1.5% 18%, 4% 6%, 9% 14%, 16% 4%, 24% 12%, 33% 3%, 42% 11%, 51% 5%, 60% 13%, 69% 4%, 78% 12%, 86% 6%, 93% 14%, 98.5% 8%, 100% 22%, 97% 48%, 100% 74%, 96% 92%, 88% 84%, 78% 96%, 66% 86%, 54% 97%, 42% 85%, 30% 96%, 18% 86%, 8% 97%, 0 82%, 3% 58%, 0 36%)',
          }}
        >
          <p className="font-display text-center text-[11px] tracking-[0.06em] text-[#181818]">
            {specimen?.specimenCode}
          </p>
          <p className="font-display-sub text-center text-[10px] tracking-[0.04em] text-[#181818]">
            {specimen?.createdAt}
          </p>
          <div className="mt-1 flex justify-center gap-1">
            {dots.map((color, i) => (
              <span
                key={`${color}-${i}`}
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>
      </div>
    </button>
  )
}
