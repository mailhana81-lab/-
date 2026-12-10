import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manifest from '../../뇌/brain_atlas_regions.json'

const BRAIN_GLB_URL = new URL(
  '../../뇌/brain_atlas_threejs.glb',
  import.meta.url,
).href

const TARGET_SPAN = 2.35

export const BRAIN_GROUPS = [
  { id: 'Frontal Lobe', ko: '전두엽', color: '#2C2C2C', summary: '운동, 계획, 전두 피질.' },
  { id: 'Parietal Lobe', ko: '두정엽', color: '#3D5A80', summary: '체감각과 공간 지각.' },
  { id: 'Temporal Lobe', ko: '측두엽', color: '#6B4C3B', summary: '청각과 기억에 가까운 측두 피질.' },
  { id: 'Occipital Lobe', ko: '후두엽', color: '#1F6B4A', summary: '시각 피질.' },
  { id: 'Limbic / Deep', ko: '변연계', color: '#8C3A4B', summary: '편도체, 해마, 대상회 등 안쪽 구조.' },
  { id: 'Basal Ganglia', ko: '기저핵', color: '#6A5A2A', summary: '선조체와 창백핵.' },
  { id: 'Brainstem + Cerebellum', ko: '뇌간과 소뇌', color: '#4E4E4E', summary: '뇌간과 소뇌.' },
  { id: 'White Matter Tracts', ko: '백질 경로', color: '#8A8A86', summary: '뇌량과 백질 경로.' },
  { id: 'Ventricles', ko: '뇌실', color: '#3D6B8C', summary: '뇌실과 맥락얼기.' },
  { id: 'Visual Pathway', ko: '시각 경로', color: '#5C4D7A', summary: '시교차와 시각로.' },
]

const BASE_COLOR = '#A8A8A8'
const DIM_SURFACE_OPACITY = 0.07
const SELECT_COLOR = '#E53935'

export const SOFT_JELLY = {
  opacity: 0.81,
  roughness: 0.16,
  gloss: 0.11,
  transmission: 0.22,
  keyLight: 1.25,
  exposure: 0.85,
  thickness: 1.2,
  ior: 1.33,
  clearcoatRoughness: 0.14,
  sheen: 0.86,
  sheenRoughness: 0.2,
  attenuationDistance: 0.42,
  envMapIntensity: 1.2,
  specularIntensity: 1,
}

const GROUP_BY_ID = Object.fromEntries(BRAIN_GROUPS.map((group) => [group.id, group]))

const CODE_TO_GROUP = {
  PFC: 'Frontal Lobe',
  SN: 'Limbic / Deep',
  DMN: 'Limbic / Deep',
  AMY: 'Limbic / Deep',
  HIP: 'Limbic / Deep',
}

function releaseSourceMaterial(material, released) {
  const list = Array.isArray(material) ? material : [material]
  list.forEach((item) => {
    if (!item || released.has(item)) return
    released.add(item)
    item.dispose?.()
  })
}

function createJellyMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: BASE_COLOR,
    metalness: 0,
    roughness: SOFT_JELLY.roughness,
    clearcoat: SOFT_JELLY.gloss,
    clearcoatRoughness: SOFT_JELLY.clearcoatRoughness,
    transmission: SOFT_JELLY.transmission,
    thickness: SOFT_JELLY.thickness,
    ior: SOFT_JELLY.ior,
    sheen: SOFT_JELLY.sheen,
    sheenRoughness: SOFT_JELLY.sheenRoughness,
    sheenColor: new THREE.Color('#ffffff'),
    attenuationDistance: SOFT_JELLY.attenuationDistance,
    attenuationColor: new THREE.Color(BASE_COLOR),
    envMapIntensity: SOFT_JELLY.envMapIntensity,
    specularIntensity: SOFT_JELLY.specularIntensity,
    opacity: SOFT_JELLY.opacity,
    transparent: true,
    depthWrite: false,
    colorWrite: true,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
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
    opacity: SOFT_JELLY.opacity,
    roughness: SOFT_JELLY.roughness,
    gloss: SOFT_JELLY.gloss,
    transmission: SOFT_JELLY.transmission,
  }
  const idleMaterial = createJellyMaterial()
  const dimMaterial = createJellyMaterial()
  const selectedMaterial = createJellyMaterial()

  function applyPhysical(material) {
    material.metalness = 0
    material.roughness = look.roughness
    material.clearcoat = look.gloss
    material.clearcoatRoughness = SOFT_JELLY.clearcoatRoughness
    material.thickness = SOFT_JELLY.thickness
    material.ior = SOFT_JELLY.ior
    material.sheen = SOFT_JELLY.sheen
    material.sheenRoughness = SOFT_JELLY.sheenRoughness
    material.attenuationDistance = SOFT_JELLY.attenuationDistance
    material.envMapIntensity = SOFT_JELLY.envMapIntensity
    material.specularIntensity = SOFT_JELLY.specularIntensity
  }

  function configureMaterial(material, mode) {
    applyPhysical(material)
    const active = mode === 'selected'
    material.color.set(active ? SELECT_COLOR : BASE_COLOR)
    material.attenuationColor.set(active ? SELECT_COLOR : BASE_COLOR)
    material.opacity = mode === 'dim' ? DIM_SURFACE_OPACITY : look.opacity
    material.transmission = look.transmission
    material.transparent = material.opacity < 0.999 || material.transmission > 0.02
    material.emissive.set(active ? SELECT_COLOR : '#000000')
    material.emissiveIntensity = active ? 0.28 : 0
    material.depthWrite = active
    material.colorWrite = true
    material.polygonOffset = !active
    material.polygonOffsetFactor = active ? 0 : 1
    material.polygonOffsetUnits = active ? 0 : 1
  }

  function assignGroup(name, material, renderOrder) {
    const meshes = byGroup.get(name) || []
    meshes.forEach((mesh) => {
      mesh.material = material
      mesh.renderOrder = renderOrder
    })
  }

  function applyLook(settings) {
    if (!settings) return
    look = {
      opacity: settings.opacity,
      roughness: settings.roughness,
      gloss: settings.gloss,
      transmission: settings.transmission,
    }
    selectGroup(selected)
    return pickMeshes.length
  }

  function selectGroup(name) {
    selected = name && byGroup.has(name) ? name : null
    if (!selected) {
      configureMaterial(idleMaterial, 'idle')
      for (const groupName of byGroup.keys()) assignGroup(groupName, idleMaterial, 1)
      return null
    }
    configureMaterial(selectedMaterial, 'selected')
    configureMaterial(dimMaterial, 'dim')
    for (const groupName of byGroup.keys()) {
      assignGroup(
        groupName,
        groupName === selected ? selectedMaterial : dimMaterial,
        groupName === selected ? 3 : 1,
      )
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

        const releasedSources = new Set()
        atlas.traverse((object) => {
          if (!object.isMesh) return
          const regionId = object.userData.regionId
          if (!regionId) return
          releaseSourceMaterial(object.material, releasedSources)
          object.material = idleMaterial
          object.matrixAutoUpdate = false
          object.updateMatrix()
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
        }
        selectGroup(selected)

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

  root.userData.sharedMaterials = [idleMaterial, dimMaterial, selectedMaterial]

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
