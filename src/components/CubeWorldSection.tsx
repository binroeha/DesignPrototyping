import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent } from 'react'
import '../../styles/cubeworld.css'
import type { Status } from '../lib/device'
import { isDemoMode } from '../lib/supabase'
import { PRODUCT } from '../product'
import { loadCubeWorld, onCubeWorldProgress, type UnityInstance, type WorldState } from '../lib/cubeWorld'

const GLITCH_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*;-_+=?<>/'
/** 고장 난 계기판처럼 아무 뜻 없는 문자열 */
function glitchText() {
  const length = 8 + Math.floor(Math.random() * 8)
  let text = ''
  for (let i = 0; i < length; i += 1) text += GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)]
  return text
}

const CAMERA_LABELS = ['정면', '위에서', '체슬링 시점']
// 맨 앞은 태양이 켜지기 전의 황무지. 마지막 칸(???)은 폭발과 함께 ??????????로 바뀐다.
const ERA_NAMES = ['생명이 없는 시대', '원시 시대', '고대 시대', '중세 시대', '현대 시대', '사이버펑크 시대', '???']
const ESCAPE_NAME = '??????????'
type Phase = 'idle' | 'loading' | 'ready' | 'error'

/** 이 각도 미만의 센서 기울기는 0으로 본다 */
const SENSOR_DEADZONE = 3
/** 유니티 CubeWorld.SensorScale 과 같은 값 */
const UNITY_TILT_SCALE = 1.2
/** 센서 기울기 표시 막대의 양 끝 각도 */
const TILT_RANGE = 75

/** 페이지 배경 --gradient-sky-haze (위 #bfe4f6 → 아래 #e8e4ec) 에서 t(0~1) 위치의 색 */
const SKY_TOP = [0xbf, 0xe4, 0xf6]
const SKY_BOTTOM = [0xe8, 0xe4, 0xec]
function skyColorAt(t: number) {
  const k = Math.min(1, Math.max(0, t))
  return `#${SKY_TOP.map((c, i) => Math.round(c + (SKY_BOTTOM[i] - c) * k).toString(16).padStart(2, '0')).join('')}`
}

