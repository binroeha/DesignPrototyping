import { useEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

/*
 * 디자인 테마와 디자인 시스템 요소를 무중력 상태로 떠다니는 체스말 인간들이 말풍선으로 알려 준다.
 * 배치는 CSS 격자가 정하고(반응형), three.js는 각 칸의 빈자리에 체스말을 그려 넣는다.
 * 말풍선과 체스말은 같은 흔들림 값으로 함께 떠다녀 꼬리가 늘 체스말을 가리킨다.
 */

type Speaker = {
  key: string
  color: number
  say: ReactNode
  wide?: boolean
}

const SPEAKERS: Speaker[] = [
  {
    key: 'theme',
    color: 0xc9c1ef,
    wide: true,
    say: (
      <>
        하늘색에서 옅은 분홍으로 번지는 그라데이션과 흰 삼각 패턴, 파스텔 톤의 별, 태양, 나무, 돌, 그리고 우리 같은
        인간 도형이 이 사이트의 <em>디자인 테마</em>야. 블루 아카이브 공식 웹사이트의 밝고 가벼운 분위기를 참고했어!
      </>
    ),
  },
  {
    key: 'accent',
    color: 0x336ca5,
    say: (
      <>
        나는 <em>Accent #336CA5</em>! 버튼과 강조 글씨는 내가 맡고 있어.
      </>
    ),
  },
  {
    key: 'brand',
    color: 0x99d1fa,
    say: (
      <>
        나는 <em>Brand #99D1FA</em>. 밝은 하늘색 버튼이 내 색이야.
      </>
    ),
  },
  {
    key: 'soft',
    color: 0xdaeefd,
    say: (
      <>
        나는 <em>Soft #DAEEFD</em>. 넓은 배경을 부드럽게 채워.
      </>
    ),
  },
  {
    key: 'pink',
    color: 0xfd8da2,
    say: (
      <>
        나는 <em>Pink #FD8DA2</em>! 화면이 바뀔 때 번지는 분홍이 나야.
      </>
    ),
  },
  {
    key: 'sun',
    color: 0xffc94d,
    say: (
      <>
        나는 <em>Sun #FFC94D</em>. 태양과 진화 막대를 밝혀.
      </>
    ),
  },
  {
    key: 'text',
    color: 0x1b1b1b,
    say: (
      <>
        나는 <em>Text #111111</em>. 제목과 본문 글씨는 전부 내 색이야.
      </>
    ),
  },
  {
    key: 'display',
    color: 0xf2f4f8,
    say: (
      <>
        제목은 <em>GmarketSans</em> Medium, Bold로 써!
        <span className="fp-sample is-display">Aa 가나다</span>
        <span className="fp-meta">Display, Title, Eyebrow</span>
      </>
    ),
  },
  {
    key: 'body',
    color: 0xb9c3d3,
    say: (
      <>
        본문은 <em>Pretendard</em> Regular, Medium, SemiBold로 써.
        <span className="fp-sample is-body">Aa 가나다</span>
        <span className="fp-meta">Body, Label</span>
      </>
    ),
  },
  {
    key: 'parts',
    color: 0x7fb6e6,
    say: (
      <>
        <em>버튼</em>과 <em>카드</em>는 이렇게 생겼어. 카드 모서리는 10px로 둥글려.
        <span className="fp-parts" aria-hidden="true">
          <span className="fp-btn">버튼</span>
          <span className="fp-card">카드, 10px</span>
          <span className="t-eyebrow">- WORLD -</span>
        </span>
      </>
    ),
  },
]

/** 기울어진 체스말이 무대 가장자리에서 잘리지 않게 캔버스를 사방으로 넓힌다 */
const PAD = 80

export function FloatingPawns() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const itemRefs = useRef<(HTMLLIElement | null)[]>([])
  const slotRefs = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputEncoding = THREE.sRGBEncoding
    const scene = new THREE.Scene()
    // 화면 픽셀과 같은 단위를 쓰는 정사영 카메라: CSS 칸 위치를 그대로 옮겨 쓴다.
    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1000, 1000)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8796b0, 0.75))
    const key = new THREE.DirectionalLight(0xffffff, 0.9)
    key.position.set(-0.5, 1, 1)
    scene.add(key)

    const profile = [
      [0, 0], [17, 0], [17, 4], [13, 6], [10, 9], [7, 14], [5.5, 24], [9.5, 27], [9.5, 30], [0, 30],
    ].map(([x, y]) => new THREE.Vector2(x, y - 23))
    const bodyGeometry = new THREE.LatheGeometry(profile, 32)
    const headGeometry = new THREE.SphereGeometry(8.5, 24, 16)

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pawns = SPEAKERS.map((speaker, index) => {
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(speaker.color).convertSRGBToLinear(),
        roughness: 0.5,
        metalness: 0,
      })
      const group = new THREE.Group()
      group.add(new THREE.Mesh(bodyGeometry, material))
      const head = new THREE.Mesh(headGeometry, material)
      head.position.y = 37 - 23
      group.add(head)
      scene.add(group)
      return { group, material, seed: index * 1.7 + 0.4, spin: (index % 2 ? 1 : -1) * (0.25 + (index % 3) * 0.08) }
    })

    // 칸 안 체스말 자리(슬롯)의 위치를 무대 기준으로 재어 둔다.
    let anchors: { x: number; y: number; size: number }[] = []
    let width = 1
    let height = 1
    const measure = () => {
      const box = stage.getBoundingClientRect()
      width = Math.max(1, box.width)
      height = Math.max(1, box.height)
      renderer.setSize(width + PAD * 2, height + PAD * 2, false)
      camera.left = -PAD
      camera.top = PAD
      camera.right = width + PAD
      camera.bottom = -height - PAD
      camera.updateProjectionMatrix()
      anchors = slotRefs.current.map((slot) => {
        if (!slot) return { x: 0, y: 0, size: 80 }
        const item = slot.closest('li') as HTMLElement | null
        // 흔들림(transform)을 빼고 잰다
        const prev = item?.style.transform ?? ''
        if (item) item.style.transform = 'none'
        const r = slot.getBoundingClientRect()
        if (item) item.style.transform = prev
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, size: r.height }
      })
    }
    measure()
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(stage)

    let visible = false
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(stage)

    let raf = 0
    const start = performance.now()
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!visible) return
      const t = reduced ? 0 : (performance.now() - start) / 1000
      pawns.forEach((pawn, i) => {
        const a = anchors[i]
        if (!a) return
        const s = pawn.seed
        // 무중력: 천천히 둥실 떠다니고, 몸은 느리게 기울며 돈다.
        const dx = Math.sin(t * 0.42 + s) * 10 + Math.sin(t * 0.23 + s * 2) * 6
        const dy = Math.cos(t * 0.37 + s * 1.3) * 12
        const item = itemRefs.current[i]
        if (item) item.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`
        const scale = a.size / 50
        pawn.group.scale.setScalar(scale)
        pawn.group.position.set(a.x + dx, -(a.y + dy), 0)
        pawn.group.rotation.set(0.35 + Math.sin(t * 0.5 + s) * 0.3, t * pawn.spin + s, Math.sin(t * 0.33 + s * 0.7) * 0.45)
      })
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      io.disconnect()
      bodyGeometry.dispose()
      headGeometry.dispose()
      pawns.forEach((p) => p.material.dispose())
      renderer.dispose()
    }
  }, [])

  return (
    <div className="fp" ref={stageRef}>
      <canvas className="fp-canvas" ref={canvasRef} aria-hidden="true" />
      <ul className="fp-list">
        {SPEAKERS.map((speaker, i) => (
          <li
            key={speaker.key}
            className={`fp-item is-${speaker.key}${speaker.wide ? ' is-wide' : ''}`}
            ref={(el) => {
              itemRefs.current[i] = el
            }}
          >
            <span
              className="fp-slot"
              aria-hidden="true"
              ref={(el) => {
                slotRefs.current[i] = el
              }}
            />
            <p className="fp-bubble">{speaker.say}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
