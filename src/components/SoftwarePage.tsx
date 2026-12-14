import type { CSSProperties } from 'react'
import '../../styles/product.css'
import { FeatureHouses, LandmarkBuildings } from './FeatureHouses'
import { FloatingPawns } from './FloatingPawns'

/*
 * 소프트웨어 화면: 상자 속 세계(world) 다음.
 * 연결 흐름 → 떠다니는 체스말들이 알려 주는 디자인 테마와 디자인 시스템 → 키워드 파생 기능(집 배너) → 사이버펑크 빌딩의 모바일 QR, 바벨탑의 디자인 시스템 문서.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`
const SITE_URL = 'https://binroeha.github.io/DesignPrototyping/'
const FLOW: { name: string; link?: string }[] = [
  { name: '램프' },
  { name: '아두이노' },
  { name: '블루투스' },
  { name: 'CoolTerm', link: 'https://freeware.the-meiers.org/' },
  { name: 'Supabase' },
  { name: '웹' },
]

export function SoftwarePage() {
  const pdf = `${import.meta.env.BASE_URL}design-system.pdf`
  return (
    <div className="pi pi-software" id="software">
      <section className="pi-section" aria-labelledby="pi-software">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-software" className="t-title">작동 원리</h3>
          </header>

          <ol className="pi-flow" aria-label="연결 흐름: 램프, 아두이노, 블루투스, CoolTerm, Supabase, 웹">
            {FLOW.map(({ name, link }, i) => (
              <li key={name} style={{ '--bob-delay': `${-i * 0.7}s` } as CSSProperties}>
                {i > 0 && (
                  <svg className="pi-flow-arrow" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                )}
                <span className={`pi-cloud${link ? ' has-link' : ''}`}>
                  <span className="pi-cloud-body">
                    <strong>{name}</strong>
                    {link && (
                      <span className="pi-cloud-more">
                        <a href={link} target="_blank" rel="noreferrer">
                          {(() => {
                            const host = link.replace('https://', '').replace(/\/$/, '')
                            const dot = host.indexOf('.') + 1
                            return (
                              <>
                                {host.slice(0, dot)}
                                <wbr />
                                <span className="pi-nowrap">{host.slice(dot)}</span>
                              </>
                            )
                          })()}
                        </a>
                      </span>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pi-section pi-design" aria-labelledby="pi-design">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-design" className="t-title">디자인 테마와 디자인 시스템</h3>
          </header>
          <FloatingPawns />
        </div>
      </section>

      <section className="pi-section" aria-labelledby="pi-features">
        <div className="pi-wrap">
          <header className="pi-head is-near-roof">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-features" className="t-title">키워드 파생 기능</h3>
          </header>
          <FeatureHouses />
        </div>
      </section>

      <section className="pi-section pi-last" aria-labelledby="pi-appendix">
        <div className="pi-wrap">
          <header className="pi-head is-near-tower">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-appendix" className="t-title">어펜딕스</h3>
          </header>
          <LandmarkBuildings qr={asset('qr.svg')} url={SITE_URL} pdf={pdf} />
        </div>
      </section>
    </div>
  )
}
