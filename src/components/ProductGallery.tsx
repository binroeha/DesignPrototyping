import { useCallback, useEffect, useRef, useState } from 'react'

/*
 * 제품 렌더링 피드. 가운데 한 장을 크게 걸고 양옆 이미지를 살짝 보여 준다.
 * 화살표, 가로 스크롤(트랙패드, 터치), 마우스 드래그로 넘긴다.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`

const SLIDES = [
  { src: 'render-night.webp', alt: '밤에 침대 위에서 불이 켜진 상자를 만지는 아이' },
  { src: 'render-desk.webp', alt: '책상 위 나무 프레임 상자를 손가락으로 미는 모습' },
  { src: 'render-pastel-1.webp', alt: '구름과 별 장식의 파스텔 프레임 렌더링' },
  { src: 'render-pastel-2.webp', alt: '구름과 별 장식의 파스텔 프레임, 다른 각도' },
  { src: 'render-wood-1.webp', alt: '가죽 끈을 감은 원목 프레임 렌더링' },
  { src: 'render-wood-2.webp', alt: '가죽 끈을 감은 원목 프레임, 다른 각도' },
  { src: 'render-rope.webp', alt: '통나무와 밧줄로 엮은 프레임 렌더링' },
  { src: 'render-blue-1.webp', alt: '빛나는 고리를 단 흰색, 파란색 미래형 프레임 렌더링' },
  { src: 'render-blue-2.webp', alt: '빛나는 고리를 단 흰색, 파란색 미래형 프레임, 다른 각도' },
  { src: 'render-pink-1.webp', alt: '박쥐 날개와 토끼 장식의 분홍색 프레임 렌더링' },
  { src: 'render-pink-2.webp', alt: '박쥐 날개와 토끼 장식의 분홍색 프레임, 다른 각도' },
]

export function ProductGallery() {
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const drag = useRef<{ x: number; left: number; from: number; dx: number; moved: boolean } | null>(null)

  const go = useCallback((i: number) => {
    const el = track.current
    if (!el) return
    const n = (i + SLIDES.length) % SLIDES.length
    const slide = el.children[n] as HTMLElement
    el.scrollTo({ left: slide.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2, behavior: 'smooth' })
  }, [])

  // 스크롤 위치에서 가운데에 가장 가까운 장을 고른다
  useEffect(() => {
    const el = track.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const mid = el.scrollLeft + el.clientWidth / 2
        let best = 0
        let dist = Infinity
        Array.from(el.children).forEach((c, i) => {
          const s = c as HTMLElement
          const d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid)
          if (d < dist) {
            dist = d
            best = i
          }
        })
        setActive(best)
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !track.current) return
    drag.current = { x: e.clientX, left: track.current.scrollLeft, from: active, dx: 0, moved: false }
    track.current.classList.add('is-dragging')
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const el = track.current
    if (!d || !el || e.buttons === 0) return
    const dx = e.clientX - d.x
    d.dx = dx
    if (Math.abs(dx) > 4) d.moved = true
    el.scrollLeft = d.left - dx
  }
  const endDrag = () => {
    const el = track.current
    const d = drag.current
    if (!d || !el || !el.classList.contains('is-dragging')) return
    el.classList.remove('is-dragging')
    // 60px 넘게 끌면 끈 방향으로 한 장 넘긴다
    const step = Math.abs(d.dx) > 60 ? (d.dx < 0 ? 1 : -1) : 0
    const to = Math.min(SLIDES.length - 1, Math.max(0, d.from + step))
    go(to)
    // 끌기 직후의 클릭이 다른 장으로 튀지 않도록 한 틱 뒤에 비운다
    setTimeout(() => (drag.current = null), 0)
  }

  return (
    <div
      className="pg"
      role="region"
      aria-roledescription="carousel"
      aria-label="제품 렌더링 이미지"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(active - 1)
        if (e.key === 'ArrowRight') go(active + 1)
      }}
    >
      <div
        ref={track}
        className="pg-track"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
      >
        {SLIDES.map((s, i) => (
          <figure
            key={s.src}
            className={`pg-slide${i === active ? ' is-active' : ''}`}
            aria-hidden={i !== active}
            onClick={() => i !== active && !drag.current && go(i)}
          >
            <span className="pg-bar" aria-hidden="true">
              <span className="pg-rings" />
              <span className="pg-rings is-right" />
            </span>
            <span className="pg-frame">
              <img src={asset(s.src)} alt={s.alt} loading="lazy" draggable={false} />
            </span>
          </figure>
        ))}
      </div>

      <button type="button" className="pg-arrow is-prev" aria-label="이전 이미지" onClick={() => go(active - 1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 4l-8 8 8 8" />
        </svg>
      </button>
      <button type="button" className="pg-arrow is-next" aria-label="다음 이미지" onClick={() => go(active + 1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 4l8 8-8 8" />
        </svg>
      </button>

      <ol className="pg-dots">
        {SLIDES.map((s, i) => (
          <li key={s.src}>
            <button
              type="button"
              className={i === active ? 'is-active' : ''}
              aria-label={`${i + 1}번째 이미지`}
              aria-current={i === active}
              onClick={() => go(i)}
            />
          </li>
        ))}
      </ol>
    </div>
  )
}
