import imagesData from '../data/imagesData.json'
import { getNeuroRule } from './getNeuroRule'

/** Rebuild Scene 2 selectedItems from a stored specimen (mine or archive). */
export function specimenToSelectedItems(specimen) {
  return (specimen?.items || [])
    .map((item) => {
      const image = imagesData.find((img) => img.id === item.imageId)
      const rule = getNeuroRule(item.keywordId || item.keyword || item)
      if (!image || !rule) return null
      return {
        imageId: image.id,
        keywordId: rule.id,
        title: image.title,
        originalUrl: image.originalUrl,
        layers: image.layers ?? [],
        hasCutouts: Boolean(image.hasCutouts),
        keyword: {
          id: rule.id,
          label: rule.label,
          brainRegionCode: rule.brainRegionCode,
          brainCoord: rule.brainCoord,
          accentColor: rule.accentColor,
          shaderMode: rule.shaderMode,
        },
      }
    })
    .filter(Boolean)
}

export function sharedImageIds(a, b) {
  const set = new Set((a?.items || []).map((i) => i.imageId))
  return (b?.items || []).map((i) => i.imageId).filter((id) => set.has(id))
}
