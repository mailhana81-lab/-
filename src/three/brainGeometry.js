import * as THREE from 'three'

const COL = {
  shell: 0xf2f2f2,
  contour: 0xa8a8a8,
  context: 0xcbcbcb,
  regionFill: 0xc4c4c4,
  regionLine: 0x6e6e6e,
  ink: 0x111111,
}

function n3(x, y, z) {
  return (
    Math.sin(x * 9.2 + z * 4.1) * Math.cos(y * 8.0) * 0.5 +
    Math.sin(z * 13.5 - x * 6.2) * 0.28 +
    Math.sin((x + y + z) * 17.0) * 0.14
  )
}

/** Deform a unit sphere into one cerebral hemisphere. */
function makeHemisphere(sideSign) {
  const geo = new THREE.SphereGeometry(1, 64, 48)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)

    // Brain proportions: longer A-P, flatter height
    x *= 0.92
    y *= 0.78
    z *= 1.28

    // Fold into one side + deep longitudinal fissure
    if (sideSign < 0) {
      if (x > 0.04) x = 0.04 + (x - 0.04) * 0.02
      x = -Math.abs(x) - 0.08
    } else {
      if (x < -0.04) x = -0.04 + (x + 0.04) * 0.02
      x = Math.abs(x) + 0.08
    }

    // Frontal (+z) rounder / occipital (-z) taper
    const zN = THREE.MathUtils.clamp(z / 1.3, -1, 1)
    const front = 1 + 0.16 * Math.max(zN, 0)
    const back = 1 - 0.22 * Math.max(-zN, 0)
    x *= front * back
    y *= 0.94 + 0.12 * Math.max(zN, 0)

    // Sylvian fissure groove
    const sylv =
      Math.exp(-((y - 0.02) ** 2) / 0.045) * Math.exp(-((z - 0.2) ** 2) / 0.22)
    y -= 0.14 * sylv
    x *= 1 - 0.1 * sylv * Math.sign(x)

    // Temporal lobe bulge (lower lateral)
    const temp =
      Math.exp(-((y + 0.28) ** 2) / 0.14) * Math.exp(-(z * z) / 0.55)
    x *= 1 + 0.32 * temp
    y -= 0.12 * temp

    // Mild gyri
    const g = n3(x, y, z)
    const s = 1 + 0.04 * g
    x *= s
    y *= s
    z *= s

    pos.setXYZ(i, x * 1.08, y * 1.08, z * 1.08)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function makeCerebellum() {
  const geo = new THREE.SphereGeometry(0.5, 40, 28)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    x *= 1.25
    y *= 0.45
    z *= 0.72
    // Horizontal folia
    y += Math.sin(x * 24) * 0.022 + Math.sin(z * 18) * 0.012
    y -= 0.82
    z -= 1.12
    pos.setXYZ(i, x, y, z)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function makeBrainstem() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, -0.5),
    new THREE.Vector3(0, -0.78, -0.42),
    new THREE.Vector3(0, -1.05, -0.36),
    new THREE.Vector3(0, -1.32, -0.32),
  ])
  return new THREE.TubeGeometry(curve, 24, 0.14, 14, false)
}

function makeAlmond(cx, cy, cz) {
  const geo = new THREE.SphereGeometry(0.105, 18, 14)
  geo.scale(1.25, 0.68, 0.9)
  geo.translate(cx, cy, cz)
  return geo
}

function makeHippocampusTube(sideSign) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sideSign * 0.42, -0.18, 0.32),
    new THREE.Vector3(sideSign * 0.52, -0.3, 0.06),
    new THREE.Vector3(sideSign * 0.46, -0.28, -0.3),
    new THREE.Vector3(sideSign * 0.28, -0.08, -0.48),
    new THREE.Vector3(sideSign * 0.08, 0.08, -0.4),
  ])
  return new THREE.TubeGeometry(curve, 48, 0.04, 8, false)
}

