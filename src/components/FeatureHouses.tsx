import { KEYWORD_ICONS } from './KeywordRegistry'
import { HOUSE_DECOR, LANDMARK_DECOR, TownDecor } from './TownDecor'

/*
 * 키워드에서 파생된 기능 — 블루 아카이브 커뮤니티 페이지의 걸린 배너처럼,
 * 상자 속 세계의 나무집 · 중세 집 · 현대 집 모양으로 세운다. 색은 게임 속 집 색을 파스텔로 옅게 맞췄다.
 */

const HOUSES = [
  {
    kind: 'wood',
    from: '흔들림',
    title: '세계 기울이기',
    text: '램프를 기울이면 상자 속 세계가 같은 각도로 기울고, 체슬링, 나무, 바위가 비탈을 따라 뽑히고 굴러간다.',
  },
  {
    kind: 'medieval',
    from: '자연스러운 밝기 조절',
    title: '태양과 낮밤',
    text: '상자 속 태양이 부드럽게 밝아지고 어두워지며 하늘이 밤에서 낮으로 바뀐다.',
  },
  {
    kind: 'modern',
    from: '상자',
    title: '인류의 진화',
    text: '상자 하나가 하나의 세계가 된다. 체슬링들이 원시 시대부터 상자 안 문명을 쌓아 올린다.',
  },
] as const

