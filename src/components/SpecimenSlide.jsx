import { useEffect, useState } from 'react'
import { composeOtherMontageDataUrl } from '../utils/otherMontage'

/**
 * Microscope glass specimen slide — no prose; only code, date, accent dots + montage.
 * aspect ~ 2.6 : 1
 */
export default function SpecimenSlide({
  specimen,
  size = 'md',
  selected = false,
  isNew = false,
  onClick,
  className = '',
}) {
  const [thumb, setThumb] = useState(specimen?.thumbnailUrl || null)

  useEffect(() => {
    let cancelled = false
    if (specimen?.thumbnailUrl) {
      setThumb(specimen.thumbnailUrl)
      return undefined
    }
    if (!specimen?.items?.length) return undefined
    composeOtherMontageDataUrl(specimen, { width: 720, height: 420 })
      .then((url) => {
        if (!cancelled) setThumb(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [specimen])

  const dots = (specimen?.items || []).map((it) => it.accentColor || '#111111')
  const heightClass =
    size === 'lg' ? 'h-[148px] md:h-[176px]' : size === 'sm' ? 'h-[78px]' : 'h-[112px]'

  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'group relative block w-full overflow-hidden text-left',
        'rounded-[2px] border border-[#DCDCDC] bg-[rgba(255,255,255,0.85)]',
        'shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_6px_18px_rgba(17,17,17,0.04)]',
        selected ? 'ring-1 ring-[#111111]' : 'hover:border-[#111111]/40',
        className,
      ].join(' ')}
      style={{ aspectRatio: '2.6 / 1' }}
      aria-label={`${specimen?.specimenCode || 'specimen'} ${specimen?.createdAt || ''}`}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/90" />
      {isNew && (
        <span className="absolute top-1.5 right-1.5 z-10 border border-[#111111] bg-white px-1 py-0.5 font-display text-[9px] tracking-[0.14em] text-[#111111]">
          NEW
        </span>
      )}

      <div className={`flex h-full ${heightClass} min-h-full`}>
        {/* Frosted label ~28% */}
        <div
          className="relative flex w-[28%] shrink-0 flex-col justify-between border-r border-[#DCDCDC] px-2.5 py-2"
          style={{
            background:
              'linear-gradient(135deg, rgba(245,245,245,0.92), rgba(255,255,255,0.55))',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div>
            <p className="font-display text-[11px] tracking-[0.08em] text-[#111111] md:text-[13px]">
              {specimen?.specimenCode || 'SP-—'}
            </p>
            <p className="font-display-sub mt-1 text-[10px] tracking-[0.06em] text-[#666666] md:text-[11px]">
              {specimen?.createdAt || '————.——.——'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            {dots.map((color, i) => (
              <span
                key={`${color}-${i}`}
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        {/* Cover-slip montage ~72% */}
        <div className="relative flex flex-1 items-center justify-center bg-[rgba(255,255,255,0.35)] p-2 md:p-3">
          <div className="relative flex h-full w-full items-center justify-center border border-[#E5E5E5]">
            {thumb ? (
              <img
                src={thumb}
                alt=""
                className="max-h-full max-w-full object-contain"
                draggable={false}
              />
            ) : (
              <span className="font-display text-[10px] tracking-[0.12em] text-[#CCCCCC]">
                …
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  )
}