export function CubeWorldSection({
  active,
  status,
  sensorValue,
  onReady,
  onSunFall,
}: {
  /** 지금 보고 있는 화면인지. 아니면 숨겨 두고 세계를 멈춘다. */
  active: boolean
  status: Status
  /** 센서 기울기(도). 앞으로 +, 뒤로 - */
  sensorValue: number | undefined
  /** 세계가 다 불러와져 실행됐을 때 (센서 자동 연결) */
  onReady: () => void
  /** 바벨탑이 태양을 떨어뜨렸을 때 (진짜 조명 끄기) */
  onSunFall: () => void
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragLayerRef = useRef<HTMLDivElement>(null)
  const instanceRef = useRef<UnityInstance | null>(null)
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const [shouldLoad, setShouldLoad] = useState(false)
  const visible = active
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [world, setWorld] = useState<WorldState | null>(null)
  /** 센서 없이 바로 정한 태양 밝기(0~100). null이면 아직 손대지 않음 */
  const [manualSun, setManualSun] = useState<number | null>(null)
  const [sunDragging, setSunDragging] = useState(false)
  const sunFallenRef = useRef(false)
  /** Shift+숫자로 잠깐 강제로 정한 기울기(도). null이면 없음 */
  const [forcedTilt, setForcedTilt] = useState<number | null>(null)

  const ready = phase === 'ready'
  const send = useCallback((method: string, value?: string | number) => {
    instanceRef.current?.SendMessage('CubeWorld', method, value)
  }, [])

  // 조립 장면을 보는 동안 조금 뒤에 미리 내려받기 시작하고, 이 화면으로 오면 바로 불러온다.
  useEffect(() => {
    if (active) {
      setShouldLoad(true)
      return
    }
    const timer = window.setTimeout(() => setShouldLoad(true), 3500)
    return () => window.clearTimeout(timer)
  }, [active])

  useEffect(() => onCubeWorldProgress(setProgress), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!shouldLoad || !canvas) return
    let active = true
    setPhase('loading')
    loadCubeWorld(canvas)
      .then((instance) => {
        if (!active) return
        instanceRef.current = instance
        setPhase('ready')
      })
      .catch((error: unknown) => {
        console.error('상자 속 세계를 불러오지 못했습니다.', error)
        if (active) setPhase('error')
      })
    return () => {
      active = false
    }
  }, [shouldLoad, attempt])

  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  useEffect(() => {
    if (ready) onReadyRef.current()
  }, [ready])

  useEffect(() => {
    const onState = (event: Event) => setWorld((event as CustomEvent<WorldState>).detail)
    window.addEventListener('cubeworld:state', onState)
    return () => window.removeEventListener('cubeworld:state', onState)
  }, [])

  // 센서 기울기를 세계 회전으로 보낸다. 데모 모드의 가짜 값은 보내지 않는다.
  const sensorLive = status === 'connected' && !isDemoMode && sensorValue !== undefined
  useEffect(() => {
    if (!ready) return
    // 유니티는 센서 값을 1.2배로 돌리므로, 세계가 정확히 그 각도가 되게 나눠서 보낸다.
    if (forcedTilt !== null) send('SetTilt', forcedTilt / UNITY_TILT_SCALE)
    // 0~2°대의 작은 떨림은 무시하고 3° 이상 기울였을 때부터 세계에 반영한다.
    else if (sensorLive) send('SetTilt', Math.abs(sensorValue) < SENSOR_DEADZONE ? 0 : sensorValue)
    else send('ClearTilt')
  }, [ready, forcedTilt, sensorLive, sensorValue, send])

  // 게임 속 낮 하늘을 페이지 배경과 똑같이: 게임 화면 위·아래 높이의 배경 그라데이션 색을 보낸다.
  useEffect(() => {
    if (!ready || !active) return
    const sendSky = () => {
      const section = sectionRef.current
      const stage = canvasRef.current
      if (!section || !stage) return
      const box = section.getBoundingClientRect()
      const rect = stage.getBoundingClientRect()
      if (box.height <= 0) return
      const at = (y: number) => skyColorAt((y - box.top) / box.height)
      send('SetDaySky', `${at(rect.top)},${at(rect.bottom)}`)
    }
    sendSky()
    window.addEventListener('resize', sendSky)
    return () => window.removeEventListener('resize', sendSky)
  }, [ready, active, send])

  // Shift+1~9: 2초 동안 10°~90°로 기울인다. (화면에는 알리지 않는 숨은 명령)
  useEffect(() => {
    if (!active) return
    let timer: number | undefined
    const onKey = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
      const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
      if (!match) return
      event.preventDefault()
      setForcedTilt(Number(match[1]) * 10)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setForcedTilt(null), 2000)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(timer)
      setForcedTilt(null)
    }
  }, [active])

  // 태양이 떨어지는 순간 한 번만 알린다.
  const sunFallen = world?.sunFallen ?? false
  useEffect(() => {
    if (sunFallen && !sunFallenRef.current) onSunFall()
    sunFallenRef.current = sunFallen
  }, [sunFallen, onSunFall])

  // 센서가 연결되면 센서가 태양을 정하고, 연결이 없으면 바로 직접 정할 수 있다.
  useEffect(() => {
    if (!ready) return
    if (sensorLive || manualSun === null) send('ClearSunLevel')
    else send('SetSunLevel', manualSun / 100)
  }, [ready, sensorLive, manualSun, send])

  const handleSunChange = (event: ChangeEvent<HTMLInputElement>) => setManualSun(Number(event.target.value))

  // 화면 밖에 있을 때는 세계를 멈춰 둔다.
  useEffect(() => {
    if (ready) send('SetPaused', visible ? 0 : 1)
  }, [ready, visible, send])

  // 마우스 휠은 카메라 확대·축소에만 쓴다. 페이지가 같이 스크롤되지 않도록 passive를 끈다.
  useEffect(() => {
    const layer = dragLayerRef.current
    if (!layer || !ready) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
      const delta = Math.max(-200, Math.min(200, event.deltaY * scale))
      if (delta !== 0) send('Zoom', delta)
    }
    layer.addEventListener('wheel', onWheel, { passive: false })
    return () => layer.removeEventListener('wheel', onWheel)
  }, [ready, send])

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!ready) return
    event.preventDefault() // 끄는 동안 주변 글자가 선택되지 않게
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    drag.x = event.clientX
    drag.y = event.clientY
    if (dx !== 0 || dy !== 0) send('Drag', `${dx},${dy}`)
  }
  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id !== event.pointerId) return
    dragRef.current = null
    send('EndDrag')
  }

  const reportedSun = Math.round((world?.sun ?? 0) * 100)
  const sunManual = !sensorLive && manualSun !== null
  // 끄는 동안에는 손가락 위치를, 놓으면 실제 밝기(10초 뒤 천천히 줄어듦)를 보여 준다.
  const sunPercent = sunManual && sunDragging ? manualSun : reportedSun
  // 태양이 떨어진 순간부터 밝기 값이 고장 난 것처럼 깨진 문자로 1초에 5번 바뀌고, 틀이 터지면 ???%로 멈춘다.
  const exploded = world?.exploded ?? false
  const glitching = sunFallen && !exploded
  const [glitch, setGlitch] = useState('')
  useEffect(() => {
    if (!glitching) return
    const roll = () => setGlitch(glitchText())
    roll()
    const timer = window.setInterval(roll, 200)
    return () => window.clearInterval(timer)
  }, [glitching])
  const sunLabel = exploded ? '???%' : glitching ? glitch : `${sunPercent}%`
  const era = world?.era ?? 0
  // 받은 센서 기울기만 보여 준다 (손으로 움직일 수 없음). 센서 값이 없으면 0°.
  const sensorTilt = sensorLive ? Math.round(sensorValue ?? 0) : 0
  const sensorTiltPos = ((Math.max(-TILT_RANGE, Math.min(TILT_RANGE, sensorTilt)) + TILT_RANGE) / (TILT_RANGE * 2)) * 100
  const people = world?.people ?? 0
  // 처음엔 황무지: 태양이 한 번 켜지기 전까지는 체슬링·나무를 직접 놓을 수 없다.
  const bloomed = world?.bloomed ?? false
  // 표시용 단계: 0 생명이 없는 시대(황무지), 1~6 = Unity 시대 0~5. 탈출(6)은 ??? 칸에 그대로 머문다.
  const eraStep = bloomed ? Math.min(era, 5) + 1 : 0
  const eraLabel = era >= 6 || world?.escaping ? ESCAPE_NAME : ERA_NAMES[eraStep]

  return (
    <section
      className={`cube-world${active ? '' : ' is-offscreen'}`}
      id="world"
      ref={sectionRef}
      aria-labelledby="world-title"
      aria-hidden={!active}
      inert={!active}
    >
      <div className="cube-world-inner">
        <div className="cube-world-stage">
          <canvas ref={canvasRef} className="cube-world-canvas" id="cube-world-canvas" tabIndex={-1} aria-label="상자 속 세계 3D 화면" />
          <div
            ref={dragLayerRef}
            className={`cube-world-drag${ready ? ' is-ready' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            aria-hidden="true"
          />

          {!ready && (
            <div className="cube-world-loading" role="status">
              {phase === 'error' ? (
                <>
                  <p className="t-label">세계를 불러오지 못했어요</p>
                  <button className="t-label connection-button" type="button" onClick={() => setAttempt((n) => n + 1)}>
                    다시 시도
                  </button>
                </>
              ) : (
                <>
                  <p className="t-label">상자 속 세계를 여는 중…</p>
                  <div className="cube-world-progress" aria-hidden="true">
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                  <p className="t-caption">{Math.round(progress * 100)}%</p>
                </>
              )}
            </div>
          )}

          {/* 패널을 스크롤하지 않아도 항상 보이는 리셋 버튼 */}
          <button className="t-label cube-world-reset-float" type="button" onClick={() => send('ResetWorld')} disabled={!ready}>
            <span aria-hidden="true">↺</span> 세계 리셋
          </button>
        </div>

        <aside className="cube-world-panel">
          <header className="section-header cube-world-header">
            <p className="t-eyebrow">- WORLD -</p>
            <h2 id="world-title" className="t-title">
              상자 속 세계
            </h2>
          </header>

          <section className="card cube-world-card" aria-label="태양과 시대">
            <div className="cube-world-meter">
              <div className="cube-world-meter-head">
                <span className="t-label">태양</span>
                <span className={`t-label cube-world-number${glitching ? ' is-glitch' : ''}`}>{sunLabel}</span>
              </div>
              <input
                className="cube-world-sunslider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={sunPercent}
                onChange={handleSunChange}
                onPointerDown={() => setSunDragging(true)}
                onPointerUp={() => setSunDragging(false)}
                onPointerCancel={() => setSunDragging(false)}
                onBlur={() => setSunDragging(false)}
                disabled={!ready || sensorLive || sunFallen}
                style={{ '--fill': `${sunPercent}%` } as CSSProperties}
                aria-label="태양 밝기"
                aria-valuetext={sunLabel}
              />
            </div>
            <div className="card-divider" />
            <div className="cube-world-meter">
              <div className="cube-world-meter-head">
                <span className="t-label">센서 기울기</span>
                <span className="t-label cube-world-number">{sensorTilt}°</span>
              </div>
              <div
                className="cube-world-tiltmeter"
                role="meter"
                aria-label="센서 기울기"
                aria-valuemin={-TILT_RANGE}
                aria-valuemax={TILT_RANGE}
                aria-valuenow={sensorTilt}
                aria-valuetext={`${sensorTilt}도`}
              >
                <span style={{ left: `calc(11px + (100% - 22px) * ${sensorTiltPos / 100})` }} />
              </div>
            </div>
            <div className="card-divider" />
            <div className="cube-world-meter">
              <div className="cube-world-meter-head">
                <span className="t-label">인류의 진화</span>
                <span className="t-label cube-world-number">{eraLabel}</span>
              </div>
              <ol className="cube-world-eras" aria-label="시대 순서">
                {ERA_NAMES.map((name, i) => (
                  <li key={name} className={i < eraStep ? 'is-done' : i === eraStep ? 'is-now' : undefined} title={name} />
                ))}
              </ol>
            </div>
          </section>

          <section className="card cube-world-card" aria-label="세계 조작">
            <div className="control-row">
              <div className="control-copy">
                <span className="t-label control-name">체슬링</span>
              </div>
              <div className="cube-world-stepper">
                <button type="button" onClick={() => send('RemovePerson')} disabled={!ready || people === 0} aria-label="체슬링 한 명 줄이기">
                  −
                </button>
                <span className="cube-world-number" aria-hidden="true">
                  {people}
                </span>
                <button type="button" onClick={() => send('AddPerson')} disabled={!ready || !bloomed || people >= 60} aria-label="체슬링 한 명 추가하기">
                  +
                </button>
              </div>
            </div>
            <div className="card-divider" />
            <div className="cube-world-actions">
              <button className="t-label cube-world-action" type="button" onClick={() => send('PlantTree')} disabled={!ready || !bloomed}>
                나무 심기
              </button>
              <button className="t-label cube-world-action" type="button" onClick={() => send('DropRock')} disabled={!ready}>
                바위 떨어뜨리기
              </button>
              <button className="t-label cube-world-action" type="button" onClick={() => send('Earthquake')} disabled={!ready}>
                지진 일으키기
              </button>
              <button
                className={`t-label cube-world-action${world?.zeroG ? ' is-on' : ''}`}
                type="button"
                onClick={() => send('ToggleZeroG')}
                disabled={!ready}
                aria-pressed={world?.zeroG ?? false}
              >
                무중력
              </button>
              <button className="t-label cube-world-action is-wide" type="button" onClick={() => send('CycleCamera')} disabled={!ready}>
                시점, {CAMERA_LABELS[world?.camera ?? 0]}
              </button>
            </div>
          </section>

          <p className="t-caption cube-world-copy">© 2026 {PRODUCT.name}, Design Prototyping</p>
        </aside>
      </div>
    </section>
  )
}
