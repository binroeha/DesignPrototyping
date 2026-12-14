import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PageTransition, TRANSITION_CLASS, type TransitionRun } from './components/PageTransition'
import { GateHint } from './components/GateHint'
import { LocationBand, SCREEN_ORDER as ORDER, type Screen } from './components/LocationBand'
import { CubeWorldSection } from './components/CubeWorldSection'
import { ProductIntro } from './components/ProductIntro'
import { SoftwarePage } from './components/SoftwarePage'
import { HERO_STOP_RAW, heroProgress, jumpToHeroProgress } from './lib/sunScroll'
import { canScrollInside, useEdgeGate, type GateDir } from './lib/useEdgeGate'
import { connectSensor, disconnectSensor, setLedPower } from './lib/device'
import type { Status } from './lib/device'
import { PRODUCT } from './product'

// three.js 번들은 따로 불러오고, 그동안 같은 크기의 자리를 잡아 둔다.
const SunSwingScene = lazy(() =>
  import('./components/SunSwingScene').then(({ SunSwingScene }) => ({ default: SunSwingScene })),
)

/*
 * 화면은 네 개이고, 한 번에 하나만 문서에 놓인다 (다른 화면이 위아래로 비치지 않게).
 *   hero   스크롤 조립 장면. 끝까지 내린 뒤 한 번 더 충분히 밀면 → intro
 *   intro  제품 소개. 맨 아래에서 더 밀면 → world, 맨 위에서 더 올리면 → hero의 끝(정지 상태)
 *   world  상자 속 세계. 맨 위에서 더 올리면 → intro의 맨 아래, 맨 아래에서 더 내리면 → software
 *   software  소프트웨어. 맨 위에서 더 올리면 → world
 */

const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight

/** 이 시간 동안 새 센서 값이 없으면 기기가 끊긴 것으로 보고 기울기를 놓는다 */
const SENSOR_STALE_MS = 3000

