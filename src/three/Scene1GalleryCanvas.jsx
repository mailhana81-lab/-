import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import imagesData from '../data/imagesData.json'
import { assetUrl } from '../utils/assetUrl'

const WHITE = 0xffffff
const INK = 0x111111
const BASE_H = 1.85
const MARGIN_3D = 0.85
const MARGIN_XY = 0.95
const LINEAR_GAP = 0.95
const FLOAT_AMP = 0.018

const CAM_3D = {
  position: new THREE.Vector3(0, 0.4, 13.5),
  target: new THREE.Vector3(0, 0, -0.5),
}
const CAM_LINEAR = {
  position: new THREE.Vector3(0, 0, 9.2),
  target: new THREE.Vector3(0, 0, 0),
}

function seededRandom(seed) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function loadTexture(url) {
  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader()
    loader.load(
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

/**
 * Rejection sampling on a jittered lattice + expanding volume.
 * Enforces 3D Euclidean clearance and front-view XY separation.
 */
function placeNonOverlapping(sizes) {
  const rand = seededRandom(91)
  const placed = []
  const n = sizes.length
  const cols = Math.ceil(Math.sqrt(n * 1.35))
  const rows = Math.ceil(n / cols)

  const avgDiag =
    sizes.reduce((acc, s) => acc + s.diagonal, 0) / Math.max(n, 1)
  const cellX = avgDiag + MARGIN_XY + 0.55
  const cellY = avgDiag * 0.72 + MARGIN_XY + 0.35
  const cellZ = avgDiag * 0.55 + MARGIN_3D * 0.5

  function ok(x, y, z, diagonal) {
    for (let i = 0; i < placed.length; i += 1) {
      const p = placed[i]
      const dx = x - p.x
      const dy = y - p.y
      const dz = z - p.z
      const min3 = (diagonal + p.diagonal) * 0.5 + MARGIN_3D
      if (dx * dx + dy * dy + dz * dz < min3 * min3) return false
      const minXy = (diagonal + p.diagonal) * 0.42 + MARGIN_XY
      if (dx * dx + dy * dy < minXy * minXy) return false
    }
    return true
  }

  sizes.forEach((size, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    let chosen = null

    for (let attempt = 0; attempt < 260; attempt += 1) {
      const expand = 1 + Math.floor(attempt / 40) * 0.22
      const baseX = (col - (cols - 1) / 2) * cellX * expand
      const baseY = ((rows - 1) / 2 - row) * cellY * 0.85 * expand
      const baseZ = -row * cellZ * 0.55 + (col % 2 === 0 ? 0.15 : -0.25)
      const x = baseX + (rand() - 0.5) * cellX * 0.35 * expand
      const y = baseY + (rand() - 0.5) * cellY * 0.28
      const z = baseZ + (rand() - 0.5) * cellZ * 0.5

      if (ok(x, y, z, size.diagonal)) {
        chosen = { x, y, z }
        break
      }
    }

    if (!chosen) {
      const fall = 2.2 + index * 0.55
      chosen = {
        x: Math.cos(index * 2.3) * fall * 1.4,
        y: Math.sin(index * 1.7) * fall * 0.55,
        z: -Math.abs(Math.sin(index * 0.9)) * fall * 0.8,
      }
    }

    const rotY = (rand() - 0.5) * 0.22
    const rotX = (rand() - 0.5) * 0.1
    const rotation = new THREE.Euler(rotX, rotY, (rand() - 0.5) * 0.04)
    placed.push({
      ...chosen,
      diagonal: size.diagonal,
      w: size.w,
      h: size.h,
      position: new THREE.Vector3(chosen.x, chosen.y, chosen.z),
      rotation,
      quaternion: new THREE.Quaternion().setFromEuler(rotation),
      phase: rand() * Math.PI * 2,
      speed: 0.28 + rand() * 0.22,
      amp: FLOAT_AMP * (0.75 + rand() * 0.35),
    })
  })

  return placed
}

function buildLinearLayout(sizes) {
  const positions = []
  let cursor = 0
  sizes.forEach((size) => {
    const x = cursor + size.w * 0.5
    positions.push(new THREE.Vector3(x, 0, 0))
    cursor += size.w + LINEAR_GAP
  })
  const total = cursor - LINEAR_GAP
  const shift = total * 0.5
  positions.forEach((p) => {
    p.x -= shift
  })
  return {
    positions,
    extent: Math.max(total, 1),
    maxScroll: Math.max(total * 0.5 - 1.2, 0),
  }
}

function disposeMaterial(material) {
  if (!material) return
  const list = Array.isArray(material) ? material : [material]
  list.forEach((mat) => {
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

export default function Scene1GalleryCanvas({
  focusedImageId,
  selected,
  viewMode = '3d',
  onFocusRequest,
  onUnfocus,
  onScrollProgress,
}) {
  const mountRef = useRef(null)

  const focusedRef = useRef(focusedImageId)
  const selectedRef = useRef(selected)
  const viewModeRef = useRef(viewMode)
  const onFocusRef = useRef(onFocusRequest)
  const onUnfocusRef = useRef(onUnfocus)
  const onScrollProgressRef = useRef(onScrollProgress)
  const scrollApiRef = useRef(null)

  focusedRef.current = focusedImageId
  selectedRef.current = selected
  viewModeRef.current = viewMode
  onFocusRef.current = onFocusRequest
  onUnfocusRef.current = onUnfocus
  onScrollProgressRef.current = onScrollProgress

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    let disposed = false
    let raf = 0
    let renderer
    let controls
    let scene
    let camera
    /** @type {Map<string, any>} */
    const cards = new Map()
    const pickMeshes = []

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const tmpCamDir = new THREE.Vector3()
    const tmpCamUp = new THREE.Vector3()
    const tmpFocusPos = new THREE.Vector3()
    const tmpOut = new THREE.Vector3()
    const tmpQuat = new THREE.Quaternion()
    const tmpEuler = new THREE.Euler()
    const linearQuat = new THREE.Quaternion()
    const tiltQuat = new THREE.Quaternion()
    const accentColor = new THREE.Color()
    const faceCamQuat = new THREE.Quaternion()
    const FOCUS_DISTANCE = 4.2
    const SAFE_W = 0.72
    const SAFE_H = 0.58

    let modeBlend = viewMode === 'linear' ? 1 : 0
    let scrollX = 0
    let scrollVel = 0
    let maxScroll = 1
    let hoveredId = null
    let pointerDown = null
    let isDraggingScroll = false

    const camPos = new THREE.Vector3().copy(CAM_3D.position)
    const camTarget = new THREE.Vector3().copy(CAM_3D.target)

    scene = new THREE.Scene()
    scene.background = new THREE.Color(WHITE)

    camera = new THREE.PerspectiveCamera(
      40,
      mount.clientWidth / Math.max(mount.clientHeight, 1),
      0.1,
      160,
    )
    camera.position.copy(CAM_3D.position)

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.setClearColor(WHITE, 1)
    mount.appendChild(renderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE
    controls.enableDamping = true
    controls.dampingFactor = 0.065
    controls.minDistance = 6
    controls.maxDistance = 26
    controls.maxPolarAngle = Math.PI * 0.82
    controls.minPolarAngle = Math.PI * 0.18
    controls.target.copy(CAM_3D.target)

    scene.add(new THREE.AmbientLight(0xffffff, 1.12))

    const clock = new THREE.Clock()

    function setPointerFromEvent(event) {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    }

    function pickCard(event) {
      setPointerFromEvent(event)
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(pickMeshes, false)
      if (!hits.length) return null
      return hits[0].object.userData.imageId || null
    }

    function emitProgress() {
      const p = maxScroll <= 0.001 ? 0 : THREE.MathUtils.clamp(scrollX / maxScroll, 0, 1)
      onScrollProgressRef.current?.(p)
    }

    function nudgeScroll(delta) {
      scrollVel += delta
      scrollVel = THREE.MathUtils.clamp(scrollVel, -1.8, 1.8)
    }

    function onWheel(event) {
      if (viewModeRef.current !== 'linear' || focusedRef.current) return
      event.preventDefault()
      const delta = (event.deltaY + event.deltaX) * 0.0018
      nudgeScroll(delta)
    }

    function onPointerMove(event) {
      if (pointerDown && viewModeRef.current === 'linear' && !focusedRef.current) {
        const dx = event.clientX - pointerDown.x
        const dy = event.clientY - pointerDown.y
        if (!isDraggingScroll && dx * dx + dy * dy > 20) {
          isDraggingScroll = true
        }
        if (isDraggingScroll) {
          const move = (pointerDown.lastX - event.clientX) * 0.012
          nudgeScroll(move)
          pointerDown.lastX = event.clientX
          renderer.domElement.style.cursor = 'grabbing'
          return
        }
      }

      if (focusedRef.current) {
        renderer.domElement.style.cursor = 'default'
        hoveredId = null
        return
      }
      const id = pickCard(event)
      hoveredId = id
      renderer.domElement.style.cursor = id
        ? 'pointer'
        : viewModeRef.current === 'linear'
          ? 'grab'
          : 'grab'
    }

    function onPointerDown(event) {
      if (event.button !== 0) return
      pointerDown = {
        x: event.clientX,
        y: event.clientY,
        lastX: event.clientX,
        id: pickCard(event),
      }
      isDraggingScroll = false
    }

    function onPointerUp(event) {
      if (!pointerDown || event.button !== 0) return
      const dx = event.clientX - pointerDown.x
      const dy = event.clientY - pointerDown.y
      const dragged = isDraggingScroll || dx * dx + dy * dy > 16
      const id = pickCard(event)
      if (!dragged) {
        if (focusedRef.current) {
          if (!id || id !== focusedRef.current) onUnfocusRef.current?.()
        } else if (id) {
          onFocusRef.current?.(id)
        } else {
          onUnfocusRef.current?.()
        }
      }
      pointerDown = null
      isDraggingScroll = false
    }

    function onResize() {
      const w = mount.clientWidth
      const h = Math.max(mount.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }

    function onContextMenu(event) {
      event.preventDefault()
    }

    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('contextmenu', onContextMenu)
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('resize', onResize)

    scrollApiRef.current = {
      scrollBy(dir) {
        if (viewModeRef.current !== 'linear') return
        nudgeScroll(dir * 0.35)
      },
      setProgress(p) {
        scrollX = THREE.MathUtils.clamp(p, 0, 1) * maxScroll
        scrollVel = 0
        emitProgress()
      },
    }

    async function bootstrap() {
      const textures = await Promise.all(
        imagesData.map((img) =>
          loadTexture(assetUrl(img.originalUrl)).catch(() => null),
        ),
      )
      if (disposed) {
        textures.forEach((t) => t?.dispose())
        return
      }

      const sizes = textures.map((tex, index) => {
        const img = tex?.image
        const aspect = (img?.width || 3) / (img?.height || 4)
        const h = BASE_H
        const w = h * aspect
        return {
          id: imagesData[index].id,
          w,
          h,
          diagonal: Math.hypot(w, h),
          texture: tex,
          aspect,
        }
      })

      const homes3d = placeNonOverlapping(sizes)
      const linear = buildLinearLayout(sizes)
      maxScroll = linear.maxScroll

      sizes.forEach((size, index) => {
        const home = homes3d[index]
        const group = new THREE.Group()
        group.position.copy(home.position)
        group.quaternion.copy(home.quaternion)
        group.userData.imageId = size.id
        scene.add(group)

        const card = {
          id: size.id,
          group,
          mesh: null,
          frame: null,
          home,
          linearPos: linear.positions[index].clone(),
          size,
          targetOpacity: 1,
          currentOpacity: 1,
          tiltY: 0,
        }
        cards.set(size.id, card)

        if (!size.texture) return

        const geo = new THREE.PlaneGeometry(size.w, size.h)
        const mat = new THREE.MeshBasicMaterial({
          map: size.texture,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
          depthWrite: true,
        })
        const mesh = new THREE.Mesh(geo, mat)
        mesh.userData.imageId = size.id
        group.add(mesh)
        pickMeshes.push(mesh)
        card.mesh = mesh

        const edges = new THREE.EdgesGeometry(geo)
        const frameMat = new THREE.LineBasicMaterial({
          color: INK,
          transparent: true,
          opacity: 0.22,
        })
        const frame = new THREE.LineSegments(edges, frameMat)
        frame.position.z = 0.012
        frame.scale.setScalar(1.012)
        group.add(frame)
        card.frame = frame
      })

      emitProgress()
    }

    bootstrap()

    function tick() {
      raf = requestAnimationFrame(tick)
      const elapsed = clock.elapsedTime
      const focusedId = focusedRef.current
      const selectedList = selectedRef.current || []
      const selectedMap = new Map(selectedList.map((s) => [s.imageId, s]))
      const wantLinear = viewModeRef.current === 'linear' ? 1 : 0
      modeBlend = THREE.MathUtils.lerp(modeBlend, wantLinear, 0.07)

      // Camera pose blend
      camPos.lerpVectors(CAM_3D.position, CAM_LINEAR.position, modeBlend)
      camTarget.lerpVectors(CAM_3D.target, CAM_LINEAR.target, modeBlend)

      const orbitOk = modeBlend < 0.35 && !focusedId
      controls.enabled = orbitOk
      if (orbitOk) {
        controls.update()
      } else {
        camera.position.lerp(camPos, 0.1)
        controls.target.lerp(camTarget, 0.1)
        camera.lookAt(controls.target)
      }

      // Linear scroll physics
      if (modeBlend > 0.5 && !focusedId) {
        scrollX += scrollVel
        scrollVel *= 0.9
        if (scrollX < 0) {
          scrollX = 0
          scrollVel *= 0.4
        } else if (scrollX > maxScroll) {
          scrollX = maxScroll
          scrollVel *= 0.4
        }
        emitProgress()
      } else if (modeBlend <= 0.5) {
        scrollVel *= 0.85
      }

      camera.getWorldDirection(tmpCamDir)
      tmpCamUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize()
      const visibleHeight =
        2 *
        Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) *
        FOCUS_DISTANCE
      const visibleWidth = visibleHeight * camera.aspect
      tmpFocusPos
        .copy(camera.position)
        .addScaledVector(tmpCamDir, FOCUS_DISTANCE)
        .addScaledVector(tmpCamUp, visibleHeight * 0.06)
      faceCamQuat.copy(camera.quaternion)

      cards.forEach((card) => {
        const isFocused = focusedId === card.id
        const isOther = Boolean(focusedId) && !isFocused
        const selectedItem = selectedMap.get(card.id)
        const isHovered = !focusedId && hoveredId === card.id

        const homePos = card.home.position
        const floatY =
          Math.sin(elapsed * card.home.speed + card.home.phase) * card.home.amp
        const floatX =
          Math.cos(elapsed * card.home.speed * 0.65 + card.home.phase) *
          card.home.amp *
          0.3

        // Base poses for each mode
        const pos3dX = homePos.x + floatX
        const pos3dY = homePos.y + floatY
        const pos3dZ = homePos.z

        const linX = card.linearPos.x - scrollX
        const linY = 0
        const linZ = 0

        let baseX = THREE.MathUtils.lerp(pos3dX, linX, modeBlend)
        let baseY = THREE.MathUtils.lerp(pos3dY, linY, modeBlend)
        let baseZ = THREE.MathUtils.lerp(pos3dZ, linZ, modeBlend)

        // Velocity tilt (linear)
        const tiltTarget =
          modeBlend > 0.5 && !focusedId
            ? THREE.MathUtils.clamp(-scrollVel * 0.55, -0.28, 0.28)
            : 0
        card.tiltY = THREE.MathUtils.lerp(card.tiltY, tiltTarget, 0.12)

        // Center emphasis in linear
        const centerDist = Math.abs(linX)
        const centerBoost =
          modeBlend > 0.5 && !focusedId
            ? THREE.MathUtils.clamp(1 - centerDist / 3.2, 0, 1)
            : 0

        let targetX = baseX
        let targetY = baseY
        let targetZ = baseZ
        let targetScale = 1 + centerBoost * 0.08
        let targetOpacity = 1

        if (isFocused) {
          const baseW = card.size?.w || BASE_H
          const baseH = card.size?.h || BASE_H
          const maxW = visibleWidth * SAFE_W
          const maxH = visibleHeight * SAFE_H
          const fitScale = Math.min(maxW / baseW, maxH / baseH)
          targetX = tmpFocusPos.x
          targetY = tmpFocusPos.y
          targetZ = tmpFocusPos.z
          targetScale = fitScale
          targetOpacity = 1
          tmpQuat.copy(faceCamQuat)
        } else if (isOther) {
          if (modeBlend > 0.5) {
            const side = card.linearPos.x >= 0 ? 1 : -1
            targetX = side * (5.5 + Math.abs(card.linearPos.x) * 0.15)
            targetY = 0.15
            targetZ = -2.4
          } else {
            tmpOut.set(homePos.x * 1.65, homePos.y * 1.2, homePos.z - 3.2)
            targetX = tmpOut.x
            targetY = tmpOut.y
            targetZ = tmpOut.z
          }
          targetScale = 0.78
          targetOpacity = 0.16
          tmpQuat.copy(card.home.quaternion)
        } else {
          targetZ = baseZ + centerBoost * 0.35
          targetScale = (isHovered ? 1.07 : 1) + centerBoost * 0.08
          tmpEuler.set(0, card.tiltY, 0)
          tiltQuat.setFromEuler(tmpEuler)
          linearQuat.copy(faceCamQuat).multiply(tiltQuat)
          tmpQuat.copy(card.home.quaternion).slerp(linearQuat, modeBlend)
        }

        if (!isFocused && isOther && modeBlend > 0.5) {
          tmpQuat.copy(faceCamQuat)
        }

        const lerp = isFocused || isOther ? 0.1 : 0.08
        card.group.position.x = THREE.MathUtils.lerp(card.group.position.x, targetX, lerp)
        card.group.position.y = THREE.MathUtils.lerp(card.group.position.y, targetY, lerp)
        card.group.position.z = THREE.MathUtils.lerp(card.group.position.z, targetZ, lerp)
        card.group.quaternion.slerp(tmpQuat, lerp)
        const s = THREE.MathUtils.lerp(card.group.scale.x, targetScale, lerp)
        card.group.scale.setScalar(s)

        card.targetOpacity = targetOpacity
        card.currentOpacity = THREE.MathUtils.lerp(
          card.currentOpacity,
          card.targetOpacity,
          0.12,
        )

        if (card.mesh?.material) {
          card.mesh.material.opacity = card.currentOpacity
          card.mesh.material.transparent = true
          card.mesh.material.depthWrite = card.currentOpacity > 0.45
        }

        if (card.frame?.material) {
          let frameOpacity = isHovered ? 0.88 : 0.18
          card.frame.material.color.setHex(INK)
          if (selectedItem?.accentColor) {
            accentColor.set(selectedItem.accentColor)
            card.frame.material.color.copy(accentColor)
            frameOpacity = 0.95
          }
          if (isFocused) {
            card.frame.material.color.setHex(INK)
            frameOpacity = 0.92
          }
          card.frame.material.opacity =
            frameOpacity * Math.max(card.currentOpacity, 0.12)
          card.frame.scale.setScalar(
            isHovered || selectedItem || isFocused || centerBoost > 0.55
              ? 1.028
              : 1.012,
          )
        }
      })

      renderer.render(scene, camera)
    }

    tick()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('contextmenu', onContextMenu)
      renderer.domElement.removeEventListener('wheel', onWheel)
      window.removeEventListener('resize', onResize)
      controls.dispose()
      disposeObject3D(scene)
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
      scrollApiRef.current = null
    }
  }, [])

  // Expose scroll helpers through DOM dataset bridge for parent arrows
  useEffect(() => {
    const el = mountRef.current
    if (!el) return undefined
    el.__strataScroll = scrollApiRef
    return () => {
      delete el.__strataScroll
    }
  }, [])

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 h-full w-full bg-white"
      aria-label="3D specimen gallery"
      data-view-mode={viewMode}
    />
  )
}

export function scrollGalleryBy(mountEl, dir) {
  mountEl?.__strataScroll?.current?.scrollBy?.(dir)
}

export function setGalleryScrollProgress(mountEl, p) {
  mountEl?.__strataScroll?.current?.setProgress?.(p)
}
