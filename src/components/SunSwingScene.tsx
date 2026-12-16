import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import { PRODUCT } from '../product'
import { ANIM_END, STOP_AT } from '../lib/sunScroll'

/*
 * 스크롤 진행도(0→1)에 따라
 *   프로파일이 회전하며 날아와 A자 프레임 조립 → 상자 조립 → 햇님 장착 → 점등 → 끝에서 멈춤
 *   상자는 조립되는 동안 점점 크게 흔들리다가, 점등부터 잦아들어 멈춘다.
 *   조립이 중간쯤 오면 상자 속 세계의 체슬링들이 걸어와 램프 둘레에 모인다.
 *   섬뜩이 하나는 다른 체슬링이 다 모인 뒤 슬금슬금 램프 앞 중앙에 와서 멈춰 섰다가, 점등 뒤 화면 아래쪽 밖으로 사라진다.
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
  { at: 0.18, label: '프레임 조립' },
  { at: 0.3, label: '상자 조립' },
  { at: 0.46, label: '햇님 장착' },
  { at: 0.6, label: '점등' },
  { at: 0.93, label: '정지' },
]
const LIGHT_AT = 0.6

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

export function SunSwingScene() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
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
    // 실제 제품: 2020 알루미늄 프로파일 A자 그네 프레임 + 가운데에 매달린 상자(케이지).
    // 상자 안에는 햇님이 매달려 있다. (전자부·배선은 보여 주지 않는다)
    const random = seededRandom(20261211)
    const model = new THREE.Group()
    scene.add(model)
    const parts: FlyingPart[] = []
    const profileShape = profile2020Shape()
    const blackMaterial = new THREE.MeshStandardMaterial({ color: 0x1d2025, metalness: 0.2, roughness: 0.55 })
    const domeMaterial = new THREE.MeshStandardMaterial({ color: 0x9a9fa6, metalness: 0.1, roughness: 0.6 })

    // 그네: 윗보(0, PIVOT_Y, 0)를 축으로 상자가 앞뒤(x축 회전)로 흔들린다.
    const PIVOT_Y = 410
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

    /** 프로파일 한 줄. double을 주면 그 방향으로 두 줄을 붙여 2040처럼 만든다. */
    const addProfile = (
      parent: THREE.Object3D,
      startTuple: [number, number, number],
      endTuple: [number, number, number],
      explodedOffset: [number, number, number],
      timing: [number, number],
      double?: [number, number, number],
    ) => {
      const startPoint = new THREE.Vector3(...startTuple)
      const endPoint = new THREE.Vector3(...endTuple)
      const direction = endPoint.clone().sub(startPoint)
      const length = direction.length()
      const geometry = new THREE.ExtrudeGeometry(profileShape, { depth: length, bevelEnabled: false, curveSegments: 8 })
      geometry.translate(0, 0, -length / 2)
      const group = new THREE.Group()
      group.position.copy(startPoint.add(endPoint).multiplyScalar(0.5))
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize())
      const offsets = double
        ? [1, -1].map((sign) => new THREE.Vector3(...double).multiplyScalar(sign * 10).applyQuaternion(group.quaternion.clone().invert()))
        : [new THREE.Vector3()]
      offsets.forEach((offset) => {
        const mesh = new THREE.Mesh(geometry, profileMaterial)
        mesh.position.copy(offset)
        mesh.castShadow = true
        mesh.receiveShadow = true
        group.add(mesh)
      })
      parent.add(group)
      // 원래 분해 방향을 크게 키워 화면 밖에서 날아오게 한다.
      const offset = new THREE.Vector3(...explodedOffset).multiplyScalar(3.4 + random() * 1.6)
      offset.y += 120 + random() * 160
      const [timingStart, timingSpread] = timing
      registerPart(group, offset, timingStart + random() * timingSpread, 0.15 + random() * 0.05)
    }

    // 바깥 프레임(고정): 바닥 사각틀 + 양 끝 A자 다리(2040) + 윗보(2040)
    const FRAME: [number, number] = [0.03, 0.15]
    addProfile(model, [-180, 10, 150], [180, 10, 150], [-90, -55, 60], FRAME)
    addProfile(model, [-180, 10, -150], [180, 10, -150], [90, -55, -60], FRAME)
    addProfile(model, [-160, 10, -140], [-160, 10, 140], [-90, -55, -40], FRAME)
    addProfile(model, [160, 10, -140], [160, 10, 140], [90, -55, 40], FRAME)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addProfile(model, [sx * 160, 20, sz * 150], [sx * 160, 392, sz * 14], [sx * 110, 30, sz * 90], FRAME, [1, 0, 0])
      }
    }
    addProfile(model, [-188, 410, 0], [188, 410, 0], [0, 130, 70], FRAME, [0, 0, 1])

    // 프레임 하드웨어: 바닥 모서리 검은 브래킷, 윗보 양 끝 흰 캡과 회색 돔
    const frameHardware = new THREE.Group()
    model.add(frameHardware)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const gusset = addBox(frameHardware, [8, 34, 34], [sx * 160, 34, sz * 128], blackMaterial)
        gusset.rotation.x = sz * 0.6
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(33, 33, 54, 32), coverMaterial)
      cap.rotation.z = Math.PI / 2
      cap.position.set(sx * 166, 404, 0)
      cap.castShadow = true
      frameHardware.add(cap)
      const dome = new THREE.Mesh(new THREE.SphereGeometry(24, 28, 16), domeMaterial)
      dome.scale.set(0.55, 1, 1)
      dome.position.set(sx * 194, 404, 0)
      dome.castShadow = true
      frameHardware.add(dome)
    }

    // 매달린 상자(흔들리는 부분): 가운데 행어 2줄 → 윗면 가로대 → 사각 케이지(윗면은 두 겹)
    const SWING: [number, number] = [0.22, 0.12]
    addProfile(swing, [0, 400, 0], [0, 272, 0], [0, 140, 30], SWING, [1, 0, 0])
    addProfile(swing, [-85, 262, 0], [85, 262, 0], [0, 110, 40], SWING)
    const CAGE_X = 85
    const CAGE_Z = 70
    for (const y of [262, 242, 92]) {
      const lift = y > 200 ? 90 : -55
      addProfile(swing, [-CAGE_X - 10, y, CAGE_Z], [CAGE_X + 10, y, CAGE_Z], [-60, lift, 70], SWING)
      addProfile(swing, [-CAGE_X - 10, y, -CAGE_Z], [CAGE_X + 10, y, -CAGE_Z], [60, lift, -70], SWING)
      addProfile(swing, [-CAGE_X, y, -CAGE_Z + 10], [-CAGE_X, y, CAGE_Z - 10], [-90, lift, -30], SWING)
      addProfile(swing, [CAGE_X, y, -CAGE_Z + 10], [CAGE_X, y, CAGE_Z - 10], [90, lift, 30], SWING)
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addProfile(swing, [sx * CAGE_X, 102, sz * CAGE_Z], [sx * CAGE_X, 232, sz * CAGE_Z], [sx * 90, 30, sz * 70], SWING)
      }
    }

    // 햇님: 상자 윗면 가로대에 줄로 매달려 상자 안에 들어간다.
    // 상자(아래 테두리 y 92 ~ 위 테두리 y 242)의 정중앙
    const SUN_Y = 167
    const SUN_SCALE = 0.78
    const sunGroup = new THREE.Group()
    sunGroup.position.set(0, SUN_Y, 0)
    swing.add(sunGroup)
    const sunBody = new THREE.Group()
    sunBody.scale.setScalar(SUN_SCALE)
    sunGroup.add(sunBody)
    const sunMaterial = new THREE.MeshStandardMaterial({ color: 0xffbf3a, emissive: 0xff8a1f, emissiveIntensity: 0.08, roughness: 0.5, metalness: 0, envMapIntensity: 0.4, toneMapped: false })
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(56, 48, 32), sunMaterial)
    sunCore.castShadow = true
    sunBody.add(sunCore)
    // 햇살 조각: 몸체 둘레의 작은 삼각뿔
    const rayMaterial = new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0xff8a1f, emissiveIntensity: 0.08, roughness: 0.5, envMapIntensity: 0.4, toneMapped: false })
    const rays = new THREE.Group()
    sunBody.add(rays)
    const RAY_COUNT = 12
    for (let index = 0; index < RAY_COUNT; index += 1) {
      const angle = (index / RAY_COUNT) * Math.PI * 2
      const ray = new THREE.Mesh(new THREE.ConeGeometry(7, 16, 4), rayMaterial)
      ray.position.set(Math.cos(angle) * 66, Math.sin(angle) * 66, 0)
      ray.rotation.z = angle - Math.PI / 2
      ray.castShadow = true
      rays.add(ray)
    }
    // 매달기 줄 (윗면 가로대 → 햇님 정수리)
    const sunTop = SUN_Y + 56 * SUN_SCALE
    const ropeTop = 252
    const ropes = new THREE.Group()
    swing.add(ropes)
    for (const x of [-18, 18]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, ropeTop - sunTop + 4, 8), ropeMaterial)
      rope.position.set(x, (ropeTop + sunTop) / 2, 0)
      ropes.add(rope)
    }
    const sunGlowTexture = createGlowTexture('rgba(255,236,190,0.95)', 'rgba(255,190,90,0.42)')
    const sunGlowMaterial = new THREE.SpriteMaterial({ map: sunGlowTexture, transparent: true, opacity: 0, depthWrite: false })
    const sunGlow = new THREE.Sprite(sunGlowMaterial)
    sunGlow.scale.set(280, 280, 1)
    sunGlow.position.set(0, SUN_Y, 0)
    swing.add(sunGlow)
    const sunLight = new THREE.PointLight(0xffb347, 0, 700, 1.2)
    sunLight.position.set(0, SUN_Y, 0)
    swing.add(sunLight)

    // 체슬링들: 상자 속 세계의 체슬링과 같은 모양. 조립 중간부터 걸어와 램프 둘레에 모인다.
    const pawnProfile = [
      [0, 0], [17, 0], [17, 4], [13, 6], [10, 9], [7, 14], [5.5, 24], [9.5, 27], [9.5, 30], [0, 30],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const pawnBodyGeometry = new THREE.LatheGeometry(pawnProfile, 24)
    const pawnHeadGeometry = new THREE.SphereGeometry(8.5, 20, 14)
    const PAWN_COLORS = [0x3d4fa8, 0xd9853b, 0xc0504d, 0x4f9fd6, 0x7a5bb5, 0xe2b13c, 0x3f8f6b, 0xe07a9a]
    const pawnMaterials = PAWN_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, envMapIntensity: 0.35 }))
    type Pawn = { object: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; start: number; seed: number }
    const pawns: Pawn[] = []
    const PAWN_COUNT = 14
    // 카메라 쪽(앞 오른쪽)은 비워 두어 램프를 가리지 않게 한다.
    const CAMERA_SIDE = 0.8
    for (let index = 0; index < PAWN_COUNT; index += 1) {
      let angle = 0
      for (let tries = 0; tries < 20; tries += 1) {
        angle = (index / PAWN_COUNT) * Math.PI * 2 + (random() - 0.5) * 0.5
        const gap = Math.abs(Math.atan2(Math.sin(angle - CAMERA_SIDE), Math.cos(angle - CAMERA_SIDE)))
        if (gap > 0.75) break
        angle += 1.2
      }
      const radius = 255 + random() * 75
      const to = new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
      const far = 950 + random() * 350
      const from = new THREE.Vector3(Math.sin(angle) * far, 0, Math.cos(angle) * far)
      const object = new THREE.Group()
      const material = pawnMaterials[index % pawnMaterials.length]
      const body = new THREE.Mesh(pawnBodyGeometry, material)
      body.castShadow = true
      object.add(body)
      const head = new THREE.Mesh(pawnHeadGeometry, material)
      head.position.y = 37
      head.castShadow = true
      object.add(head)
      object.scale.setScalar(0.9 + random() * 0.25)
      object.position.copy(from)
      object.visible = false
      model.add(object)
      pawns.push({ object, from, to, start: 0.3 + random() * 0.08, seed: random() * Math.PI * 2 })
    }

    // 섬뜩이: 광택 있는 낮은 채도의 적갈색 체슬링. 화면 왼쪽 아래 밖에서 가장 늦게 슬금슬금 다가와 램프 앞 중앙에 멈춰
    // 정면을 바라보고, 점등 뒤 슬금슬금 화면 아래쪽 밖으로 사라진다.
    // 화난 눈매와 작은 동공은 몸과 거의 같은 색이라 자세히 봐야 보인다.
    const eerieMaterial = new THREE.MeshPhysicalMaterial({ color: 0x382a26, roughness: 0.32, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.35 })
    const eerieEyeMaterial = new THREE.MeshStandardMaterial({ color: 0x5e4a44, roughness: 0.45 })
    const eeriePupilMaterial = new THREE.MeshStandardMaterial({ color: 0x100503, roughness: 0.3 })
    const eerie = new THREE.Group()
    const eerieBody = new THREE.Mesh(pawnBodyGeometry, eerieMaterial)
    eerieBody.castShadow = true
    eerie.add(eerieBody)
    const eerieHead = new THREE.Mesh(pawnHeadGeometry, eerieMaterial)
    eerieHead.position.y = 37
    eerieHead.castShadow = true
    eerie.add(eerieHead)
    const eyeGeometry = new THREE.SphereGeometry(1, 14, 10)
    // 화난 눈매: 안쪽 끝이 처지도록 기울인 가는 눈 + 그 위에 더 기운 눈썹, 작은 동공은 정면을 본다.
    const eerieBrowMaterial = new THREE.MeshStandardMaterial({ color: 0x1c0a07, roughness: 0.4 })
    ;[-1, 1].forEach((side) => {
      const yaw = side * 0.34
      const eye = new THREE.Mesh(eyeGeometry, eerieEyeMaterial)
      eye.scale.set(2, 0.62, 0.5)
      eye.position.set(Math.sin(yaw) * 8.1, 36.4, Math.cos(yaw) * 8.1)
      eye.rotation.set(0, yaw, side * 0.38)
      eerie.add(eye)
      const pupil = new THREE.Mesh(eyeGeometry, eeriePupilMaterial)
      pupil.scale.set(0.38, 0.38, 0.3)
      pupil.position.set(Math.sin(yaw) * 8.5, 36.3, Math.cos(yaw) * 8.5)
      eerie.add(pupil)
      const brow = new THREE.Mesh(eyeGeometry, eerieBrowMaterial)
      brow.scale.set(2.3, 0.32, 0.4)
      brow.position.set(Math.sin(yaw * 0.92) * 8.05, 38.6, Math.cos(yaw * 0.92) * 8.05)
      brow.rotation.set(-0.25, yaw, side * 0.55)
      eerie.add(brow)
    })
    eerie.scale.setScalar(0.85)
    eerie.visible = false
    model.add(eerie)
    const EERIE_AZIMUTH = THREE.MathUtils.lerp(1.0, 0.62, 0.5)
    const eerieFacing = new THREE.Vector3(Math.sin(EERIE_AZIMUTH), 0, Math.cos(EERIE_AZIMUTH))
    const eerieSide = new THREE.Vector3(Math.cos(EERIE_AZIMUTH), 0, -Math.sin(EERIE_AZIMUTH))
    const eerieStop = eerieFacing.clone().multiplyScalar(250)
    const eerieOff = eerieStop.clone().addScaledVector(eerieSide, -520).addScaledVector(eerieFacing, 380)
    // 퇴장은 동선이 가장 짧은 화면 아래쪽(카메라 쪽)으로
    const eerieExit = eerieStop.clone().addScaledVector(eerieFacing, 460)
    const yawOf = (x: number, z: number) => Math.atan2(x, z)
    const turnYaw = (from: number, to: number, t: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t
    const eerieInYaw = yawOf(eerieStop.x - eerieOff.x, eerieStop.z - eerieOff.z)
    const eerieOutYaw = yawOf(eerieFacing.x, eerieFacing.z)

    // ---------- 스크롤 / 애니메이션 ----------
    const sectionProgress = () => {
      const bounds = section.getBoundingClientRect()
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0
      const scrollable = Math.max(1, bounds.height - stage.clientHeight)
      return clamp01((stickyTop - bounds.top) / scrollable)
    }
    const toAnimation = (raw: number) => clamp01(raw / ANIM_END)

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let rawProgress = sectionProgress()
    let targetProgress = toAnimation(rawProgress)
    let currentProgress = targetProgress
    let elapsed = 0
    let swingAmplitude = 0
    let swingPhase = 0
    let animationFrame = 0
    let isVisible = false
    let isDragging = false
    let previousPointerY = 0
    let lastStep = -1
    const clock = new THREE.Clock()
    const SWING_MAX = THREE.MathUtils.degToRad(15)
    const shapeElements = shapeRefs.current

    const updateCamera = (progress: number) => {
      const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2)
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * camera.aspect)
      const narrowHalfFov = Math.min(verticalHalfFov, horizontalHalfFov)
      const pullBack = THREE.MathUtils.lerp(1.28, 1, smoothstep(progress / 0.45))
      const distance = (450 / Math.sin(narrowHalfFov) / 1.04) * pullBack
      const azimuth = THREE.MathUtils.lerp(1.0, 0.62, progress)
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

      // 햇님 장착: 상자 정중앙의 한 점에서 통통 튀듯 커지며 생겨난다
      const sunIn = range(p, 0.46, 0.12)
      const sunScale = Math.max(0.001, easeOutBack(sunIn))
      sunGroup.scale.setScalar(sunScale)
      sunGroup.rotation.y = (1 - smoothstep(sunIn)) * Math.PI
      ropes.scale.set(1, Math.max(0.001, smoothstep(range(p, 0.54, 0.05))), 1)
      ropes.position.y = (1 - ropes.scale.y) * ropeTop
      rays.rotation.z = reduced ? 0 : elapsed * 0.25

      const light = smoothstep(range(p, LIGHT_AT, 0.12))
      sunMaterial.emissiveIntensity = 0.08 + light * 0.5
      rayMaterial.emissiveIntensity = 0.08 + light * 0.45
      sunGlowMaterial.opacity = light * 0.6 * Math.min(1, sunScale)
      sunLight.intensity = light * 1.6

      // 체슬링들: 통통 튀며 걸어와 램프를 바라보고, 불이 켜지면 제자리에서 폴짝 뛴다.
      pawns.forEach(({ object, from, to, start, seed }) => {
        const walk = smoothstep(range(p, start, 0.22))
        object.visible = walk > 0
        object.position.lerpVectors(from, to, walk)
        const moving = walk > 0 && walk < 1
        const step = reduced ? 0 : Math.abs(Math.sin(elapsed * 9 + seed))
        const cheer = reduced ? 0 : light * Math.max(0, Math.sin(elapsed * 4.5 + seed)) * 10
        object.position.y = (moving ? step * 9 : 0) + (walk >= 1 ? cheer : 0)
        object.rotation.y = Math.atan2(-object.position.x, -object.position.z)
        object.rotation.z = moving ? Math.sin(elapsed * 9 + seed) * 0.12 : 0
      })
      // 섬뜩이: 다른 체슬링이 다 모인 뒤 0.46~0.6 슬금슬금 다가와 멈춤 → 정면 응시 → 0.66~0.84 슬금슬금 아래로 퇴장
      // 슬금슬금: 튀지 않고 몸을 살짝 숙인 채, 멈칫멈칫 끊어 가며 천천히 움직인다.
      {
        const creep = (t: number, steps: number) => {
          const c = clamp01(t)
          return reduced ? smoothstep(c) : c - Math.sin(c * Math.PI * 2 * steps) / (Math.PI * 2 * steps)
        }
        const inT = range(p, 0.46, 0.14)
        const outT = range(p, 0.66, 0.18)
        const walkIn = creep(inT, 5)
        const walkOut = creep(outT, 4)
        eerie.visible = inT > 0 && outT < 1
        if (outT > 0) eerie.position.lerpVectors(eerieStop, eerieExit, walkOut)
        else eerie.position.lerpVectors(eerieOff, eerieStop, walkIn)
        eerie.position.y = 0
        const moving = (inT > 0 && inT < 1) || (outT > 0 && outT < 1)
        eerie.rotation.z = moving && !reduced ? Math.sin(elapsed * 3) * 0.04 : 0
        eerie.rotation.x = moving ? 0.12 : 0
        const look = smoothstep(range(p, 0.6, 0.02))
        const turn = smoothstep(range(p, 0.64, 0.02))
        const lookYaw = yawOf(camera.position.x - eerie.position.x, camera.position.z - eerie.position.z)
        eerie.rotation.y = turn > 0 ? turnYaw(lookYaw, eerieOutYaw, turn) : turnYaw(eerieInYaw, lookYaw, look)
      }
      // 그네: 상자 부품이 날아올 때부터 흔들리기 시작해 점등 직전까지 점점 거세지고,
      // 점등부터 잦아들어 정지에서 멈춘다. 크게 흔들릴수록 조금 더 빨리 흔들린다.
      const build = smoothstep(range(p, 0.16, 0.06)) * THREE.MathUtils.lerp(0.25, 1, smoothstep(range(p, 0.2, LIGHT_AT - 0.2)))
      const calm = 1 - smoothstep(range(p, LIGHT_AT, STOP_AT - LIGHT_AT))
      const swingTarget = reduced ? 0 : p < LIGHT_AT ? build : calm
      const easeRate = swingTarget < swingAmplitude ? 1.8 : 2.6
      swingAmplitude += (swingTarget - swingAmplitude) * (1 - Math.exp(-delta * easeRate))
      if (swingAmplitude < 0.0005 && swingTarget === 0) swingAmplitude = 0
      swingPhase += (delta * Math.PI * 2) / THREE.MathUtils.lerp(2.4, 1.5, swingAmplitude)
      swingPivot.rotation.x = SWING_MAX * swingAmplitude * Math.sin(swingPhase)

      updateShapes(p)
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`
      if (hintRef.current) hintRef.current.style.opacity = String(1 - clamp01(p / 0.04))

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
          aria-label="알루미늄 프로파일이 날아와 A자 프레임과 매달린 상자로 조립되고, 상자 안에 햇님이 매달려 켜지는 동안 상자가 거세게 흔들리다 잦아들어 멈추고, 체슬링들이 모여드는 3D 장면"
        />
        <div className="sun-heading">
          <p className="t-eyebrow">- DESIGNPROTOTYPING -</p>
          <h1 id="sun-scene-title" className="t-display">{PRODUCT.name}</h1>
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
