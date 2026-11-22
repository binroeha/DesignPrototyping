import type { SVGProps } from 'react'

const RAY_COUNT = 10

/**
 * 햇님 심볼. 둥근 광선 + 원형 몸체 + 비스듬한 헤일로.
 * mono=true 이면 흰색 단색(로딩 화면 엠블럼용).
 */
export function SunMark({
  mono = false,
  ...props
}: SVGProps<SVGSVGElement> & { mono?: boolean }) {
  const ray = mono ? '#ffffff' : 'var(--color-sun-ray)'
  const core = mono ? '#ffffff' : 'url(#sun-core)'
  const halo = mono ? '#ffffff' : 'var(--color-brand)'

  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" {...props}>
      {!mono && (
        <defs>
          <radialGradient id="sun-core" cx="42%" cy="38%" r="62%">
            <stop offset="0%" stopColor="#fff6d6" />
            <stop offset="55%" stopColor="var(--color-sun)" />
            <stop offset="100%" stopColor="var(--color-sun-deep)" />
          </radialGradient>
        </defs>
      )}
      <g className="sun-mark-rays">
        {Array.from({ length: RAY_COUNT }, (_, index) => (
          <path
            key={index}
            d="M60 6 L66 22 L54 22 Z"
            fill={ray}
            stroke={ray}
            strokeWidth="5"
            strokeLinejoin="round"
            transform={`rotate(${(360 / RAY_COUNT) * index} 60 60)`}
          />
        ))}
      </g>
      <circle cx="60" cy="60" r="30" fill={core} />
      <ellipse
        className="sun-mark-halo"
        cx="60"
        cy="60"
        rx="44"
        ry="12"
        fill="none"
        stroke={halo}
        strokeWidth="3"
        opacity={mono ? 0.85 : 0.9}
        transform="rotate(-18 60 60)"
      />
    </svg>
  )
}
