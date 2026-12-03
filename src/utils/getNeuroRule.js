import neuroRules from '../data/neuroRules.json'

/**
 * Single source of truth for neuro mapping copy.
 * Accepts: rule id (`fearful`), Korean label (`무섭다`),
 * English label (`FEARFUL`), shaderMode (0–4), or a selected item / keyword object.
 */
export function getNeuroRule(keyOrItem) {
  if (keyOrItem == null || keyOrItem === '') {
    console.warn('[getNeuroRule] missing key')
    return null
  }

  if (typeof keyOrItem === 'object') {
    const fromObject =
      getNeuroRule(keyOrItem.keywordId) ||
      getNeuroRule(keyOrItem.id) ||
      getNeuroRule(keyOrItem.keyword?.id) ||
      getNeuroRule(keyOrItem.keyword?.label) ||
      getNeuroRule(keyOrItem.label) ||
      (typeof keyOrItem.shaderMode === 'number'
        ? getNeuroRule(keyOrItem.shaderMode)
        : null) ||
      (typeof keyOrItem.keyword?.shaderMode === 'number'
        ? getNeuroRule(keyOrItem.keyword.shaderMode)
        : null)
    if (!fromObject) {
      console.warn('[getNeuroRule] unmatched object', keyOrItem)
    }
    return fromObject
  }

  if (typeof keyOrItem === 'number' && Number.isFinite(keyOrItem)) {
    const byMode = neuroRules.find((r) => r.shaderMode === keyOrItem)
    if (!byMode) console.warn('[getNeuroRule] unmatched shaderMode', keyOrItem)
    return byMode ? withHormone(byMode) : null
  }

  const key = String(keyOrItem).trim()
  const byId = neuroRules.find((r) => r.id === key)
  if (byId) return withHormone(byId)

  const byLabel = neuroRules.find((r) => r.label === key)
  if (byLabel) return withHormone(byLabel)

  const byEn = neuroRules.find(
    (r) => r.labelEn?.toLowerCase() === key.toLowerCase(),
  )
  if (byEn) return withHormone(byEn)

  const asNum = Number(key)
  if (key !== '' && Number.isFinite(asNum)) {
    return getNeuroRule(asNum)
  }

  console.warn('[getNeuroRule] unmatched key', key)
  return null
}

function withHormone(rule) {
  return {
    ...rule,
    hormone: Array.isArray(rule.hormones) ? rule.hormones.join(' · ') : '',
  }
}

export function listNeuroRules() {
  return neuroRules.map(withHormone)
}
