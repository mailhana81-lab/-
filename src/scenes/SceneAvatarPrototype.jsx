import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const AVATAR_GLB_URL = new URL(
  '../../아바타/Free Pack - Chibi Base Mesh (Rigged)_face_anchors.glb',
  import.meta.url,
).href

const FACE_PARTS = [
  { id: 'Eye_L', label: 'Eye_L', hint: '왼쪽 눈', color: '#2563EB', size: 0.03 },
  { id: 'Eye_R', label: 'Eye_R', hint: '오른쪽 눈', color: '#FF2E2E', size: 0.03 },
  { id: 'Nose', label: 'Nose', hint: '코', color: '#111111', size: 0.022 },
  { id: 'Mouth', label: 'Mouth', hint: '입', color: '#7C3AED', size: 0.042 },
]

const HEAD_PART = { id: 'Head', label: 'Head', hint: '머리 표면' }
const BODY_PART = { id: 'Body', label: 'Body', hint: '몸통 표면' }
const PARTS = [...FACE_PARTS, HEAD_PART, BODY_PART]
const HEAD_BONES = new Set(['Head', 'HeadTop_End'])

const FACE_SCALE = { min: 0.5, max: 8, step: 0.05, defaultScale: 4 }
const BODY_SCALE = { min: 0.4, max: 2.4, step: 0.01, defaultScale: 1 }

function createTuning(scale) {
  return {
    scale,
    x: 0,
    y: 0,
    rotation: 0,
    flip: false,
    opacity: 1,
  }
}

function initialScale(id) {
  if (id === 'Head' || id === 'Body') return BODY_SCALE.defaultScale
  if (id === 'Nose') return 3
  return FACE_SCALE.defaultScale
}

const INITIAL_TUNING = Object.fromEntries(
  PARTS.map((item) => [item.id, createTuning(initialScale(item.id))]),
)

function dominantJoint(skinIndex, skinWeight, vertex) {
  let bestWeight = -1
  let bestJoint = 0
  const read = ['getX', 'getY', 'getZ', 'getW']
  for (const get of read) {
    const weight = skinWeight[get](vertex)
    if (weight > bestWeight) {
      bestWeight = weight
      bestJoint = Math.round(skinIndex[get](vertex))
    }
  }
  return bestJoint
}

function splitHeadAndBody(mesh) {
  const geometry = mesh.geometry
  const skinIndex = geometry.getAttribute('skinIndex')
  const skinWeight = geometry.getAttribute('skinWeight')
  if (!mesh.isSkinnedMesh || !skinIndex || !skinWeight || !mesh.skeleton) return null

  const boneNames = mesh.skeleton.bones.map((bone) => bone.name)
  const index = geometry.getIndex()
  const vertexCount = geometry.getAttribute('position').count
  const triangleCount = index ? index.count : vertexCount
  const headIds = []
  const bodyIds = []

  for (let i = 0; i < triangleCount; i += 3) {
    const ids = [0, 1, 2].map((offset) => (index ? index.getX(i + offset) : i + offset))
    const headVotes = ids.filter((id) => HEAD_BONES.has(boneNames[dominantJoint(skinIndex, skinWeight, id)])).length
    ;(headVotes >= 2 ? headIds : bodyIds).push(...ids)
  }
  if (!headIds.length || !bodyIds.length) return null

  const sourceMaterial = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material

  function makePart(name, ids) {
    const next = new THREE.BufferGeometry()
    for (const attributeName of Object.keys(geometry.attributes)) {
      next.setAttribute(attributeName, geometry.attributes[attributeName].clone())
    }
    next.setIndex(ids)
    const material = sourceMaterial.clone()
    const part = new THREE.SkinnedMesh(next, material)
    part.name = name
    part.frustumCulled = false
    part.position.copy(mesh.position)
    part.quaternion.copy(mesh.quaternion)
    part.scale.copy(mesh.scale)
    mesh.parent.add(part)
    part.bind(mesh.skeleton, mesh.bindMatrix)
    return part
  }

  const headMesh = makePart('SM_Chibi_HeadSurface', headIds)
  const bodyMesh = makePart('SM_Chibi_BodySurface', bodyIds)
  mesh.removeFromParent()
  geometry.dispose()
  sourceMaterial.dispose()
  return { headMesh, bodyMesh }
}

