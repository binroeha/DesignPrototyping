import { useEffect, useState, type CSSProperties } from 'react'
import { SunMark } from './SunMark'

type Phase = 'enter' | 'load' | 'end' | 'done'

/*
 * 블루 아카이브 페이지 전환(.prog_wrap) 타이밍을 따른 첫 진입 연출.
 *  0ms      오버레이 생성 (opacity 0, scale 3)
 *  ~60ms    load: scale 3→1, opacity 0→1 · 200ms ease-in
 *  +200ms   도형 8개 회전·확대 (size / size2 키프레임)
 *  +1000ms  로딩 화면 팝업 · 200ms cubic-bezier(.5,.25,.51,1.4)
 *  2050ms   end: rotateX(-90deg) 플립 · 200ms ease-in
 *  2300ms   언마운트
 */
const LOAD_AT = 60
const END_AT = 2050
const DONE_AT = 2300

// 도형 위치는 원본 .p_ef01~08 배치(%)를 따르고, 모양과 색은 새로 그렸다.
const SHAPES: {
  kind: 'tri' | 'square'
  color: string
  left: string
  top?: string
  bottom?: string
  size: number
  rotate: number
  spin: 'size' | 'size2'
  duration: number
}[] = [
  { kind: 'tri', color: '#c7f4fb', left: '-5%', top: '-10%', size: 19, rotate: 12, spin: 'size', duration: 2 },
  { kind: 'square', color: '#f9dce8', left: '7%', top: '10%', size: 30, rotate: 28, spin: 'size2', duration: 3.5 },
  { kind: 'tri', color: '#ffffff', left: '80%', top: '-5%', size: 27, rotate: -24, spin: 'size', duration: 3 },
  { kind: 'tri', color: '#e2ddf6', left: '59%', top: '18%', size: 24, rotate: 160, spin: 'size2', duration: 2.7 },
  { kind: 'square', color: '#d7ecfb', left: '37%', top: '-3%', size: 25, rotate: 14, spin: 'size', duration: 2.7 },
  { kind: 'tri', color: '#fbe3c4', left: '-2%', bottom: '-11%', size: 33, rotate: -40, spin: 'size2', duration: 2.1 },
  { kind: 'tri', color: '#c7f4fb', left: '37%', bottom: '-3%', size: 26, rotate: 70, spin: 'size', duration: 2.6 },
  { kind: 'square', color: '#f9dce8', left: '70%', bottom: '-10%', size: 31, rotate: -12, spin: 'size2', duration: 1.9 },
]

const TRI = '50,8 94,88 6,88'
const SQUARE = '12,12 88,12 88,88 12,88'

export function PageTransitionIntro() {
  const [phase, setPhase] = useState<Phase>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'done'
      : 'enter',
  )

  useEffect(() => {
    if (phase === 'done') return
    const root = document.documentElement
    root.classList.add('is-intro-playing')
    const timers = [
      window.setTimeout(() => setPhase('load'), LOAD_AT),
      window.setTimeout(() => setPhase('end'), END_AT),
      window.setTimeout(() => setPhase('done'), DONE_AT),
    ]
    return () => {
      timers.forEach(window.clearTimeout)
      root.classList.remove('is-intro-playing')
    }
    // 타이머는 마운트 때 한 번만 건다.
  }, [])

  useEffect(() => {
    if (phase === 'done') document.documentElement.classList.remove('is-intro-playing')
  }, [phase])

  if (phase === 'done') return null

  const skip = () => {
    setPhase('end')
    window.setTimeout(() => setPhase('done'), DONE_AT - END_AT)
  }

  return (
    <div
      className={`intro-transition${phase === 'load' || phase === 'end' ? ' is-load' : ''}${phase === 'end' ? ' is-end' : ''}`}
      aria-hidden="true"
      onClick={skip}
    >
      <div className="intro-shapes">
        {SHAPES.map((shape, index) => (
          <span
            key={index}
            className={`intro-shape spin-${shape.spin}`}
            style={
              {
                left: shape.left,
                top: shape.top,
                bottom: shape.bottom,
                width: `${shape.size}vw`,
                '--shape-rotate': `${shape.rotate}deg`,
                '--shape-duration': `${shape.duration}s`,
              } as CSSProperties
            }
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
      <div className="intro-loading">
        <div className="intro-emblem">
          <SunMark mono />
        </div>
      </div>
    </div>
  )
}
