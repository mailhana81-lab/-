import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import SpecimenDish from '../components/SpecimenDish'
import SpecimenInspector from '../components/SpecimenInspector'
import imagesData from '../data/imagesData.json'
import specimenArchive from '../data/specimenArchive.json'
import { assetUrl } from '../utils/assetUrl'
import { deleteSpecimen, loadSpecimens } from '../utils/specimenStore'
import { sharedImageIds } from '../utils/specimenPayload'

const TABS = [
  { id: 'all', label: 'ALL' },
  { id: 'mine', label: 'MY SPECIMENS' },
  { id: 'others', label: 'OTHERS' },
]

function CompareTable({ mine, peers, onClose, onEnter }) {
  const [peerId, setPeerId] = useState(peers[0]?.id || null)
  const [mode, setMode] = useState('side')
  const [overlay, setOverlay] = useState(55)
  const peer = peers.find((p) => p.id === peerId) || peers[0] || null
  const shared = peer ? sharedImageIds(mine, peer) : []

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#FAFAFA]/96">
      <div className="flex h-full w-full max-w-[1100px] flex-col border-x border-[#E5E5E5] bg-white">
        <div className="flex items-center justify-between border-b border-[#111111] px-4 py-3">
          <p className="font-display text-[11px] tracking-[0.16em]">LIGHT TABLE</p>
          <button type="button" onClick={onClose} className="border border-[#111111] bg-[#111111] px-3 py-1.5 font-sans text-[12px] text-white">
            닫기
          </button>
        </div>
        <div
          className="flex-1 overflow-auto px-4 py-6"
          style={{
            backgroundImage:
              'linear-gradient(#E8E8E8 1px, transparent 1px), linear-gradient(90deg, #E8E8E8 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {mode === 'side' ? (
            <div className="grid items-end gap-8 md:grid-cols-2">
              <div>
                <p className="mb-2 font-display text-[10px] tracking-[0.12em]">MINE</p>
                <SpecimenDish specimen={mine} source="mine" />
              </div>
              <div>
                <p className="mb-2 font-display text-[10px] tracking-[0.12em]">
                  OTHER {peer ? `· ${peer.specimenCode}` : ''}
                </p>
                {peer ? <SpecimenDish specimen={peer} source="peer" /> : null}
                {peer && (
                  <button
                    type="button"
                    onClick={() => onEnter(peer, 'peer')}
                    className="mt-3 border border-[#111111] px-3 py-1.5 font-sans text-[12px]"
                  >
                    3D로 들어가기 →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative mx-auto max-w-[320px]">
              <SpecimenDish specimen={mine} source="mine" />
              {peer && (
                <div className="pointer-events-none absolute inset-0" style={{ opacity: overlay / 100 }}>
                  <SpecimenDish specimen={peer} source="peer" />
                </div>
              )}
              <label className="mt-6 flex items-center gap-3 font-sans text-[11px] text-[#666666]">
                <span className="font-display text-[#111111]">OPACITY</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={overlay}
                  onChange={(e) => setOverlay(Number(e.target.value))}
                  className="h-1 flex-1 accent-[#111111]"
                />
                <span className="font-display w-10 text-right text-[#111111]">{overlay}%</span>
              </label>
            </div>
          )}
        </div>
        <div className="border-t border-[#111111] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode('side')} className={`border px-2.5 py-1.5 font-display text-[10px] tracking-[0.1em] ${mode === 'side' ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#111111]'}`}>
                SIDE BY SIDE
              </button>
              <button type="button" onClick={() => setMode('overlay')} className={`border px-2.5 py-1.5 font-display text-[10px] tracking-[0.1em] ${mode === 'overlay' ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#111111]'}`}>
                OVERLAY
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {peers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeerId(p.id)}
                  className={`border px-2 py-1 font-display text-[10px] ${peerId === p.id ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#D4D4D4]'}`}
                >
                  {p.specimenCode}
                </button>
              ))}
            </div>
          </div>
          {shared.length > 0 && (
            <div className="mt-3 flex gap-1.5">
              {shared.map((id) => {
                const img = imagesData.find((x) => x.id === id)
                if (!img) return null
                return (
                  <span key={id} className="h-8 w-7 overflow-hidden border border-[#D4D4D4]">
                    <img src={assetUrl(img.originalUrl)} alt="" className="h-full w-full object-cover grayscale" />
                  </span>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Scene3SpecimenCabinet() {
  const location = useLocation()
  const navigate = useNavigate()
  const highlightId = location.state?.newSpecimenId || null

  const [mine, setMine] = useState(() => loadSpecimens())
  const [tab, setTab] = useState('all')
  const [inspector, setInspector] = useState(null)
  const [compareFor, setCompareFor] = useState(null)

  const catalog = useMemo(() => {
    const mineRows = mine.map((s) => ({ ...s, source: 'mine' }))
    const peerRows = specimenArchive.map((s) => ({ ...s, source: 'peer' }))
    return [...mineRows, ...peerRows]
  }, [mine])

  const visible = catalog.filter((s) => {
    if (tab === 'mine') return s.source === 'mine'
    if (tab === 'others') return s.source === 'peer'
    return true
  })

  const peers = useMemo(() => {
    if (!compareFor) return []
    return specimenArchive
      .map((p) => ({ ...p, source: 'peer', shared: sharedImageIds(compareFor, p) }))
      .filter((p) => p.shared.length > 0 && p.id !== compareFor.id)
  }, [compareFor])

  function openInspector(specimen, source) {
    setCompareFor(null)
    setInspector({ specimen, source })
  }

  function handleDelete(id) {
    setMine(deleteSpecimen(id))
    setInspector(null)
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-white">
      <div className="mx-auto max-w-[1100px] px-4 py-8 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#111111] pb-5">
          <div>
            <p className="font-display text-[11px] tracking-[0.16em]">SCENE 03 · SPECIMEN TRAY</p>
            <p className="mt-2 font-display text-[28px] md:text-[36px]">
              {String(catalog.length).padStart(2, '0')}
              <span className="ml-2 font-display-sub text-[12px] tracking-[0.14em] text-[#666666]">DISHES</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="border border-[#111111] bg-[#111111] px-3 py-2 font-sans text-[12px] text-white hover:bg-white hover:text-[#111111]"
          >
            + 새 표본 채집하기
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={[
                'border px-3 py-1.5 font-display text-[11px] tracking-[0.12em]',
                tab === t.id ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#111111] text-[#111111]',
              ].join(' ')}
            >
              [ {t.label} ]
            </button>
          ))}
        </div>

        <div
          className="relative mt-6 min-h-[420px] border border-[#E8E8E8] p-6 md:p-10"
          style={{
            backgroundColor: '#FFFFFF',
            backgroundImage: `
              linear-gradient(#E8E8E8 1px, transparent 1px),
              linear-gradient(90deg, #E8E8E8 1px, transparent 1px),
              radial-gradient(circle, #E8E8E8 0.6px, transparent 0.7px)
            `,
            backgroundSize: '20px 20px, 20px 20px, 100px 100px',
            backgroundPosition: '0 0, 0 0, 50px 50px',
          }}
        >
          <span className="pointer-events-none absolute top-3 left-3 font-display text-[10px] text-[#D0D0D0]">+</span>
          <span className="pointer-events-none absolute top-3 right-3 font-display text-[10px] text-[#D0D0D0]">+</span>
          <span className="pointer-events-none absolute bottom-3 left-3 font-display text-[10px] text-[#D0D0D0]">+</span>
          {visible.length === 0 ? (
            <p className="py-16 text-center font-sans text-[13px] text-[#666666]">
              이 트레이에 샬레가 없습니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((s) => (
                <SpecimenDish
                  key={s.id}
                  specimen={s}
                  source={s.source}
                  isNew={s.id === highlightId}
                  selected={inspector?.specimen?.id === s.id}
                  onClick={() => openInspector(s, s.source)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {inspector && (
        <SpecimenInspector
          key={inspector.specimen.id}
          specimen={inspector.specimen}
          source={inspector.source}
          onClose={() => setInspector(null)}
          onDelete={handleDelete}
          onCompare={() => setCompareFor(inspector.specimen)}
        />
      )}

      {compareFor && (
        <CompareTable
          mine={compareFor}
          peers={peers}
          onClose={() => setCompareFor(null)}
          onEnter={(specimen, source) => {
            setCompareFor(null)
            setInspector({ specimen, source })
          }}
        />
      )}
    </div>
  )
}