export default function App() {
  const [screen, setScreen] = useState<Screen>('hero')
  // 화면을 바꾼 뒤 옮길 위치: 아래로 왔으면 새 화면의 처음, 위로 왔으면 끝
  const pendingScroll = useRef<{ screen: Screen; at: 'start' | 'end' } | null>(null)
  // 첫 진입 때 한 번 재생하고, 이후 화면 이동마다 다시 재생한다.
  const [transition, setTransition] = useState<TransitionRun | null>({ id: 0 })
  const [status, setStatus] = useState<Status>('disconnected')
  const [atHeroEnd, setAtHeroEnd] = useState(false)
  // '정지'에 닿으면 안내를 보이되, 1초 동안 아무 입력이 없으면 치운다.
  const [heroHintAwake, setHeroHintAwake] = useState(false)
  // 지금 들어오는 값만 세계를 기울인다: DB에 남은 옛 값이나 끊긴 뒤 마지막 값은 쓰지 않는다.
  const [liveValue, setLiveValue] = useState<number | undefined>(undefined)
  const staleTimer = useRef<number | undefined>(undefined)

  const goTo = useCallback((next: Screen, at: 'start' | 'end') => {
    setTransition((current) =>
      current
        ? current
        : {
            id: Date.now(),
            onCovered: () => {
              pendingScroll.current = { screen: next, at }
              setScreen(next)
            },
          },
    )
  }, [])

  // 화면이 바뀐 직후(그리기 전에) 새 화면의 시작 위치로 옮긴다.
  useLayoutEffect(() => {
    const target = pendingScroll.current
    if (!target || target.screen !== screen) return
    pendingScroll.current = null
    if (screen === 'hero') {
      jumpToHeroProgress(1)
      return
    }
    window.scrollTo({ top: target.at === 'end' ? maxScroll() : 0, behavior: 'instant' })
    if (target.at !== 'end') return
    // 사진이 늦게 불러와져 페이지가 길어져도 잠깐 동안은 맨 아래에 붙어 있는다.
    const stick = () => window.scrollTo({ top: maxScroll(), behavior: 'instant' })
    const observer = new ResizeObserver(stick)
    observer.observe(document.body)
    const stop = () => observer.disconnect()
    const timer = window.setTimeout(stop, 1500)
    // 넘어온 손짓의 남은 휠은 무시하고, 그 뒤에 직접 스크롤하면 바로 놓아 준다.
    const listenTimer = window.setTimeout(() => {
      window.addEventListener('wheel', stop, { once: true, passive: true })
      window.addEventListener('touchstart', stop, { once: true, passive: true })
    }, 600)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(listenTimer)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      stop()
    }
  }, [screen])

  const atEdge = useCallback(
    (dir: GateDir, target: EventTarget | null) => {
      if (screen === 'hero') return dir === 'down' && window.scrollY >= maxScroll() - 2
      if (screen === 'intro') return dir === 'down' ? window.scrollY >= maxScroll() - 2 : window.scrollY <= 2
      if (screen === 'software') return dir === 'up' && window.scrollY <= 2
      if (dir === 'up' ? window.scrollY > 2 : window.scrollY < maxScroll() - 2) return false
      // 게임 화면을 끄는 손짓과, 아직 스크롤할 수 있는 패널 안에서는 넘어가지 않는다.
      if (target instanceof Element && target.closest('.cube-world-drag')) return false
      return !canScrollInside(target, dir)
    },
    [screen],
  )
  const gate = useEdgeGate({
    atEdge,
    onPass: (dir) => {
      const next = ORDER[ORDER.indexOf(screen) + (dir === 'down' ? 1 : -1)]
      if (next) goTo(next, dir === 'down' ? 'start' : 'end')
    },
  })

  // 조립이 '정지'에 닿는 순간부터 아래로 넘어가는 안내를 보인다.
  useEffect(() => {
    if (screen !== 'hero') {
      setAtHeroEnd(false)
      return
    }
    const check = () => {
      const transitioning = document.documentElement.classList.contains(TRANSITION_CLASS)
      const raw = heroProgress()
      const stopped = window.scrollY >= maxScroll() - 2 || (raw !== null && raw >= HERO_STOP_RAW - 0.002)
      setAtHeroEnd(!transitioning && stopped)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
      observer.disconnect()
    }
  }, [screen])

  // 스크롤·휠·터치·키 입력이 있으면 안내를 깨우고, 1초 동안 조용하면 다시 재운다.
  useEffect(() => {
    if (screen !== 'hero') {
      setHeroHintAwake(false)
      return
    }
    let timer = 0
    const wake = () => {
      setHeroHintAwake(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setHeroHintAwake(false), 1000)
    }
    const events = ['wheel', 'scroll', 'touchmove', 'keydown'] as const
    events.forEach((name) => window.addEventListener(name, wake, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach((name) => window.removeEventListener(name, wake))
    }
  }, [screen])

  const connecting = useRef(false)
  const connect = useCallback(async () => {
    if (connecting.current) return
    connecting.current = true
    try {
      await connectSensor({
        onInit: () => {},
        onReading: (reading) => {
          if (Date.now() - Date.parse(reading.created_at) > SENSOR_STALE_MS) return
          setLiveValue(reading.value)
          window.clearTimeout(staleTimer.current)
          staleTimer.current = window.setTimeout(() => setLiveValue(undefined), SENSOR_STALE_MS)
        },
        onStatus: setStatus,
      })
    } catch (error) {
      console.error('센서에 연결하지 못했습니다.', error)
      setStatus('error')
    } finally {
      connecting.current = false
    }
  }, [])

  // 게임이 실행되면 센서에 저절로 연결한다 (한 번만).
  const autoConnected = useRef(false)
  const handleWorldReady = useCallback(() => {
    if (autoConnected.current) return
    autoConnected.current = true
    void connect()
  }, [connect])

  useEffect(() => {
    document.title = PRODUCT.name || '[제품 이름]'
    return () => {
      void disconnectSensor()
    }
  }, [])

  return (
    <>
      <PageTransition run={transition} onDone={() => setTransition(null)} />
      <main>
        <div hidden={screen !== 'hero'}>
          <Suspense fallback={<div className="sun-scene sun-scene-placeholder" id="prototype" aria-hidden="true" />}>
            <SunSwingScene />
          </Suspense>
        </div>

        {screen === 'intro' && <ProductIntro />}

        <CubeWorldSection
          active={screen === 'world'}
          status={status}
          sensorValue={liveValue}
          onReady={handleWorldReady}
          onSunFall={() => {
            // 상자 속 태양이 떨어지면 진짜 조명도 끈다.
            void setLedPower(false)
          }}
        />

        {screen === 'software' && <SoftwarePage />}
      </main>

      <LocationBand screen={screen} hold={transition !== null} onNavigate={(next) => goTo(next, 'start')} />

      {screen === 'hero' && (
        <GateHint dir="down" amount={gate.dir === 'down' ? gate.amount : 0} visible={(atHeroEnd && heroHintAwake) || gate.dir === 'down'} />
      )}
      {screen === 'intro' && (
        <>
          <GateHint dir="up" amount={gate.dir === 'up' ? gate.amount : 0} visible={gate.dir === 'up'} />
          <GateHint dir="down" amount={gate.dir === 'down' ? gate.amount : 0} visible={gate.dir === 'down'} />
        </>
      )}
      {(screen === 'world' || screen === 'software') && (
        <GateHint dir="up" amount={gate.dir === 'up' ? gate.amount : 0} visible={gate.dir === 'up'} />
      )}
      {screen === 'world' && (
        <GateHint dir="down" amount={gate.dir === 'down' ? gate.amount : 0} visible={gate.dir === 'down'} />
      )}
    </>
  )
}
