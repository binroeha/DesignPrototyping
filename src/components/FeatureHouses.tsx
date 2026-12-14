import { KEYWORD_ICONS } from './KeywordRegistry'

/*
 * 키워드에서 파생된 기능 — 블루 아카이브 커뮤니티 페이지의 걸린 배너처럼,
 * 상자 속 세계의 나무집 · 중세 집 · 현대 집 모양으로 세운다. 색은 게임 속 집 색을 파스텔로 옅게 맞췄다.
 */

const HOUSES = [
  {
    kind: 'wood',
    era: '고대 시대 · 나무집',
    from: '흔들림',
    title: '세계 기울이기',
    text: '램프를 기울이면 상자 속 세계가 같은 각도로 기울고, 인간·나무·바위가 비탈을 따라 굴러간다.',
  },
  {
    kind: 'medieval',
    era: '중세 시대 · 성채 집',
    from: '자연스러운 밝기 조절',
    title: '태양과 낮밤',
    text: '상자 속 태양이 부드럽게 밝아지고 어두워지며 하늘이 밤에서 낮으로 바뀐다. 처음 해가 뜨면 황무지에 생명이 깨어난다.',
  },
  {
    kind: 'modern',
    era: '현대 시대 · 아파트',
    from: '상자',
    title: '인류의 진화',
    text: '상자 하나가 하나의 세계가 된다. 인간들이 원시 시대부터 ??? 시대까지 상자 안에서 문명을 쌓아 올린다.',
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
                <p className="house-from">#{h.from}</p>
                <p className="house-text">{h.text}</p>
                <h5 className="house-title">{h.title}</h5>
              </div>
              <span className="house-door" aria-hidden="true" />
              <span className="house-era">{h.era}</span>
            </div>
          </li>
        ))}
      </ol>
      <span className="houses-ground" aria-hidden="true" />
    </div>
  )
}