/** 집마다 다른 지붕: 박공 + 굴뚝 / 박공 + 원뿔 지붕 탑 / 평지붕 + 물탱크 */
function Roof({ kind }: { kind: (typeof HOUSES)[number]['kind'] }) {
  if (kind === 'wood') {
    return (
      <svg className="house-roof" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true">
        <rect x="206" y="14" width="22" height="56" rx="3" fill="#c9a183" />
        <path d="M-6 110 150 8l156 102z" fill="#c99d78" />
        <path d="M-6 110 150 8l156 102" fill="none" stroke="#b58763" strokeWidth="6" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'medieval') {
    return (
      <svg className="house-roof" viewBox="0 -14 300 164" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-6 150 120 60l126 90z" fill="#e6a596" />
        <rect x="214" y="58" width="64" height="92" fill="#ece5d6" />
        <path d="M204 64 246 0l42 64z" fill="#d98f7f" />
        <rect x="244.5" y="-13" width="3" height="15" fill="#b58763" />
        <path d="M247.5 -13h16l-4 5 4 5h-16z" fill="#ffd27a" />
        <rect x="238" y="92" width="16" height="22" rx="8" fill="#9aa3b8" />
      </svg>
    )
  }
  return (
    <svg className="house-roof" viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true">
      <rect x="58" y="10" width="40" height="40" rx="6" fill="#c3d3e2" />
      <ellipse cx="78" cy="10" rx="20" ry="6" fill="#d4e1ec" />
      <rect x="-8" y="48" width="316" height="22" rx="4" fill="#ddd6ca" />
    </svg>
  )
}

export function FeatureHouses() {
  return (
    <div className="houses">
      <TownDecor items={HOUSE_DECOR} />
      <ol className="houses-row">
        {HOUSES.map((h, i) => (
          <li key={h.kind} className={`house house-${h.kind}`}>
            <Roof kind={h.kind} />
            <div className="house-wall">
              <div className="house-paper">
                <i className="house-tape is-left" aria-hidden="true" />
                <i className="house-tape is-right" aria-hidden="true" />
                <span className="house-icon" aria-hidden="true">
                  {KEYWORD_ICONS[i]}
                </span>
                <p className="house-from">{h.from}</p>
                <p className="house-text">{h.text}</p>
                <h5 className="house-title">{h.title}</h5>
              </div>
              <span className="house-door" aria-hidden="true" />
            </div>
          </li>
        ))}
      </ol>
      <span className="houses-ground" aria-hidden="true" />
    </div>
  )
}

/*
 * 모바일 QR과 디자인 시스템 문서도 같은 방식으로 상자 속 세계의 마지막 두 건물에 건다.
 * 사이버펑크 빌딩(어두운 층과 네온 띠)과 바벨탑(좁아지며 쌓이는 돌 층).
 */
function CyberRoof() {
  return (
    <svg className="house-roof" viewBox="0 0 300 150" aria-hidden="true">
      {/* 안테나와 빨간 불빛 */}
      <rect x="214" y="10" width="5" height="62" fill="#a9aec6" />
      <circle className="tower-blink" cx="216.5" cy="9" r="6" fill="#ff7b8a" />
      {/* 맨 윗층 */}
      <rect x="150" y="66" width="120" height="44" fill="#5d6390" />
      <rect x="150" y="66" width="120" height="4" fill="#7ff3ff" />
      <rect x="166" y="82" width="22" height="9" rx="2" fill="#ffe08a" />
      <rect x="230" y="82" width="22" height="9" rx="2" fill="#7ff3ff" />
      {/* 둘째 층 */}
      <rect x="14" y="104" width="272" height="46" fill="#525883" />
      <rect x="14" y="104" width="272" height="4" fill="#ff8fe0" />
      {/* 홀로그램 간판 */}
      <rect className="tower-sign" x="34" y="44" width="92" height="44" rx="8" fill="rgba(255,143,224,0.18)" stroke="#ff8fe0" strokeWidth="4" />
      <path d="M52 66h56M52 76h36" stroke="#ff8fe0" strokeWidth="5" strokeLinecap="round" />
      <rect x="76" y="88" width="6" height="16" fill="#a9aec6" />
      <rect x="40" y="120" width="26" height="10" rx="2" fill="#7ff3ff" />
      <rect x="138" y="120" width="26" height="10" rx="2" fill="#ffe08a" />
      <rect x="232" y="120" width="26" height="10" rx="2" fill="#ffe08a" />
    </svg>
  )
}

function BabelRoof() {
  // 위로 갈수록 좁아지는 돌 층. 층마다 처마를 두르고, 창문은 가운데 줄에 맞춰 세로로 정렬한다.
  // 맨 위는 아직 짓고 있는 들쭉날쭉한 단이다.
  const tiers = [
    { w: 300, y: 166 },
    { w: 254, y: 128 },
    { w: 208, y: 90 },
    { w: 162, y: 52 },
    { w: 116, y: 14 },
  ]
  const H = 38
  return (
    <svg className="house-roof" viewBox="0 -10 300 214" aria-hidden="true">
      {/* 짓다 만 맨 꼭대기 */}
      <path d="M104 14V2h16v6h14V-4h16v10h14V0h16v14z" fill="#e6cfa1" />
      {/* 밝은 돌 벽을 먼저 다 깔고 */}
      {tiers.map(({ w, y }, i) => {
        const x = 150 - w / 2
        let n = Math.floor((w - 20) / 46)
        if (n % 2 === 0) n -= 1
        return (
          <g key={y}>
            <rect x={x} y={y} width={w} height={H} fill={i % 2 ? '#e6cfa1' : '#efdcb6'} />
            {Array.from({ length: n }, (_, k) => (
              <rect key={k} x={150 + (k - (n - 1) / 2) * 46 - 6} y={y + 15} width={12} height={18} rx={6} fill="#a88d6a" />
            ))}
          </g>
        )
      })}
      {/* 어두운 처마는 언제나 벽 위에 올린다 */}
      {tiers.map(({ w, y }) => (
        <rect key={`eave-${y}`} x={150 - w / 2 - 7} y={y - 3} width={w + 14} height={7} rx={3.5} fill="#c8a878" />
      ))}
    </svg>
  )
}

export function LandmarkBuildings({ qr, url, pdf }: { qr: string; url: string; pdf: string }) {
  return (
    <div className="houses landmarks">
      <TownDecor items={LANDMARK_DECOR} />
      <ol className="houses-row">
        <li className="house house-cyber">
          <CyberRoof />
          <div className="house-wall">
            <div className="house-paper">
              <i className="house-tape is-left" aria-hidden="true" />
              <i className="house-tape is-right" aria-hidden="true" />
              <img className="tower-qr" src={qr} alt={`모바일 접속 QR 코드: ${url}`} />
              <p className="house-text tower-url">{url.replace('https://', '')}</p>
              <h5 className="house-title">휴대폰으로 보기</h5>
            </div>
            <span className="house-door" aria-hidden="true" />
          </div>
        </li>
        <li className="house house-babel">
          <BabelRoof />
          <div className="house-wall">
            <div className="house-paper">
              <i className="house-tape is-left" aria-hidden="true" />
              <i className="house-tape is-right" aria-hidden="true" />
              <span className="house-icon" aria-hidden="true">
                <svg viewBox="0 0 64 64">
                  <path d="M18 8h20l12 12v36H18z" />
                  <path d="M38 8v12h12" />
                  <path d="M26 32h16M26 40h16M26 48h10" />
                </svg>
              </span>
              <p className="house-text">
                이 사이트는 블루 아카이브 공식 웹사이트(bluearchive.nexon.com)를 분석해 정리한 디자인시스템 문서를 따른다.
              </p>
              <h5 className="house-title">디자인 시스템 문서</h5>
              <a className="pi-download" href={pdf} download="디자인프로토타입핑 디자인시스템.pdf">
                <span aria-hidden="true">↓</span> 디자인 시스템 PDF 내려받기
              </a>
            </div>
            <span className="house-door" aria-hidden="true" />
          </div>
        </li>
      </ol>
      <span className="houses-ground" aria-hidden="true" />
    </div>
  )
}
