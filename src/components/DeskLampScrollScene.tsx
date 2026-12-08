import { useEffect, useRef } from 'react'
import * as THREE from 'three'

type MovingProfile = {
  group: THREE.Group
  assembledPosition: THREE.Vector3
  explodedPosition: THREE.Vector3
}

const clamp01 = (value: number) => THREE.MathUtils.clamp(value, 0, 1)
const smoothstep = (value: number) => {
  const progress = clamp01(value)
  return progress * progress * (3 - 2 * progress)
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

function createGlowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (!context) return new THREE.Texture()

  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.18, 'rgba(255,227,180,0.68)')
  gradient.addColorStop(1, 'rgba(255,185,90,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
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

export function DeskLampScrollScene() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!section || !stage || !canvas) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x020304)

    const camera = new THREE.PerspectiveCamera(36, 1, 1, 6000)
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
    renderer.outputEncoding = THREE.sRGBEncoding
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    const profileMaterial = new THREE.MeshStandardMaterial({
      color: 0xb9c0c6,
      metalness: 1,
      roughness: 0.39,
      envMapIntensity: 1.35,
    })
    const bracketMaterial = new THREE.MeshStandardMaterial({
      color: 0x747c84,
      metalness: 0.88,
      roughness: 0.48,
    })
    const boardMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e6e52,
      metalness: 0.08,
      roughness: 0.55,
    })
    const boardPartMaterial = new THREE.MeshStandardMaterial({
      color: 0x222a31,
      metalness: 0.28,
      roughness: 0.46,
    })
    const pinMaterial = new THREE.MeshStandardMaterial({
      color: 0xd7ae68,
      metalness: 0.86,
      roughness: 0.28,
    })

    const studio = new THREE.Scene()
    const lightCardMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(3.2, 3.2, 3.2),
      side: THREE.DoubleSide,
    })
    const keyCard = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), lightCardMaterial)
    keyCard.position.set(-180, 400, 420)
    keyCard.lookAt(0, 200, 0)
    studio.add(keyCard)
    const rimCard = new THREE.Mesh(new THREE.PlaneGeometry(700, 420), lightCardMaterial)
    rimCard.position.set(380, 260, -360)
    rimCard.lookAt(0, 200, 0)
    studio.add(rimCard)
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const environment = pmremGenerator.fromScene(studio).texture
    scene.environment = environment
    pmremGenerator.dispose()

    scene.add(new THREE.AmbientLight(0xc8d7e8, 0.82))
    const keyLight = new THREE.DirectionalLight(0xf1f6ff, 2.7)
    keyLight.position.set(-300, 620, 560)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 10
    keyLight.shadow.camera.far = 1500
    keyLight.shadow.camera.left = -620
    keyLight.shadow.camera.right = 620
    keyLight.shadow.camera.top = 620
    keyLight.shadow.camera.bottom = -620
    scene.add(keyLight)
    const rimLight = new THREE.PointLight(0x81a8ff, 90000, 1200, 2)
    rimLight.position.set(250, 450, -300)
    scene.add(rimLight)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1200),
      new THREE.MeshStandardMaterial({ color: 0x07090b, metalness: 0.12, roughness: 0.82 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -2
    floor.receiveShadow = true
    scene.add(floor)

    const model = new THREE.Group()
    scene.add(model)
    const movingProfiles: MovingProfile[] = []
    const profileShape = profile2020Shape()

    const addProfile = (
      startTuple: [number, number, number],
      endTuple: [number, number, number],
      explodedOffset: [number, number, number],
    ) => {
      const start = new THREE.Vector3(...startTuple)
      const end = new THREE.Vector3(...endTuple)
      const direction = end.clone().sub(start)
      const length = direction.length()
      const geometry = new THREE.ExtrudeGeometry(profileShape, {
        depth: length,
        bevelEnabled: false,
        curveSegments: 8,
      })
      geometry.translate(0, 0, -length / 2)
      const mesh = new THREE.Mesh(geometry, profileMaterial)
      mesh.castShadow = true
      mesh.receiveShadow = true

      const group = new THREE.Group()
      const assembledPosition = start.add(end).multiplyScalar(0.5)
      group.position.copy(assembledPosition)
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize())
      group.add(mesh)
      model.add(group)
      movingProfiles.push({
        group,
        assembledPosition: assembledPosition.clone(),
        explodedPosition: assembledPosition.clone().add(new THREE.Vector3(...explodedOffset)),
      })
    }

    addProfile([-200, 10, 150], [200, 10, 150], [-90, -55, 40])
    addProfile([-200, 10, -150], [200, 10, -150], [90, -55, -40])
    addProfile([-200, 10, -150], [-200, 10, 150], [-75, -55, -80])
    addProfile([200, 10, -150], [200, 10, 150], [75, -55, 80])
    addProfile([-145, 420, 100], [145, 420, 100], [-80, 90, 60])
    addProfile([-145, 420, -100], [145, 420, -100], [80, 90, -60])
    addProfile([-145, 420, -100], [-145, 420, 100], [-80, 125, -60])
    addProfile([145, 420, -100], [145, 420, 100], [80, 125, 60])
    addProfile([-200, 10, 150], [-145, 420, 100], [-110, 30, 80])
    addProfile([200, 10, 150], [145, 420, 100], [110, 30, 80])
    addProfile([-200, 10, -150], [-145, 420, -100], [-110, 30, -80])
    addProfile([200, 10, -150], [145, 420, -100], [110, 30, -80])
    addProfile([-120, 300, 85], [120, 300, 85], [-80, 90, 45])
    addProfile([-120, 300, -85], [120, 300, -85], [80, 90, -45])
    addProfile([-120, 300, -85], [-120, 300, 85], [-80, 115, -45])
    addProfile([120, 300, -85], [120, 300, 85], [80, 115, 45])
    addProfile([-120, 80, 85], [120, 80, 85], [-80, -55, 45])
    addProfile([-120, 80, -85], [120, 80, -85], [80, -55, -45])
    addProfile([-120, 80, -85], [-120, 80, 85], [-80, -35, -45])
    addProfile([120, 80, -85], [120, 80, 85], [80, -35, 45])
    addProfile([-120, 80, 85], [-120, 300, 85], [-90, 35, 60])
    addProfile([120, 80, 85], [120, 300, 85], [90, 35, 60])
    addProfile([-120, 80, -85], [-120, 300, -85], [-90, 35, -60])
    addProfile([120, 80, -85], [120, 300, -85], [90, 35, -60])
    addProfile([-65, 300, 80], [-65, 420, 80], [-70, 50, 60])
    addProfile([65, 300, 80], [65, 420, 80], [70, 50, 60])
    addProfile([-65, 300, -80], [-65, 420, -80], [-70, 50, -60])
    addProfile([65, 300, -80], [65, 420, -80], [70, 50, -60])

    const hardwareGroup = new THREE.Group()
    model.add(hardwareGroup)
    const hardware = [
      { dimensions: [24, 5, 24] as [number, number, number], position: [-190, 15, 140] as [number, number, number] },
      { dimensions: [24, 5, 24] as [number, number, number], position: [190, 15, 140] as [number, number, number] },
      { dimensions: [24, 5, 24] as [number, number, number], position: [-190, 15, -140] as [number, number, number] },
      { dimensions: [24, 5, 24] as [number, number, number], position: [190, 15, -140] as [number, number, number] },
      { dimensions: [16, 5, 16] as [number, number, number], position: [-135, 418, 90] as [number, number, number] },
      { dimensions: [16, 5, 16] as [number, number, number], position: [135, 418, 90] as [number, number, number] },
      { dimensions: [16, 5, 16] as [number, number, number], position: [-135, 418, -90] as [number, number, number] },
      { dimensions: [16, 5, 16] as [number, number, number], position: [135, 418, -90] as [number, number, number] },
      { dimensions: [14, 4, 14] as [number, number, number], position: [-115, 80, 80] as [number, number, number] },
      { dimensions: [14, 4, 14] as [number, number, number], position: [115, 80, 80] as [number, number, number] },
      { dimensions: [14, 4, 14] as [number, number, number], position: [-115, 80, -80] as [number, number, number] },
      { dimensions: [14, 4, 14] as [number, number, number], position: [115, 80, -80] as [number, number, number] },
    ]
    hardware.forEach(({ dimensions, position }) => addBox(hardwareGroup, dimensions, position, bracketMaterial))

    const coverMaterial = new THREE.MeshStandardMaterial({ color: 0xe7e9eb, metalness: 0.08, roughness: 0.42 })
    for (const x of [-145, 145]) {
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 38, 28), coverMaterial)
      cover.rotation.z = Math.PI / 2
      cover.position.set(x, 420, 100)
      cover.castShadow = true
      hardwareGroup.add(cover)
    }

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(85, 430, -100),
      new THREE.Vector3(65, 550, -135),
      new THREE.Vector3(135, 565, -150),
      new THREE.Vector3(220, 485, -150),
      new THREE.Vector3(260, 360, -150),
      new THREE.Vector3(278, 205, -150),
      new THREE.Vector3(300, 60, -148),
      new THREE.Vector3(360, 12, -145),
      new THREE.Vector3(445, 8, -130),
    ])
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 120, 4, 10, false),
      new THREE.MeshStandardMaterial({ color: 0x080a0c, metalness: 0.12, roughness: 0.38 }),
    )
    cable.castShadow = true
    hardwareGroup.add(cable)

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

    const ledGroup = new THREE.Group()
    model.add(ledGroup)
    addBox(ledGroup, [240, 1.2, 10], [0, 295, 85], bracketMaterial)
    addBox(ledGroup, [240, 1.2, 10], [0, 295, -85], bracketMaterial)
    addBox(ledGroup, [10, 1.2, 170], [120, 295, 0], bracketMaterial)
    addBox(ledGroup, [10, 1.2, 170], [-120, 295, 0], bracketMaterial)
    const glowTexture = createGlowTexture()
    const ledEntries: { material: THREE.MeshStandardMaterial; glow: THREE.SpriteMaterial }[] = []
    const ledCount = 60
    const ledPositions: [number, number, number][] = []
    for (let index = 0; index < ledCount; index += 1) {
      const segmentProgress = (index % 15) / 15
      if (index < 15) ledPositions.push([-120 + segmentProgress * 240, 293, 85])
      else if (index < 30) ledPositions.push([120, 293, 85 - segmentProgress * 170])
      else if (index < 45) ledPositions.push([120 - segmentProgress * 240, 293, -85])
      else ledPositions.push([-120, 293, -85 + segmentProgress * 170])

      const [x, y, z] = ledPositions[index]
      const material = new THREE.MeshStandardMaterial({
        color: 0xfff0d7,
        emissive: 0xffa53a,
        emissiveIntensity: 0.08,
        roughness: 0.26,
        metalness: 0.05,
      })
      addBox(ledGroup, [4.2, 1.5, 4.2], [x, y, z], material)
      const glowMaterial = new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xffc16a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const glow = new THREE.Sprite(glowMaterial)
      glow.position.set(x, y - 2, z)
      glow.scale.set(18, 18, 1)
      ledGroup.add(glow)
      ledEntries.push({ material, glow: glowMaterial })
    }

    const wireColors = [0xff624f, 0x4fa9ff, 0xf3cb69]
    const wirePaths = [
      [[-20, 164, 0], [-60, 170, 35], [-95, 205, 72], [-95, 270, 75], [-55, 293, 75], [0, 293, 75]],
      [[-18, 164, 4], [-58, 174, 42], [-88, 218, 78], [-65, 293, 80], [0, 293, 80], [68, 293, 80]],
      [[-22, 164, -4], [-62, 170, -32], [-97, 208, -70], [-95, 270, -75], [-55, 293, -75], [0, 293, -75]],
    ]
    const wires = wirePaths.map((points, index) => {
      const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
      const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(96))
      geometry.setDrawRange(0, 0)
      const line = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({ color: wireColors[index], transparent: true, opacity: 0.95 }),
      )
      line.frustumCulled = false
      model.add(line)
      return { line, pointCount: 97 }
    })

    const sectionProgress = () => {
      const bounds = section.getBoundingClientRect()
      const scrollableDistance = Math.max(1, bounds.height - window.innerHeight)
      return clamp01(-bounds.top / scrollableDistance)
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let targetProgress = sectionProgress()
    let currentProgress = targetProgress
    let elapsed = 0
    let animationFrame = 0
    let isVisible = false
    let isDragging = false
    let previousPointerY = 0
    const clock = new THREE.Clock()

    const updateCamera = (progress: number) => {
      const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2)
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * camera.aspect)
      const narrowHalfFov = Math.min(verticalHalfFov, horizontalHalfFov)
      const distance = 520 / Math.sin(narrowHalfFov) / 1.04
      const azimuth = THREE.MathUtils.lerp(0.78, 0.3, progress)
      const elevation = THREE.MathUtils.lerp(0.38, 0.25, progress)
      const target = new THREE.Vector3(0, 220, 0)
      camera.position.set(
        target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
        target.y + Math.sin(elevation) * distance,
        target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
      )
      camera.lookAt(target)
    }

    const renderFrame = () => {
      animationFrame = 0
      if (!isVisible) return
      animationFrame = window.requestAnimationFrame(renderFrame)

      const delta = Math.min(clock.getDelta(), 0.05)
      if (reducedMotion.matches) {
        currentProgress = targetProgress
      } else {
        currentProgress += (targetProgress - currentProgress) * Math.min(1, delta * 7)
        elapsed += delta
      }

      const frameAssembly = smoothstep((currentProgress - 0.1) / 0.25)
      const electronicsAssembly = smoothstep((currentProgress - 0.35) / 0.2)
      const wireProgress = smoothstep((currentProgress - 0.55) / 0.13)
      const lightProgress = smoothstep((currentProgress - 0.68) / 0.16)

      movingProfiles.forEach(({ group, assembledPosition, explodedPosition }) => {
        group.position.lerpVectors(explodedPosition, assembledPosition, frameAssembly)
      })
      hardwareGroup.scale.setScalar(Math.max(0.001, frameAssembly))
      electronicsGroup.position.set(
        -75 * (1 - electronicsAssembly),
        135 + 105 * (1 - electronicsAssembly),
        -55 * (1 - electronicsAssembly),
      )
      ledGroup.position.set(
        0,
        125 * (1 - electronicsAssembly),
        55 * (1 - electronicsAssembly),
      )

      wires.forEach(({ line, pointCount }) => {
        line.geometry.setDrawRange(0, Math.max(0, Math.floor(pointCount * wireProgress)))
      })

      ledEntries.forEach(({ material, glow }, index) => {
        const chasePosition = (elapsed * 22) % ledCount
        const distanceToChase = Math.min(
          Math.abs(index - chasePosition),
          ledCount - Math.abs(index - chasePosition),
        )
        const chase = Math.max(0, 1 - distanceToChase / 11)
        const breathing = reducedMotion.matches ? 0.72 : 0.62 + 0.2 * Math.sin(elapsed * 2.2)
        const intensity = lightProgress * (0.32 + chase * breathing)
        material.emissiveIntensity = 0.06 + intensity * 2.3
        glow.opacity = intensity * 0.72
      })

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${currentProgress})`
      }
      updateCamera(currentProgress)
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
      targetProgress = sectionProgress()
      startRendering()
    }
    const resize = () => {
      const width = Math.max(1, stage.clientWidth)
      const height = Math.max(1, stage.clientHeight)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      updateCamera(currentProgress)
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
      glowTexture.dispose()
      environment.dispose()
      renderer.dispose()
    }
  }, [])

  return (
    <section className="desk-lamp-scrolly" ref={sectionRef} aria-labelledby="desk-lamp-title">
      <div className="desk-lamp-stage" ref={stageRef}>
        <canvas
          className="desk-lamp-canvas"
          ref={canvasRef}
          aria-label="2020 알루미늄 프로파일 책상 램프의 분해와 조립을 보여주는 3D 장면"
        />
        <div className="desk-lamp-heading">
          <p>MECHANICAL STUDY / 01</p>
          <h2 id="desk-lamp-title">고즈넉한 흔들거림</h2>
          <span>2020 PROFILE <i /> 60 LED STRIP</span>
        </div>
        <div className="desk-lamp-progress" aria-hidden="true">
          <span>EXPLODED</span>
          <div><span ref={progressRef} /></div>
          <span>ILLUMINATED</span>
        </div>
      </div>
    </section>
  )
}