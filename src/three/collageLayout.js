/**
 * Asymmetric dada collage layout helpers (seeded, reshuffleable).
 */
import * as THREE from 'three'

function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Cluster base poses for N photo groups on a frontal montage plane.
 */
export function computeClusterBases(count, seed = 1) {
  const rand = mulberry32(seed * 9973 + 11)
  const golden = Math.PI * (3 - Math.sqrt(5))
  const bases = []

  for (let i = 0; i < count; i += 1) {
    const angle = i * golden + seed * 0.37
    const radius = 0.35 + Math.sqrt(i + 0.5) * 0.55 + rand() * 0.12
    const x = Math.cos(angle) * radius * 1.35 + (rand() - 0.5) * 0.25
    const y = Math.sin(angle) * radius * 0.95 + (rand() - 0.5) * 0.2
    const rotZ = (rand() - 0.5) * 0.55
    const rotY = (rand() - 0.5) * 0.25
    const rotX = (rand() - 0.5) * 0.12
    const scale = 0.85 + rand() * 0.35
    bases.push({
      position: [x, y, i * 0.04],
      rotation: [rotX, rotY, rotZ],
      scale,
    })
  }
  return bases
}

/**
 * Layer local pose inside a photo cluster using imagesData offset/scale.
 */
export function layerLocalPose(layer, layerIndex, clusterScale = 1) {
  const ox = (layer.offset?.[0] ?? 0) * 1.6
  const oy = (layer.offset?.[1] ?? 0) * 1.6
  const sc = (layer.scale ?? 1) * clusterScale * 1.35
  const z = layerIndex * 0.035
  const rotZ = (layerIndex % 2 === 0 ? 1 : -1) * layerIndex * 0.04
  return {
    position: [ox, oy, z],
    rotation: [0, 0, rotZ],
    scale: sc,
  }
}

/** Equal Z spacing for every individual Stage C slide (never grouped). */
export const DISSECT_Z_STEP = 2.35

/**
 * Unique Z for slide index along centerline, centered at z = 0.
 * zPos = (index - (totalCount - 1) / 2) * zStep
 */
export function dissectSlideDepth(index, total, zStep = DISSECT_Z_STEP) {
  if (total <= 0) return 0
  return (index - (total - 1) / 2) * zStep
}

/** Uniform glass plate size for Stage C specimen frames. */
export const DISSECT_PLATE_SIZE = 2.4

/** Target visual span for each Stage C slide. */
export const DISSECT_TARGET_SPAN = 1.85

/**
 * Compose Stage B world pose from photo-cluster base + layer local pose.
 */
export function composeSlideHome(base, local) {
  const baseRot = new THREE.Euler(...base.rotation)
  const localPos = new THREE.Vector3(...local.position).multiplyScalar(base.scale)
  localPos.applyEuler(baseRot)
  const homePos = new THREE.Vector3(...base.position).add(localPos)
  const homeRot = new THREE.Euler(
    base.rotation[0] + local.rotation[0],
    base.rotation[1] + local.rotation[1],
    base.rotation[2] + local.rotation[2],
  )
  const homeScale = base.scale * local.scale
  return { homePos, homeRot, homeScale }
}

const MAX_OVERLAP = 0.45
const MIN_NEIGHBOR = 0.08 // soft visual connection (normalized gap)

function aabbArea(b) {
  return Math.max(b.w, 0.001) * Math.max(b.h, 0.001)
}

function aabbIntersect(a, b) {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  const w = x2 - x1
  const h = y2 - y1
  if (w <= 0 || h <= 0) return 0
  return w * h
}

function overlapRatio(a, b) {
  const inter = aabbIntersect(a, b)
  if (inter <= 0) return 0
  return inter / Math.min(aabbArea(a), aabbArea(b))
}

function slideAabb(slide) {
  const w = (slide.boundW || 1) * slide.homeScale
  const h = (slide.boundH || 1) * slide.homeScale
  // Inflate slightly for rotation
  const pad = 1 + Math.abs(Math.sin(slide.homeRot?.z || 0)) * 0.25
  const bw = w * pad
  const bh = h * pad
  return {
    x: slide.homePos.x - bw * 0.5,
    y: slide.homePos.y - bh * 0.5,
    w: bw,
    h: bh,
  }
}

function maxPairOverlap(slides) {
  let max = 0
  for (let i = 0; i < slides.length; i += 1) {
    const a = slideAabb(slides[i])
    for (let j = i + 1; j < slides.length; j += 1) {
      max = Math.max(max, overlapRatio(a, slideAabb(slides[j])))
    }
  }
  return max
}

function hasNeighbor(slides, index) {
  const a = slideAabb(slides[index])
  const ax = a.x + a.w * 0.5
  const ay = a.y + a.h * 0.5
  const reach = Math.max(a.w, a.h) * 0.85 + MIN_NEIGHBOR
  for (let j = 0; j < slides.length; j += 1) {
    if (j === index) continue
    const b = slideAabb(slides[j])
    const bx = b.x + b.w * 0.5
    const by = b.y + b.h * 0.5
    const dist = Math.hypot(ax - bx, ay - by)
    const limit = reach + Math.max(b.w, b.h) * 0.45
    if (dist < limit || overlapRatio(a, b) > 0.02) return true
  }
  return slides.length <= 1
}

/**
 * Rejection sampling + micro-nudge so pairwise overlapRatio ≤ 0.45,
 * while keeping collage visually connected (soft neighbor proximity).
 * Mutates slide.homePos in place. Returns final max overlap.
 */
