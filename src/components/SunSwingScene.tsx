import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import { PRODUCT } from '../product'
import { TRANSITION_CLASS } from './PageTransition'

/*
 * 스크롤 진행도(0→1)에 따라
 *   부품이 회전하며 날아와 조립 → 햇님 장착 → 점등 → 그네가 흔들림 → 끝에서 멈춤
 * 블루 아카이브 전환 연출처럼 가장자리의 파스텔 도형이 회전·확대되며 흩어진다.
 */

type FlyingPart = {
  object: THREE.Object3D
  assembledPosition: THREE.Vector3
  explodedPosition: THREE.Vector3
  assembledQuaternion: THREE.Quaternion
  startQuaternion: THREE.Quaternion
  start: number
  duration: number
}

const STEPS = [
  { at: 0, label: '부품 도착' },
  { at: 0.2, label: '프레임 조립' },
  { at: 0.46, label: '햇님 장착' },
  { at: 0.6, label: '점등' },
  { at: 0.68, label: '흔들흔들' },
  { at: 0.9, label: '정지' },
]

// 원본 전환 도형 배치(.p_ef01~08)를 크기만 줄여 가장자리에 둔다.
const SHAPES = [
  { kind: 'tri', color: '#c7f4fb', left: '-4%', top: '-6%', size: 15, rotate: 12, dir: -1, speed: 1 },
  { kind: 'square', color: '#f9dce8', left: '6%', top: '58%', size: 12, rotate: 28, dir: 1, speed: 0.6 },
  { kind: 'tri', color: '#ffffff', left: '84%', top: '-4%', size: 16, rotate: -24, dir: -1, speed: 0.7 },
  { kind: 'tri', color: '#e2ddf6', left: '74%', top: '30%', size: 11, rotate: 160, dir: 1, speed: 0.75 },
  { kind: 'square', color: '#d7ecfb', left: '40%', top: '-8%', size: 10, rotate: 14, dir: -1, speed: 0.75 },
  { kind: 'tri', color: '#fbe3c4', left: '-3%', top: '74%', size: 17, rotate: -40, dir: 1, speed: 0.95 },
  { kind: 'tri', color: '#c7f4fb', left: '44%', top: '84%', size: 13, rotate: 70, dir: -1, speed: 0.8 },
  { kind: 'square', color: '#f9dce8', left: '82%', top: '76%', size: 14, rotate: -12, dir: 1, speed: 1 },
] as const

/*
 * 섹션 스크롤(raw 0→1) 구간
 *   0 ~ ANIM_END        조립 → 점등 → 흔들림 → 정지 (애니메이션 진행도 0→1)
 *   ANIM_END ~ EXIT_AT  정지 상태 유지 (조금 더 내려도 그대로)
 *   EXIT_AT ~           전환(로딩 화면) 후 흔들리는 햇님 페이지로 이동
 */
const ANIM_END = 0.8
const EXIT_AT = 0.92

const TRI = '50,8 94,88 6,88'
const SQUARE = '12,12 88,12 88,88 12,88'

const clamp01 = (value: number) => THREE.MathUtils.clamp(value, 0, 1)
const smoothstep = (value: number) => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}
// 원본 로딩 화면 이징 cubic-bezier(.5,.25,.51,1.4)처럼 살짝 튕기는 등장
const easeOutBack = (value: number) => {
  const t = clamp01(value)
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
const range = (value: number, start: number, length: number) => (value - start) / length

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function profile2020Shape() {
  const opening = 3.1
  const inner = 5.5
  const lip = 1.8
  const depth = 6.1
  const side = [
    [-10, 10],
    [-opening, 10],
    [-opening, 10 - lip],
    [-inner, 10 - lip],
    [-inner + 1.5, 10 - depth],
    [inner - 1.5, 10 - depth],
    [inner, 10 - lip],
    [opening, 10 - lip],
    [opening, 10],
  ]
  const points: THREE.Vector2[] = []
  for (let quarter = 0; quarter < 4; quarter += 1) {
    const angle = (-quarter * Math.PI) / 2
    const cosine = Math.cos(angle)
    const sine = Math.sin(angle)
    side.forEach(([x, y]) => {
      points.push(new THREE.Vector2(x * cosine - y * sine, x * sine + y * cosine))
    })
  }
  const shape = new THREE.Shape(points)
  shape.holes.push(new THREE.Path().absarc(0, 0, 2.1, 0, Math.PI * 2, false))
  return shape
}

function createGlowTexture(inner: string, outer: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) return new THREE.Texture()
  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 64)
  gradient.addColorStop(0, inner)
  gradient.addColorStop(0.35, outer)
  gradient.addColorStop(1, 'rgba(255,200,110,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.encoding = THREE.sRGBEncoding
  return texture
}

