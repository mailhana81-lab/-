import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Scene2MappingCanvas from '../three/Scene2MappingCanvas'
import { BRAIN_GROUPS, MATERIAL_PRESETS, brainGroupInfo } from '../three/brainAtlas'
import { assetUrl } from '../utils/assetUrl'
import { getNeuroRule } from '../utils/getNeuroRule'
import {
  addSpecimen,
  formatSpecimenDate,
  loadSpecimens,
  nextSpecimenCode,
} from '../utils/specimenStore'

function SettingsPanel({ title, open, onToggle, children }) {
  return (
    <aside className="shrink-0 border border-[#111111] bg-white/95">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
      >
        <span className="font-display text-[10px] tracking-[0.14em] text-[#111111]">
          {title}
        </span>
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={[
            'h-3 w-3 shrink-0 text-[#111111] transition-transform',
            open ? 'rotate-180' : '',
          ].join(' ')}
        >
          <path
            d="M2 4.25 L6 8.25 L10 4.25"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
      </button>
      {open && <div className="border-t border-[#E5E5E5]">{children}</div>}
    </aside>
  )
}

function RegionCallout({ item, anchor, onClose }) {
  const rule = getNeuroRule(item) || getNeuroRule(anchor?.keywordId)
  if (!item || !rule) return null

  const useLeader = Boolean(anchor?.visible && anchor.type === 'region')
  const labelX = useLeader
    ? Math.min(anchor.x + 72, window.innerWidth - 300)
    : undefined
  const labelY = useLeader
    ? Math.max(24, Math.min(anchor.y - 20, window.innerHeight - 220))
    : undefined
  const elbowX = useLeader ? anchor.x + 36 : 0
  const elbowY = useLeader ? anchor.y - 8 : 0

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {useLeader && (
        <svg className="absolute inset-0 h-full w-full overflow-visible">
          <polyline
            fill="none"
            stroke="#111111"
            strokeWidth="1"
            points={`${anchor.x},${anchor.y} ${elbowX},${elbowY} ${labelX},${labelY + 14}`}
          />
          <circle cx={anchor.x} cy={anchor.y} r="2.5" fill="#111111" />
        </svg>
      )}
      <div
        className={[
          'pointer-events-auto w-[min(280px,72vw)] border border-[#111111] bg-white px-3 py-2.5',
          useLeader ? 'absolute' : 'absolute top-4 right-4',
        ].join(' ')}
        style={useLeader ? { left: labelX, top: labelY } : undefined}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-[13px] font-extrabold tracking-[0.12em] text-[#111111]">
            {rule.brainRegionCode}
            <span className="ml-2 font-sans text-[12px] font-normal tracking-normal">
              {rule.brainRegion}
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="font-display text-[12px] text-[#666666] hover:text-[#111111]"
            aria-label="닫기"
          >
            ×
          </button>
        </div>
        <span className="mt-2 inline-block border border-[#111111] px-1.5 py-0.5 font-sans text-[10px] text-[#111111]">
          {rule.label}
        </span>
        <p className="mt-2 border-t border-[#E5E5E5] pt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display tracking-[0.08em] text-[#111111]">
            FUNCTION
          </span>
          <br />
          {rule.brainFunction}
        </p>
        <p className="mt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display tracking-[0.08em] text-[#111111]">
            HORMONE · {rule.hormone}
          </span>
          <br />
          {rule.hormoneRole}
        </p>
      </div>
    </div>
  )
}

