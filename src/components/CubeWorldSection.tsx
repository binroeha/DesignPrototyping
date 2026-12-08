import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent } from 'react'
import '../../styles/cubeworld.css'
import { ConnectionControl } from './ConnectionControl'
import type { Status } from '../lib/device'
import { isDemoMode } from '../lib/supabase'
import { loadCubeWorld, onCubeWorldProgress, type UnityInstance, type WorldState } from '../lib/cubeWorld'

const CAMERA_LABELS = ['정면', '위에서', '인간 시점']
const ERA_NAMES = ['나무 시대', '나무집 시대', '중세 시대', '아파트 시대', '사이버펑크 시대', '바벨탑', '우주로 탈출']
const ERA_THINGS = ['나무', '나무집', '중세 건물', '아파트', '미래 건물']
const ERA_SUBJECTS = ['나무가', '나무집이', '중세 건물이', '아파트가', '미래 건물이']
type Phase = 'idle' | 'loading' | 'ready' | 'error'

export function CubeWorldSection({
  status,
  onToggleConnect,
  sensorValue,
  onBack,
  onSunFall,
}: {
  status: Status
  onToggleConnect: () => void
  /** 센서 기울기(도). 앞으로 +, 뒤로 - */
  sensorValue: number | undefined
  onBack: () => void
  /** 바벨탑이 태양을 떨어뜨렸을 때 (진짜 조명 끄기) */
  onSunFall: () => void
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragLayerRef = useRef<HTMLDivElement>(null)
  const instanceRef = useRef<UnityInstance | null>(null)
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const [shouldLoad, setShouldLoad] = useState(false)
  const [visible, setVisible] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [world, setWorld] = useState<WorldState | null>(null)
  /** 센서 없이 바로 정한 태양 밝기(0~100). null이면 아직 손대지 않음 */
  const [manualSun, setManualSun] = useState<number | null>(null)
  const [sunDragging, setSunDragging] = useState(false)
  /** 센서 없이 바로 정한 세계 기울기(도). null이면 아직 손대지 않음 */
  const [manualTilt, setManualTilt] = useState<number | null>(null)
  const sunFallenRef = useRef(false)

  const ready = phase === 'ready'
  const send = useCallback((method: string, value?: string | number) => {
    instanceRef.current?.SendMessage('CubeWorld', method, value)
  }, [])

  // 대시보드를 보고 있을 때 미리 내려받기 시작한다.
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const preload = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setShouldLoad(true)
      },
      { rootMargin: '100% 0px' },
    )
    const onScreen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    preload.observe(section)
    onScreen.observe(section)
    return () => {
      preload.disconnect()
      onScreen.disconnect()
    }
  }, [])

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

  useEffect(() => {
    const onState = (event: Event) => setWorld((event as CustomEvent<WorldState>).detail)
    window.addEventListener('cubeworld:state', onState)
    return () => window.removeEventListener('cubeworld:state', onState)
  }, [])

  // 센서 기울기를 세계 회전으로 보낸다. 데모 모드의 가짜 값은 보내지 않는다.
  const sensorLive = status === 'connected' && !isDemoMode && sensorValue !== undefined
  useEffect(() => {
    if (!ready) return
    if (sensorLive) send('SetTilt', sensorValue)
    else if (manualTilt !== null) send('SetTilt', manualTilt)
    else send('ClearTilt')
  }, [ready, sensorLive, sensorValue, manualTilt, send])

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
  const handleTiltChange = (event: ChangeEvent<HTMLInputElement>) => setManualTilt(Number(event.target.value))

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
  const era = world?.era ?? 0
  const tiltPercent = manualTilt ?? 0
  const people = world?.people ?? 0

  return (
    <section className="cube-world" id="world" ref={sectionRef} aria-labelledby="world-title">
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

          <button className="t-label cube-world-back" type="button" onClick={onBack}>
            <span aria-hidden="true">↑</span> 대시보드
          </button>

          {ready && world && (
            <div className="cube-world-hud" aria-live="polite">
              <span className="chip">
                넘어진 인간 {world.fallen}/{world.people}
              </span>
              <span className={`chip${era >= 5 ? ' is-on' : ''}`}>
                {ERA_NAMES[era]}
                {era < 5 && world.total > 0 && ` · 남은 ${ERA_THINGS[era]} ${world.standing}/${world.total}`}
                {era < 5 && world.debris > 0 && ` · 치울 잔해 ${world.debris}`}
                {era === 5 && ` · 탑에 들어간 인간 ${world.entered}/${world.people}`}
              </span>
              {world.quaking && <span className="chip is-on">지진 중</span>}
              {world.zeroG && <span className="chip is-on">무중력</span>}
            </div>
          )}

          {ready && <p className="t-caption cube-world-hint">끌어서 둘러보고, 스크롤로 확대·축소해요</p>}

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
            <p className="t-body section-description">
              제품 가운데의 상자를 흔들고 돌리면 안의 세계도 함께 돌아요. 많이 기울일수록 인조 태양이 밝아집니다.
            </p>
          </header>

          <section className="card cube-world-card" aria-label="센서와 태양">
            <ConnectionControl status={status} onToggle={onToggleConnect} />
            <div className="card-divider" />
            <div className="cube-world-meter">
              <div className="cube-world-meter-head">
                <span className="t-label">인조 태양</span>
                <span className="t-label cube-world-number">
                  {sunPercent}%{sunPercent < 3 && ' · 밤'}
                </span>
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
                aria-label="인조 태양 밝기"
                aria-valuetext={`${sunPercent}%`}
              />
              <p className="t-caption card-meta">
                {sensorLive
                  ? `센서 ${Math.round(sensorValue ?? 0)}° · 세계 기울기 ${Math.round(world?.tilt ?? 0)}°`
                  : sunFallen
                    ? '태양이 떨어졌어요. 세계를 리셋하면 다시 걸려요'
                    : '밝아지면 10초 동안 유지되고, 더 밝아지지 않으면 천천히 꺼져요'}
              </p>
            </div>
            {!sensorLive && (
              <>
                <div className="card-divider" />
                <div className="cube-world-meter">
                  <div className="cube-world-meter-head">
                    <span className="t-label">세계 기울기</span>
                    <span className="t-label cube-world-number">{Math.round(world?.tilt ?? 0)}°</span>
                  </div>
                  <input
                    className="cube-world-sunslider cube-world-tiltslider"
                    type="range"
                    min={-75}
                    max={75}
                    step={1}
                    value={tiltPercent}
                    onChange={handleTiltChange}
                    disabled={!ready}
                    style={{ '--fill': `${((tiltPercent + 75) / 150) * 100}%` } as CSSProperties}
                    aria-label="세계 기울기 (센서 대신)"
                    aria-valuetext={`${tiltPercent}도`}
                  />
                  <p className="t-caption card-meta">센서 대신 상자를 기울여 볼 수 있어요. 빠르게 끌면 흔들려요</p>
                </div>
              </>
            )}
          </section>

          <section className="card cube-world-card" aria-label="인류의 진화">
            <div className="cube-world-meter">
              <div className="cube-world-meter-head">
                <span className="t-label">인류의 진화</span>
                <span className="t-label cube-world-number">{ERA_NAMES[era]}</span>
              </div>
              <ol className="cube-world-eras" aria-label="시대 순서">
                {ERA_NAMES.map((name, i) => (
                  <li key={name} className={i < era ? 'is-done' : i === era ? 'is-now' : undefined} title={name} />
                ))}
              </ol>
              <p className="t-caption card-meta">
                {era === 0
                  ? '나무가 뽑히면 일어난 인간이 가서 만져야 치워져요. 다 치우면 세상이 커지고 나무집을 지어요'
                  : era < 5
                    ? `${world?.minTilt ?? 0}° 이상 기울여야 ${ERA_SUBJECTS[era]} 무너져요. 인간들이 잔해를 다 치우면 세상이 15% 커지고 더 튼튼한 건물을 지어요`
                    : era === 5
                      ? world?.sunFallen
                        ? '태양이 떨어졌어요. 세상을 붙잡던 틀이 터지려 해요…'
                        : '모든 인간이 탑에 들어가면 꼭대기가 태양을 떨어뜨려요'
                      : '틀이 터져 나가고 인간들이 무중력 우주로 떠나요'}
                {world && world.scale > 1.001 && ` · 세상 크기 ×${world.scale.toFixed(2)}`}
              </p>
            </div>
          </section>

          <section className="card cube-world-card" aria-label="세계 조작">
            <div className="control-row">
              <div className="control-copy">
                <span className="t-label control-name">인간</span>
                <span className="t-caption card-meta">{people}명이 살고 있어요</span>
              </div>
              <div className="cube-world-stepper">
                <button type="button" onClick={() => send('RemovePerson')} disabled={!ready || people === 0} aria-label="인간 한 명 줄이기">
                  −
                </button>
                <span className="cube-world-number" aria-hidden="true">
                  {people}
                </span>
                <button type="button" onClick={() => send('AddPerson')} disabled={!ready || people >= 60} aria-label="인간 한 명 추가하기">
                  +
                </button>
              </div>
            </div>
            <div className="card-divider" />
            <div className="cube-world-actions">
              <button className="t-label cube-world-action" type="button" onClick={() => send('PlantTree')} disabled={!ready}>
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
                시점 · {CAMERA_LABELS[world?.camera ?? 0]}
              </button>
            </div>
          </section>

          <button className="t-label connection-button cube-world-reset" type="button" onClick={() => send('ResetWorld')} disabled={!ready}>
            세계 초기화
          </button>
        </aside>
      </div>
    </section>
  )
}
