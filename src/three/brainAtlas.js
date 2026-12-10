import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manifest from '../../뇌/brain_atlas_regions.json'

const BRAIN_GLB_URL = new URL(
  '../../뇌/brain_atlas_threejs.glb',
  import.meta.url,
).href

const TARGET_SPAN = 2.35

export const BRAIN_GROUPS = [
  { id: 'Frontal Lobe', color: '#2C2C2C', summary: '운동, 계획, 전두 피질.' },
  { id: 'Parietal Lobe', color: '#3D5A80', summary: '체감각과 공간 지각.' },
  { id: 'Temporal Lobe', color: '#6B4C3B', summary: '청각과 기억에 가까운 측두 피질.' },
  { id: 'Occipital Lobe', color: '#1F6B4A', summary: '시각 피질.' },
  { id: 'Limbic / Deep', color: '#8C3A4B', summary: '편도체, 해마, 대상회 등 안쪽 구조.' },
  { id: 'Basal Ganglia', color: '#6A5A2A', summary: '선조체와 창백핵.' },
  { id: 'Brainstem + Cerebellum', color: '#4E4E4E', summary: '뇌간과 소뇌.' },
  { id: 'White Matter Tracts', color: '#8A8A86', summary: '뇌량과 백질 경로.' },
  { id: 'Ventricles', color: '#3D6B8C', summary: '뇌실과 맥락얼기.' },
  { id: 'Visual Pathway', color: '#5C4D7A', summary: '시교차와 시각로.' },
]

const BASE_COLOR = '#D9D9D9'
const SELECT_COLOR = '#E53935'

export const MATERIAL_PRESETS = {
  glass: {
    id: 'glass',
    label: 'Frosted Glass',
    opacity: 0.62,
    roughness: 0.42,
    gloss: 0.22,
    transmission: 0.78,
    thickness: 0.42,
    ior: 1.45,
    clearcoatRoughness: 0.46,
    sheen: 0.14,
    sheenRoughness: 0.58,
    attenuationDistance: 1.35,
    envMapIntensity: 0.95,
    specularIntensity: 0.55,
  },
  jelly: {
    id: 'jelly',
    label: 'Soft Jelly',
    opacity: 0.8,
    roughness: 0.16,
    gloss: 0.64,
    transmission: 0.5,
    thickness: 1.2,
    ior: 1.33,
    clearcoatRoughness: 0.14,
    sheen: 0.86,
    sheenRoughness: 0.2,
    attenuationDistance: 0.42,
    envMapIntensity: 1.2,
    specularIntensity: 1,
  },
}

const GROUP_BY_ID = Object.fromEntries(BRAIN_GROUPS.map((group) => [group.id, group]))

const CODE_TO_GROUP = {
  PFC: 'Frontal Lobe',
  SN: 'Limbic / Deep',
  DMN: 'Limbic / Deep',
  AMY: 'Limbic / Deep',
  HIP: 'Limbic / Deep',
}

