import type { CSSProperties, ReactNode } from 'react'
import type { GateDir } from '../lib/useEdgeGate'

/** 화면 끝에서 더 밀 때 얼마나 밀었는지 채워지는 안내. 다 차면 다음 화면으로 넘어간다. */
export function GateHint({
  dir,
  amount,
  visible,
  children,
}: {
  dir: GateDir
  amount: number
  visible: boolean
  children: ReactNode
}) {
  return (
    <div
      className={`gate-hint gate-hint-${dir}${visible ? ' is-visible' : ''}${amount > 0 ? ' is-pulling' : ''}`}
      style={{ '--gate': amount } as CSSProperties}
      aria-hidden="true"
    >
      <i />
      <span>{children}</span>
      <b className="gate-hint-bar">
        <span />
      </b>
    </div>
  )
}
