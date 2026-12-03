import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import imagesData from '../data/imagesData.json'
import neuroRules from '../data/neuroRules.json'
import Scene1GalleryCanvas, {
  scrollGalleryBy,
  setGalleryScrollProgress,
} from '../three/Scene1GalleryCanvas'
import { assetUrl } from '../utils/assetUrl'

const MIN_SELECT = 5

export default function Scene1Select() {
  const navigate = useNavigate()
  const galleryMountRef = useRef(null)
  /** @type {[{ imageId: string, keywordId: string }[], Function]} */
  const [selected, setSelected] = useState([])
  const [focusedImageId, setFocusedImageId] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [keywordFlash, setKeywordFlash] = useState(null)
  const [showKeywords, setShowKeywords] = useState(false)
  const [viewMode, setViewMode] = useState('3d')
  const [scrollProgress, setScrollProgress] = useState(0)

  const selectedEnriched = useMemo(
    () =>
      selected.map((item) => {
        const rule = neuroRules.find((r) => r.id === item.keywordId)
        const image = imagesData.find((img) => img.id === item.imageId)
        return {
          ...item,
          title: image?.title ?? item.imageId,
          originalUrl: image?.originalUrl,
          accentColor: rule?.accentColor ?? null,
          keywordLabel: rule?.label ?? null,
          keywordLabelEn: rule?.labelEn ?? null,
          brainRegionCode: rule?.brainRegionCode ?? null,
        }
      }),
    [selected],
  )

  const selectedIds = useMemo(
    () => new Set(selected.map((s) => s.imageId)),
    [selected],
  )

  const unselectedImages = useMemo(
    () => imagesData.filter((img) => !selectedIds.has(img.id)),
    [selectedIds],
  )

  const focusedImage = focusedImageId
    ? imagesData.find((img) => img.id === focusedImageId)
    : null

  const focusedSelection = focusedImageId
    ? selectedEnriched.find((s) => s.imageId === focusedImageId)
    : null

  const taggedCount = selected.filter((s) => s.keywordId).length
  const canProceed = taggedCount >= MIN_SELECT

  useEffect(() => {
    if (!focusedImageId) {
      setShowKeywords(false)
      return undefined
    }
    setShowKeywords(false)
    const t = window.setTimeout(() => setShowKeywords(true), 220)
    return () => window.clearTimeout(t)
  }, [focusedImageId])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && focusedImageId) {
        setFocusedImageId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focusedImageId])

  function unfocus() {
    setFocusedImageId(null)
    setKeywordFlash(null)
  }

  function focusImage(imageId) {
    setAddOpen(false)
    setFocusedImageId(imageId)
  }

  function removeSelected(imageId) {
    setSelected((prev) => prev.filter((s) => s.imageId !== imageId))
    if (focusedImageId === imageId) unfocus()
  }

  function applyKeyword(keywordId) {
    if (!focusedImageId) return
    setSelected((prev) => {
      const exists = prev.some((s) => s.imageId === focusedImageId)
      if (exists) {
        return prev.map((s) =>
          s.imageId === focusedImageId ? { ...s, keywordId } : s,
        )
      }
      return [...prev, { imageId: focusedImageId, keywordId }]
    })
    setKeywordFlash(keywordId)
    window.setTimeout(() => {
      setKeywordFlash(null)
      setFocusedImageId(null)
    }, 320)
  }

  function buildSelectedItems() {
    return selectedEnriched.map((item) => {
      const image = imagesData.find((img) => img.id === item.imageId)
      const rule = neuroRules.find((r) => r.id === item.keywordId)
      // Copy only identity/layout keys — prose always resolved live via getNeuroRule()
      return {
        imageId: item.imageId,
        keywordId: item.keywordId,
        title: image?.title ?? item.imageId,
        originalUrl: image?.originalUrl,
        layers: image?.layers ?? [],
        hasCutouts: Boolean(image?.hasCutouts),
        keyword: rule
          ? {
              id: rule.id,
              label: rule.label,
              brainRegionCode: rule.brainRegionCode,
              brainCoord: rule.brainCoord,
              accentColor: rule.accentColor,
              shaderMode: rule.shaderMode,
            }
          : null,
      }
    })
  }

  function handleProceed() {
    if (!canProceed) return
    navigate('/neural', { state: { selectedItems: buildSelectedItems() } })
  }

  function galleryRoot() {
    return galleryMountRef.current?.querySelector('[aria-label="3D specimen gallery"]')
  }

  return (
    <div className="relative flex h-[calc(100vh-3.5rem)] min-h-[560px] bg-white">
      <aside className="relative z-20 flex w-[min(340px,38vw)] shrink-0 flex-col border-r border-ink bg-white">
        <div className="border-b border-[#E5E5E5] px-5 py-5">
          <p className="font-display-sub text-[10px] tracking-[0.16em] text-[#111111] uppercase">
            Scene 01 · Select
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-[28px] leading-none tracking-[0.04em] text-[#111111]">
              {taggedCount}
            </span>
            <span className="font-display-sub text-[16px] tracking-[0.08em] text-[#111111]/70">
              / {MIN_SELECT}+
            </span>
          </div>
          <p className="mt-2 font-sans text-[12px] leading-relaxed text-mute">
            이미지를 탐색하고 키워드를 달아 5장 이상 모으면 뇌로 전송할 수 있습니다.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {selectedEnriched.length === 0 ? (
            <p className="px-2 py-6 font-sans text-[12px] text-mute">
              아직 선택된 표본이 없습니다. 이미지를 클릭하세요.
            </p>
          ) : (
            <ul className="space-y-1">
              {selectedEnriched.map((item, index) => (
                <li key={item.imageId}>
                  <div
                    className={[
                      'group flex items-center gap-3 border border-transparent px-2 py-2 transition-colors',
                      focusedImageId === item.imageId
                        ? 'border-ink bg-[#FAFAFA]'
                        : 'hover:border-[#E5E5E5]',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      onClick={() => focusImage(item.imageId)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="font-display-sub w-5 shrink-0 text-[11px] tracking-[0.06em] text-[#111111]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="h-12 w-9 shrink-0 overflow-hidden border border-[#E5E5E5] bg-[#F3F3F3]">
                        <img
                          src={assetUrl(item.originalUrl)}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-[12px]">
                          {item.title}
                        </span>
                        <span className="mt-1 inline-flex items-center gap-1.5 font-sans text-[10px] tracking-[0.06em] text-mute uppercase">
                          <span
                            className="inline-block h-2 w-2"
                            style={{
                              backgroundColor: item.accentColor || '#D4D4D4',
                            }}
                          />
                          {item.keywordLabel || '키워드 없음'}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSelected(item.imageId)}
                      className="grid h-7 w-7 shrink-0 place-items-center border border-transparent font-display text-[14px] text-mute transition-colors hover:border-ink hover:text-ink"
                      aria-label={`${item.title} 삭제`}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 border-t border-[#E5E5E5] pt-3">
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              className="flex w-full items-center justify-between border border-ink px-3 py-2.5 font-sans text-[12px] tracking-[0.04em] transition-colors hover:bg-ink hover:text-white"
            >
              <span>+ 이미지 추가</span>
              <span className="font-display-sub text-[11px] text-[#111111]">
                {unselectedImages.length}
              </span>
            </button>

            {addOpen && (
              <ul className="mt-2 max-h-56 overflow-y-auto border border-[#E5E5E5]">
                {unselectedImages.length === 0 ? (
                  <li className="px-3 py-4 font-sans text-[11px] text-mute">
                    추가할 이미지가 없습니다.
                  </li>
                ) : (
                  unselectedImages.map((image) => (
                    <li key={image.id} className="border-b border-[#E5E5E5] last:border-b-0">
                      <button
                        type="button"
                        onClick={() => focusImage(image.id)}
                        className="flex w-full items-center gap-3 px-2 py-2 text-left hover:bg-[#FAFAFA]"
                      >
                        <span className="h-10 w-8 shrink-0 overflow-hidden border border-[#E5E5E5]">
                          <img
                            src={assetUrl(image.originalUrl)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-sans text-[11px]">
                            {image.title}
                          </span>
                          <span className="font-display-sub text-[10px] tracking-[0.08em] text-[#111111]">
                            {image.catalogNo}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-ink p-4">
          <button
            type="button"
            disabled={!canProceed}
            onClick={handleProceed}
            className={[
              'w-full border px-4 py-3.5 text-left transition-colors',
              canProceed
                ? 'border-ink bg-ink text-white hover:bg-white hover:text-ink'
                : 'cursor-not-allowed border-[#E5E5E5] text-mute',
            ].join(' ')}
          >
            <span className="block font-sans text-[13px] tracking-[0.02em]">
              뇌로 전송하여 재조립하기 →
            </span>
            <span
              className={[
                'mt-1 block font-display-sub text-[10px] tracking-[0.1em]',
                canProceed ? 'text-inherit opacity-80' : 'text-mute',
              ].join(' ')}
            >
              {canProceed
                ? `${taggedCount} SPECIMENS READY`
                : `NEED ${MIN_SELECT}+ TAGGED`}
            </span>
          </button>
        </div>
      </aside>

      <section ref={galleryMountRef} className="relative min-w-0 flex-1 bg-white">
        <Scene1GalleryCanvas
          focusedImageId={focusedImageId}
          selected={selectedEnriched}
          viewMode={viewMode}
          onFocusRequest={focusImage}
          onUnfocus={unfocus}
          onScrollProgress={setScrollProgress}
        />

        {/* View mode toggle */}
        <div className="absolute top-4 right-4 z-30 flex items-center border border-[#111111] bg-white">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={[
              'font-display px-3 py-2 text-[11px] tracking-[0.12em] transition-colors',
              viewMode === '3d'
                ? 'bg-[#111111] text-white'
                : 'bg-white text-[#111111] hover:bg-[#FAFAFA]',
            ].join(' ')}
          >
            [ 3D ]
          </button>
          <button
            type="button"
            onClick={() => setViewMode('linear')}
            className={[
              'font-display border-l border-[#111111] px-3 py-2 text-[11px] tracking-[0.12em] transition-colors',
              viewMode === 'linear'
                ? 'bg-[#111111] text-white'
                : 'bg-white text-[#111111] hover:bg-[#FAFAFA]',
            ].join(' ')}
          >
            [ SCROLL ]
          </button>
        </div>

        {!focusedImageId && (
          <div className="pointer-events-none absolute top-5 left-5 z-20 max-w-[42ch]">
            <p className="font-sans text-[11px] tracking-[0.04em] text-mute">
              {viewMode === '3d'
                ? '드래그로 공간을 탐색하고, 이미지를 클릭해 키워드를 고르세요.'
                : '휠·드래그로 일직선 아카이브를 넘기고, 이미지를 클릭해 키워드를 고르세요.'}
            </p>
          </div>
        )}

        {viewMode === 'linear' && !focusedImageId && (
          <div className="absolute inset-x-0 bottom-5 z-30 flex items-center gap-3 px-6">
            <button
              type="button"
              onClick={() => scrollGalleryBy(galleryRoot(), -1)}
              className="font-display grid h-8 w-8 place-items-center border border-[#111111] bg-white text-[14px] text-[#111111] hover:bg-[#111111] hover:text-white"
              aria-label="이전"
            >
              ‹
            </button>
            <div className="relative h-px flex-1 bg-[#E5E5E5]">
              <button
                type="button"
                aria-label="스크롤 위치"
                className="absolute top-1/2 h-2 w-2 -translate-y-1/2 border border-[#111111] bg-[#111111]"
                style={{ left: `calc(${scrollProgress * 100}% - 4px)` }}
                onClick={(e) => {
                  const bar = e.currentTarget.parentElement
                  if (!bar) return
                  const rect = bar.getBoundingClientRect()
                  const p = (e.clientX - rect.left) / rect.width
                  setGalleryScrollProgress(galleryRoot(), p)
                }}
              />
              <button
                type="button"
                className="absolute inset-0 h-3 -translate-y-1/2 cursor-pointer"
                aria-label="스크롤 진행 바"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const p = (e.clientX - rect.left) / rect.width
                  setGalleryScrollProgress(galleryRoot(), p)
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => scrollGalleryBy(galleryRoot(), 1)}
              className="font-display grid h-8 w-8 place-items-center border border-[#111111] bg-white text-[14px] text-[#111111] hover:bg-[#111111] hover:text-white"
              aria-label="다음"
            >
              ›
            </button>
            <span className="font-display-sub min-w-[3ch] text-right text-[10px] tracking-[0.08em] text-[#111111]">
              {String(Math.round(scrollProgress * 100)).padStart(2, '0')}
            </span>
          </div>
        )}

        {focusedImageId && (
          <>
            <button
              type="button"
              onClick={unfocus}
              className="absolute top-4 right-4 z-40 grid h-9 w-9 place-items-center border border-ink bg-white font-display text-[18px] leading-none text-[#111111] transition-colors hover:bg-ink hover:text-white"
              aria-label="포커스 닫기"
            >
              ×
            </button>

            <div
              className={[
                'absolute inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-8 pt-16 transition-opacity duration-300',
                showKeywords ? 'opacity-100' : 'pointer-events-none opacity-0',
              ].join(' ')}
              style={{
                background:
                  'linear-gradient(to top, rgba(255,255,255,0.96) 35%, rgba(255,255,255,0) 100%)',
              }}
            >
              <div className="w-full max-w-[720px]">
                <div className="mb-3 text-center">
                  <p className="font-display-sub text-[11px] tracking-[0.16em] text-[#111111]">
                    {focusedImage?.catalogNo ?? '--'}
                  </p>
                  <p className="mt-1 font-sans text-[14px]">
                    {focusedImage?.title}
                  </p>
                  <p className="mt-1 font-sans text-[11px] text-mute">
                    이 이미지에 대한 인식 키워드를 하나 선택하세요
                    {focusedSelection?.keywordLabel
                      ? ` · 현재: ${focusedSelection.keywordLabel}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {neuroRules.map((rule) => {
                    const active = focusedSelection?.keywordId === rule.id
                    const flashed = keywordFlash === rule.id
                    return (
                      <button
                        key={rule.id}
                        type="button"
                        onClick={() => applyKeyword(rule.id)}
                        className={[
                          'inline-flex items-center gap-2 border px-3.5 py-2.5 font-sans text-[12px] transition-all',
                          active || flashed
                            ? 'border-ink bg-ink text-white'
                            : 'border-[#E5E5E5] bg-white text-ink hover:border-ink',
                          flashed ? 'scale-[1.03]' : '',
                        ].join(' ')}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0"
                          style={{ backgroundColor: rule.accentColor }}
                        />
                        {rule.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