function SlideCallout({ anchor, onClose }) {
  if (!anchor?.visible || anchor.type !== 'slide' || !anchor.item) return null
  const rule = getNeuroRule(anchor.keywordId) || getNeuroRule(anchor.item)
  if (!rule) return null

  const labelX = Math.min(anchor.x + 80, window.innerWidth - 320)
  const labelY = Math.max(24, Math.min(anchor.y - 40, window.innerHeight - 280))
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
          <button
            type="button"
            onClick={onClose}
            className="font-display text-[12px] text-[#666666]"
            aria-label="닫기"
          >
            ×
          </button>
        </div>
        <p className="note-1 mt-2 font-sans text-[12px] text-[#111111]">
          {anchor.item.title}
          <span className="ml-2 border border-[#111111] px-1 py-0.5 text-[10px]">
            {rule.label}
          </span>
        </p>
        <p className="note-2 mt-2 border-t border-[#E5E5E5] pt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display text-[#111111]">
            {rule.brainRegionCode} · {rule.brainRegion}
          </span>
          <br />
          <span className="font-display tracking-[0.06em] text-[#111111]">
            {rule.hormone}
          </span>
        </p>
        <p className="note-3 mt-2 border-t border-[#E5E5E5] pt-2 font-sans text-[10px] leading-relaxed text-[#666666]">
          <span className="font-display text-[#111111]">VISUAL TRANSFORM</span>
          <br />
          {rule.visualTransform}
        </p>
      </div>
      <style>{`
        .cluster-leader {
          stroke-dashoffset: 40;
          animation: dash-draw 0.7s ease forwards;
        }
        .cluster-note .note-1 { opacity: 0; animation: fade-in 0.35s ease 0.1s forwards; }
        .cluster-note .note-2 { opacity: 0; animation: fade-in 0.35s ease 0.28s forwards; }
        .cluster-note .note-3 { opacity: 0; animation: fade-in 0.35s ease 0.46s forwards; }
        @keyframes dash-draw {
          to { stroke-dashoffset: 0; }
        }
        @keyframes fade-in {
          to { opacity: 1; }
        }
      `}</style>
    </div>
  )
}

