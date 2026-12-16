import { PRODUCT } from '../product'
import '../../styles/product.css'
import { KEYWORDS, KeywordRegistry } from './KeywordRegistry'
import { ProductGallery } from './ProductGallery'

/*
 * 제품 소개 화면 — 조립 장면(hero)과 상자 속 세계(world) 사이.
 * 컨셉 → 키워드 3개(이어진 요소, 디테일) → 실제 제품 → 상자 속에 뜨는 해 → 렌더링 피드.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`
export function ProductIntro() {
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
            <img className="pi-hero-main" src={asset('hero-prototype.webp')} alt="" />
            <span className="pi-floor" />
            <span className="pi-stamp">REAL PROTOTYPE</span>
          </div>
        </div>
      </section>

      {/* 2. 세 가지 구성요소 — 학생명부처럼 북마크를 눌러 하나씩 본다 */}
      <section className="pi-section" aria-labelledby="pi-keywords">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- PRODUCT -</p>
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
            <p className="t-eyebrow">- PRODUCT -</p>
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

      {/* 4. 렌더링 피드 */}
      <section className="pi-section pi-gallery" aria-labelledby="pi-gallery-title">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- PRODUCT -</p>
            <h3 id="pi-gallery-title" className="t-title">제품 렌더링 예시</h3>
          </header>
        </div>
        <ProductGallery />
      </section>

      <section className="pi-section pi-last" aria-label="다음 화면 안내">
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
