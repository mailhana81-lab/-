/**
 * Encode asset paths so TextureLoader / <img> never 404 on spaces or unicode.
 * Paths in imagesData are already ASCII-safe; encodeURI keeps them future-proof.
 */
export function assetUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return encodeURI(path)
  const normalized = path.startsWith('/') ? path : `/${path}`
  return encodeURI(normalized)
}
