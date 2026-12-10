import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  createMontageMaterial,
  setMontageIntensity,
  setMontageOpacity,
  updateMontageTime,
} from '../shaders/montageShader'
import { assetUrl } from '../utils/assetUrl'
import { getNeuroRule } from '../utils/getNeuroRule'
import { REGION_CAMERA } from './brainGeometry'
import { createBrainAtlas } from './brainAtlas'
import { trimTransparentPng } from '../utils/trimTransparentPng'
import {
  DISSECT_PLATE_SIZE,
  DISSECT_TARGET_SPAN,
  DISSECT_Z_STEP,
  composeSlideHome,
  computeClusterBases,
  dissectSlideDepth,
  fitFrontalDistance,
  fitObliqueCamera,
  layerLocalPose,
  resolveOverlapLimitedLayout,
} from './collageLayout'

const WHITE = 0xffffff
const INK = 0x111111
const MUTE_LINE = 0xd4d4d4
const CARD_H = 1.05
const LAYER_H = 1.55

const disposedMaterials = new WeakSet()

function disposeMaterial(material) {
  if (!material) return
  const list = Array.isArray(material) ? material : [material]
  list.forEach((mat) => {
    if (!mat || disposedMaterials.has(mat)) return
    disposedMaterials.add(mat)
    if (mat.map) mat.map.dispose()
    mat.dispose()
  })
}

function disposeObject3D(root) {
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose()
    if (obj.material) disposeMaterial(obj.material)
  })
}

function loadTexture(url) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        resolve(tex)
      },
      undefined,
      reject,
    )
  })
}

function placeOrbitCards(count) {
  const positions = []
  const radius = 3.7
  for (let i = 0; i < count; i += 1) {
    const t = (i / Math.max(count, 1)) * Math.PI * 2 - Math.PI * 0.45
    const y = ((i % 3) - 1) * 0.75 + (i % 2 === 0 ? 0.12 : -0.08)
    const r = radius + (i % 2) * 0.28
    positions.push(new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r * 0.95))
  }
  return positions
}

/**
 * Scene 2 unified canvas — Stage A mapping / B montage / C dissect.
 * The atlas GLB lives in `brainRoot`. The procedural brain file is kept for restore.
 * Stage C: every layer mesh is an independent slide on unique Z.
 */
