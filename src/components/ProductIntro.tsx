import { PRODUCT } from '../product'
import '../../styles/product.css'

/*
 * 제품 소개 화면 — 조립 장면(hero)과 상자 속 세계(world) 사이.
 * 컨셉 → 키워드 3개(이어진 요소·디테일) → 실제 제품 → 하드웨어와 이어지는 소프트웨어 → 모바일 QR·디자인 시스템 문서.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`
const SITE_URL = 'https://binroeha.github.io/DesignPrototyping/'

const KEYWORDS = [
  {
    no: '01',
    word: '흔들림',
    en: 'SWING',
    element: '그네 구조 프레임 · 기울기 센서',
    photo: 'pivot.webp',
    photoAlt: '프레임 꼭대기의 흰색 회전축 캡',
    details: [
      '알루미늄 프로파일로 짠 A자 프레임에 상자를 매달아 그네처럼 앞뒤로 흔들린다.',
      '흰색 3D 프린팅 캡이 회전축을 감싸 부드럽고 둥근 인상을 준다.',
      '상자에 붙은 기울기 센서가 흔들린 각도를 실시간으로 읽는다.',
    ],
  },
  {
    no: '02',
    word: '햇님',
    en: 'SUN',
    element: '상자 속 LED 빛',
    photo: 'led.webp',
    photoAlt: '상자 천장에서 빛나는 LED',
    details: [
      '상자 천장의 LED가 작은 해처럼 상자 속을 비춘다.',
      '반투명 아크릴 판이 빛을 고르게 퍼뜨려 눈부시지 않은 은은한 빛을 만든다.',
      '흔들림에 따라 밝기가 바뀌어, 손으로 해의 높이를 정하는 듯한 경험을 준다.',
    ],
  },
  {
    no: '03',
    word: '상자 속 세계',
    en: 'WORLD',
    element: '반투명 큐브 · 웹 속 작은 세계',
    photo: 'hand.webp',
    photoAlt: '손으로 상자를 기울이는 모습',
    details: [
      '반투명 아크릴 큐브 하나가 하나의 작은 세계가 된다.',
      '상자를 기울이면 화면 속 세계도 같은 방향으로 함께 기울어진다.',
      '블루투스와 9V 배터리로 선 없이 움직여, 어디서든 세계를 흔들 수 있다.',
    ],
  },
]

const SPECS = [
  ['프레임', '알루미늄 프로파일 · 3D 프린팅 축 캡'],
  ['확산판', '반투명 아크릴 큐브'],
  ['광원', 'LED'],
  ['센서', '기울기(자이로) 센서'],
  ['통신', '블루투스 모듈 → 웹 실시간 전송'],
  ['전원', '9V 배터리'],
]

const FEATURES = [
  {
    no: '01',
    from: '흔들림',
    title: '세계 기울이기',
    text: '램프를 기울이면 상자 속 세계가 같은 각도로 기울고, 인간·나무·바위가 비탈을 따라 굴러간다. 3° 미만의 작은 떨림은 무시한다.',
  },
  {
    no: '02',
    from: '햇님',
    title: '태양과 생명',
    text: '태양의 밝기에 따라 하늘이 밤에서 낮으로 바뀐다. 태양이 처음 켜지는 순간 황무지에 풀과 나무가 돋고 인간이 내려온다.',
  },
  {
    no: '03',
    from: '상자 속 세계',
    title: '인류의 진화',
    text: '살아남은 인간들이 원시 시대부터 사이버펑크 시대, 그리고 ??? 시대까지 문명을 쌓아 올린다.',
  },
]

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
                햇님의 <em>흔들림</em>에 따라 <em>밝기</em>가 변하는 램프
              </p>
            </div>
            <p className="t-body pi-lead">
              그네에 매달린 상자 속 햇님을 손으로 흔들면 빛이 달라지고, 화면 속 작은 세계도 함께 기울어진다.
              손끝의 흔들림이 빛이 되고, 빛이 하나의 세계를 움직이는 조명이다.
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
            <img className="pi-hero-sub" src={asset('lamp-front.webp')} alt="" />
            <span className="pi-stamp">REAL PRODUCT</span>
          </div>
        </div>
      </section>

      {/* 2. 키워드 → 요소 → 디테일 */}
      <section className="pi-section" aria-labelledby="pi-keywords">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- KEYWORD -</p>
            <h3 id="pi-keywords" className="t-title">세 개의 키워드, 세 개의 요소</h3>
          </header>
          <ol className="pi-keywords">
            {KEYWORDS.map((k) => (
              <li key={k.no} className="pi-keyword">
                <div className="pi-keyword-top">
                  <span className="pi-keyword-no">{k.no}</span>
                  <img src={asset(k.photo)} alt={k.photoAlt} loading="lazy" />
                </div>
                <p className="pi-keyword-en">{k.en}</p>
                <h4 className="pi-keyword-word">{k.word}</h4>
                <p className="pi-keyword-element">
                  <span aria-hidden="true">→</span> {k.element}
                </p>
                <ul className="pi-keyword-details">
                  {k.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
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
            <p className="t-eyebrow">- LIGHT ON -</p>
            <h3 id="pi-night-title" className="t-title">불을 켜면, 상자 속에 해가 뜬다</h3>
            <p className="t-body">
              어두운 방에서 상자를 흔들면 LED 빛이 아크릴을 따라 번지며 프레임 전체를 물들인다. 기울어진 상자는
              그대로 화면 속 세계의 기울기가 된다.
            </p>
            <dl className="pi-specs">
              {SPECS.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <figure className="pi-night-detail">
              <img src={asset('battery.webp')} alt="프레임 위의 9V 배터리와 스위치" loading="lazy" />
              <figcaption>프레임 위 9V 배터리 · 스위치 — 선 없이 어디서든</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 4. 하드웨어와 이어지는 소프트웨어 (B트랙) */}
      <section className="pi-section" aria-labelledby="pi-software">
        <div className="pi-wrap">
          <header className="pi-head">
            <p className="t-eyebrow">- SOFTWARE -</p>
            <h3 id="pi-software" className="t-title">하드웨어와 이어지는 소프트웨어</h3>
          </header>

          <ol className="pi-flow" aria-label="연결 흐름">
            <li><strong>램프</strong><span>기울기 센서</span></li>
            <li><strong>블루투스</strong><span>실시간 전송</span></li>
            <li><strong>웹</strong><span>초당 수십 번 갱신</span></li>
            <li><strong>상자 속 세계</strong><span>같은 각도로 기울기</span></li>
          </ol>

          <div className="pi-soft-grid">
            <article className="pi-card pi-card-ui">
              <span className="pi-tag">MAIN UI</span>
              <h4>메인 UI — 상자 속 세계</h4>
              <img src={asset("ui-world.webp")} alt="상자 속 세계 게임 화면" width={1440} height={900} loading="lazy" />
              <p>
                왼쪽은 실제 램프와 같은 모양의 3D 상자, 오른쪽은 태양·센서 기울기·인류의 진화와 세계 조작을 모은
                패널. 스크롤 없이 한 화면에 모두 보인다.
              </p>
            </article>

            <article className="pi-card">
              <span className="pi-tag">THEME</span>
              <h4>디자인 테마 — 맑은 하늘의 작은 세계</h4>
              <div className="pi-theme-sample" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p>
                하늘색에서 옅은 분홍으로 번지는 그라데이션과 흰 삼각 패턴, 파스텔 톤의 별·태양·나무·돌·인간 도형.
                블루 아카이브 공식 웹사이트의 밝고 가벼운 분위기를 참고했다.
              </p>
            </article>

            <article className="pi-card">
              <span className="pi-tag">DESIGN SYSTEM</span>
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
                <p className="pi-type-display">Aa 흔들리는 햇님</p>
                <p className="pi-type-meta">GmarketSans · Display / Title / Eyebrow</p>
                <p className="pi-type-body">Aa 가나다 — Pretendard · Body / Label</p>
              </div>
              <div className="pi-components" aria-hidden="true">
                <span className="t-eyebrow">- WORLD -</span>
                <span className="pi-btn-sample">버튼</span>
                <span className="pi-chip-sample">카드 · 10px</span>
              </div>
            </article>
          </div>

          <h4 className="pi-sub">키워드에서 파생된 기능</h4>
          <ol className="pi-features">
            {FEATURES.map((f) => (
              <li key={f.no} className="pi-feature">
                <span className="pi-feature-no">{f.no}</span>
                <p className="pi-feature-from">#{f.from}</p>
                <h5>{f.title}</h5>
                <p>{f.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. 모바일 QR · 디자인 시스템 문서 */}
      <section className="pi-section pi-last" aria-label="모바일과 디자인 시스템 문서">
        <div className="pi-wrap pi-last-grid">
          <article className="pi-card pi-qr">
            <img src={asset('qr.svg')} alt={`모바일 접속 QR 코드: ${SITE_URL}`} />
            <div>
              <span className="pi-tag">MOBILE</span>
              <h4>휴대폰으로 보기</h4>
              <p>QR을 찍으면 휴대폰에서 바로 열린다. 화면 크기에 맞춰 배치가 바뀌는 반응형 페이지.</p>
              <p className="pi-url">{SITE_URL.replace('https://', '')}</p>
            </div>
          </article>
          <article className="pi-card pi-doc">
            <span className="pi-tag">DOCUMENT</span>
            <h4>디자인 시스템 문서</h4>
            <p>
              블루 아카이브 공식 웹사이트(bluearchive.nexon.com)를 분석해 정리한 색·타이포그래피·간격·컴포넌트 규칙.
              이 사이트의 모든 화면이 이 문서를 따른다.
            </p>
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
