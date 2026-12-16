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
 *  +200ms   별·햇님·나무·돌·체슬링 실루엣이 불규칙한 자리에서 차례로 튀어나와 커지며 화면을 채운다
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

// 전환 화면을 채우는 상자 속 세계의 요소들(별, 햇님, 나무, 돌, 체슬링).
// 배치·크기·색은 블루 아카이브 전환(.p_ef01~08)과 디자인 시스템의 파스텔 단색을 따른다:
// 큰 실루엣 몇 개가 불규칙하게, 일부는 화면 밖으로 걸쳐 놓인다.
type ItemKind = 'star' | 'sun' | 'tree' | 'rock' | 'pawn'
type Item = {
  kind: ItemKind
  color: string
  left: string
  top?: string
  bottom?: string
  size: number
  tilt: number
  delay: number
}

const CYAN = '#c7f4fb'
const PINK = '#f9dce8'
const WHITE = '#ffffff'
const LAVENDER = '#e2ddf6'
const SKY = '#d7ecfb'
const PEACH = '#fbe3c4'

const ITEMS: Item[] = [
  { kind: 'star', color: CYAN, left: '-5%', top: '-10%', size: 22, tilt: 12, delay: 0.2 },
  { kind: 'pawn', color: PINK, left: '7%', top: '12%', size: 26, tilt: -14, delay: 0.32 },
  { kind: 'sun', color: WHITE, left: '78%', top: '-6%', size: 28, tilt: -8, delay: 0.26 },
  { kind: 'tree', color: LAVENDER, left: '57%', top: '18%', size: 25, tilt: 10, delay: 0.44 },
  { kind: 'rock', color: SKY, left: '35%', top: '-4%', size: 25, tilt: 18, delay: 0.38 },
  { kind: 'sun', color: PEACH, left: '-3%', bottom: '-12%', size: 33, tilt: 16, delay: 0.5 },
  { kind: 'star', color: CYAN, left: '37%', bottom: '-5%', size: 26, tilt: -22, delay: 0.58 },
  { kind: 'pawn', color: PINK, left: '70%', bottom: '-10%', size: 30, tilt: 12, delay: 0.52 },
  { kind: 'tree', color: SKY, left: '20%', top: '40%', size: 19, tilt: -12, delay: 0.64 },
  { kind: 'rock', color: LAVENDER, left: '86%', top: '38%', size: 20, tilt: -30, delay: 0.68 },
]

/** 한 가지 색으로 채운 실루엣 (블루 아카이브 전환의 납작한 도형처럼) */
function ItemArt({ kind, color }: { kind: ItemKind; color: string }) {
  const round = { stroke: color, strokeWidth: 8, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'star':
      return <polygon points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38" fill={color} {...round} />
    case 'sun':
      return (
        <g fill={color}>
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d="M50 4 L57 19 L43 19 Z" {...round} strokeWidth={5} transform={`rotate(${i * 36} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="25" />
        </g>
      )
    case 'tree':
      return (
        <g fill={color}>
          <rect x="42" y="56" width="16" height="38" rx="6" />
          <circle cx="50" cy="40" r="32" />
        </g>
      )
    case 'rock':
      return <polygon points="10,80 22,48 46,30 74,36 92,64 82,84 32,90" fill={color} {...round} />
    case 'pawn':
      return (
        <g fill={color}>
          <circle cx="50" cy="20" r="14" />
          <rect x="35" y="35" width="30" height="8" rx="4" />
          <path d="M41 43 H59 L68 78 H32 Z" {...round} strokeWidth={4} />
          <rect x="22" y="78" width="56" height="16" rx="8" />
        </g>
      )
  }
}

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
      <div className="intro-items">
        {ITEMS.map((item, index) => (
          <span
            key={index}
            className="intro-item"
            style={
              {
                left: item.left,
                top: item.top,
                bottom: item.bottom,
                width: `${item.size}vw`,
                '--item-tilt': `${item.tilt}deg`,
                '--item-delay': `${item.delay}s`,
              } as CSSProperties
            }
          >
            <svg viewBox="0 0 100 100">
              <ItemArt kind={item.kind} color={item.color} />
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
