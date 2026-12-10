import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const AVATAR_GLB_URL = new URL(
  '../../아바타/Free Pack - Chibi Base Mesh (Rigged)_face_anchors.glb',
  import.meta.url,
).href

const ANCHORS = [
  { id: 'Eye_L', label: 'Eye_L', color: '#2563EB', size: 0.03 },
  { id: 'Eye_R', label: 'Eye_R', color: '#FF2E2E', size: 0.03 },
  { id: 'Nose', label: 'Nose', color: '#111111', size: 0.022 },
  { id: 'Mouth', label: 'Mouth', color: '#7C3AED', size: 0.042 },
]

const INITIAL_TUNING = Object.fromEntries(
  ANCHORS.map((item) => [item.id, { scale: 1, x: 0, y: 0 }]),
)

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

export default function SceneAvatarPrototype() {
  const mountRef = useRef(null)
  const piecesRef = useRef({})
  const worldRefs = useRef({})
  const tuningRef = useRef(INITIAL_TUNING)
  const markersRef = useRef(true)
  const [status, setStatus] = useState('모델을 불러오는 중')
  const [reports, setReports] = useState([])
  const [showMarkers, setShowMarkers] = useState(true)
  const [tuning, setTuning] = useState(INITIAL_TUNING)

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

    function applyTuning(id) {
      const piece = piecesRef.current[id]
      const values = tuningRef.current[id]
      if (!piece || !values) return
      const size = piece.base * values.scale
      piece.mesh.scale.set(size, size, 1)
      piece.mesh.position.set(values.x, values.y, 0.005)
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
        ANCHORS.forEach((spec) => {
          const anchor = model.getObjectByName(spec.id)
          if (!anchor) {
            found.push({
              id: spec.id,
              label: spec.label,
              missing: true,
            })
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
          })
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
          mesh.renderOrder = 2
          const pivot = new THREE.Group()
          placeFacingCamera(anchor, pivot)
          pivot.add(mesh)

          piecesRef.current[spec.id] = { mesh, marker, base: spec.size, material }
          applyTuning(spec.id)

          const local = anchor.position
          found.push({
            id: spec.id,
            label: spec.label,
            color: spec.color,
            missing: false,
            parent: anchor.parent?.name || '(none)',
            parentType: anchor.parent?.isBone ? 'Bone' : anchor.parent?.type || '',
            local: formatVec(local),
            role: anchor.userData?.attachment_role || spec.id,
            targetBone: anchor.userData?.target_bone || '',
          })
        })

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
            : 'GLB와 얼굴 기준점을 불러왔습니다',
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
      ANCHORS.forEach((spec) => {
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
    if (!piece) return
    const size = piece.base * next[id].scale
    piece.mesh.scale.set(size, size, 1)
    piece.mesh.position.set(next[id].x, next[id].y, 0.005)
  }

  function toggleMarkers(checked) {
    markersRef.current = checked
    setShowMarkers(checked)
    Object.values(piecesRef.current).forEach((piece) => {
      piece.marker.visible = checked
    })
  }

  function replaceImage(id, file) {
    const piece = piecesRef.current[id]
    if (!piece || !file) return
    const url = URL.createObjectURL(file)
    new THREE.TextureLoader().load(url, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      const previous = piece.material.map
      piece.material.map = texture
      piece.material.transparent = true
      piece.material.needsUpdate = true
      if (previous) previous.dispose()
      URL.revokeObjectURL(url)
    })
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[560px] bg-white">
      <aside className="flex w-[min(360px,40vw)] shrink-0 flex-col overflow-y-auto border-r border-ink bg-white">
        <div className="border-b border-[#E5E5E5] px-5 py-5">
          <p className="font-display-sub text-[10px] tracking-[0.16em] text-[#111111] uppercase">
            Avatar · Prototype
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

          {reports.map((item) => (
            <section key={item.id} className="border border-[#E5E5E5] px-3 py-3">
              <p className="font-display text-[12px] tracking-[0.08em]" style={{ color: item.color }}>
                {item.label}
              </p>
              {item.missing ? (
                <p className="mt-1 font-sans text-[11px] text-mute">노드 없음</p>
              ) : (
                <>
                  <p className="mt-2 font-sans text-[11px] leading-relaxed text-[#111111]">
                    부모 {item.parent}
                    {item.parentType ? ` · ${item.parentType}` : ''}
                    {item.targetBone ? ` · target ${item.targetBone}` : ''}
                  </p>
                  <p className="mt-1 font-sans text-[11px] text-mute">로컬 {item.local}</p>
                  <p className="mt-1 font-sans text-[11px] text-mute">
                    월드 <span ref={(node) => { worldRefs.current[item.id] = node }}>—</span>
                  </p>
                  <label className="mt-3 block font-sans text-[11px] text-[#111111]">
                    크기 {tuning[item.id].scale.toFixed(2)}
                    <input
                      className="mt-1 block w-full"
                      type="range"
                      min="0.4"
                      max="2.4"
                      step="0.01"
                      value={tuning[item.id].scale}
                      onChange={(event) => updateTuning(item.id, 'scale', Number(event.target.value))}
                    />
                  </label>
                  <label className="mt-2 block font-sans text-[11px] text-[#111111]">
                    가로 {tuning[item.id].x.toFixed(3)}
                    <input
                      className="mt-1 block w-full"
                      type="range"
                      min="-0.04"
                      max="0.04"
                      step="0.001"
                      value={tuning[item.id].x}
                      onChange={(event) => updateTuning(item.id, 'x', Number(event.target.value))}
                    />
                  </label>
                  <label className="mt-2 block font-sans text-[11px] text-[#111111]">
                    세로 {tuning[item.id].y.toFixed(3)}
                    <input
                      className="mt-1 block w-full"
                      type="range"
                      min="-0.04"
                      max="0.04"
                      step="0.001"
                      value={tuning[item.id].y}
                      onChange={(event) => updateTuning(item.id, 'y', Number(event.target.value))}
                    />
                  </label>
                  <label className="mt-3 block font-sans text-[11px] text-[#111111]">
                    PNG 바꾸기
                    <input
                      className="mt-1 block w-full text-[11px]"
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      onChange={(event) => replaceImage(item.id, event.target.files?.[0])}
                    />
                  </label>
                </>
              )}
            </section>
          ))}
        </div>
      </aside>
      <div ref={mountRef} className="relative min-w-0 flex-1 bg-white" />
    </div>
  )
}
