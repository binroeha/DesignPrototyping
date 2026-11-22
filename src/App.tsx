import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { ConnectionControl } from './components/ConnectionControl'
import { PageTransition, jumpToSection, type TransitionRun } from './components/PageTransition'
import { PowerToggle } from './components/PowerToggle'
import { SensorChart } from './components/SensorChart'
import { SensorSun } from './components/SensorSun'
import { SiteFooter, SiteHeader } from './components/SiteHeader'
import { MAX_POINTS, PRODUCT } from './product'
import { connectSensor, disconnectSensor, loadPower, setLedPower } from './lib/device'
import type { Reading, Status } from './lib/device'
import { isDemoMode } from './lib/supabase'

// three.js 번들은 따로 불러오고, 그동안 같은 크기의 자리를 잡아 둔다.
const SunSwingScene = lazy(() =>
  import('./components/SunSwingScene').then(({ SunSwingScene }) => ({ default: SunSwingScene })),
)

export default function App() {
  const [status, setStatus] = useState<Status>('disconnected')
  const [power, setPower] = useState(false)
  const [powerLocalOnly, setPowerLocalOnly] = useState(false)
  const [readings, setReadings] = useState<Reading[]>([])
  // 첫 진입 때 한 번 재생하고, 이후 섹션 이동마다 다시 재생한다.
  const [transition, setTransition] = useState<TransitionRun | null>({ id: 0 })

  const playTransition = useCallback((onCovered: () => void) => {
    setTransition((current) => (current ? current : { id: Date.now(), onCovered }))
  }, [])
  const navigateTo = useCallback(
    (id: string) => playTransition(() => jumpToSection(id)),
    [playTransition],
  )
  const exitPrototype = useCallback(
    () => playTransition(() => jumpToSection('live', { onlyForward: true })),
    [playTransition],
  )

  useEffect(() => {
    let active = true
    void loadPower().then((initialPower) => {
      if (active) {
        setPower(initialPower.on)
        setPowerLocalOnly(initialPower.localOnly)
      }
    })

    return () => {
      active = false
      void disconnectSensor()
    }
  }, [])

  const handleConnect = async () => {
    if (status === 'connected') {
      try {
        await disconnectSensor()
        setStatus('disconnected')
      } catch (error) {
        console.error('센서 연결을 해제하지 못했습니다.', error)
        setStatus('error')
      }
      return
    }

    try {
      await connectSensor({
        onInit: (rows) => setReadings(rows.slice(-MAX_POINTS)),
        onReading: (reading) => {
          setReadings((current) => [...current, reading].slice(-MAX_POINTS))
        },
        onStatus: setStatus,
      })
    } catch (error) {
      console.error('센서에 연결하지 못했습니다.', error)
      setStatus('error')
    }
  }

  const handlePowerChange = async (nextPower: boolean) => {
    const previousPower = power
    setPower(nextPower)

    try {
      const result = await setLedPower(nextPower)
      setPowerLocalOnly(result.localOnly)
      if (!result.success) setPower(previousPower)
      return result.success
    } catch (error) {
      console.error('LED 전원을 변경하지 못했습니다.', error)
      setPower(previousPower)
      return false
    }
  }

  useEffect(() => {
    document.title = PRODUCT.name || '[제품 이름]'
  }, [])

  return (
    <>
      <PageTransition run={transition} onDone={() => setTransition(null)} />
      <SiteHeader onNavigate={navigateTo} />
      <main>
        <Suspense fallback={<div className="sun-scene sun-scene-placeholder" id="prototype" aria-hidden="true" />}>
          <SunSwingScene onExit={exitPrototype} />
        </Suspense>

        <section className="dashboard" id="live" aria-labelledby="dashboard-title">
          <div className="dashboard-inner">
            <header className="section-header">
              <p className="t-eyebrow">- LIVE -</p>
              <h2 id="dashboard-title" className="t-title">{PRODUCT.name}</h2>
              <p className="t-body section-description">{PRODUCT.description}</p>
              {isDemoMode && <p className="t-caption demo-caption">데모 모드, 실제 센서와 연결되지 않음</p>}
            </header>

            <div className="dashboard-grid">
              <SensorSun power={power} readings={readings} />
              <div className="dashboard-side">
                <section className="card controls" id="control" aria-label="조명 제어">
                  <div className="card-head">
                    <span className="t-label card-title">제어</span>
                  </div>
                  <ConnectionControl status={status} onToggle={handleConnect} />
                  <div className="card-divider" />
                  <PowerToggle power={power} localOnly={powerLocalOnly} onChange={handlePowerChange} />
                </section>
                <div className="card">
                  <div className="card-head">
                    <span className="t-label card-title">센서값 추이</span>
                    <span className="t-caption card-meta">최근 60초</span>
                  </div>
                  <SensorChart readings={readings} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter onNavigate={navigateTo} />
    </>
  )
}
