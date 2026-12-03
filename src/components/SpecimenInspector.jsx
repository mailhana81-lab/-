import { useEffect, useMemo, useState } from 'react'
import Scene2MappingCanvas from '../three/Scene2MappingCanvas'
import { getNeuroRule } from '../utils/getNeuroRule'
import { specimenToSelectedItems } from '../utils/specimenPayload'

function SlideCallout({ anchor, onClose }) {
  if (!anchor?.visible || anchor.type !== 'slide' || !anchor.item) return null
  const rule = getNeuroRule(anchor.keywordId) || getNeuroRule(anchor.item)
  if (!rule) return null
  const labelX = Math.min(anchor.x + 80, window.innerWidth - 320)
  const labelY = Math.max(72, Math.min(anchor.y - 40, window.innerHeight - 280))
  const elbowX = anchor.x + 40
  const elbowY = anchor.y - 12

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <polyline
          className="cluster-leader"
          fill="none"
          stroke="#111111"
          strokeWidth="1"
          strokeDasharray="6 4"
          points={`${anchor.x},${anchor.y} ${elbowX},${elbowY} ${labelX},${labelY + 16}`}
        />
        <circle cx={anchor.x} cy={anchor.y} r="2.5" fill="#111111" />
      </svg>
      <div
        className="cluster-note pointer-events-auto absolute w-[min(300px,74vw)] border border-[#111111] bg-white px-3 py-3"
        style={{ left: labelX, top: labelY }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-[11px] tracking-[0.12em] text-[#111111]">
            LAYER SLIDE
          </p>
          <button type="button" onClick={onClose} className="font-display text-[12px] text-[#666666]" aria-label="닫기">
            ×
          </button>
        </div>
        <p className="mt-2 font-sans text-[12px] text-[#111111]">
          {anchor.item.title}
          <span className="ml-2 border border-[#111111] px-1 py-0.5 text-[10px]">{rule.label}</span>
        </p>
        <p className="mt-2 border-t border-[#E5E5E5] pt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display text-[#111111]">
            {rule.brainRegionCode} · {rule.brainRegion}
          </span>
          <br />
          {rule.hormone}
        </p>
        <p className="mt-2 border-t border-[#E5E5E5] pt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display text-[#111111]">VISUAL TRANSFORM</span>
          <br />
          {rule.visualTransform}
        </p>
      </div>
    </div>
  )
}

/**
 * Live Stage B/C viewer. Unmounting disposes the shared canvas WebGL resources.
 */
export default function SpecimenInspector({
  specimen,
  source = 'mine',
  onClose,
  onDelete,
  onCompare,
}) {
  const items = useMemo(() => specimenToSelectedItems(specimen), [specimen])
  const [view, setView] = useState('B')
  const [activeSlideId, setActiveSlideId] = useState(null)
  const [anchor, setAnchor] = useState(null)
  const tape = source === 'mine' ? '#F3EFE2' : '#ECEEEF'

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        if (activeSlideId) setActiveSlideId(null)
        else onClose?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeSlideId, onClose])

  useEffect(() => {
    setActiveSlideId(null)
    setAnchor(null)
  }, [view, specimen?.id])

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-white">
      <header className="z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#111111] bg-white px-4 py-3">
        <div
          className="px-3 py-1.5 shadow-[0_1px_2px_rgba(17,17,17,0.1)]"
          style={{
            background: tape,
            transform: 'rotate(-1.2deg)',
            clipPath: 'polygon(1% 10%, 8% 0, 92% 4%, 100% 16%, 98% 88%, 90% 100%, 4% 96%, 0 80%)',
          }}
        >
          <p className="font-display text-[12px] tracking-[0.08em] text-[#181818]">
            {specimen?.specimenCode}
            <span className="ml-2 font-display-sub text-[11px]">{specimen?.createdAt}</span>
          </p>
          <p className="font-display text-[9px] tracking-[0.14em] text-[#181818]">
            {source === 'mine' ? 'MY SPECIMEN' : 'PEER SPECIMEN'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onCompare}
            className="border border-[#111111] px-3 py-1.5 font-sans text-[12px] text-[#111111]"
          >
            동일 사진 표본 비교
          </button>
          {source === 'mine' && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('이 표본을 삭제할까요?')) onDelete?.(specimen.id)
              }}
              className="border border-[#111111] px-3 py-1.5 font-sans text-[12px] text-[#111111]"
            >
              삭제
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="border border-[#111111] bg-[#111111] px-3 py-1.5 font-sans text-[12px] text-white"
          >
            ← 표본실로 돌아가기
          </button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <Scene2MappingCanvas
          selectedItems={items}
          stage={view}
          layoutSeed={specimen?.layoutSeed || 1}
          activeSlideId={activeSlideId}
          onSelectSlide={setActiveSlideId}
          onAnchorScreen={setAnchor}
        />
        {view === 'C' && (
          <SlideCallout anchor={anchor} onClose={() => setActiveSlideId(null)} />
        )}
      </div>

      <footer className="z-20 flex justify-center gap-2 border-t border-[#111111] bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => setView('B')}
          className={[
            'border px-3 py-2 font-display text-[11px] tracking-[0.1em]',
            view === 'B' ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#111111] text-[#111111]',
          ].join(' ')}
        >
          평면 배열
        </button>
        <button
          type="button"
          onClick={() => setView('C')}
          className={[
            'border px-3 py-2 font-display text-[11px] tracking-[0.1em]',
            view === 'C' ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#111111] text-[#111111]',
          ].join(' ')}
        >
          Z축 배열
        </button>
      </footer>
    </div>
  )
}
