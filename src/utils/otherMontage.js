import imagesData from '../data/imagesData.json'
import { assetUrl } from './assetUrl'

function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function modeFilter(ctx, mode, accent) {
  if (mode === 0) {
    ctx.filter = 'contrast(1.15) saturate(1.1)'
  } else if (mode === 1) {
    ctx.filter = 'contrast(1.45) brightness(1.05)'
  } else if (mode === 2) {
    ctx.filter = 'contrast(0.95) saturate(0.9) blur(0.4px)'
  } else if (mode === 3) {
    ctx.filter = 'contrast(1.2) grayscale(0.15)'
  } else {
    ctx.filter = 'contrast(0.9) saturate(0.85) blur(0.6px)'
  }
  void accent
}

/**
 * Compose a dada-like montage dataURL for an archive specimen using real cutout layers.
 */
export async function composeOtherMontageDataUrl(specimen, { width = 640, height = 400 } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)

  const seed = String(specimen.id || specimen.specimenCode || 'x')
    .split('')
    .reduce((a, c) => a + c.charCodeAt(0), 0)
  const rand = mulberry32(seed * 97 + 13)
  const golden = Math.PI * (3 - Math.sqrt(5))

  const pieces = []
  for (const item of specimen.items || []) {
    const image = imagesData.find((img) => img.id === item.imageId)
    if (!image) continue
    const layers =
      image.layers?.length > 0
        ? image.layers
        : [{ id: 'full', url: image.originalUrl, scale: 1 }]
    layers.forEach((layer, li) => {
      pieces.push({
        url: layer.url || image.originalUrl,
        mode: item.keywordId
          ? { fearful: 0, irritated: 1, nostalgic: 2, structured: 3, dreamy: 4 }[
              item.keywordId
            ] ?? 0
          : 0,
        accent: item.accentColor || '#111111',
        ox: layer.offset?.[0] ?? 0,
        oy: layer.offset?.[1] ?? 0,
        sc: layer.scale ?? 1,
        li,
      })
    })
  }

  const loaded = await Promise.all(
    pieces.map(async (p) => {
      try {
        const img = await loadImage(assetUrl(p.url))
        return { ...p, img }
      } catch {
        return null
      }
    }),
  )

  const valid = loaded.filter(Boolean)
  valid.forEach((p, i) => {
    const angle = i * golden + seed * 0.17
    const radius = 0.12 + Math.sqrt(i + 0.4) * 0.11
    const cx = width * (0.5 + Math.cos(angle) * radius + p.ox * 0.12)
    const cy = height * (0.5 + Math.sin(angle) * radius * 0.9 + p.oy * 0.12)
    const base = Math.min(width, height) * (0.28 + p.sc * 0.22)
    const aspect = p.img.width / Math.max(p.img.height, 1)
    const dw = base * aspect
    const dh = base
    const rot = (rand() - 0.5) * 0.7

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)
    modeFilter(ctx, p.mode, p.accent)
    ctx.globalAlpha = 0.92
    ctx.drawImage(p.img, -dw * 0.5, -dh * 0.5, dw, dh)
    ctx.restore()
  })

  return canvas.toDataURL('image/png')
}