export function resolveOverlapLimitedLayout(slides, seed = 1) {
  if (!slides?.length) return 0
  const rand = mulberry32(seed * 7919 + 17)
  const golden = Math.PI * (3 - Math.sqrt(5))

  // Seed positions on an expanding spiral if initial layout is too dense
  slides.forEach((sl, i) => {
    if (!sl.homePos) return
    const angle = i * golden + seed * 0.21
    const radius = 0.55 + Math.sqrt(i + 0.35) * 0.72
    // Blend initial collage pose with spiral to keep dada asymmetry
    const sx = Math.cos(angle) * radius
    const sy = Math.sin(angle) * radius * 0.88
    sl.homePos.x = sl.homePos.x * 0.35 + sx * 0.65 + (rand() - 0.5) * 0.18
    sl.homePos.y = sl.homePos.y * 0.35 + sy * 0.65 + (rand() - 0.5) * 0.18
  })

  // Rejection / nudge loops
  for (let pass = 0; pass < 48; pass += 1) {
    let worst = 0
    let pair = null
    for (let i = 0; i < slides.length; i += 1) {
      const a = slideAabb(slides[i])
      for (let j = i + 1; j < slides.length; j += 1) {
        const r = overlapRatio(a, slideAabb(slides[j]))
        if (r > worst) {
          worst = r
          pair = [i, j]
        }
      }
    }
    if (worst <= MAX_OVERLAP) break
    if (!pair) break

    const [i, j] = pair
    const a = slides[i]
    const b = slides[j]
    const aa = slideAabb(a)
    const bb = slideAabb(b)
    const ax = aa.x + aa.w * 0.5
    const ay = aa.y + aa.h * 0.5
    const bx = bb.x + bb.w * 0.5
    const by = bb.y + bb.h * 0.5
    let dx = ax - bx
    let dy = ay - by
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    const push = 0.12 + (worst - MAX_OVERLAP) * 0.85 + rand() * 0.04
    a.homePos.x += dx * push
    a.homePos.y += dy * push
    b.homePos.x -= dx * push * 0.92
    b.homePos.y -= dy * push * 0.92
  }

  // Pull isolated pieces slightly toward nearest neighbor for collage cohesion
  for (let pull = 0; pull < 8; pull += 1) {
    slides.forEach((sl, i) => {
      if (hasNeighbor(slides, i)) return
      let best = null
      let bestDist = Infinity
      const a = slideAabb(sl)
      const ax = a.x + a.w * 0.5
      const ay = a.y + a.h * 0.5
      slides.forEach((other, j) => {
        if (i === j) return
        const b = slideAabb(other)
        const bx = b.x + b.w * 0.5
        const by = b.y + b.h * 0.5
        const d = Math.hypot(ax - bx, ay - by)
        if (d < bestDist) {
          bestDist = d
          best = other
        }
      })
      if (!best) return
      const bx = best.homePos.x
      const by = best.homePos.y
      sl.homePos.x += (bx - sl.homePos.x) * 0.18
      sl.homePos.y += (by - sl.homePos.y) * 0.18
    })
    // Re-separate if pull caused excess overlap
    for (let i = 0; i < slides.length; i += 1) {
      for (let j = i + 1; j < slides.length; j += 1) {
        const r = overlapRatio(slideAabb(slides[i]), slideAabb(slides[j]))
        if (r <= MAX_OVERLAP) continue
        const a = slides[i]
        const b = slides[j]
        const dx = a.homePos.x - b.homePos.x || 0.01
        const dy = a.homePos.y - b.homePos.y || 0.01
        const len = Math.hypot(dx, dy) || 1
        const push = 0.1 + (r - MAX_OVERLAP) * 0.7
        a.homePos.x += (dx / len) * push
        a.homePos.y += (dy / len) * push
        b.homePos.x -= (dx / len) * push
        b.homePos.y -= (dy / len) * push
      }
    }
  }

  return maxPairOverlap(slides)
}

/**
 * Fit frontal camera distance so a box size fits in safe frustum fractions.
 */
export function fitFrontalDistance(fovDeg, aspect, size, opts = {}) {
  const safeW = opts.safeW ?? 0.78
  const safeH = opts.safeH ?? 0.68
  const vFov = THREE.MathUtils.degToRad(fovDeg)
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
  const halfH = Math.max(size.y, 0.01) * 0.5
  const halfW = Math.max(size.x, 0.01) * 0.5
  const distH = halfH / (Math.tan(vFov / 2) * safeH)
  const distW = halfW / (Math.tan(hFov / 2) * safeW)
  return Math.max(distH, distW, 3.2)
}

/**
 * Fit ~38° oblique camera so a world AABB is fully visible.
 */
export function fitObliqueCamera(fovDeg, aspect, box, elevDeg = 38) {
  const size = new THREE.Vector3()
  const center = new THREE.Vector3()
  box.getSize(size)
  box.getCenter(center)

  const span = Math.max(size.x, size.y, size.z * 0.85, 0.01)
  const dist =
    fitFrontalDistance(fovDeg, aspect, { x: span, y: span }, {
      safeW: 0.78,
      safeH: 0.68,
    }) * 1.22

  const elev = THREE.MathUtils.degToRad(elevDeg)
  const position = new THREE.Vector3(
    Math.sin(elev) * dist,
    Math.sin(elev) * dist * 0.42,
    center.z + Math.cos(elev) * dist,
  )
  return { position, target: center.clone() }
}