function materialsOf(mesh) {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function paintMesh(mesh, { color, opacity, transmission, emissive, emissiveIntensity, depthWrite }) {
  const transparent = opacity < 0.999 || transmission > 0.02
  materialsOf(mesh).forEach((material) => {
    if (material.color) material.color.set(color)
    material.opacity = opacity
    material.transparent = transparent
    material.depthWrite = depthWrite
    material.polygonOffset = !depthWrite
    material.polygonOffsetFactor = depthWrite ? 0 : 1
    material.polygonOffsetUnits = depthWrite ? 0 : 1
    if ('transmission' in material) material.transmission = transmission
    if (material.attenuationColor) material.attenuationColor.set(color)
    if (material.emissive) material.emissive.set(emissive)
    if ('emissiveIntensity' in material) material.emissiveIntensity = emissiveIntensity
    material.needsUpdate = true
  })
  mesh.renderOrder = depthWrite ? 2 : 1
}

export function createBrainAtlas() {
  const root = new THREE.Group()
  root.name = 'brainAtlas'
  const regions = {}
  const pickMeshes = []
  const byId = new Map()
  const byGroup = new Map()
  let selected = null
  let look = {
    preset: 'glass',
    opacity: MATERIAL_PRESETS.glass.opacity,
    roughness: MATERIAL_PRESETS.glass.roughness,
    gloss: MATERIAL_PRESETS.glass.gloss,
    transmission: MATERIAL_PRESETS.glass.transmission,
  }

  function styleGroup(name, mode) {
    const meshes = byGroup.get(name) || []
    const baseOpacity = look.opacity
    meshes.forEach((mesh) => {
      if (mode === 'selected') {
        paintMesh(mesh, {
          color: SELECT_COLOR,
          opacity: Math.max(baseOpacity, 0.92),
          transmission: Math.min(look.transmission, 0.18),
          emissive: SELECT_COLOR,
          emissiveIntensity: 0.38,
          depthWrite: true,
        })
      } else if (mode === 'dim') {
        paintMesh(mesh, {
          color: BASE_COLOR,
          opacity: Math.min(0.28, baseOpacity * 0.38),
          transmission: look.transmission,
          emissive: '#000000',
          emissiveIntensity: 0,
          depthWrite: false,
        })
      } else {
        paintMesh(mesh, {
          color: BASE_COLOR,
          opacity: baseOpacity,
          transmission: look.transmission,
          emissive: '#000000',
          emissiveIntensity: 0,
          depthWrite: baseOpacity >= 0.55,
        })
      }
    })
  }

  function applyLook(settings) {
    if (!settings) return
    look = {
      preset: settings.preset || 'glass',
      opacity: settings.opacity,
      roughness: settings.roughness,
      gloss: settings.gloss,
      transmission: settings.transmission,
    }
    const preset = MATERIAL_PRESETS[look.preset] || MATERIAL_PRESETS.glass
    pickMeshes.forEach((mesh) => {
      let material = mesh.material
      if (!mesh.userData.cleanPhysical) {
        const created = new THREE.MeshPhysicalMaterial({
          color: BASE_COLOR,
          metalness: 0,
          side: THREE.FrontSide,
          sheenColor: new THREE.Color('#ffffff'),
        })
        const previous = Array.isArray(material) ? material : [material]
        previous.forEach((item) => item?.dispose?.())
        mesh.material = created
        mesh.userData.cleanPhysical = true
        material = created
      }
      material.metalness = 0
      material.roughness = look.roughness
      material.clearcoat = look.gloss
      material.clearcoatRoughness = preset.clearcoatRoughness
      material.thickness = preset.thickness
      material.ior = preset.ior
      material.sheen = preset.sheen
      material.sheenRoughness = preset.sheenRoughness
      material.attenuationDistance = preset.attenuationDistance
      material.envMapIntensity = preset.envMapIntensity
      material.specularIntensity = preset.specularIntensity
      material.needsUpdate = true
    })
    selectGroup(selected)
    return pickMeshes.length
  }

  function selectGroup(name) {
    selected = name && byGroup.has(name) ? name : null
    if (!selected) {
      for (const groupName of byGroup.keys()) styleGroup(groupName, 'idle')
      return null
    }
    for (const groupName of byGroup.keys()) {
      styleGroup(groupName, groupName === selected ? 'selected' : 'dim')
    }
    return selected
  }

  function setActiveRegion(code) {
    return selectGroup(CODE_TO_GROUP[code] || null)
  }

  function groupCentroid(name, target) {
    const meshes = byGroup.get(name) || []
    const box = new THREE.Box3()
    meshes.forEach((mesh) => box.expandByObject(mesh))
    if (box.isEmpty()) return target.set(0, 0, 0)
    return box.getCenter(target)
  }

  const ready = new Promise((resolve, reject) => {
    new GLTFLoader().load(
      BRAIN_GLB_URL,
      (gltf) => {
        const atlas = gltf.scene
        root.add(atlas)
        atlas.updateMatrixWorld(true)

        const bounds = new THREE.Box3().setFromObject(atlas)
        const size = bounds.getSize(new THREE.Vector3())
        const center = bounds.getCenter(new THREE.Vector3())
        const span = Math.max(size.x, size.y, size.z, 0.001)
        const scale = TARGET_SPAN / span
        atlas.scale.setScalar(scale)
        atlas.position.copy(center).multiplyScalar(-scale)
        atlas.updateMatrixWorld(true)

        atlas.traverse((object) => {
          if (!object.isMesh) return
          const regionId = object.userData.regionId
          if (!regionId) return
          object.material = Array.isArray(object.material)
            ? object.material.map((material) => material.clone())
            : object.material.clone()
          object.userData.regionId = regionId
          byId.set(regionId, object)
          pickMeshes.push(object)
        })

        for (const group of BRAIN_GROUPS) {
          const ids = manifest.groups[group.id] || []
          const meshes = ids.map((id) => byId.get(id)).filter(Boolean)
          byGroup.set(group.id, meshes)
          meshes.forEach((mesh) => {
            mesh.userData.anatomicalGroup = group.id
          })
          styleGroup(group.id, 'idle')
        }

        root.updateMatrixWorld(true)
        const local = new THREE.Vector3()
        for (const [code, groupName] of Object.entries(CODE_TO_GROUP)) {
          groupCentroid(groupName, local)
          root.worldToLocal(local)
          regions[code] = { anchor: local.clone(), group: groupName }
        }

        resolve({
          meshCount: pickMeshes.length,
          groupCount: byGroup.size,
        })
      },
      undefined,
      reject,
    )
  })

  return {
    root,
    regions,
    pickMeshes,
    ready,
    selectGroup,
    applyLook,
    setActiveRegion,
    resetRegions() {
      return selectGroup(null)
    },
    get selected() {
      return selected
    },
  }
}

export function brainGroupInfo(name) {
  const spec = GROUP_BY_ID[name]
  if (!spec) return null
  return {
    ...spec,
    count: (manifest.groups[name] || []).length,
  }
}
