import type { CSSProperties } from 'react'

/*
 * 집들 사이와 양옆을 채우는 평면 파스텔 소품: 나무, 뾰족나무, 덤불, 바위, 체스 인간.
 * 좌표는 .houses 상자 기준이고, x는 left 값(CSS 길이), w는 그림 폭(px)이다.
 */

type Kind = 'tree' | 'pine' | 'bush' | 'rock' | 'pawn'
type PawnColor = 'brand' | 'sun' | 'pink' | 'soft' | 'accent' | 'theme' | 'text' | 'body'
export type DecorItem = { kind: Kind; x: string; w: number; color?: PawnColor; back?: boolean }

const PAWN: Record<PawnColor, [string, string]> = {
  brand: ['#99d1fa', '#6fb6ea'],
  sun: ['#ffd66b', '#f0b63a'],
  pink: ['#fd8da2', '#e86a83'],
  soft: ['#cfe6fb', '#a9cdef'],
  accent: ['#5b8fc9', '#336ca5'],
  theme: ['#cfc6f3', '#a99de0'],
  text: ['#6b7385', '#454c5c'],
  body: ['#bcd2ee', '#93b2db'],
}

function Art({ kind, color = 'brand' }: { kind: Kind; color?: PawnColor }) {
  if (kind === 'tree')
    return (
      <svg viewBox="0 0 100 140">
        <rect x="44" y="88" width="12" height="52" rx="3" fill="#b58763" />
        <circle cx="50" cy="54" r="38" fill="#a8d69a" />
        <circle cx="28" cy="74" r="24" fill="#93c886" />
        <circle cx="72" cy="74" r="24" fill="#93c886" />
        <circle cx="40" cy="40" r="13" fill="#c2e6b4" />
      </svg>
    )
  if (kind === 'pine')
    return (
      <svg viewBox="0 0 80 150">
        <rect x="34" y="118" width="12" height="32" rx="3" fill="#a77c5d" />
        <path d="M40 4 70 62H10z" fill="#9fd1a4" />
        <path d="M40 34 76 100H4z" fill="#8cc595" />
        <path d="M40 64 80 126H0z" fill="#7cb987" />
        <path d="M40 4 52 28H30z" fill="#bfe3c1" />
      </svg>
    )
  if (kind === 'bush')
    return (
      <svg viewBox="0 0 120 50">
        <circle cx="30" cy="34" r="22" fill="#93c886" />
        <circle cx="62" cy="26" r="26" fill="#a8d69a" />
        <circle cx="94" cy="34" r="22" fill="#93c886" />
        <rect x="8" y="34" width="108" height="16" fill="#93c886" />
        <circle cx="56" cy="18" r="8" fill="#c2e6b4" />
      </svg>
    )
  if (kind === 'rock')
    return (
      <svg viewBox="0 0 100 60">
        <path d="M6 60C2 40 18 18 40 14 58 8 82 18 92 38 96 48 96 56 94 60z" fill="#c3cad6" />
        <path d="M30 26C42 18 60 18 70 26 58 24 44 26 34 34z" fill="#dde2ea" />
      </svg>
    )
  const [c, d] = PAWN[color]
  return (
    <svg viewBox="0 0 72 100">
      <path d="M12 88C16 70 24 62 26 54H46C48 62 56 70 60 88z" fill={c} />
      <rect x="16" y="46" width="40" height="11" rx="5.5" fill={d} />
      <circle cx="36" cy="28" r="19" fill={c} />
      <circle cx="29" cy="21" r="6" fill="#ffffff" opacity="0.55" />
      <rect x="4" y="85" width="64" height="14" rx="7" fill={d} />
    </svg>
  )
}

export function TownDecor({ items }: { items: DecorItem[] }) {
  return (
    <div className="town-decor" aria-hidden="true">
      {items.map((it, i) => (
        <span
          key={i}
          className={`town-item is-${it.kind}${it.back ? ' is-back' : ''}${it.x.startsWith('-') || it.x.startsWith('calc(100% +') ? ' is-flank' : ''}`}
          style={{ left: it.x, width: it.w } as CSSProperties}
        >
          <Art kind={it.kind} color={it.color} />
        </span>
      ))}
    </div>
  )
}

/* 세 집: 칸 폭 c = (100% - 24px - 2 * 간격) / 3 */
const COL = 'calc((100% - 24px - 2 * var(--hg)) / 3)'
const GAP1 = `calc(12px + ${COL} + var(--hg) / 2)`
const GAP2 = `calc(12px + 2 * ${COL} + 1.5 * var(--hg))`

export const HOUSE_DECOR: DecorItem[] = [
  { kind: 'tree', x: '-190px', w: 170, back: true },
  { kind: 'pine', x: '-90px', w: 92, back: true },
  { kind: 'bush', x: '-150px', w: 110 },
  { kind: 'pawn', x: '-70px', w: 70, color: 'brand' },
  { kind: 'pawn', x: '-18px', w: 60, color: 'sun' },
  { kind: 'tree', x: GAP1, w: 120, back: true },
  { kind: 'pawn', x: GAP1, w: 62, color: 'soft' },
  { kind: 'rock', x: GAP2, w: 64 },
  { kind: 'pawn', x: `calc(${GAP2} + 4px)`, w: 58, color: 'accent', back: true },
  { kind: 'rock', x: 'calc(100% + 14px)', w: 76 },
  { kind: 'pawn', x: 'calc(100% + 70px)', w: 66, color: 'pink' },
  { kind: 'tree', x: 'calc(100% + 160px)', w: 160, back: true },
  { kind: 'bush', x: 'calc(100% + 120px)', w: 100 },
]

/* 두 랜드마크: 좌우 6% 여백, 가운데 간격 */
export const LANDMARK_DECOR: DecorItem[] = [
  { kind: 'pine', x: '-120px', w: 100, back: true },
  { kind: 'pawn', x: '2%', w: 66, color: 'theme' },
  { kind: 'rock', x: '-40px', w: 70 },
  { kind: 'pine', x: 'calc(50% - 16px)', w: 96, back: true },
  { kind: 'bush', x: 'calc(50% - 16px)', w: 90 },
  { kind: 'pawn', x: '98%', w: 62, color: 'text' },
  { kind: 'pawn', x: 'calc(100% + 50px)', w: 68, color: 'body' },
  { kind: 'tree', x: 'calc(100% + 150px)', w: 150, back: true },
  { kind: 'rock', x: 'calc(100% + 100px)', w: 60 },
]