function addBox(
  parent: THREE.Object3D,
  dimensions: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material)
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export function SunSwingScene({ onExit }: { onExit?: () => void }) {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const nextHintRef = useRef<HTMLDivElement>(null)
  const onExitRef = useRef(onExit)
  onExitRef.current = onExit
  const shapeRefs = useRef<(HTMLSpanElement | null)[]>([])
  const [step, setStep] = useState(0)

  useEffect(() => {
    const section = sectionRef.current
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!section || !stage || !canvas) return

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, 1, 1, 8000)
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
    renderer.outputEncoding = THREE.sRGBEncoding
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    // ---------- 재질 ----------
    const profileMaterial = new THREE.MeshStandardMaterial({ color: 0xa9b5c1, metalness: 1, roughness: 0.3, envMapIntensity: 1 })
    const bracketMaterial = new THREE.MeshStandardMaterial({ color: 0x8794a2, metalness: 0.85, roughness: 0.45 })
    const coverMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.05, roughness: 0.4 })
    const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x336ca5, metalness: 0.1, roughness: 0.5 })
    const boardPartMaterial = new THREE.MeshStandardMaterial({ color: 0x1d2a3a, metalness: 0.3, roughness: 0.45 })
    const pinMaterial = new THREE.MeshStandardMaterial({ color: 0xd7ae68, metalness: 0.86, roughness: 0.28 })
    const cableMaterial = new THREE.MeshStandardMaterial({ color: 0x00365c, metalness: 0, roughness: 0.55, envMapIntensity: 0.25 })
    const ropeMaterial = new THREE.MeshStandardMaterial({ color: 0x99d1fa, metalness: 0.1, roughness: 0.5 })

    // 스튜디오 반사 환경
    const studio = new THREE.Scene()
    // 밝은 하늘색 환경을 반사해야 알루미늄이 검게 보이지 않는다.
    studio.background = new THREE.Color().setRGB(0.42, 0.5, 0.62)
    const lightCardMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(3, 3.1, 3.3), side: THREE.DoubleSide })
    const keyCard = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), lightCardMaterial)
    keyCard.position.set(-180, 400, 420)
    keyCard.lookAt(0, 200, 0)
    studio.add(keyCard)
    const skyCard = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbfe4f6), side: THREE.DoubleSide }),
    )
    skyCard.position.set(0, 900, 0)
    skyCard.lookAt(0, 0, 0)
    studio.add(skyCard)
    const rimCard = new THREE.Mesh(new THREE.PlaneGeometry(700, 420), lightCardMaterial)
    rimCard.position.set(380, 260, -360)
    rimCard.lookAt(0, 200, 0)
    studio.add(rimCard)
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const environment = pmremGenerator.fromScene(studio).texture
    scene.environment = environment
    pmremGenerator.dispose()

    // ---------- 조명 ----------
    scene.add(new THREE.HemisphereLight(0xdff1ff, 0xf3e6ee, 0.9))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9)
    keyLight.position.set(-300, 620, 560)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 10
    keyLight.shadow.camera.far = 1600
    keyLight.shadow.camera.left = -700
    keyLight.shadow.camera.right = 700
    keyLight.shadow.camera.top = 700
    keyLight.shadow.camera.bottom = -700
    keyLight.shadow.radius = 6
    scene.add(keyLight)

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShadowMaterial({ color: 0x092d63, opacity: 0.14 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -2
    floor.receiveShadow = true
    scene.add(floor)

    // ---------- 모델 ----------
    const random = seededRandom(20261122)
    const model = new THREE.Group()
    scene.add(model)
    const parts: FlyingPart[] = []
    const profileShape = profile2020Shape()

    // 그네: 축(0, PIVOT_Y, 0)을 중심으로 앞뒤(x축 회전)로 흔들린다.
    const PIVOT_Y = 414
    const swingPivot = new THREE.Group()
    swingPivot.position.set(0, PIVOT_Y, 0)
    model.add(swingPivot)
    const swing = new THREE.Group()
    swing.position.set(0, -PIVOT_Y, 0)
    swingPivot.add(swing)

    const registerPart = (object: THREE.Object3D, explodedOffset: THREE.Vector3, start: number, duration: number) => {
      const spin = new THREE.Euler((random() - 0.5) * Math.PI * 2.2, (random() - 0.5) * Math.PI * 2.2, (random() - 0.5) * Math.PI * 2.2)
      parts.push({
        object,
        assembledPosition: object.position.clone(),
        explodedPosition: object.position.clone().add(explodedOffset),
        assembledQuaternion: object.quaternion.clone(),
        startQuaternion: object.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(spin)),
        start,
        duration,
      })
    }

    const addProfile = (
      parent: THREE.Object3D,
      startTuple: [number, number, number],
      endTuple: [number, number, number],
      explodedOffset: [number, number, number],
      timing: [number, number],
    ) => {
      const startPoint = new THREE.Vector3(...startTuple)
      const endPoint = new THREE.Vector3(...endTuple)
      const direction = endPoint.clone().sub(startPoint)
      const length = direction.length()
      const geometry = new THREE.ExtrudeGeometry(profileShape, { depth: length, bevelEnabled: false, curveSegments: 8 })
      geometry.translate(0, 0, -length / 2)
      const mesh = new THREE.Mesh(geometry, profileMaterial)
      mesh.castShadow = true
      mesh.receiveShadow = true
      const group = new THREE.Group()
      group.position.copy(startPoint.add(endPoint).multiplyScalar(0.5))
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize())
      group.add(mesh)
      parent.add(group)
      // 원래 분해 방향을 크게 키워 화면 밖에서 날아오게 한다.
      const offset = new THREE.Vector3(...explodedOffset).multiplyScalar(3.4 + random() * 1.6)
      offset.y += 120 + random() * 160
      const [timingStart, timingSpread] = timing
      registerPart(group, offset, timingStart + random() * timingSpread, 0.15 + random() * 0.05)
    }

    // 바깥 프레임(고정)
    const FRAME: [number, number] = [0.03, 0.15]
    addProfile(model, [-200, 10, 150], [200, 10, 150], [-90, -55, 40], FRAME)
    addProfile(model, [-200, 10, -150], [200, 10, -150], [90, -55, -40], FRAME)
    addProfile(model, [-200, 10, -150], [-200, 10, 150], [-75, -55, -80], FRAME)
    addProfile(model, [200, 10, -150], [200, 10, 150], [75, -55, 80], FRAME)
    addProfile(model, [-145, 420, 100], [145, 420, 100], [-80, 90, 60], FRAME)
    addProfile(model, [-145, 420, -100], [145, 420, -100], [80, 90, -60], FRAME)
    addProfile(model, [-145, 420, -100], [-145, 420, 100], [-80, 125, -60], FRAME)
    addProfile(model, [145, 420, -100], [145, 420, 100], [80, 125, 60], FRAME)
    addProfile(model, [-200, 10, 150], [-145, 420, 100], [-110, 30, 80], FRAME)
    addProfile(model, [200, 10, 150], [145, 420, 100], [110, 30, 80], FRAME)
    addProfile(model, [-200, 10, -150], [-145, 420, -100], [-110, 30, -80], FRAME)
    addProfile(model, [200, 10, -150], [145, 420, -100], [110, 30, -80], FRAME)

    // 그네 몸체(흔들리는 부분)
    const SWING: [number, number] = [0.22, 0.12]
    addProfile(swing, [-120, 300, 85], [120, 300, 85], [-80, 90, 45], SWING)
    addProfile(swing, [-120, 300, -85], [120, 300, -85], [80, 90, -45], SWING)
    addProfile(swing, [-120, 300, -85], [-120, 300, 85], [-80, 115, -45], SWING)
    addProfile(swing, [120, 300, -85], [120, 300, 85], [80, 115, 45], SWING)
    addProfile(swing, [-120, 80, 85], [120, 80, 85], [-80, -55, 45], SWING)
    addProfile(swing, [-120, 80, -85], [120, 80, -85], [80, -55, -45], SWING)
    addProfile(swing, [-120, 80, -85], [-120, 80, 85], [-80, -35, -45], SWING)
    addProfile(swing, [120, 80, -85], [120, 80, 85], [80, -35, 45], SWING)
    addProfile(swing, [-120, 80, 85], [-120, 300, 85], [-90, 35, 60], SWING)
    addProfile(swing, [120, 80, 85], [120, 300, 85], [90, 35, 60], SWING)
    addProfile(swing, [-120, 80, -85], [-120, 300, -85], [-90, 35, -60], SWING)
    addProfile(swing, [120, 80, -85], [120, 300, -85], [90, 35, -60], SWING)
    // 그네 줄(행어)
    addProfile(swing, [-65, 300, 80], [-65, 420, 80], [-70, 50, 60], SWING)
    addProfile(swing, [65, 300, 80], [65, 420, 80], [70, 50, 60], SWING)
    addProfile(swing, [-65, 300, -80], [-65, 420, -80], [-70, 50, -60], SWING)
    addProfile(swing, [65, 300, -80], [65, 420, -80], [70, 50, -60], SWING)

    // 프레임 하드웨어: 코너 브래킷, 베어링 커버, 축, 전원 케이블
    const frameHardware = new THREE.Group()
    model.add(frameHardware)
    const outerBrackets: [[number, number, number], [number, number, number]][] = [
      [[24, 5, 24], [-190, 15, 140]], [[24, 5, 24], [190, 15, 140]], [[24, 5, 24], [-190, 15, -140]], [[24, 5, 24], [190, 15, -140]],
      [[16, 5, 16], [-135, 418, 90]], [[16, 5, 16], [135, 418, 90]], [[16, 5, 16], [-135, 418, -90]], [[16, 5, 16], [135, 418, -90]],
    ]
    outerBrackets.forEach(([dimensions, position]) => addBox(frameHardware, dimensions, position, bracketMaterial))
    for (const x of [-145, 145]) {
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 38, 28), coverMaterial)
      cover.rotation.z = Math.PI / 2
      cover.position.set(x, PIVOT_Y, 0)
      cover.castShadow = true
      frameHardware.add(cover)
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 290, 20), bracketMaterial)
    axle.rotation.z = Math.PI / 2
    axle.position.set(0, PIVOT_Y, 0)
    axle.castShadow = true
    frameHardware.add(axle)
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(150, 414, -20), new THREE.Vector3(175, 470, -60), new THREE.Vector3(235, 470, -120),
      new THREE.Vector3(262, 360, -150), new THREE.Vector3(278, 205, -150), new THREE.Vector3(300, 60, -148),
      new THREE.Vector3(360, 12, -145), new THREE.Vector3(445, 8, -130),
    ])
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 120, 4, 10, false), cableMaterial)
    cable.castShadow = true
    frameHardware.add(cable)

    // 그네 하드웨어: 상판, 하단 브래킷
    const swingHardware = new THREE.Group()
    swing.add(swingHardware)
    addBox(swingHardware, [150, 4, 176], [0, 422, 0], bracketMaterial)
    for (const [x, z] of [[-115, 80], [115, 80], [-115, -80], [115, -80]]) addBox(swingHardware, [14, 4, 14], [x, 80, z], bracketMaterial)

    // 바닥 전자부
    const electronicsGroup = new THREE.Group()
    model.add(electronicsGroup)
    addBox(electronicsGroup, [68.6, 1.6, 53.4], [-20, 24, 0], boardMaterial)
    addBox(electronicsGroup, [35, 5, 13], [-20, 28, -5], boardPartMaterial)
    addBox(electronicsGroup, [14, 4, 10], [-40, 27, 16], boardPartMaterial)
    addBox(electronicsGroup, [12, 4, 10], [4, 27, -17], boardPartMaterial)
    for (let pin = 0; pin < 8; pin += 1) {
      addBox(electronicsGroup, [2, 8, 2], [-44 + pin * 6.8, 28, 26], pinMaterial)
      addBox(electronicsGroup, [2, 8, 2], [-44 + pin * 6.8, 28, -26], pinMaterial)
    }
    registerPart(electronicsGroup, new THREE.Vector3(-260, 420, 160), 0.36, 0.12)

    // LED 링 (그네 상단)
    const ledGroup = new THREE.Group()
    swing.add(ledGroup)
    addBox(ledGroup, [240, 1.2, 10], [0, 295, 85], bracketMaterial)
    addBox(ledGroup, [240, 1.2, 10], [0, 295, -85], bracketMaterial)
    addBox(ledGroup, [10, 1.2, 170], [120, 295, 0], bracketMaterial)
    addBox(ledGroup, [10, 1.2, 170], [-120, 295, 0], bracketMaterial)
    const ledGlowTexture = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,214,150,0.6)')
    const ledEntries: { material: THREE.MeshStandardMaterial; glow: THREE.SpriteMaterial }[] = []
    const ledCount = 60
    for (let index = 0; index < ledCount; index += 1) {
      const t = (index % 15) / 15
      const position: [number, number, number] =
        index < 15 ? [-120 + t * 240, 293, 85]
          : index < 30 ? [120, 293, 85 - t * 170]
            : index < 45 ? [120 - t * 240, 293, -85]
              : [-120, 293, -85 + t * 170]
      const material = new THREE.MeshStandardMaterial({ color: 0xfff0d7, emissive: 0xffa53a, emissiveIntensity: 0.05, roughness: 0.26, metalness: 0.05 })
      addBox(ledGroup, [4.2, 1.5, 4.2], position, material)
      const glow = new THREE.SpriteMaterial({ map: ledGlowTexture, color: 0xffc16a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
      const sprite = new THREE.Sprite(glow)
      sprite.position.set(position[0], position[1] - 2, position[2])
      sprite.scale.set(18, 18, 1)
      ledGroup.add(sprite)
      ledEntries.push({ material, glow })
    }
    registerPart(ledGroup, new THREE.Vector3(0, 260, 120), 0.42, 0.12)

    // 햇님 (그네에 매달린 몸체)
    const sunGroup = new THREE.Group()
    sunGroup.position.set(0, 190, 0)
    swing.add(sunGroup)
    const sunMaterial = new THREE.MeshStandardMaterial({ color: 0xffbf3a, emissive: 0xff8a1f, emissiveIntensity: 0.08, roughness: 0.5, metalness: 0, envMapIntensity: 0.4, toneMapped: false })
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(56, 48, 32), sunMaterial)
    sunCore.castShadow = true
    sunGroup.add(sunCore)
    const haloMaterial = new THREE.MeshStandardMaterial({ color: 0x99d1fa, emissive: 0x336ca5, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.2 })
    const halo = new THREE.Mesh(new THREE.TorusGeometry(76, 2.4, 12, 96), haloMaterial)
    halo.rotation.set(0.35, 0, -0.32)
    sunGroup.add(halo)
    // 햇살 조각: 몸체 둘레의 작은 삼각뿔
    const rayMaterial = new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0xff8a1f, emissiveIntensity: 0.08, roughness: 0.5, envMapIntensity: 0.4, toneMapped: false })
    const rays = new THREE.Group()
    sunGroup.add(rays)
    const RAY_COUNT = 12
    for (let index = 0; index < RAY_COUNT; index += 1) {
      const angle = (index / RAY_COUNT) * Math.PI * 2
      const ray = new THREE.Mesh(new THREE.ConeGeometry(7, 16, 4), rayMaterial)
      ray.position.set(Math.cos(angle) * 66, Math.sin(angle) * 66, 0)
      ray.rotation.z = angle - Math.PI / 2
      ray.castShadow = true
      rays.add(ray)
    }
    // 햇님 매달기 줄 (상단 LED 링 → 햇님)
    for (const x of [-26, 26]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 50, 8), ropeMaterial)
      rope.position.set(x, 270, 0)
      swing.add(rope)
    }
    const sunGlowTexture = createGlowTexture('rgba(255,236,190,0.95)', 'rgba(255,190,90,0.42)')
    const sunGlowMaterial = new THREE.SpriteMaterial({ map: sunGlowTexture, transparent: true, opacity: 0, depthWrite: false })
    const sunGlow = new THREE.Sprite(sunGlowMaterial)
    sunGlow.scale.set(380, 380, 1)
    sunGlow.position.set(0, 190, 0)
    swing.add(sunGlow)
    const sunLight = new THREE.PointLight(0xffb347, 0, 700, 1.2)
    sunLight.position.set(0, 190, 0)
    swing.add(sunLight)

    // 배선
    const wireColors = [0xfd8da2, 0x336ca5, 0xf3cb69]
    const wirePaths = [
      [[-20, 164, 0], [-60, 170, 35], [-95, 205, 72], [-95, 270, 75], [-55, 293, 75], [0, 293, 75]],
      [[-18, 164, 4], [-58, 174, 42], [-88, 218, 78], [-65, 293, 80], [0, 293, 80], [68, 293, 80]],
      [[-22, 164, -4], [-62, 170, -32], [-97, 208, -70], [-95, 270, -75], [-55, 293, -75], [0, 293, -75]],
    ]
    const wires = wirePaths.map((points, index) => {
      const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...(point as [number, number, number]))))
      const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(96))
      geometry.setDrawRange(0, 0)
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: wireColors[index] }))
      line.frustumCulled = false
      swing.add(line)
      return { line, pointCount: 97 }
    })

    // ---------- 스크롤 / 애니메이션 ----------
    const sectionProgress = () => {
      const bounds = section.getBoundingClientRect()
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0
      const scrollable = Math.max(1, bounds.height - stage.clientHeight)
      return clamp01((stickyTop - bounds.top) / scrollable)
    }
    const toAnimation = (raw: number) => clamp01(raw / ANIM_END)
    const isTransitioning = () => document.documentElement.classList.contains(TRANSITION_CLASS)

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let rawProgress = sectionProgress()
    let targetProgress = toAnimation(rawProgress)
    let currentProgress = targetProgress
    // 이미 섹션 끝을 지나 있으면(새로고침 등) 다시 위로 올라올 때까지 전환을 걸지 않는다.
    let exitArmed = rawProgress < ANIM_END
    let elapsed = 0
    let swingAmplitude = 0
    let swingPhase = 0
    let animationFrame = 0
    let isVisible = false
    let isDragging = false
    let previousPointerY = 0
    let lastStep = -1
    const clock = new THREE.Clock()
    const SWING_MAX = THREE.MathUtils.degToRad(7.5)
    const SWING_PERIOD = 2.1
    const shapeElements = shapeRefs.current

    const updateCamera = (progress: number) => {
      const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2)
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * camera.aspect)
      const narrowHalfFov = Math.min(verticalHalfFov, horizontalHalfFov)
      const pullBack = THREE.MathUtils.lerp(1.28, 1, smoothstep(progress / 0.45))
      const distance = (450 / Math.sin(narrowHalfFov) / 1.04) * pullBack
      const azimuth = THREE.MathUtils.lerp(0.82, 0.38, progress)
      const elevation = THREE.MathUtils.lerp(0.34, 0.2, progress)
      const target = new THREE.Vector3(0, 225, 0)
      camera.position.set(
        target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
        target.y + Math.sin(elevation) * distance,
        target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
      )
      camera.lookAt(target)
    }

    const updateShapes = (progress: number) => {
      const burst = clamp01(progress / 0.34)
      SHAPES.forEach((shape, index) => {
        const element = shapeElements[index]
        if (!element) return
        const local = clamp01(burst * (0.7 + shape.speed * 0.6))
        const scale = 1 + 3 * local
        const rotate = shape.rotate + shape.dir * 720 * local
        element.style.transform = `scale(${scale}) rotate(${rotate}deg)`
        element.style.opacity = String((1 - burst) * 0.9)
        element.style.visibility = burst >= 1 ? 'hidden' : 'visible'
      })
    }

    const renderFrame = () => {
      animationFrame = 0
      if (!isVisible) return
      animationFrame = window.requestAnimationFrame(renderFrame)

      const delta = Math.min(clock.getDelta(), 0.05)
      const reduced = reducedMotion.matches
      if (reduced) currentProgress = targetProgress
      else currentProgress += (targetProgress - currentProgress) * Math.min(1, delta * 7)
      elapsed += delta
      const p = currentProgress

      // 부품 비행: 회전하며 제자리로
      parts.forEach((part) => {
        const t = smoothstep(range(p, part.start, part.duration))
        part.object.position.lerpVectors(part.explodedPosition, part.assembledPosition, t)
        part.object.quaternion.slerpQuaternions(part.startQuaternion, part.assembledQuaternion, t)
      })
      const frameReady = smoothstep(range(p, 0.08, 0.22))
      frameHardware.scale.setScalar(Math.max(0.001, frameReady))
      swingHardware.scale.setScalar(Math.max(0.001, smoothstep(range(p, 0.3, 0.16))))

      // 햇님 장착: 위에서 떨어지며 튕기듯 커짐
      const sunIn = range(p, 0.46, 0.12)
      const sunScale = Math.max(0.001, easeOutBack(sunIn))
      sunGroup.scale.setScalar(sunScale)
      sunGroup.position.y = 190 + 300 * (1 - smoothstep(sunIn))
      sunGroup.rotation.y = (1 - smoothstep(sunIn)) * Math.PI * 2
      halo.rotation.z = -0.32 + (reduced ? 0 : elapsed * 0.35)
      rays.rotation.z = reduced ? 0 : elapsed * 0.25

      const wireProgress = smoothstep(range(p, 0.56, 0.08))
      wires.forEach(({ line, pointCount }) => line.geometry.setDrawRange(0, Math.floor(pointCount * wireProgress)))

      const light = smoothstep(range(p, 0.6, 0.12))
      sunMaterial.emissiveIntensity = 0.08 + light * 0.5
      rayMaterial.emissiveIntensity = 0.08 + light * 0.45
      haloMaterial.emissiveIntensity = 0.25 + light * 0.6
      sunGlowMaterial.opacity = light * 0.7 * Math.min(1, sunScale)
      sunLight.intensity = light * 1.6
      ledEntries.forEach(({ material, glow }, index) => {
        const chasePosition = (elapsed * 22) % ledCount
        const distanceToChase = Math.min(Math.abs(index - chasePosition), ledCount - Math.abs(index - chasePosition))
        const chase = Math.max(0, 1 - distanceToChase / 11)
        const breathing = reduced ? 0.72 : 0.62 + 0.2 * Math.sin(elapsed * 2.2)
        const intensity = light * (0.32 + chase * breathing)
        material.emissiveIntensity = 0.05 + intensity * 2.3
        glow.opacity = intensity * 0.72
      })

      // 그네: 켜진 뒤 흔들리다가 끝에 가까워지면 잦아들어 멈춤
      const swingTarget = reduced ? 0 : smoothstep(range(p, 0.64, 0.07)) * (1 - smoothstep(range(p, 0.84, 0.13)))
      const easeRate = swingTarget < swingAmplitude ? 1.5 : 2.6
      swingAmplitude += (swingTarget - swingAmplitude) * (1 - Math.exp(-delta * easeRate))
      if (swingAmplitude < 0.0005 && swingTarget === 0) swingAmplitude = 0
      swingPhase += (delta * Math.PI * 2) / SWING_PERIOD
      swingPivot.rotation.x = SWING_MAX * swingAmplitude * Math.sin(swingPhase)

      updateShapes(p)
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`
      if (hintRef.current) hintRef.current.style.opacity = String(1 - clamp01(p / 0.04))
      if (nextHintRef.current) {
        const hold = smoothstep((rawProgress - ANIM_END) / 0.03) * (1 - smoothstep((rawProgress - EXIT_AT + 0.01) / 0.01))
        nextHintRef.current.style.opacity = String(hold)
      }

      let nextStep = 0
      STEPS.forEach((entry, index) => {
        if (p >= entry.at) nextStep = index
      })
      if (nextStep !== lastStep) {
        lastStep = nextStep
        setStep(nextStep)
      }

      updateCamera(p)
      renderer.render(scene, camera)
    }

    const startRendering = () => {
      if (isVisible && !animationFrame) animationFrame = window.requestAnimationFrame(renderFrame)
    }
    const stopRendering = () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame)
      animationFrame = 0
    }
    const updateProgress = () => {
      rawProgress = sectionProgress()
      targetProgress = toAnimation(rawProgress)
      startRendering()

      if (isTransitioning()) {
        // 전환 중 스크롤 이동이 끝난 위치를 기준으로 다시 무장 여부만 정한다.
        exitArmed = rawProgress < ANIM_END
        return
      }
      if (rawProgress < ANIM_END) exitArmed = true
      else if (exitArmed && rawProgress >= EXIT_AT) {
        exitArmed = false
        onExitRef.current?.()
      }
    }
    const resize = () => {
      const width = Math.max(1, stage.clientWidth)
      const height = Math.max(1, stage.clientHeight)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      updateCamera(currentProgress)
      rawProgress = sectionProgress()
      targetProgress = toAnimation(rawProgress)
      startRendering()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      isDragging = true
      previousPointerY = event.clientY
      stage.classList.add('is-dragging')
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!isDragging) return
      const deltaY = event.clientY - previousPointerY
      previousPointerY = event.clientY
      window.scrollBy(0, -deltaY)
    }
    const onPointerUp = () => {
      isDragging = false
      stage.classList.remove('is-dragging')
    }
    const onMotionChange = () => startRendering()

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(stage)
    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting
        if (isVisible) startRendering()
        else stopRendering()
      },
      { rootMargin: '120px 0px' },
    )
    intersectionObserver.observe(section)
    window.addEventListener('scroll', updateProgress, { passive: true })
    stage.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    reducedMotion.addEventListener('change', onMotionChange)
    resize()

    return () => {
      stopRendering()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      window.removeEventListener('scroll', updateProgress)
      stage.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      reducedMotion.removeEventListener('change', onMotionChange)
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite)) return
        object.geometry?.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material) => material.dispose())
      })
      ledGlowTexture.dispose()
      sunGlowTexture.dispose()
      environment.dispose()
      renderer.dispose()
    }
  }, [])

  return (
    <section className="sun-scene" id="prototype" ref={sectionRef} aria-labelledby="sun-scene-title">
      <div className="sun-stage" ref={stageRef}>
        <div className="sun-stage-shapes" aria-hidden="true">
          {SHAPES.map((shape, index) => (
            <span
              key={index}
              ref={(element) => {
                shapeRefs.current[index] = element
              }}
              className="sun-stage-shape"
              style={{ left: shape.left, top: shape.top, width: `${shape.size}vw` } as CSSProperties}
            >
              <svg viewBox="0 0 100 100">
                <polygon
                  points={shape.kind === 'tri' ? TRI : SQUARE}
                  fill={shape.color}
                  stroke={shape.color}
                  strokeWidth="12"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          ))}
        </div>
        <canvas
          className="sun-canvas"
          ref={canvasRef}
          aria-label="알루미늄 프로파일 부품이 날아와 조립되고, 햇님이 매달린 그네가 흔들리다 멈추는 3D 장면"
        />
        <div className="sun-heading">
          <p className="t-eyebrow">- PROTOTYPE 01 -</p>
          <h1 id="sun-scene-title" className="t-display">{PRODUCT.name}</h1>
          <p className="t-body sun-heading-concept">{PRODUCT.concept}</p>
        </div>
        <div className="section-tag sun-step-tag">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
          </svg>
          <span className="section-tag-label">{STEPS[step].label}</span>
          <span className="section-tag-sub">STEP {String(step + 1).padStart(2, '0')}</span>
        </div>
        <div className="sun-hint sun-hint-next" ref={nextHintRef} aria-hidden="true">
          <span>더 내리면 햇님 페이지로</span>
          <i />
        </div>
        <div className="sun-hint" ref={hintRef} aria-hidden="true">
          <span>스크롤해서 조립하기</span>
          <i />
        </div>
        <div className="sun-progress" aria-hidden="true">
          <ol>
            {STEPS.map((entry, index) => (
              <li key={entry.label} className={index === step ? 'is-active' : index < step ? 'is-done' : ''}>
                <span />
                {entry.label}
              </li>
            ))}
          </ol>
          <div className="sun-progress-bar">
            <span ref={progressRef} />
          </div>
        </div>
      </div>
    </section>
  )
}
