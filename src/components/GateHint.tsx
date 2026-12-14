import type { CSSProperties } from 'react'
import type { GateDir } from '../lib/useEdgeGate'

/** 화면 끝에서 더 밀 때 얼마나 밀었는지 채워지는 안내(화살표와 게이지만). 다 차면 다음 화면으로 넘어간다. */
export function GateHint({
  dir,
  amount,
  visible,
}: {
  dir: GateDir
  amount: number
  visible: boolean
}) {
  return (
    <div
      className={`gate-hint gate-hint-${dir}${visible ? ' is-visible' : ''}${amount > 0 ? ' is-pulling' : ''}`}
      style={{ '--gate': amount } as CSSProperties}
      aria-hidden="true"
    >
      <i />
      <b className="gate-hint-bar">
        <span />
      </b>
    </div>
  )
}
