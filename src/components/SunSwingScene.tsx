import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import { PRODUCT } from '../product'
import { ANIM_END } from '../lib/sunScroll'

/*
 * 스크롤 진행도(0→1)에 따라
 *   프로파일이 회전하며 날아와 A자 프레임 조립 → 상자 조립 → 전자부 연결 → 점등 → 상자가 흔들림 → 끝에서 멈춤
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
  { at: 0.48, label: '전자부 연결' },
  { at: 0.6, label: '점등' },
  { at: 0.7, label: '흔들흔들' },
  { at: 0.93, label: '정지' },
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

const TRI = '50,8 94,88 6,88'
const SQUARE = '12,12 88,12 88,88 12,88'

const clamp01 = (value: number) => THREE.MathUtils.clamp(value, 0, 1)
const smoothstep = (value: number) => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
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
    const boardMaterial = new THREE.MeshStandardMaterial({ color: 0x336ca5, metalness: 0.1, roughness: 0.5 })
    const boardPartMaterial = new THREE.MeshStandardMaterial({ color: 0x1d2a3a, metalness: 0.3, roughness: 0.45 })
    const pinMaterial = new THREE.MeshStandardMaterial({ color: 0xd7ae68, metalness: 0.86, roughness: 0.28 })
    const cableMaterial = new THREE.MeshStandardMaterial({ color: 0x00365c, metalness: 0, roughness: 0.55, envMapIntensity: 0.25 })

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
    // 상자 안에 아두이노·브레드보드(센서, 블루투스), 상자 윗면 안쪽에 LED 스트립, 바닥 앞에 9V 배터리.
    const random = seededRandom(20261211)
    const model = new THREE.Group()
    scene.add(model)
    const parts: FlyingPart[] = []
    const profileShape = profile2020Shape()
    const blackMaterial = new THREE.MeshStandardMaterial({ color: 0x1d2025, metalness: 0.2, roughness: 0.55 })
    const domeMaterial = new THREE.MeshStandardMaterial({ color: 0x9a9fa6, metalness: 0.1, roughness: 0.6 })
    const breadboardMaterial = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, metalness: 0, roughness: 0.7 })
    const plateMaterial = new THREE.MeshStandardMaterial({ color: 0xe9f3fb, metalness: 0, roughness: 0.15, transparent: true, opacity: 0.35 })
    const batteryMaterial = new THREE.MeshStandardMaterial({ color: 0xe1452f, metalness: 0.2, roughness: 0.45 })
    const silverMaterial = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.9, roughness: 0.3 })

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

    // 상자 하드웨어: 바닥 아크릴판, 모서리 브래킷
    const swingHardware = new THREE.Group()
    swing.add(swingHardware)
    addBox(swingHardware, [CAGE_X * 2, 3, CAGE_Z * 2], [0, 103.5, 0], plateMaterial).castShadow = false
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(swingHardware, [14, 4, 14], [sx * (CAGE_X - 14), 104, sz * (CAGE_Z - 14)], bracketMaterial)

    // 상자 안 전자부: 왼쪽 벽에 세운 아두이노, 바닥의 브레드보드(MPU6050, 블루투스 모듈)
    const electronicsGroup = new THREE.Group()
    swing.add(electronicsGroup)
    const arduinoX = -CAGE_X + 12
    addBox(electronicsGroup, [1.6, 53.4, 68.6], [arduinoX, 165, 0], boardMaterial)
    addBox(electronicsGroup, [5, 13, 35], [arduinoX + 3, 160, -4], boardPartMaterial)
    addBox(electronicsGroup, [11, 12, 16], [arduinoX + 6, 180, -27], silverMaterial)
    addBox(electronicsGroup, [11, 10, 14], [arduinoX + 6, 146, 28], blackMaterial)
    for (let pin = 0; pin < 9; pin += 1) {
      addBox(electronicsGroup, [8, 2, 2], [arduinoX + 4, 189, -27 + pin * 6.8], pinMaterial)
      addBox(electronicsGroup, [8, 2, 2], [arduinoX + 4, 141, -20 + pin * 6.8], pinMaterial)
    }
    addBox(electronicsGroup, [82, 9, 54], [12, 109.5, 0], breadboardMaterial)
    addBox(electronicsGroup, [21, 1.6, 16], [-6, 115, 12], boardMaterial)
    addBox(electronicsGroup, [37.6, 1.6, 16.6], [30, 115, -12], boardMaterial)
    addBox(electronicsGroup, [8, 3, 8], [-6, 117, 12], boardPartMaterial)
    registerPart(electronicsGroup, new THREE.Vector3(-260, 420, 160), 0.36, 0.12)

    // LED 스트립: 상자 윗면 안쪽을 한 바퀴 두른다.
    const ledGroup = new THREE.Group()
    swing.add(ledGroup)
    const LED_Y = 231
    const LED_X = CAGE_X - 10
    const LED_Z = CAGE_Z - 10
    addBox(ledGroup, [LED_X * 2, 1.2, 10], [0, LED_Y + 1, LED_Z], bracketMaterial)
    addBox(ledGroup, [LED_X * 2, 1.2, 10], [0, LED_Y + 1, -LED_Z], bracketMaterial)
    addBox(ledGroup, [10, 1.2, LED_Z * 2], [LED_X, LED_Y + 1, 0], bracketMaterial)
    addBox(ledGroup, [10, 1.2, LED_Z * 2], [-LED_X, LED_Y + 1, 0], bracketMaterial)
    const ledGlowTexture = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,214,150,0.6)')
    const ledEntries: { material: THREE.MeshStandardMaterial; glow: THREE.SpriteMaterial }[] = []
    const ledCount = 60
    for (let index = 0; index < ledCount; index += 1) {
      const t = (index % 15) / 15
      const position: [number, number, number] =
        index < 15 ? [-LED_X + t * LED_X * 2, LED_Y, LED_Z]
          : index < 30 ? [LED_X, LED_Y, LED_Z - t * LED_Z * 2]
            : index < 45 ? [LED_X - t * LED_X * 2, LED_Y, -LED_Z]
              : [-LED_X, LED_Y, -LED_Z + t * LED_Z * 2]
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

    // 점등하면 상자 안이 따뜻하게 밝아진다.
    const CAGE_CENTER_Y = 175
    const cageGlowTexture = createGlowTexture('rgba(255,236,190,0.95)', 'rgba(255,190,90,0.42)')
    const cageGlowMaterial = new THREE.SpriteMaterial({ map: cageGlowTexture, transparent: true, opacity: 0, depthWrite: false })
    const cageGlow = new THREE.Sprite(cageGlowMaterial)
    cageGlow.scale.set(190, 190, 1)
    cageGlow.position.set(0, CAGE_CENTER_Y, 0)
    swing.add(cageGlow)
    const cageLight = new THREE.PointLight(0xffb347, 0, 700, 1.2)
    cageLight.position.set(0, LED_Y - 20, 0)
    swing.add(cageLight)

    // 배선 (아두이노 → 브레드보드, 아두이노 → LED 스트립)
    const wireColors = [0xfd8da2, 0x336ca5, 0xf3cb69]
    const wirePaths = [
      [[arduinoX + 4, 189, 10], [-50, 175, 22], [-25, 130, 20], [-6, 118, 14]],
      [[arduinoX + 4, 141, -6], [-45, 128, -14], [5, 118, -12], [16, 116, -12]],
      [[arduinoX + 4, 189, 20], [-62, 215, 40], [-45, 228, LED_Z], [0, LED_Y + 2, LED_Z]],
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

    // 9V 배터리 상자: 프레임 앞 바닥. 케이블은 흔들리는 아두이노 전원 잭까지 이어진다.
    const battery = new THREE.Group()
    battery.position.set(-118, 11, 222)
    battery.rotation.y = 0.35
    model.add(battery)
    addBox(battery, [34, 20, 60], [0, 0, 0], blackMaterial)
    addBox(battery, [26, 2, 44], [0, 10.5, 2], batteryMaterial)
    registerPart(battery, new THREE.Vector3(-220, 260, 240), 0.4, 0.12)
    const batteryOut = new THREE.Vector3(-128, 12, 190)
    const jackLocal = new THREE.Vector3(arduinoX + 6, 146, 36)
    const cableMesh = new THREE.Mesh(new THREE.BufferGeometry(), cableMaterial)
    cableMesh.castShadow = true
    cableMesh.frustumCulled = false
    model.add(cableMesh)
    const jackWorld = new THREE.Vector3()
    const updateCable = (reveal: number) => {
      swingPivot.updateMatrixWorld(true)
      jackWorld.copy(jackLocal)
      swing.localToWorld(jackWorld)
      model.worldToLocal(jackWorld)
      const curve = new THREE.CatmullRomCurve3([
        jackWorld.clone(),
        jackWorld.clone().add(new THREE.Vector3(0, -18, 24)),
        new THREE.Vector3(-110, 60, 150),
        new THREE.Vector3(-122, 8, 172),
        batteryOut,
      ])
      cableMesh.geometry.dispose()
      const geometry = new THREE.TubeGeometry(curve, 60, 2.6, 8, false)
      const indexCount = geometry.index?.count ?? 0
      geometry.setDrawRange(0, Math.floor((indexCount * reveal) / 6) * 6)
      cableMesh.geometry = geometry
    }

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
    const SWING_MAX = THREE.MathUtils.degToRad(7.5)
    const SWING_PERIOD = 2.1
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
      swingHardware.scale.setScalar(Math.max(0.001, smoothstep(range(p, 0.3, 0.16))))

      const wireProgress = smoothstep(range(p, 0.5, 0.08))
      wires.forEach(({ line, pointCount }) => line.geometry.setDrawRange(0, Math.floor(pointCount * wireProgress)))

      const light = smoothstep(range(p, 0.6, 0.12))
      cageGlowMaterial.opacity = light * 0.3
      cageLight.intensity = light * 1.6
      ledEntries.forEach(({ material, glow }, index) => {
        const chasePosition = (elapsed * 22) % ledCount
        const distanceToChase = Math.min(Math.abs(index - chasePosition), ledCount - Math.abs(index - chasePosition))
        const chase = Math.max(0, 1 - distanceToChase / 11)
        const breathing = reduced ? 0.72 : 0.62 + 0.2 * Math.sin(elapsed * 2.2)
        const intensity = light * (0.32 + chase * breathing)
        material.emissiveIntensity = 0.05 + intensity * 2.3
        glow.opacity = intensity * 0.72
      })

      // 그네: 그네 부품이 날아오기 시작할 때부터 이미 흔들리고 있어서
      // 부품이 흔들리는 그네에 그대로 맞물리고, 조립이 끝나는 순간 계속 흔들린다.
      // 끝에 가까워지면 잦아들어 멈춤.
      const swingTarget = reduced ? 0 : smoothstep(range(p, 0.16, 0.08)) * (1 - smoothstep(range(p, 0.84, 0.13)))
      const easeRate = swingTarget < swingAmplitude ? 1.5 : 2.6
      swingAmplitude += (swingTarget - swingAmplitude) * (1 - Math.exp(-delta * easeRate))
      if (swingAmplitude < 0.0005 && swingTarget === 0) swingAmplitude = 0
      swingPhase += (delta * Math.PI * 2) / SWING_PERIOD
      swingPivot.rotation.x = SWING_MAX * swingAmplitude * Math.sin(swingPhase)
      // 배터리 케이블은 흔들리는 아두이노 잭을 따라간다.
      updateCable(smoothstep(range(p, 0.5, 0.08)))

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
      ledGlowTexture.dispose()
      cageGlowTexture.dispose()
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
          aria-label="알루미늄 프로파일이 날아와 A자 프레임과 매달린 상자로 조립되고, 상자 안 조명이 켜진 뒤 상자가 흔들리다 멈추는 3D 장면"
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
