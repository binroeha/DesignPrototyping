import '../../styles/product.css'
import { FeatureHouses } from './FeatureHouses'
import { FloatingPawns } from './FloatingPawns'

/*
 * 소프트웨어 화면: 상자 속 세계(world) 다음.
 * 연결 흐름 → 떠다니는 체스말들이 알려 주는 디자인 테마와 디자인 시스템 → 키워드 파생 기능(집 배너) → 모바일 QR, 디자인 시스템 문서.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`
const SITE_URL = 'https://binroeha.github.io/DesignPrototyping/'
const FLOW = ['램프', '아두이노', '블루투스', 'CoolTerm', 'Supabase', '웹']

export function SoftwarePage() {
  const pdf = `${import.meta.env.BASE_URL}design-system.pdf`
  return (
    <div className="pi pi-software" id="software">
      <section className="pi-section" aria-labelledby="pi-software">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-software" className="t-title">소프트웨어</h3>
          </header>

          <ol className="pi-flow" aria-label="연결 흐름: 램프, 아두이노, 블루투스, CoolTerm, Supabase, 웹">
            {FLOW.map((name, i) => (
              <li key={name}>
                {i > 0 && (
                  <svg className="pi-flow-arrow" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                )}
                <strong>{name}</strong>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pi-section pi-design" aria-labelledby="pi-design">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- DESIGN -</p>
            <h3 id="pi-design" className="t-title">디자인 테마와 디자인 시스템</h3>
          </header>
          <FloatingPawns />
        </div>
      </section>

      <section className="pi-section" aria-label="키워드에서 이어진 기능">
        <div className="pi-wrap">
          <FeatureHouses />
        </div>
      </section>

      <section className="pi-section pi-last" aria-label="모바일과 디자인 시스템 문서">
        <div className="pi-wrap pi-last-grid">
          <article className="pi-card pi-qr">
            <img src={asset('qr.svg')} alt={`모바일 접속 QR 코드: ${SITE_URL}`} />
            <div>
              <h4>휴대폰으로 보기</h4>
              <p className="pi-url">{SITE_URL.replace('https://', '')}</p>
            </div>
          </article>
          <article className="pi-card pi-doc">
            <h4>디자인 시스템 문서</h4>
            <p>이 사이트는 블루 아카이브 공식 웹사이트(bluearchive.nexon.com)를 분석해 정리한 디자인시스템 문서를 따른다.</p>
            <a className="pi-download" href={pdf} download="디자인프로토타입핑 디자인시스템.pdf">
              <span aria-hidden="true">↓</span> 디자인 시스템 PDF 내려받기
            </a>
          </article>
        </div>
      </section>
    </div>
  )
}
