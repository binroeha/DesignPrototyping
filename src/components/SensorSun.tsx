import { useEffect, useRef, type CSSProperties } from 'react'
import { SENSOR_MAX, SENSOR_MIN } from '../product'
import type { Reading } from '../lib/device'
import { SunMark } from './SunMark'

export function SensorSun({
  power,
  readings,
}: {
  power: boolean
  readings: Reading[]
}) {
  const armRef = useRef<HTMLDivElement>(null)
  const motionLevelRef = useRef(0)
  const currentValue = readings.at(-1)?.value
  const level =
    currentValue === undefined
      ? 0
      : // 앞(+)·뒤(−) 어느 쪽으로 기울여도 크기만큼 흔들린다.
        Math.min(1, Math.max(0, (Math.abs(currentValue) - SENSOR_MIN) / (SENSOR_MAX - SENSOR_MIN)))
  const responseLevel = Math.sqrt(level)
  motionLevelRef.current = responseLevel

  const sunStyle: CSSProperties & { '--level': number } = { '--level': responseLevel }

  // 그네처럼 위쪽 고정점을 축으로 흔들린다. 센서값이 클수록 빠르고 크게.
  useEffect(() => {
    const arm = armRef.current
    if (arm === null) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    let previousTime = 0
    let phase = 0
    let speedLevel = motionLevelRef.current

    const animate = (time: number) => {
      if (previousTime !== 0) {
        const delta = Math.min((time - previousTime) / 1000, 0.05)
        speedLevel += (motionLevelRef.current - speedLevel) * (1 - Math.exp(-delta * 3))
        phase += (2 * Math.PI * delta) / (4 - speedLevel * 3.2)
        arm.style.transform = `rotate(${Math.sin(phase) * (6 + speedLevel * 12)}deg)`
      }
      previousTime = time
      frame = window.requestAnimationFrame(animate)
    }

    frame = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frame)
  }, [])

  return (
    <section className="card sun-card" aria-label="햇님 상태">
      <div className="card-head">
        <span className="t-label card-title">햇님 밝기</span>
        <span className={`chip${power ? ' is-on' : ''}`}>{power ? 'ON' : 'OFF'}</span>
      </div>
      <div
        className="sun-swing"
        role="img"
        aria-label={power ? `햇님 밝기 ${Math.round(responseLevel * 100)}%` : '햇님 꺼짐'}
        data-power={power ? 'on' : 'off'}
        style={sunStyle}
      >
        <div className="sun-swing-bar" />
        <div className="sun-swing-arm" ref={armRef}>
          <span className="sun-swing-rope" />
          <span className="sun-swing-rope" />
          <SunMark className="sun-swing-sun" />
        </div>
      </div>
      <p className="t-value sensor-value">
        {currentValue === undefined ? '—' : new Intl.NumberFormat('ko-KR').format(currentValue)}
      </p>
      <p className="t-caption sensor-caption">흔들림 센서값</p>
    </section>
  )
}
