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
 *  +200ms   별·햇님·나무·돌·인간이 가운데부터 차례로 튀어나와 화면을 채운다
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

// 전환 화면을 채우는 상자 속 세계의 요소들: 별, 햇님, 나무, 돌, 인간(체스말)
type ItemKind = 'star' | 'sun' | 'tree' | 'rock' | 'pawn'
type Item = { kind: ItemKind; x: number; y: number; size: number; tilt: number; delay: number; tone: number }

const COLS = 7
const ROWS = 4
const KINDS: ItemKind[] = ['star', 'tree', 'pawn', 'rock', 'sun', 'pawn', 'tree', 'star', 'rock', 'pawn']

/** 화면을 고르게(조금씩 어긋나게) 덮는 배치. 가운데에서 바깥으로 차례로 튀어나온다. */
const ITEMS: Item[] = (() => {
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const items: Item[] = []
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const i = row * COLS + col
      const x = ((col + 0.5 + (rand() - 0.5) * 0.7) / COLS) * 100
      const y = ((row + 0.5 + (rand() - 0.5) * 0.6) / ROWS) * 100
      const dist = Math.hypot((x - 50) / 50, (y - 50) / 50)
      items.push({
        kind: KINDS[(i * 3 + row) % KINDS.length],
        x,
        y,
        size: 9 + rand() * 6,
        tilt: (rand() - 0.5) * 30,
        delay: 0.12 + dist * 0.38 + rand() * 0.06,
        tone: Math.floor(rand() * 4),
      })
    }
  }
  return items
})()

const PAWN_COLORS = ['#fd8da2', '#b9a7f0', '#99d1fa', '#ffc97a']
const LEAF_COLORS = ['#7fc77a', '#9bd57f', '#6dbb86', '#8fcf9a']
const ROCK_COLORS = ['#b9bcc4', '#a7a9b3', '#cfcfd6', '#c2c4cc']

function ItemArt({ kind, tone }: { kind: ItemKind; tone: number }) {
  switch (kind) {
    case 'star':
      return (
        <polygon
          points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38"
          fill="#fff3b8"
          stroke="#fff3b8"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      )
    case 'sun':
      return (
        <>
          {Array.from({ length: 8 }, (_, i) => (
            <path
              key={i}
              d="M50 4 L57 20 L43 20 Z"
              fill="#ffb547"
              stroke="#ffb547"
              strokeWidth="4"
              strokeLinejoin="round"
              transform={`rotate(${i * 45} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="24" fill="#ffc94d" />
        </>
      )
    case 'tree':
      return (
        <>
          <rect x="43" y="54" width="14" height="38" rx="4" fill="#a7795a" />
          <circle cx="50" cy="40" r="30" fill={LEAF_COLORS[tone]} />
          <circle cx="40" cy="32" r="10" fill="#ffffff" opacity="0.18" />
        </>
      )
    case 'rock':
      return (
        <>
          <polygon points="10,80 22,48 46,30 74,36 92,64 82,84 32,90" fill={ROCK_COLORS[tone]} />
          <polygon points="22,48 46,30 52,58 30,70" fill="#ffffff" opacity="0.22" />
        </>
      )
    case 'pawn':
      return (
        <g fill={PAWN_COLORS[tone]}>
          <circle cx="50" cy="20" r="13" />
          <rect x="36" y="34" width="28" height="7" rx="3.5" />
          <path d="M41 41 H59 L67 78 H33 Z" />
          <rect x="24" y="78" width="52" height="14" rx="7" />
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
            className={`intro-item intro-item-${item.kind}`}
            style={
              {
                left: `${item.x}%`,
                top: `${item.y}%`,
                width: `${item.size}vmin`,
                '--item-tilt': `${item.tilt}deg`,
                '--item-delay': `${item.delay}s`,
              } as CSSProperties
            }
          >
            <svg viewBox="0 0 100 100">
              <ItemArt kind={item.kind} tone={item.tone} />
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