export default function Scene2NeuralStage() {
  const location = useLocation()
  const navigate = useNavigate()
  const selectedItems = location.state?.selectedItems ?? []

  const [stage, setStage] = useState('A')
  const [activeItemId, setActiveItemId] = useState(null)
  const [activeGroup, setActiveGroup] = useState(null)
  const [materialTest, setMaterialTest] = useState(() => {
    const preset = MATERIAL_PRESETS.jelly
    return {
      preset: preset.id,
      opacity: preset.opacity,
      roughness: preset.roughness,
      gloss: preset.gloss,
      transmission: preset.transmission,
      keyLight: preset.keyLight,
      exposure: preset.exposure,
    }
  })
  const [surfaceTest, setSurfaceTest] = useState({
    mode: 'points',
    pointSize: 0.07,
    density: 0.5,
  })
  const [activeSlideId, setActiveSlideId] = useState(null)
  const [anchor, setAnchor] = useState(null)
  const [layoutSeed, setLayoutSeed] = useState(1)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [panelsHidden, setPanelsHidden] = useState(false)
  const [openPanels, setOpenPanels] = useState({
    specimens: false,
    groups: false,
    surface: false,
    material: false,
  })
  const captureApiRef = useRef(null)

  function togglePanel(id) {
    setOpenPanels((current) => ({ ...current, [id]: !current[id] }))
  }

  const activeItem = useMemo(
    () => selectedItems.find((s) => s.imageId === activeItemId) || null,
    [selectedItems, activeItemId],
  )

  async function handleSaveSpecimen() {
    if (saving) return
    setSaving(true)
    setSaveError(null)
    try {
      if (stage === 'A') setStage('B')
      // Allow one frame for stage switch / camera if needed
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const dataUrl = await captureApiRef.current?.captureTransparentMontage?.()
      if (!dataUrl) throw new Error('캡처에 실패했습니다.')

      const existing = loadSpecimens()
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `sp-${Date.now()}`
      const record = {
        id,
        specimenCode: nextSpecimenCode(existing),
        createdAt: formatSpecimenDate(new Date()),
        thumbnailUrl: dataUrl,
        layoutSeed,
        source: 'mine',
        items: selectedItems.map((item) => {
          const rule = getNeuroRule(item)
          return {
            imageId: item.imageId,
            title: item.title,
            keyword: rule?.label || item.keyword?.label || '',
            keywordId: item.keywordId || rule?.id,
            brainCode: rule?.brainRegionCode || item.keyword?.brainRegionCode || '',
            accentColor: rule?.accentColor || item.keyword?.accentColor || '#111111',
          }
        }),
      }
      addSpecimen(record)
      navigate('/cabinet', { state: { newSpecimenId: id } })
    } catch (err) {
      console.warn(err)
      setSaveError(err?.message || '저장 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'Escape') return
      if (stage === 'A') setActiveItemId(null)
      if (stage === 'C') setActiveSlideId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage])

  useEffect(() => {
    setActiveItemId(null)
    setActiveSlideId(null)
    setAnchor(null)
  }, [stage])

  useEffect(() => {
    setActiveSlideId(null)
    setAnchor(null)
  }, [layoutSeed])

  if (selectedItems.length === 0) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center bg-white px-6">
        <div className="max-w-md border border-[#E5E5E5] px-8 py-10 text-center">
          <p className="font-display text-[12px] tracking-[0.14em] text-[#111111]">
            SCENE 02 · EMPTY
          </p>
          <p className="mt-3 font-sans text-[13px] text-[#666666]">
            전달된 선택 데이터가 없습니다. Scene 1에서 5장 이상 선택해 주세요.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 border border-[#111111] px-4 py-2 font-display text-[11px] tracking-[0.1em] text-[#111111]"
          >
            ← 사진 다시 선택
          </button>
        </div>
      </div>
    )
  }

  const stageLabel =
    stage === 'A' ? 'STAGE A · MAPPING' : stage === 'B' ? 'STAGE B · MONTAGE' : 'STAGE C · DISSECT'

  return (
    <div className="relative h-[calc(100vh-3.5rem)] min-h-[560px] bg-white">
      <Scene2MappingCanvas
        selectedItems={selectedItems}
        stage={stage}
        layoutSeed={layoutSeed}
        activeItemId={activeItemId}
        activeSlideId={activeSlideId}
        onSelectImage={setActiveItemId}
        onSelectSlide={setActiveSlideId}
        onSelectGroup={setActiveGroup}
        activeGroup={activeGroup}
        materialTest={materialTest}
        surfaceTest={surfaceTest}
        onAnchorScreen={setAnchor}
        captureApiRef={captureApiRef}
      />

      <div className="pointer-events-none absolute top-4 left-4 z-30">
        <p className="font-display text-[11px] tracking-[0.16em] text-[#111111]">
          SCENE 02 · {stageLabel}
        </p>
        <p className="mt-1 font-sans text-[12px] text-[#666666]">
          {selectedItems.length} specimens
        </p>
        {stage === 'A' && (
          <button
            type="button"
            onClick={() => setPanelsHidden((hidden) => !hidden)}
            className="pointer-events-auto mt-3 border border-[#111111] bg-white px-3 py-2 font-sans text-[12px] text-[#111111] hover:bg-[#111111] hover:text-white"
          >
            {panelsHidden ? '패널 보이기' : '패널 숨기기'}
          </button>
        )}
      </div>

      {stage === 'A' && !panelsHidden && (
        <div className="pointer-events-none absolute top-36 bottom-32 left-4 z-20 w-[min(300px,calc(50vw-1.25rem))] sm:bottom-24">
          <div className="pointer-events-auto flex max-h-full flex-col gap-2 overflow-y-auto">
            <SettingsPanel
              title="SPECIMEN INDEX"
              open={openPanels.specimens}
              onToggle={() => togglePanel('specimens')}
            >
              <ul>
                {selectedItems.map((item, index) => {
                  const active = activeItemId === item.imageId
                  const rule = getNeuroRule(item)
                  return (
                    <li key={item.imageId}>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveItemId((id) =>
                            id === item.imageId ? null : item.imageId,
                          )
                        }
                        className={[
                          'flex w-full items-center gap-3 border-b border-[#E5E5E5] px-3 py-2.5 text-left last:border-b-0',
                          active ? 'bg-[#EDEDED]' : 'bg-white hover:bg-[#FAFAFA]',
                        ].join(' ')}
                      >
                        <span className="font-display w-5 shrink-0 text-[11px] text-[#111111]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="h-10 w-8 shrink-0 overflow-hidden border border-[#D4D4D4]">
                          <img
                            src={assetUrl(item.originalUrl)}
                            alt=""
                            className="h-full w-full object-cover grayscale"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-sans text-[12px] text-[#111111]">
                            {item.title}
                          </span>
                          <span className="mt-0.5 block font-display text-[10px] tracking-[0.08em] text-[#666666]">
                            {rule?.brainRegionCode ?? '—'} · {rule?.label}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </SettingsPanel>
          </div>
        </div>
      )}

      {stage === 'A' && !panelsHidden && (
        <div className="pointer-events-none absolute top-16 right-4 bottom-32 z-20 w-[min(280px,calc(50vw-1.25rem))] sm:bottom-24">
          <div className="pointer-events-auto flex max-h-full flex-col gap-2 overflow-y-auto">
            <SettingsPanel
              title="BRAIN GROUPS"
              open={openPanels.groups}
              onToggle={() => togglePanel('groups')}
            >
              <ul>
                {BRAIN_GROUPS.map((group) => {
                  const active = activeGroup === group.id
                  return (
                    <li key={group.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveGroup((current) => (current === group.id ? null : group.id))
                        }
                        className={[
                          'flex w-full items-center gap-2 border-b border-[#E5E5E5] px-3 py-1.5 text-left last:border-b-0',
                          active ? 'bg-[#111111] text-white' : 'bg-white text-[#111111] hover:bg-[#FAFAFA]',
                        ].join(' ')}
                      >
                        <span
                          className="h-2 w-2 shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                        <span className="font-sans text-[11px]">{group.id}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {activeGroup && brainGroupInfo(activeGroup) && (
                <div className="border-t border-[#111111] px-3 py-2">
                  <p className="font-display text-[11px] tracking-[0.08em] text-[#111111]">
                    {activeGroup}
                  </p>
                  <p className="mt-1 font-sans text-[11px] leading-relaxed text-[#666666]">
                    {brainGroupInfo(activeGroup).count} meshes
                    <br />
                    {brainGroupInfo(activeGroup).summary}
                  </p>
                </div>
              )}
            </SettingsPanel>

            <SettingsPanel
              title="SURFACE TEST"
              open={openPanels.surface}
              onToggle={() => togglePanel('surface')}
            >
              <div className="flex gap-1 px-3 pt-3">
                {[
                  ['points', 'Point Cloud'],
                  ['wire', 'Wireframe'],
                ].map(([mode, label]) => {
                  const active = surfaceTest.mode === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setSurfaceTest((current) => ({ ...current, mode }))
                      }
                      className={[
                        'flex-1 border px-2 py-1.5 font-sans text-[11px]',
                        active
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111]',
                      ].join(' ')}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              <div className="space-y-2 px-3 py-3">
                {[
                  ['pointSize', '점 크기', 0.02, 0.18, 0.005],
                  ['density', '밀도', 0.08, 1, 0.01],
                ].map(([key, label, min, max, step]) => (
                  <label key={key} className="block font-sans text-[11px] text-[#111111]">
                    {label} {Number(surfaceTest[key]).toFixed(2)}
                    <input
                      className="mt-1 block w-full"
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={surfaceTest[key]}
                      onChange={(event) =>
                        setSurfaceTest((current) => ({
                          ...current,
                          [key]: Number(event.target.value),
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </SettingsPanel>

            <SettingsPanel
              title="MATERIAL TEST"
              open={openPanels.material}
              onToggle={() => togglePanel('material')}
            >
              <div className="flex gap-1 px-3 pt-3">
                {Object.values(MATERIAL_PRESETS).map((preset) => {
                  const active = materialTest.preset === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setMaterialTest({
                          preset: preset.id,
                          opacity: preset.opacity,
                          roughness: preset.roughness,
                          gloss: preset.gloss,
                          transmission: preset.transmission,
                          keyLight: preset.keyLight,
                          exposure: preset.exposure,
                        })
                      }
                      className={[
                        'flex-1 border px-2 py-1.5 font-sans text-[11px]',
                        active
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111]',
                      ].join(' ')}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
              <div className="space-y-2 px-3 py-3">
                {[
                  ['opacity', '투명도', 0.15, 1, 0.01],
                  ['roughness', '거칠기', 0, 1, 0.01],
                  ['gloss', '광택', 0, 1, 0.01],
                  ['transmission', '빛 투과', 0, 1, 0.01],
                  ['keyLight', '조명', 0, 4, 0.05],
                  ['exposure', '노출', 0.6, 2.2, 0.05],
                ].map(([key, label, min, max, step]) => (
                  <label key={key} className="block font-sans text-[11px] text-[#111111]">
                    {label} {Number(materialTest[key]).toFixed(2)}
                    <input
                      className="mt-1 block w-full"
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={materialTest[key]}
                      onChange={(event) =>
                        setMaterialTest((current) => ({
                          ...current,
                          [key]: Number(event.target.value),
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </SettingsPanel>
          </div>
        </div>
      )}

      {stage === 'A' && activeItem && (
        <RegionCallout
          item={activeItem}
          anchor={anchor}
          onClose={() => setActiveItemId(null)}
        />
      )}
      {stage === 'C' && (
        <SlideCallout
          anchor={anchor}
          onClose={() => setActiveSlideId(null)}
        />
      )}

      {saveError && (
        <div className="absolute top-1/2 left-1/2 z-40 w-[min(420px,90vw)] -translate-x-1/2 -translate-y-1/2 border border-[#111111] bg-white px-6 py-5">
          <p className="font-display text-[11px] tracking-[0.14em] text-[#111111]">
            SAVE ERROR
          </p>
          <p className="mt-2 font-sans text-[13px] leading-relaxed text-[#666666]">
            {saveError}
          </p>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="mt-4 border border-[#111111] px-3 py-1.5 font-display text-[10px] tracking-[0.1em] text-[#111111]"
          >
            CLOSE
          </button>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-20 border-t border-[#111111] bg-white/95">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex flex-wrap gap-2">
            {stage === 'A' ? (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="border border-[#111111] bg-white px-3 py-2 font-sans text-[12px] text-[#111111] hover:bg-[#111111] hover:text-white"
              >
                ← 사진 다시 선택
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStage('A')}
                className="border border-[#111111] bg-white px-3 py-2 font-sans text-[12px] text-[#111111] hover:bg-[#111111] hover:text-white"
              >
                ← 뇌 매핑 보기
              </button>
            )}

            {stage !== 'A' && (
              <button
                type="button"
                onClick={() => setLayoutSeed((s) => s + 1)}
                className="border border-[#111111] bg-white px-3 py-2 font-sans text-[12px] text-[#111111] hover:bg-[#EDEDED]"
              >
                구도 재배치
              </button>
            )}

            {stage !== 'A' && (
              <button
                type="button"
                onClick={() => setStage((s) => (s === 'C' ? 'B' : 'C'))}
                className="border border-[#111111] bg-white px-3 py-2 font-sans text-[12px] text-[#111111] hover:bg-[#EDEDED]"
              >
                {stage === 'C' ? 'Z축 레이어 합치기' : 'Z축 레이어 분리'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {stage === 'A' ? (
              <button
                type="button"
                onClick={() => setStage('B')}
                className="border border-[#111111] bg-[#111111] px-3 py-2 font-sans text-[12px] text-white hover:bg-white hover:text-[#111111]"
              >
                다다이즘 몽타주 재조립 →
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSpecimen}
                className="border border-[#111111] bg-[#111111] px-3 py-2 font-sans text-[12px] text-white hover:bg-white hover:text-[#111111] disabled:opacity-50"
              >
                {saving ? '저장 중…' : '표본 슬라이드로 저장 →'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
