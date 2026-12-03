/**
 * Trim near-transparent margins from a PNG dataURL and optionally downscale.
 */
export async function trimTransparentPng(dataUrl, { maxEdge = 960, alphaCut = 8 } = {}) {
  const img = await loadImage(dataUrl)
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, w, h)

  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = data[(y * w + x) * 4 + 3]
      if (a > alphaCut) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return dataUrl
  }

  const tw = maxX - minX + 1
  const th = maxY - minY + 1
  const scale = Math.min(1, maxEdge / Math.max(tw, th))
  const outW = Math.max(1, Math.round(tw * scale))
  const outH = Math.max(1, Math.round(th * scale))

  const out = document.createElement('canvas')
  out.width = outW
  out.height = outH
  const octx = out.getContext('2d')
  octx.clearRect(0, 0, outW, outH)
  octx.drawImage(canvas, minX, minY, tw, th, 0, 0, outW, outH)
  return out.toDataURL('image/png')
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}
