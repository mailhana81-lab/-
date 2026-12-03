const STORAGE_KEY = 'strata-specimens-v1'

function safeParse(raw) {
  try {
    const data = JSON.parse(raw)
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

export function loadSpecimens() {
  if (typeof localStorage === 'undefined') return []
  return safeParse(localStorage.getItem(STORAGE_KEY))
}

export function saveSpecimens(list) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
}

export function nextSpecimenCode(existing = loadSpecimens()) {
  const max = existing.reduce((acc, s) => {
    const n = Number(String(s.specimenCode || '').replace(/\D/g, ''))
    return Number.isFinite(n) ? Math.max(acc, n) : acc
  }, 0)
  return `SP-${String(max + 1).padStart(3, '0')}`
}

export function formatSpecimenDate(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}.${m}.${d}`
}

/**
 * Persist a new specimen. Returns the saved record.
 * On quota error, retries once with more aggressively trimmed thumbnail.
 */
export function addSpecimen(record) {
  const list = loadSpecimens()
  const next = [record, ...list]
  try {
    saveSpecimens(next)
    return record
  } catch (err) {
    console.warn('[specimenStore] quota, retrying with smaller thumbnail', err)
    const slim = {
      ...record,
      thumbnailUrl: record.thumbnailUrl?.slice(0, Math.floor((record.thumbnailUrl?.length || 0) * 0.55)),
    }
    const retry = [slim, ...list]
    saveSpecimens(retry)
    return slim
  }
}

export function deleteSpecimen(id) {
  const next = loadSpecimens().filter((s) => s.id !== id)
  saveSpecimens(next)
  return next
}

export function getSpecimenById(id) {
  return loadSpecimens().find((s) => s.id === id) || null
}
