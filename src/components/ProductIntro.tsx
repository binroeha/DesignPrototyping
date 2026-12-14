import { PRODUCT } from '../product'
import '../../styles/product.css'
import { KEYWORDS, KeywordRegistry } from './KeywordRegistry'
import { FeatureHouses } from './FeatureHouses'

/*
 * 제품 소개 화면 — 조립 장면(hero)과 상자 속 세계(world) 사이.
 * 컨셉 → 키워드 3개(이어진 요소·디테일) → 실제 제품 → 하드웨어와 이어지는 소프트웨어 → 모바일 QR·디자인 시스템 문서.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`
const SITE_URL = 'https://binroeha.github.io/DesignPrototyping/'

const FLOW = ['램프', '아두이노', '블루투스', 'CoolTerm', 'Supabase', '웹']

const SWATCHES = [
  { name: 'Accent', hex: '#336CA5' },
  { name: 'Brand', hex: '#99D1FA' },
  { name: 'Soft', hex: '#DAEEFD' },
  { name: 'Pink', hex: '#FD8DA2' },
  { name: 'Sun', hex: '#FFC94D' },
  { name: 'Text', hex: '#111111' },
]

export function ProductIntro() {
  const pdf = `${import.meta.env.BASE_URL}design-system.pdf`
  return (
    <div className="pi" id="product">
      {/* 1. 컨셉 */}
      <section className="pi-hero" aria-labelledby="pi-title">
        <div className="pi-wrap pi-hero-grid">
          <div className="pi-hero-copy">
            <p className="t-eyebrow">- PRODUCT -</p>
            <h2 id="pi-title" className="t-display">{PRODUCT.name}</h2>
            <div className="pi-concept">
              <span className="pi-tag">CONCEPT</span>
              <p className="pi-concept-text">
                상자의 <em>흔들림</em>에 따라 <em>밝기</em>가 변하는 램프
              </p>
            </div>
            <p className="t-body pi-lead">
              그네에 매달린 상자를 흔들면 햇님이 깨어나고, 상자도 함께 깨어난다.
            </p>
            <ul className="pi-chips" aria-label="키워드">
              {KEYWORDS.map((k) => (
                <li key={k.no}>
                  <span>{k.no}</span>
                  {k.word}
                </li>
              ))}
            </ul>
          </div>
          <div className="pi-hero-stage" aria-hidden="true">
            <span className="pi-halo" />
            <img className="pi-hero-main" src={asset('lamp-side.webp')} alt="" />
            <span className="pi-floor" />
            <span className="pi-stamp">REAL PRODUCT</span>
          </div>
        </div>
      </section>

      {/* 2. 세 가지 구성요소 — 학생명부처럼 북마크를 눌러 하나씩 본다 */}
      <section className="pi-section" aria-labelledby="pi-keywords">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- KEYWORD -</p>
            <h3 id="pi-keywords" className="t-title">세 가지의 구성요소</h3>
          </header>
          <KeywordRegistry />
        </div>
      </section>

      {/* 3. 불을 켠 실제 제품 */}
      <section className="pi-night" aria-labelledby="pi-night-title">
        <div className="pi-wrap pi-night-grid">
          <div className="pi-night-photos" aria-hidden="true">
            <img className="pi-night-a" src={asset('lamp-night.webp')} alt="" loading="lazy" />
            <img className="pi-night-b" src={asset('lamp-tilt.webp')} alt="" loading="lazy" />
          </div>
          <div className="pi-night-copy">
            <p className="t-eyebrow">- LIGHT -</p>
            <h3 id="pi-night-title" className="t-title">상자 속에 뜨는 해</h3>
            <p className="t-body">
              알루미늄 프로파일로 짠 프레임에 3D 프린팅 경첩을 달아 상자를 매달았다. 상자는 반투명 아크릴 큐브로
              감싸 천장에 두른 LED 스트립의 빛을 고르게 퍼뜨리고, 아두이노 우노가 기울기 센서로 읽은 각도에 맞춰
              밝기를 조절한다. 기울기 값은 블루투스 모듈을 통해 웹으로 실시간 전송되고, 9V 배터리로 전원을 공급해 선
              없이 움직인다.
            </p>
            <figure className="pi-night-detail">
              <img src={asset('battery.webp')} alt="프레임 위에 배치한 배터리 단자" loading="lazy" />
              <figcaption>프레임 위에 배터리 단자를 배치했다</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 4. 하드웨어와 이어지는 소프트웨어 (B트랙) */}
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

          <div className="pi-soft-grid">
            <article className="pi-card pi-card-ui">
              <h4>메인 UI</h4>
              <img src={asset("ui-world.webp")} alt="상자 속 세계 게임 화면" width={1440} height={900} loading="lazy" />
              <p>
                왼쪽에는 실제 램프와 같은 모양의 3D 상자가 있고, 오른쪽에는 태양, 센서 기울기, 인류의 진화와 세계
                조작을 모은 패널이 있다. 스크롤 없이 한 화면에 모두 보인다.
              </p>
            </article>

            <article className="pi-card">
              <h4>디자인 테마</h4>
              <div className="pi-theme-sample" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p>
                하늘색에서 옅은 분홍으로 번지는 그라데이션과 흰 삼각 패턴, 파스텔 톤의 별, 태양, 나무, 돌, 인간 도형을 사용했다.
                블루 아카이브 공식 웹사이트의 밝고 가벼운 분위기를 참고했다.
              </p>
            </article>

            <article className="pi-card">
              <h4>디자인 시스템 요소</h4>
              <ul className="pi-swatches">
                {SWATCHES.map((s) => (
                  <li key={s.hex}>
                    <i style={{ background: s.hex }} />
                    <b>{s.name}</b>
                    <span>{s.hex}</span>
                  </li>
                ))}
              </ul>
              <div className="pi-type">
                <div className="pi-type-row">
                  <p className="pi-type-sample is-display">Aa 가나다</p>
                  <p className="pi-type-name">
                    <strong>GmarketSans</strong> Medium, Bold
                    <span>Display, Title, Eyebrow</span>
                  </p>
                </div>
                <div className="pi-type-row">
                  <p className="pi-type-sample is-body">Aa 가나다</p>
                  <p className="pi-type-name">
                    <strong>Pretendard</strong> Regular, Medium, SemiBold
                    <span>Body, Label</span>
                  </p>
                </div>
              </div>
              <div className="pi-components" aria-hidden="true">
                <span className="t-eyebrow">- WORLD -</span>
                <span className="pi-btn-sample">버튼</span>
                <span className="pi-chip-sample">카드, 10px</span>
              </div>
            </article>
          </div>

          <FeatureHouses />
        </div>
      </section>

      {/* 5. 모바일 QR, 디자인 시스템 문서 */}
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
        <p className="pi-next" aria-hidden="true">
          아래로 계속 내리면 상자 속 세계로
          <svg viewBox="0 0 24 24">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </p>
      </section>
    </div>
  )
}