function stampTexture(draw) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 256, 256)
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function defaultTexture(id) {
  if (id === 'Eye_L') {
    return stampTexture((ctx) => {
      ctx.fillStyle = 'rgba(37, 99, 235, 0.95)'
      ctx.beginPath()
      ctx.arc(128, 128, 78, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(128, 128, 28, 0, Math.PI * 2)
      ctx.fill()
    })
  }
  if (id === 'Eye_R') {
    return stampTexture((ctx) => {
      ctx.fillStyle = 'rgba(255, 46, 46, 0.95)'
      ctx.beginPath()
      ctx.arc(128, 128, 78, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#111111'
      ctx.beginPath()
      ctx.arc(128, 128, 26, 0, Math.PI * 2)
      ctx.fill()
    })
  }
  if (id === 'Nose') {
    return stampTexture((ctx) => {
      ctx.fillStyle = 'rgba(17, 17, 17, 0.9)'
      ctx.beginPath()
      ctx.ellipse(128, 150, 28, 46, 0, 0, Math.PI * 2)
      ctx.fill()
    })
  }
  return stampTexture((ctx) => {
    ctx.strokeStyle = 'rgba(124, 58, 237, 0.95)'
    ctx.lineWidth = 18
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(128, 96, 70, 0.25, Math.PI - 0.25)
    ctx.stroke()
  })
}

function formatVec(v) {
  return `${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)}`
}

function prepareTexture(texture, { flipY }) {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = flipY
  texture.needsUpdate = true
  return texture
}

export default function SceneAvatarPrototype() {
  const mountRef = useRef(null)
  const piecesRef = useRef({})
  const worldRefs = useRef({})
  const tuningRef = useRef(INITIAL_TUNING)
  const markersRef = useRef(true)
  const [status, setStatus] = useState('모델을 불러오는 중')
  const [reports, setReports] = useState([])
  const [showMarkers, setShowMarkers] = useState(true)
  const [selected, setSelected] = useState('Eye_L')
  const [tuning, setTuning] = useState(INITIAL_TUNING)
  const [fileNames, setFileNames] = useState({})

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    let disposed = false
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xffffff)

    const camera = new THREE.PerspectiveCamera(
      35,
      mount.clientWidth / Math.max(mount.clientHeight, 1),
      0.01,
      50,
    )
    camera.position.set(0, 0.25, 1.2)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 0.25, 0)

    scene.add(new THREE.AmbientLight(0xffffff, 1.35))
    const key = new THREE.DirectionalLight(0xffffff, 1.1)
    key.position.set(0.4, 1.2, 1.4)
    scene.add(key)

    const loader = new GLTFLoader()
    let frame = 0
    let model = null
    let head = null
    let restY = 0
    let bob = 0.012
    const headRest = new THREE.Quaternion()
    const swing = new THREE.Quaternion()
    const swingEuler = new THREE.Euler()
    const world = new THREE.Vector3()

    function applyPiece(id) {
      const piece = piecesRef.current[id]
      const values = tuningRef.current[id]
      if (!piece || !values) return
      if (piece.kind === 'surface') {
        const map = piece.material.map
        piece.material.opacity = values.opacity
        piece.material.transparent = values.opacity < 0.999 || piece.hasAlpha
        piece.material.needsUpdate = true
        if (!map) return
        const repeat = 1 / Math.max(values.scale, 0.15)
        map.wrapS = THREE.RepeatWrapping
        map.wrapT = THREE.RepeatWrapping
        map.center.set(0.5, 0.5)
        map.rotation = THREE.MathUtils.degToRad(values.rotation)
        map.repeat.set(values.flip ? -repeat : repeat, repeat)
        map.offset.set(values.x, values.y)
        map.needsUpdate = true
        return
      }
      const height = piece.base * values.scale
      const width = height * (piece.aspect || 1) * (values.flip ? -1 : 1)
      piece.mesh.scale.set(width, height, 1)
      piece.mesh.position.set(values.x, values.y, 0.005)
      piece.mesh.rotation.z = THREE.MathUtils.degToRad(values.rotation)
      piece.material.opacity = values.opacity
      piece.material.transparent = true
      piece.material.needsUpdate = true
    }

    function placeFacingCamera(anchor, object) {
      object.position.copy(anchor.getWorldPosition(world))
      object.scale.set(1, 1, 1)
      object.quaternion.identity()
      object.lookAt(object.position.x, object.position.y, object.position.z - 1)
      object.updateMatrixWorld(true)
      anchor.attach(object)
    }

    loader.load(
      AVATAR_GLB_URL,
      (gltf) => {
        if (disposed) return
        model = gltf.scene
        scene.add(model)
        model.updateMatrixWorld(true)

        const found = []
        FACE_PARTS.forEach((spec) => {
          const anchor = model.getObjectByName(spec.id)
          if (!anchor) {
            found.push({ id: spec.id, label: spec.label, missing: true })
            return
          }

          const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.0045, 16, 12),
            new THREE.MeshBasicMaterial({ color: spec.color }),
          )
          marker.position.copy(anchor.getWorldPosition(world))
          marker.visible = markersRef.current
          anchor.attach(marker)

          const material = new THREE.MeshBasicMaterial({
            map: defaultTexture(spec.id),
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            opacity: 1,
          })
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
          mesh.renderOrder = 2
          const pivot = new THREE.Group()
          placeFacingCamera(anchor, pivot)
          pivot.add(mesh)

          piecesRef.current[spec.id] = {
            kind: 'decal',
            mesh,
            marker,
            base: spec.size,
            aspect: 1,
            material,
          }
          applyPiece(spec.id)

          found.push({
            id: spec.id,
            label: spec.label,
            color: spec.color,
            missing: false,
            parent: anchor.parent?.name || '(none)',
            parentType: anchor.parent?.isBone ? 'Bone' : anchor.parent?.type || '',
            local: formatVec(anchor.position),
            targetBone: anchor.userData?.target_bone || '',
          })
        })

        const body = model.getObjectByName('SM_Chibi_Body')
        const split = body ? splitHeadAndBody(body) : null
        let surfaceNote = '머리와 몸통을 나누지 못했습니다.'
        if (split) {
          for (const [id, skinned] of [
            ['Head', split.headMesh],
            ['Body', split.bodyMesh],
          ]) {
            const material = skinned.material
            piecesRef.current[id] = {
              kind: 'surface',
              material,
              hasAlpha: false,
              baseColor: material.color.clone(),
              baseMetal: material.metalness,
              baseRough: material.roughness,
            }
            applyPiece(id)
          }
          surfaceNote = '머리와 몸통은 서로 다른 재질입니다.'
        }

        head = model.getObjectByName('Head')
        if (head) headRest.copy(head.quaternion)
        restY = model.position.y

        const box = new THREE.Box3().setFromObject(model)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        bob = Math.max(size.y * 0.035, 0.008)
        controls.target.copy(center)
        const distance = Math.max(size.y, size.x, 0.2) * 1.7
        camera.position.set(center.x, center.y + size.y * 0.05, center.z + distance)
        camera.near = Math.max(distance / 80, 0.001)
        camera.far = distance * 30
        camera.updateProjectionMatrix()
        controls.update()

        const missing = found.filter((item) => item.missing).map((item) => item.id)
        setReports(found)
        setStatus(
          missing.length
            ? `기준점을 찾지 못했습니다: ${missing.join(', ')}`
            : surfaceNote,
        )
      },
      undefined,
      (error) => {
        if (!disposed) setStatus(`모델을 불러오지 못했습니다. ${error?.message || ''}`)
      },
    )

    function onResize() {
      const width = mount.clientWidth
      const height = Math.max(mount.clientHeight, 1)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    }

    function tick(now) {
      frame = requestAnimationFrame(tick)
      const t = now * 0.001
      if (model) model.position.y = restY + Math.sin(t * 1.15) * bob
      if (head) {
        swingEuler.set(Math.sin(t * 0.7) * 0.1, Math.sin(t * 0.45) * 0.18, 0)
        swing.setFromEuler(swingEuler)
        head.quaternion.copy(headRest).multiply(swing)
      }
      FACE_PARTS.forEach((spec) => {
        const anchor = model?.getObjectByName(spec.id)
        const el = worldRefs.current[spec.id]
        if (!anchor || !el) return
        anchor.getWorldPosition(world)
        el.textContent = formatVec(world)
      })
      controls.update()
      renderer.render(scene, camera)
    }

    window.addEventListener('resize', onResize)
    frame = requestAnimationFrame(tick)

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      controls.dispose()
      const bodyPiece = piecesRef.current.Body
      bodyPiece?.material?.map?.dispose()
      piecesRef.current = {}
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose()
        if (obj.material) {
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
          materials.forEach((material) => {
            material.map?.dispose()
            material.dispose?.()
          })
        }
      })
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
    }
  }, [])

  function updateTuning(id, key, value) {
    const next = {
      ...tuningRef.current,
      [id]: { ...tuningRef.current[id], [key]: value },
    }
    tuningRef.current = next
    setTuning(next)
    const piece = piecesRef.current[id]
    const values = next[id]
    if (!piece || !values) return
    if (piece.kind === 'surface') {
      const map = piece.material.map
      piece.material.opacity = values.opacity
      piece.material.transparent = values.opacity < 0.999 || piece.hasAlpha
      piece.material.needsUpdate = true
      if (!map) return
      const repeat = 1 / Math.max(values.scale, 0.15)
      map.center.set(0.5, 0.5)
      map.rotation = THREE.MathUtils.degToRad(values.rotation)
      map.repeat.set(values.flip ? -repeat : repeat, repeat)
      map.offset.set(values.x, values.y)
      map.needsUpdate = true
      return
    }
    const height = piece.base * values.scale
    const width = height * (piece.aspect || 1) * (values.flip ? -1 : 1)
    piece.mesh.scale.set(width, height, 1)
    piece.mesh.position.set(values.x, values.y, 0.005)
    piece.mesh.rotation.z = THREE.MathUtils.degToRad(values.rotation)
    piece.material.opacity = values.opacity
    piece.material.needsUpdate = true
  }

  function toggleMarkers(checked) {
    markersRef.current = checked
    setShowMarkers(checked)
    FACE_PARTS.forEach((spec) => {
      const piece = piecesRef.current[spec.id]
      if (piece?.marker) piece.marker.visible = checked
    })
  }

  function replaceImage(id, file) {
    const piece = piecesRef.current[id]
    if (!piece || !file) return
    const url = URL.createObjectURL(file)
    const isSurface = piece.kind === 'surface'
    new THREE.TextureLoader().load(url, (texture) => {
      prepareTexture(texture, { flipY: !isSurface })
      const image = texture.image
      if (!isSurface && image?.width && image?.height) {
        piece.aspect = image.width / image.height
      }
      if (isSurface) {
        piece.hasAlpha = file.type === 'image/png' || file.type === 'image/webp'
        piece.material.color.set(0xffffff)
        piece.material.metalness = 0
        piece.material.roughness = 1
        texture.wrapS = THREE.RepeatWrapping
        texture.wrapT = THREE.RepeatWrapping
      }
      const previous = piece.material.map
      piece.material.map = texture
      piece.material.needsUpdate = true
      if (previous && previous !== texture) previous.dispose()
      URL.revokeObjectURL(url)
      setFileNames((current) => ({ ...current, [id]: file.name }))
      updateTuning(id, 'scale', tuningRef.current[id].scale)
    })
  }

  function clearImage(id) {
    const piece = piecesRef.current[id]
    if (!piece) return
    if (piece.kind === 'surface') {
      piece.material.map?.dispose()
      piece.material.map = null
      piece.material.color.copy(piece.baseColor)
      piece.material.metalness = piece.baseMetal
      piece.material.roughness = piece.baseRough
      piece.hasAlpha = false
      piece.material.opacity = tuningRef.current[id].opacity
      piece.material.transparent = tuningRef.current[id].opacity < 0.999
      piece.material.needsUpdate = true
    } else {
      piece.material.map?.dispose()
      piece.material.map = defaultTexture(id)
      piece.aspect = 1
      piece.material.needsUpdate = true
      updateTuning(id, 'scale', tuningRef.current[id].scale)
    }
    setFileNames((current) => ({ ...current, [id]: '' }))
  }

  const active = PARTS.find((item) => item.id === selected) || FACE_PARTS[0]
  const report = reports.find((item) => item.id === selected)
  const values = tuning[active.id]
  const isSurface = active.id === 'Head' || active.id === 'Body'
  const scaleRange = isSurface ? BODY_SCALE : FACE_SCALE
  const offsetLimit = isSurface ? 1 : 0.04
  const offsetStep = isSurface ? 0.01 : 0.001

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[560px] bg-white">
      <div ref={mountRef} className="relative min-w-0 flex-1 bg-white" />

      <aside className="flex w-[min(340px,36vw)] shrink-0 flex-col overflow-y-auto border-l border-ink bg-white">
        <div className="border-b border-[#E5E5E5] px-5 py-5">
          <p className="font-display-sub text-[10px] tracking-[0.16em] text-[#111111] uppercase">
            Avatar · Image Map
          </p>
          <p className="mt-2 font-sans text-[12px] leading-relaxed text-mute">{status}</p>
          <p className="mt-2 font-sans text-[11px] leading-relaxed text-mute">
            좌클릭 드래그로 회전, 우클릭으로 이동, 휠로 확대합니다. 얼굴 이미지는 Head 뼈를 따라갑니다.
          </p>
        </div>

        <div className="space-y-4 px-4 py-4">
          <label className="flex items-center gap-2 font-sans text-[12px]">
            <input
              type="checkbox"
              checked={showMarkers}
              onChange={(event) => toggleMarkers(event.target.checked)}
            />
            기준점 마커 표시
          </label>

          <div>
            <p className="font-display-sub text-[10px] tracking-[0.12em] text-[#111111] uppercase">
              부위
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1">
              {PARTS.map((part) => (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setSelected(part.id)}
                  className={[
                    'border px-2 py-2 text-left font-sans text-[12px] transition-colors',
                    selected === part.id
                      ? 'border-ink bg-ink text-white'
                      : 'border-[#E5E5E5] bg-white text-ink hover:border-ink',
                  ].join(' ')}
                >
                  <span className="block font-display text-[11px] tracking-[0.06em]">{part.label}</span>
                  <span className={selected === part.id ? 'text-white/75' : 'text-mute'}>
                    {part.hint}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <section className="border border-[#E5E5E5] px-3 py-3">
            <p className="font-sans text-[12px] text-[#111111]">
              {active.id === 'Head'
                ? '머리 메시에만 입히는 표면 텍스처입니다.'
                : active.id === 'Body'
                  ? '몸통 메시에만 입히는 표면 텍스처입니다.'
                  : '얼굴 기준점에 붙는 이미지 조각입니다.'}
            </p>
            {report && !report.missing && (
              <p className="mt-2 font-sans text-[11px] leading-relaxed text-mute">
                부모 {report.parent}
                {report.parentType ? ` · ${report.parentType}` : ''}
                {report.targetBone ? ` · target ${report.targetBone}` : ''}
                <br />
                로컬 {report.local}
                <br />
                월드 <span ref={(node) => { worldRefs.current[report.id] = node }}>—</span>
              </p>
            )}
            {report?.missing && (
              <p className="mt-2 font-sans text-[11px] text-mute">기준점 노드가 없습니다.</p>
            )}

            <label className="mt-3 block font-sans text-[11px] text-[#111111]">
              이미지 업로드
              <input
                className="mt-1 block w-full text-[11px]"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => replaceImage(active.id, event.target.files?.[0])}
              />
            </label>
            <p className="mt-1 font-sans text-[11px] text-mute">
              {fileNames[active.id] || (isSurface ? '아직 올린 이미지가 없습니다.' : '임시 이미지 사용 중')}
            </p>
            <button
              type="button"
              onClick={() => clearImage(active.id)}
              className="mt-2 border border-[#E5E5E5] px-2 py-1.5 font-sans text-[11px] hover:border-ink"
            >
              {isSurface ? '표면 이미지 제거' : '임시 이미지로 되돌리기'}
            </button>

            <label className="mt-4 block font-sans text-[11px] text-[#111111]">
              크기 {values.scale.toFixed(2)}
              <input
                className="mt-1 block w-full"
                type="range"
                min={scaleRange.min}
                max={scaleRange.max}
                step={scaleRange.step}
                value={values.scale}
                onChange={(event) => updateTuning(active.id, 'scale', Number(event.target.value))}
              />
            </label>
            <label className="mt-2 block font-sans text-[11px] text-[#111111]">
              X {values.x.toFixed(3)}
              <input
                className="mt-1 block w-full"
                type="range"
                min={-offsetLimit}
                max={offsetLimit}
                step={offsetStep}
                value={values.x}
                onChange={(event) => updateTuning(active.id, 'x', Number(event.target.value))}
              />
            </label>
            <label className="mt-2 block font-sans text-[11px] text-[#111111]">
              Y {values.y.toFixed(3)}
              <input
                className="mt-1 block w-full"
                type="range"
                min={-offsetLimit}
                max={offsetLimit}
                step={offsetStep}
                value={values.y}
                onChange={(event) => updateTuning(active.id, 'y', Number(event.target.value))}
              />
            </label>
            <label className="mt-2 block font-sans text-[11px] text-[#111111]">
              회전 {values.rotation.toFixed(0)}°
              <input
                className="mt-1 block w-full"
                type="range"
                min="-180"
                max="180"
                step="1"
                value={values.rotation}
                onChange={(event) => updateTuning(active.id, 'rotation', Number(event.target.value))}
              />
            </label>
            <label className="mt-3 flex items-center gap-2 font-sans text-[11px] text-[#111111]">
              <input
                type="checkbox"
                checked={values.flip}
                onChange={(event) => updateTuning(active.id, 'flip', event.target.checked)}
              />
              좌우 반전
            </label>
            <label className="mt-3 block font-sans text-[11px] text-[#111111]">
              불투명도 {values.opacity.toFixed(2)}
              <input
                className="mt-1 block w-full"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={values.opacity}
                onChange={(event) => updateTuning(active.id, 'opacity', Number(event.target.value))}
              />
            </label>
          </section>
        </div>
      </aside>
    </div>
  )
}