function makePFCPatch() {
  const geo = new THREE.SphereGeometry(0.78, 36, 28)
  const pos = geo.attributes.position
  const keep = []
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i) * 0.9
    let y = pos.getY(i) * 0.7
    let z = pos.getZ(i) * 0.55 + 0.95
    if (Math.abs(x) < 0.05) x = Math.sign(x || 1) * 0.05
    x += Math.sign(x) * 0.06
    // Only frontal anterior cap
    if (z < 0.55) {
      // pull unused verts inward so Edges don't sprawl
      z = 0.55
      x *= 0.3
      y *= 0.3
    }
    const g = n3(x, y, z) * 0.03
    pos.setXYZ(i, x * (1 + g), y * (1 + g), z)
    keep.push(z >= 0.55)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function makeSNPatch(sideSign) {
  const geo = new THREE.SphereGeometry(0.27, 22, 16)
  geo.scale(0.62, 0.95, 1.2)
  geo.translate(sideSign * 0.5, 0.06, 0.28)
  return geo
}

function makeDMNStrip() {
  const geo = new THREE.BoxGeometry(0.16, 0.13, 1.65, 2, 2, 24)
  geo.translate(0, 0.7, 0.02)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i)
    y += 0.16 * Math.cos(z * 1.45)
    x *= 0.35 + 0.25 * Math.abs(Math.cos(z * 0.9))
    pos.setXYZ(i, x, y, z)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function addMeshWithContours(parent, geometry, fillMat, lineMat, threshold = 28) {
  const mesh = new THREE.Mesh(geometry, fillMat)
  parent.add(mesh)
  const edges = new THREE.EdgesGeometry(geometry, threshold)
  const lines = new THREE.LineSegments(edges, lineMat)
  parent.add(lines)
  return { mesh, lines }
}

function buildProfileContours(lineMat) {
  const group = new THREE.Group()
  // Horizontal contour loops approximating outer cerebrum
  const ys = [-0.45, -0.15, 0.15, 0.42, 0.62]
  ys.forEach((y) => {
    const ptsL = []
    const ptsR = []
    for (let i = 0; i <= 40; i += 1) {
      const t = i / 40
      const z = -1.15 + t * 2.35
      const w =
        0.55 +
        0.28 * Math.exp(-((y + 0.2) ** 2) / 0.25) +
        0.12 * Math.max(0, z / 1.2)
      const taper = 1 - Math.max(0, -z) * 0.2
      ptsL.push(new THREE.Vector3(-w * taper - 0.08, y, z))
      ptsR.push(new THREE.Vector3(w * taper + 0.08, y, z))
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsL), lineMat))
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsR), lineMat))
  })
  return group
}

