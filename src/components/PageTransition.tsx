import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { SunMark } from './SunMark'

export type TransitionRun = {
  id: number
  /** 로딩 화면이 화면을 완전히 덮은 시점에 호출 (여기서 스크롤을 옮긴다) */
  onCovered?: () => void
}

type Phase = 'enter' | 'load' | 'end'

/*
 * 블루 아카이브 페이지 전환(.prog_wrap) 타이밍.
 *  0ms      오버레이 생성 (opacity 0, scale 3)
 *  ~60ms    load: scale 3→1, opacity 0→1 · 200ms ease-in
 *  +200ms   도형 8개 회전·확대 (size / size2 키프레임)
 *  +1000ms  로딩 화면 팝업 · 200ms cubic-bezier(.5,.25,.51,1.4)
 *  1500ms   덮인 상태 → 다음 화면으로 이동 (원본은 1756ms에 다음 섹션 마운트)
 *  2050ms   end: rotateX(-90deg) 플립 · 200ms ease-in
 *  2300ms   언마운트
 */
const LOAD_AT = 60
const COVER_AT = 1500
const END_AT = 2050
const DONE_AT = 2300
export const TRANSITION_CLASS = 'is-transitioning'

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

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** run이 바뀔 때마다 전환을 한 번 재생한다. */
export function PageTransition({ run, onDone }: { run: TransitionRun | null; onDone: () => void }) {
  // 실행(run.id)별 단계. 새 실행이 들어오면 자동으로 'enter'부터 시작한다.
  const [state, setState] = useState<{ id: number; phase: Phase }>({ id: -1, phase: 'enter' })
  const phase: Phase = run && state.id === run.id ? state.phase : 'enter'
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (!run) return
    const root = document.documentElement

    // 움직임 줄이기: 연출 없이 바로 이동
    if (prefersReducedMotion()) {
      run.onCovered?.()
      onDoneRef.current()
      return
    }

    const setPhase = (next: Phase) => setState({ id: run.id, phase: next })
    root.classList.add(TRANSITION_CLASS)
    const timers = [
      window.setTimeout(() => setPhase('load'), LOAD_AT),
      window.setTimeout(() => run.onCovered?.(), COVER_AT),
      window.setTimeout(() => setPhase('end'), END_AT),
      window.setTimeout(() => {
        root.classList.remove(TRANSITION_CLASS)
        onDoneRef.current()
      }, DONE_AT),
    ]
    return () => {
      timers.forEach(window.clearTimeout)
      root.classList.remove(TRANSITION_CLASS)
    }
  }, [run])

  if (!run || prefersReducedMotion()) return null

  return (
    <div
      key={run.id}
      className={`intro-transition${phase !== 'enter' ? ' is-load' : ''}${phase === 'end' ? ' is-end' : ''}`}
      aria-hidden="true"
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

/** 전환 뒤 고정 헤더 높이를 고려해 해당 섹션 맨 위로 즉시 이동 */
export function jumpToSection(id: string, { onlyForward = false } = {}) {
  const element = document.getElementById(id)
  if (!element) return
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0
  const top = id === 'prototype' ? 0 : element.getBoundingClientRect().top + window.scrollY - header
  if (onlyForward && window.scrollY >= top) return
  window.scrollTo({ top, behavior: 'instant' })
}