export default function Scene2MappingCanvas({
  selectedItems = [],
  stage = 'A',
  layoutSeed = 1,
  activeItemId = null,
  activeSlideId = null,
  onSelectImage,
  onSelectSlide,
  onSelectGroup,
  activeGroup = null,
  materialTest = null,
  onAnchorScreen,
  captureApiRef = null,
}) {
  const mountRef = useRef(null)
  const stageRef = useRef(stage)
  const activeRef = useRef(activeItemId)
  const slideRef = useRef(activeSlideId)
  const seedRef = useRef(layoutSeed)
  const onSelectRef = useRef(onSelectImage)
  const onSlideRef = useRef(onSelectSlide)
  const onGroupRef = useRef(onSelectGroup)
  const groupRef = useRef(activeGroup)
  const materialRef = useRef(materialTest)
  const onAnchorRef = useRef(onAnchorScreen)
  const requestFrameRef = useRef(() => {})

  stageRef.current = stage
  activeRef.current = activeItemId
  slideRef.current = activeSlideId
  seedRef.current = layoutSeed
  onSelectRef.current = onSelectImage
  onSlideRef.current = onSelectSlide
  onGroupRef.current = onSelectGroup
  groupRef.current = activeGroup
  materialRef.current = materialTest
  onAnchorRef.current = onAnchorScreen

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    let disposed = false
    let raf = 0
    let cameraLocked = false
    let userDragging = false
    let pointerDown = null
    let hoverClient = null
    let lastStage = stage
    let lastSeed = layoutSeed
    let lastActive = null
    let lastSlide = null
    let lastGroup = groupRef.current
    let lastLook = ''

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(WHITE)

    const camera = new THREE.PerspectiveCamera(
      36,
      mount.clientWidth / Math.max(mount.clientHeight, 1),
      0.1,
      120,
    )
    camera.position.copy(REGION_CAMERA.DEFAULT.position)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.setClearColor(WHITE, 1)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.85
    mount.appendChild(renderer.domElement)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envMap
    pmrem.dispose()

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE
    controls.enableDamping = true
    controls.dampingFactor = 0.055
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.35
    controls.minDistance = 3.2
    controls.maxDistance = 28
    controls.target.copy(REGION_CAMERA.DEFAULT.target)

    scene.add(new THREE.AmbientLight(0xffffff, 0.42))
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d9d9, 0.75))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25)
    keyLight.position.set(3.2, 4.4, 2.8)
    scene.add(keyLight)
    const fillLight = new THREE.DirectionalLight(0xf5f7ff, 1.15)
    fillLight.position.set(-3.6, 1.5, 1.4)
    scene.add(fillLight)
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.7)
    rimLight.position.set(-0.8, 2.6, -3.6)
    scene.add(rimLight)

    const brainRoot = new THREE.Group()
    brainRoot.name = 'brainRoot'
    scene.add(brainRoot)
    const brain = createBrainAtlas()
    brain.root.position.set(0, 0.15, 0)
    brainRoot.add(brain.root)

    const mappingRoot = new THREE.Group()
    mappingRoot.name = 'mappingRoot'
    scene.add(mappingRoot)

    const montageRoot = new THREE.Group()
    montageRoot.name = 'montageRoot'
    montageRoot.visible = false
    scene.add(montageRoot)

    const desiredCamPos = new THREE.Vector3().copy(REGION_CAMERA.DEFAULT.position)
    const desiredTarget = new THREE.Vector3().copy(REGION_CAMERA.DEFAULT.target)
    const camA = {
      position: REGION_CAMERA.DEFAULT.position.clone(),
      target: REGION_CAMERA.DEFAULT.target.clone(),
    }
    const camB = {
      position: new THREE.Vector3(0, 0, 6.2),
      target: new THREE.Vector3(0, 0, 0),
    }
    const camC = {
      position: new THREE.Vector3(4.2, 2.4, 5.5),
      target: new THREE.Vector3(0, 0, 0),
    }

    const frameBox = new THREE.Box3()
    const frameSize = new THREE.Vector3()
    const frameCenter = new THREE.Vector3()
    const localBox = new THREE.Box3()
    const localSize = new THREE.Vector3()

    /** @type {Array<any>} */
    const photoCards = []
    /** @type {Array<any>} */
    const slides = []
    const pickMeshesA = []
    const pickMeshesC = []
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const tmpStart = new THREE.Vector3()
    const tmpMidA = new THREE.Vector3()
    const tmpMidB = new THREE.Vector3()
    const tmpEnd = new THREE.Vector3()
    const tmpProj = new THREE.Vector3()
    const curvePoint = new THREE.Vector3()
    const orbitSlots = placeOrbitCards(selectedItems.length)

    let brainFade = 1
    let montageFade = 0

    async function buildStageA() {
      const textures = await Promise.all(
        selectedItems.map((item) =>
          loadTexture(assetUrl(item.originalUrl)).catch(() => null),
        ),
      )
      if (disposed) {
        textures.forEach((t) => t?.dispose())
        return
      }

      textures.forEach((tex, index) => {
        const item = selectedItems[index]
        const rule = getNeuroRule(item)
        const regionCode = rule?.brainRegionCode || 'PFC'
        const region = brain.regions[regionCode]
        const anchor =
          region?.anchor?.clone() ||
          new THREE.Vector3(...(rule?.brainCoord || [0, 0, 0]))
        anchor.add(brain.root.position)

        const group = new THREE.Group()
        const slot = orbitSlots[index] || new THREE.Vector3(3.5, 0, 0)
        group.position.copy(slot)
        mappingRoot.add(group)

        const aspect = tex?.image
          ? tex.image.width / Math.max(tex.image.height, 1)
          : 0.75
        const h = CARD_H
        const w = h * aspect

        if (tex) {
          const geo = new THREE.PlaneGeometry(w, h)
          const mat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            side: THREE.DoubleSide,
          })
          const mesh = new THREE.Mesh(geo, mat)
          mesh.userData.imageId = item.imageId
          mesh.userData.keywordId = item.keywordId || rule?.id
          mesh.userData.pickable = true
          group.add(mesh)
          pickMeshesA.push(mesh)

          const edges = new THREE.EdgesGeometry(geo)
          const frame = new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({
              color: INK,
              transparent: true,
              opacity: 0.85,
            }),
          )
          frame.position.z = 0.01
          frame.scale.setScalar(1.015)
          group.add(frame)
        }

        const start = group.position.clone()
        const end = anchor.clone()
        const midA = start.clone().lerp(end, 0.32)
        midA.y += 0.7
        const midB = start.clone().lerp(end, 0.68)
        midB.y += 0.35
        const curve = new THREE.CubicBezierCurve3(start, midA, midB, end)
        const curveGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40))
        const curveMat = new THREE.LineBasicMaterial({
          color: MUTE_LINE,
          transparent: true,
          opacity: 0.55,
        })
        const curveLine = new THREE.Line(curveGeo, curveMat)
        mappingRoot.add(curveLine)

        photoCards.push({
          item,
          regionCode,
          group,
          home: slot.clone(),
          anchor,
          curve,
          curveLine,
          curveMat,
        })
      })
    }

    function normalizeSlideMesh(mesh) {
      mesh.updateMatrixWorld(true)
      localBox.setFromObject(mesh)
      if (localBox.isEmpty()) return 1
      localBox.getSize(localSize)
      const span = Math.max(localSize.x, localSize.y, 0.01)
      return THREE.MathUtils.clamp(DISSECT_TARGET_SPAN / span, 0.85, 1.25)
    }

    function sampleSlideHomeBox() {
      const saved = slides.map((sl) => ({
        pos: sl.group.position.clone(),
        rot: sl.group.rotation.clone(),
        scale: sl.group.scale.x,
      }))

      slides.forEach((sl) => {
        sl.group.position.copy(sl.homePos)
        sl.group.rotation.copy(sl.homeRot)
        sl.group.scale.setScalar(sl.homeScale)
        sl.group.updateMatrixWorld(true)
      })

      frameBox.makeEmpty()
      slides.forEach((sl) => frameBox.expandByObject(sl.mesh))

      slides.forEach((sl, i) => {
        sl.group.position.copy(saved[i].pos)
        sl.group.rotation.copy(saved[i].rot)
        sl.group.scale.setScalar(saved[i].scale)
        sl.group.updateMatrixWorld(true)
      })

      return !frameBox.isEmpty()
    }

    function recenterSlideHomes() {
      if (slides.length === 0) return
      if (!sampleSlideHomeBox()) return
      frameBox.getCenter(frameCenter)
      slides.forEach((sl) => {
        sl.homePos.x -= frameCenter.x
        sl.homePos.y -= frameCenter.y
        sl.homePos.z -= frameCenter.z
      })
    }

    function frameStageBCamera() {
      if (slides.length === 0) return
      if (!sampleSlideHomeBox()) return
      frameBox.getSize(frameSize)
      const aspect = mount.clientWidth / Math.max(mount.clientHeight, 1)
      const dist = fitFrontalDistance(camera.fov, aspect, frameSize, {
        safeW: 0.78,
        safeH: 0.68,
      })
      camB.position.set(0, 0, dist)
      camB.target.set(0, 0, 0)
    }

    function frameStageCCamera() {
      const n = slides.length
      if (n === 0) return
      const zMin = dissectSlideDepth(0, n)
      const zMax = dissectSlideDepth(n - 1, n)
      const half = DISSECT_PLATE_SIZE * 0.55
      frameBox.min.set(-half, -half, zMin - 0.1)
      frameBox.max.set(half, half, zMax + 0.1)
      const aspect = mount.clientWidth / Math.max(mount.clientHeight, 1)
      const fitted = fitObliqueCamera(camera.fov, aspect, frameBox, 38)
      camC.position.copy(fitted.position)
      camC.target.copy(fitted.target)
    }

    function logSlideZTargets() {
      const zs = slides.map((sl) => Number(sl.targetZ.toFixed(4)))
      const unique = new Set(zs)
      // eslint-disable-next-line no-console
      console.info('[Stage C] slide targetZ', {
        count: zs.length,
        zStep: DISSECT_Z_STEP,
        unique: unique.size,
        values: zs,
        noDuplicates: unique.size === zs.length,
      })
    }

    async function buildMontage(seed) {
      while (montageRoot.children.length) {
        const child = montageRoot.children[0]
        montageRoot.remove(child)
        disposeObject3D(child)
      }
      slides.length = 0
      pickMeshesC.length = 0

      const bases = computeClusterBases(selectedItems.length, seed)
      /** @type {Array<{ item: any, base: any, layer: any, tex: THREE.Texture }>} */
      const pending = []

      for (let ci = 0; ci < selectedItems.length; ci += 1) {
        const item = selectedItems[ci]
        const layers =
          item.layers?.length > 0
            ? item.layers
            : [
                {
                  id: `${item.imageId}-full`,
                  part: 'full',
                  url: item.originalUrl,
                  offset: [0, 0],
                  scale: 1,
                },
              ]

        const texList = await Promise.all(
          layers.map((layer) => loadTexture(assetUrl(layer.url)).catch(() => null)),
        )
        if (disposed) {
          texList.forEach((t) => t?.dispose())
          return
        }

        texList.forEach((tex, li) => {
          if (!tex) return
          pending.push({
            item,
            base: bases[ci],
            layer: layers[li],
            layerIndex: li,
            tex,
          })
        })
      }

      // Flatten: every layer mesh gets a unique global slide index
      pending.forEach((entry, slideIndex) => {
        const { item, base, layer, layerIndex, tex } = entry
        const rule = getNeuroRule(item)
        const total = pending.length
        const targetZ = dissectSlideDepth(slideIndex, total)
        const slideId = `${item.imageId}__${layer.id || layerIndex}`

        const group = new THREE.Group()
        group.name = `slide-${slideId}`
        montageRoot.add(group)

        const aspect = tex.image
          ? tex.image.width / Math.max(tex.image.height, 1)
          : 1
        const h = LAYER_H
        const w = h * aspect
        const geo = new THREE.PlaneGeometry(w, h)
        const mode = rule?.shaderMode ?? item.keyword?.shaderMode ?? 0
        const mat = createMontageMaterial({
          texture: tex,
          mode,
          intensity: 1.0,
          accentColor: rule?.accentColor || item.keyword?.accentColor || '#111111',
          opacity: 1,
        })
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.set(0, 0, 0)
        mesh.rotation.set(0, 0, 0)
        mesh.scale.setScalar(1)
        mesh.userData.slideId = slideId
        mesh.userData.slideIndex = slideIndex
        mesh.userData.targetZ = targetZ
        mesh.userData.imageId = item.imageId
        mesh.userData.keywordId = item.keywordId || rule?.id
        mesh.userData.title = item.title
        mesh.userData.pickable = true
        group.add(mesh)

        const plateGeo = new THREE.PlaneGeometry(
          DISSECT_PLATE_SIZE,
          DISSECT_PLATE_SIZE,
        )
        const plate = new THREE.LineSegments(
          new THREE.EdgesGeometry(plateGeo),
          new THREE.LineBasicMaterial({
            color: 0xc8c8c8,
            transparent: true,
            opacity: 0,
          }),
        )
        plate.position.set(0, 0, -0.04)
        plate.visible = false
        group.add(plate)

        const local = layerLocalPose(layer, layerIndex, 1)
        const { homePos, homeRot, homeScale } = composeSlideHome(base, local)
        const dissectScale = normalizeSlideMesh(mesh)

        const slide = {
          id: slideId,
          slideIndex,
          targetZ,
          item,
          keywordId: item.keywordId || rule?.id,
          group,
          mesh,
          plate,
          homePos,
          homeRot,
          homeScale,
          boundW: w,
          boundH: h,
          dissectScale,
          targetPos: homePos.clone(),
          targetRot: homeRot.clone(),
          targetScale: homeScale,
        }
        slides.push(slide)
        pickMeshesC.push(mesh)
      })

      // Stage B: cap pairwise overlap ≤ 0.45 while keeping collage cohesion
      const maxOverlap = resolveOverlapLimitedLayout(slides, seed)
      // eslint-disable-next-line no-console
      console.info('[Stage B] overlap capped', { maxOverlap: Number(maxOverlap.toFixed(3)) })

      recenterSlideHomes()
      frameStageBCamera()
      frameStageCCamera()
      logSlideZTargets()

      const stNow = stageRef.current
      slides.forEach((sl) => {
        if (stNow === 'C') {
          sl.group.position.set(0, 0, sl.targetZ)
          sl.group.rotation.set(0, 0, 0)
          sl.group.scale.setScalar(sl.dissectScale)
        } else {
          const angle = Math.atan2(sl.homePos.y || 0.01, sl.homePos.x || 0.01)
          sl.group.position.set(
            Math.cos(angle) * (5.8 + (sl.slideIndex % 3) * 0.35),
            Math.sin(angle) * (4.2 + (sl.slideIndex % 2) * 0.3),
            sl.homePos.z + 1.1,
          )
          sl.group.rotation.set(
            sl.homeRot.x * 1.3,
            sl.homeRot.y * 1.3,
            sl.homeRot.z + 0.35,
          )
          sl.group.scale.setScalar(sl.homeScale * 0.35)
        }
      })

      applySlideLayouts(stNow)
      if (stNow === 'B' || stNow === 'C') applyStageCameras(stNow)
    }

    brain.ready.then(() => {
      if (!disposed) buildStageA()
    }).catch(() => {})
    buildMontage(layoutSeed)

    function setPointer(event) {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    }

    function pickFrom(list, event) {
      setPointer(event)
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(list, false)
      return hits[0]?.object || null
    }

    function applyStageCameras(st) {
      if (st === 'A') {
        desiredCamPos.copy(camA.position)
        desiredTarget.copy(camA.target)
        controls.autoRotate = !activeRef.current
        controls.enableRotate = true
      } else if (st === 'B') {
        desiredCamPos.copy(camB.position)
        desiredTarget.copy(camB.target)
        controls.autoRotate = false
        controls.enableRotate = false
        brain.resetRegions()
      } else {
        desiredCamPos.copy(camC.position)
        desiredTarget.copy(camC.target)
        controls.autoRotate = false
        controls.enableRotate = true
        brain.resetRegions()
      }
      cameraLocked = true
    }

    function applyFocusForItem(imageId) {
      if (stageRef.current !== 'A') return
      if (!imageId) {
        cameraLocked = false
        controls.autoRotate = true
        desiredCamPos.copy(camA.position)
        desiredTarget.copy(camA.target)
        brain.resetRegions()
        onGroupRef.current?.(null)
        return
      }
      const card = photoCards.find((c) => c.item.imageId === imageId)
      const code = card?.regionCode || 'PFC'
      const view = REGION_CAMERA[code] || REGION_CAMERA.DEFAULT
      desiredCamPos.copy(view.position)
      desiredTarget.copy(view.target)
      cameraLocked = true
      controls.autoRotate = false
      const groupName = brain.setActiveRegion(code)
      onGroupRef.current?.(groupName)
    }

    function applySlideLayouts(st) {
      slides.forEach((sl) => {
        if (st === 'C') {
          sl.targetPos = new THREE.Vector3(0, 0, sl.targetZ)
          sl.targetRot = new THREE.Euler(0, 0, 0)
          sl.targetScale = sl.dissectScale
          sl.plate.visible = true
          sl.plate.material.opacity = 0.42
        } else {
          sl.targetPos = sl.homePos.clone()
          sl.targetRot = sl.homeRot.clone()
          sl.targetScale = sl.homeScale
          sl.plate.visible = false
          sl.plate.material.opacity = 0
        }
      })
    }

    function onPointerDown(event) {
      if (event.button !== 0) return
      pointerDown = { x: event.clientX, y: event.clientY }
      userDragging = false
    }

    function onPointerMove(event) {
      if (pointerDown) {
        const dx = event.clientX - pointerDown.x
        const dy = event.clientY - pointerDown.y
        if (dx * dx + dy * dy > 16) userDragging = true
      }
      const st = stageRef.current
      const dragging = userDragging || event.buttons !== 0
      if (dragging || (st !== 'A' && st !== 'C')) {
        hoverClient = null
        renderer.domElement.style.cursor = st === 'B' ? 'default' : 'grab'
        return
      }
      hoverClient = { x: event.clientX, y: event.clientY }
      schedule()
    }

    function onPointerUp(event) {
      if (!pointerDown || event.button !== 0) return
      if (!userDragging) {
        const st = stageRef.current
        if (st === 'A') {
          const hit = pickFrom(pickMeshesA, event)
          if (hit) {
            const id = hit.userData?.imageId ?? null
            onSelectRef.current?.(activeRef.current === id ? null : id)
          } else {
            const regionHit = pickFrom(brain.pickMeshes, event)
            const groupName = regionHit?.userData?.anatomicalGroup || null
            onGroupRef.current?.(
              groupName && groupRef.current === groupName ? null : groupName,
            )
          }
        } else if (st === 'C') {
          const hit = pickFrom(pickMeshesC, event)
          const id = hit?.userData?.slideId ?? null
          onSlideRef.current?.(slideRef.current === id ? null : id)
        }
      }
      pointerDown = null
      userDragging = false
    }

    function onControlsStart() {
      if (stageRef.current === 'A' || stageRef.current === 'C') {
        cameraLocked = false
        controls.autoRotate = false
      }
    }

    function onControlsEnd() {
      if (stageRef.current === 'A' && !activeRef.current) controls.autoRotate = true
    }

    function onResize() {
      const w = mount.clientWidth
      const h = Math.max(mount.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.setSize(w, h)
      if (slides.length > 0) {
        frameStageBCamera()
        frameStageCCamera()
        const st = stageRef.current
        if (st === 'B' || st === 'C') applyStageCameras(st)
      }
      schedule()
    }

    function onContextMenu(event) {
      event.preventDefault()
    }

    function preventBrowserGesture(event) {
      event.preventDefault()
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('contextmenu', onContextMenu)
    renderer.domElement.addEventListener('gesturestart', preventBrowserGesture, {
      passive: false,
    })
    renderer.domElement.addEventListener('gesturechange', preventBrowserGesture, {
      passive: false,
    })
    controls.addEventListener('start', onControlsStart)
    controls.addEventListener('end', onControlsEnd)
    controls.addEventListener('change', onControlsChange)
    window.addEventListener('resize', onResize)

    applyStageCameras(stage)
    applySlideLayouts(stage === 'A' ? 'A' : stage)

    async function captureTransparentMontage() {
      const prevStage = stageRef.current
      const prevBg = scene.background
      const prevBrainVis = brainRoot.visible
      const prevMapVis = mappingRoot.visible
      const prevMontVis = montageRoot.visible
      const prevCam = camera.position.clone()
      const prevTarget = controls.target.clone()
      const prevAuto = controls.autoRotate
      const snap = slides.map((sl) => ({
        pos: sl.group.position.clone(),
        rot: sl.group.rotation.clone(),
        scale: sl.group.scale.x,
        plateVis: sl.plate.visible,
        plateOp: sl.plate.material.opacity,
      }))

      try {
        // Force frontal Stage B montage for archive capture
        applySlideLayouts('B')
        frameStageBCamera()
        slides.forEach((sl) => {
          sl.group.position.copy(sl.homePos)
          sl.group.rotation.copy(sl.homeRot)
          sl.group.scale.setScalar(sl.homeScale)
          sl.plate.visible = false
          sl.plate.material.opacity = 0
        })
        brainRoot.visible = false
        mappingRoot.visible = false
        montageRoot.visible = true
        camera.position.copy(camB.position)
        controls.target.copy(camB.target)
        controls.autoRotate = false
        camera.lookAt(camB.target)
        controls.update()

        scene.background = null
        renderer.setClearColor(0x000000, 0)
        renderer.render(scene, camera)
        const raw = renderer.domElement.toDataURL('image/png')
        return await trimTransparentPng(raw, { maxEdge: 900 })
      } finally {
        scene.background = prevBg || new THREE.Color(WHITE)
        renderer.setClearColor(WHITE, 1)
        brainRoot.visible = prevBrainVis
        mappingRoot.visible = prevMapVis
        montageRoot.visible = prevMontVis
        camera.position.copy(prevCam)
        controls.target.copy(prevTarget)
        controls.autoRotate = prevAuto
        slides.forEach((sl, i) => {
          const s = snap[i]
          if (!s) return
          sl.group.position.copy(s.pos)
          sl.group.rotation.copy(s.rot)
          sl.group.scale.setScalar(s.scale)
          sl.plate.visible = s.plateVis
          sl.plate.material.opacity = s.plateOp
        })
        applySlideLayouts(prevStage)
        applyStageCameras(prevStage)
        renderer.render(scene, camera)
      }
    }

    if (captureApiRef) {
      captureApiRef.current = { captureTransparentMontage }
    }

    const clock = new THREE.Clock()
    let anchorKey = ''

    function publishAnchor(next) {
      const key =
        next == null
          ? ''
          : [
              next.type,
              next.visible ? 1 : 0,
              Math.round(next.x),
              Math.round(next.y),
              next.regionCode || '',
              next.slideId || '',
              next.keywordId || '',
              next.item?.imageId || '',
            ].join('|')
      if (key === anchorKey) return
      anchorKey = key
      onAnchorRef.current?.(next)
    }

    function updateHoverCursor() {
      if (!hoverClient) return
      const point = { clientX: hoverClient.x, clientY: hoverClient.y }
      hoverClient = null
      const st = stageRef.current
      if (st === 'A') {
        const hit =
          pickFrom(pickMeshesA, point) || pickFrom(brain.pickMeshes, point)
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab'
        return
      }
      if (st === 'C') {
        const hit = pickFrom(pickMeshesC, point)
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab'
      }
    }

    function schedule() {
      if (disposed || raf !== 0) return
      raf = requestAnimationFrame(tick)
    }

    function onControlsChange() {
      schedule()
    }

    requestFrameRef.current = schedule

    function tick() {
      const t = clock.getElapsedTime()
      updateHoverCursor()
      const st = stageRef.current
      const activeId = activeRef.current
      const slideId = slideRef.current
      const seed = seedRef.current

      if (st !== lastStage) {
        applyStageCameras(st)
        applySlideLayouts(st)
        lastStage = st
        lastActive = null
        lastSlide = null
      }

      if (seed !== lastSeed) {
        buildMontage(seed)
        lastSeed = seed
        applySlideLayouts(st)
      }

      const wantBrain = st === 'A' ? 1 : 0
      const wantMontage = st === 'A' ? 0 : 1
      brainFade = THREE.MathUtils.lerp(brainFade, wantBrain, 0.06)
      montageFade = THREE.MathUtils.lerp(montageFade, wantMontage, 0.06)
      if (Math.abs(brainFade - wantBrain) < 0.004) brainFade = wantBrain
      if (Math.abs(montageFade - wantMontage) < 0.004) montageFade = wantMontage
      brainRoot.visible = brainFade > 0.02
      mappingRoot.visible = brainFade > 0.02
      montageRoot.visible = montageFade > 0.02
      const nextScale = 0.92 + brainFade * 0.08
      if (brainRoot.scale.x !== nextScale) brainRoot.scale.setScalar(nextScale)
      const nextZ = (1 - brainFade) * -2.5
      if (brainRoot.position.z !== nextZ) brainRoot.position.z = nextZ

      if (st === 'A' && activeId !== lastActive) {
        applyFocusForItem(activeId)
        lastActive = activeId
        lastGroup = groupRef.current
      }
      if (groupRef.current !== lastGroup) {
        brain.selectGroup(groupRef.current)
        lastGroup = groupRef.current
      }
      const look = materialRef.current
      if (look) {
        const lookKey = [
          look.opacity,
          look.roughness,
          look.gloss,
          look.transmission,
          look.keyLight,
          look.exposure,
        ].join('|')
        if (lookKey !== lastLook) {
          const meshCount = brain.applyLook(look)
          keyLight.intensity = look.keyLight
          renderer.toneMappingExposure = look.exposure
          if (meshCount > 0) lastLook = lookKey
        }
      }
      if (st === 'C' && slideId !== lastSlide) lastSlide = slideId

      if (cameraLocked) {
        camera.position.lerp(desiredCamPos, 0.07)
        controls.target.lerp(desiredTarget, 0.07)
      }
      controls.enabled = st !== 'B'
      const moved = controls.update()

      if (brainFade > 0.05) {
        photoCards.forEach((card, index) => {
          card.group.quaternion.copy(camera.quaternion)
          card.group.position.x = card.home.x + Math.sin(t * 0.35 + index) * 0.03
          card.group.position.y = card.home.y + Math.cos(t * 0.4 + index) * 0.035

          const dimmed = activeId && activeId !== card.item.imageId
          if (card.group.children[0]?.material) {
            card.group.children[0].material.opacity = dimmed
              ? 0.14 * brainFade
              : 1 * brainFade
            card.group.children[0].material.transparent = true
          }
          if (card.group.children[1]?.material) {
            card.group.children[1].material.opacity = dimmed ? 0.12 : 0.85 * brainFade
          }

          tmpStart.copy(card.group.position)
          tmpEnd.copy(card.anchor)
          tmpMidA.copy(tmpStart).lerp(tmpEnd, 0.32)
          tmpMidA.y += 0.65
          tmpMidB.copy(tmpStart).lerp(tmpEnd, 0.68)
          tmpMidB.y += 0.3
          card.curve.v0.copy(tmpStart)
          card.curve.v1.copy(tmpMidA)
          card.curve.v2.copy(tmpMidB)
          card.curve.v3.copy(tmpEnd)
          const attr = card.curveLine.geometry.attributes.position
          if (attr) {
            const last = Math.max(attr.count - 1, 1)
            for (let i = 0; i < attr.count; i += 1) {
              card.curve.getPoint(i / last, curvePoint)
              attr.setXYZ(i, curvePoint.x, curvePoint.y, curvePoint.z)
            }
            attr.needsUpdate = true
          }
          if (activeId && activeId === card.item.imageId) {
            card.curveMat.color.setHex(INK)
            card.curveMat.opacity = 0.95 * brainFade
          } else if (activeId) {
            card.curveMat.opacity = 0.12 * brainFade
          } else {
            card.curveMat.color.setHex(0x999999)
            card.curveMat.opacity = 0.45 * brainFade
          }
        })
      }

      if (montageFade > 0.05) {
        const lerpT = st === 'C' ? 0.14 : 0.08
        slides.forEach((sl) => {
          if (!sl.targetPos) sl.targetPos = sl.homePos.clone()
          sl.group.position.lerp(sl.targetPos, lerpT)
          const tr = sl.targetRot || sl.homeRot
          sl.group.rotation.x = THREE.MathUtils.lerp(sl.group.rotation.x, tr.x, lerpT)
          sl.group.rotation.y = THREE.MathUtils.lerp(sl.group.rotation.y, tr.y, lerpT)
          sl.group.rotation.z = THREE.MathUtils.lerp(sl.group.rotation.z, tr.z, lerpT)
          const ts = sl.targetScale ?? sl.homeScale
          sl.group.scale.setScalar(
            THREE.MathUtils.lerp(sl.group.scale.x, ts, lerpT),
          )

          const focused = st === 'C' && slideId === sl.id
          const dimmed = st === 'C' && slideId && slideId !== sl.id
          const intensity = focused ? 1.45 : 1.0
          const opacity = dimmed ? 0.22 : 1.0 * montageFade

          updateMontageTime(sl.mesh.material, t)
          setMontageIntensity(
            sl.mesh.material,
            THREE.MathUtils.lerp(
              sl.mesh.material.uniforms.uIntensity.value,
              intensity,
              0.1,
            ),
          )
          setMontageOpacity(
            sl.mesh.material,
            THREE.MathUtils.lerp(
              sl.mesh.material.uniforms.uOpacity.value,
              opacity,
              0.1,
            ),
          )
          if (sl.plate?.material) {
            sl.plate.material.opacity = THREE.MathUtils.lerp(
              sl.plate.material.opacity,
              st === 'C' ? (focused ? 0.58 : 0.3) : 0,
              0.1,
            )
          }
        })
      }

      if (st === 'A' && activeId) {
        const card = photoCards.find((c) => c.item.imageId === activeId)
        if (card) {
          tmpProj.copy(card.anchor).project(camera)
          const rect = renderer.domElement.getBoundingClientRect()
          publishAnchor({
            type: 'region',
            x: (tmpProj.x * 0.5 + 0.5) * rect.width,
            y: (-tmpProj.y * 0.5 + 0.5) * rect.height,
            visible: tmpProj.z > -1 && tmpProj.z < 1,
            regionCode: card.regionCode,
            item: card.item,
            keywordId: card.item.keywordId,
          })
        }
      } else if (st === 'C' && slideId) {
        const sl = slides.find((s) => s.id === slideId)
        if (sl) {
          tmpProj.copy(sl.group.position).project(camera)
          const rect = renderer.domElement.getBoundingClientRect()
          publishAnchor({
            type: 'slide',
            x: (tmpProj.x * 0.5 + 0.5) * rect.width,
            y: (-tmpProj.y * 0.5 + 0.5) * rect.height,
            visible: tmpProj.z > -1 && tmpProj.z < 1,
            item: sl.item,
            keywordId: sl.keywordId,
            slideId: sl.id,
            targetZ: sl.targetZ,
          })
        }
      } else {
        publishAnchor(null)
      }

      renderer.render(scene, camera)

      const fading = brainFade !== wantBrain || montageFade !== wantMontage
      const cameraSettling =
        cameraLocked &&
        (camera.position.distanceToSquared(desiredCamPos) > 1e-5 ||
          controls.target.distanceToSquared(desiredTarget) > 1e-5)
      const floating = st === 'A' && photoCards.length > 0 && brainFade > 0.05
      const montagePlaying = st !== 'A' && slides.length > 0 && montageFade > 0.05
      const spinning = Boolean(controls.autoRotate && controls.enabled)
      raf = 0
      if (
        moved ||
        fading ||
        cameraSettling ||
        floating ||
        montagePlaying ||
        spinning ||
        hoverClient
      ) {
        schedule()
      }
    }

    schedule()

    return () => {
      disposed = true
      if (captureApiRef?.current) captureApiRef.current = null
      cancelAnimationFrame(raf)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('contextmenu', onContextMenu)
      renderer.domElement.removeEventListener('gesturestart', preventBrowserGesture)
      renderer.domElement.removeEventListener('gesturechange', preventBrowserGesture)
      controls.removeEventListener('start', onControlsStart)
      controls.removeEventListener('end', onControlsEnd)
      controls.removeEventListener('change', onControlsChange)
      window.removeEventListener('resize', onResize)
      requestFrameRef.current = () => {}
      const shared = brain.root.userData.sharedMaterials
      if (Array.isArray(shared)) shared.forEach((material) => disposeMaterial(material))
      controls.dispose()
      envMap.dispose()
      disposeObject3D(scene)
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [selectedItems])

  useEffect(() => {
    requestFrameRef.current()
  }, [stage, layoutSeed, activeItemId, activeSlideId, activeGroup, materialTest])

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 h-full w-full bg-white"
      aria-label="Neural stage canvas"
      data-stage={stage}
    />
  )
}