export function buildAnatomicalBrain() {
  const root = new THREE.Group()

  const shellMat = new THREE.MeshBasicMaterial({
    color: COL.shell,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const contourMat = new THREE.LineBasicMaterial({
    color: COL.contour,
    transparent: true,
    opacity: 0.85,
  })
  const contextMat = new THREE.LineBasicMaterial({
    color: COL.context,
    transparent: true,
    opacity: 0.75,
  })
  const regionFillIdle = new THREE.MeshBasicMaterial({
    color: COL.regionFill,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const regionLineIdle = new THREE.LineBasicMaterial({
    color: COL.regionLine,
    transparent: true,
    opacity: 0.55,
  })

  const hemiL = addMeshWithContours(root, makeHemisphere(-1), shellMat, contourMat, 26)
  const hemiR = addMeshWithContours(
    root,
    makeHemisphere(1),
    shellMat.clone(),
    contourMat.clone(),
    26,
  )

  const cereParts = addMeshWithContours(
    root,
    makeCerebellum(),
    shellMat.clone(),
    contextMat,
    18,
  )
  cereParts.mesh.material.opacity = 0.3

  const stemParts = addMeshWithContours(
    root,
    makeBrainstem(),
    shellMat.clone(),
    contextMat.clone(),
    20,
  )
  stemParts.mesh.material.opacity = 0.32

  const sliceMat = new THREE.LineBasicMaterial({
    color: COL.contour,
    transparent: true,
    opacity: 0.4,
  })
  root.add(buildProfileContours(sliceMat))

  const regions = {}
  function registerRegion(code, geos, anchor) {
    const group = new THREE.Group()
    group.name = code
    const meshes = []
    const lines = []
    geos.forEach((geo) => {
      const built = addMeshWithContours(
        group,
        geo,
        regionFillIdle.clone(),
        regionLineIdle.clone(),
        24,
      )
      meshes.push(built.mesh)
      lines.push(built.lines)
    })
    root.add(group)
    regions[code] = { group, meshes, lines, anchor: anchor.clone() }
  }

  registerRegion('PFC', [makePFCPatch()], new THREE.Vector3(0.12, 0.25, 1.0))
  registerRegion('SN', [makeSNPatch(-1), makeSNPatch(1)], new THREE.Vector3(-0.48, 0.08, 0.3))
  registerRegion('DMN', [makeDMNStrip()], new THREE.Vector3(0, 0.74, 0))
  registerRegion(
    'AMY',
    [makeAlmond(0.48, -0.22, 0.26), makeAlmond(-0.48, -0.22, 0.26)],
    new THREE.Vector3(0.48, -0.22, 0.26),
  )
  registerRegion(
    'HIP',
    [makeHippocampusTube(1), makeHippocampusTube(-1)],
    new THREE.Vector3(-0.45, -0.24, -0.1),
  )

  const shellMeshes = [hemiL.mesh, hemiR.mesh, cereParts.mesh, stemParts.mesh]

  function setActiveRegion(code) {
    const isInternal = code === 'AMY' || code === 'HIP'
    shellMeshes.forEach((m) => {
      m.material.opacity = isInternal ? 0.1 : 0.22
    })
    Object.entries(regions).forEach(([key, region]) => {
      const on = key === code
      region.meshes.forEach((m) => {
        m.material.color.setHex(on ? COL.ink : COL.regionFill)
        m.material.opacity = on ? (isInternal ? 0.8 : 0.58) : 0.07
      })
      region.lines.forEach((l) => {
        l.material.color.setHex(on ? COL.ink : COL.regionLine)
        l.material.opacity = on ? 0.98 : 0.28
      })
    })
  }

  function resetRegions() {
    shellMeshes.forEach((m) => {
      m.material.opacity = 0.34
    })
    Object.values(regions).forEach((region) => {
      region.meshes.forEach((m) => {
        m.material.color.setHex(COL.regionFill)
        m.material.opacity = 0.12
      })
      region.lines.forEach((l) => {
        l.material.color.setHex(COL.regionLine)
        l.material.opacity = 0.55
      })
    })
  }

  resetRegions()
  return { root, regions, shellMeshes, setActiveRegion, resetRegions }
}

export const REGION_CAMERA = {
  PFC: {
    position: new THREE.Vector3(0.2, 0.85, 4.5),
    target: new THREE.Vector3(0.1, 0.22, 0.9),
  },
  SN: {
    position: new THREE.Vector3(-3.6, 0.65, 2.1),
    target: new THREE.Vector3(-0.45, 0.08, 0.28),
  },
  DMN: {
    position: new THREE.Vector3(0.0, 3.9, 0.4),
    target: new THREE.Vector3(0, 0.55, 0),
  },
  AMY: {
    position: new THREE.Vector3(3.5, 0.05, 1.55),
    target: new THREE.Vector3(0.42, -0.22, 0.22),
  },
  HIP: {
    position: new THREE.Vector3(-3.2, 0.0, -0.55),
    target: new THREE.Vector3(-0.38, -0.2, -0.12),
  },
  DEFAULT: {
    position: new THREE.Vector3(2.8, 1.25, 4.6),
    target: new THREE.Vector3(0, -0.2, 0),
  },
}
