import { useState, type KeyboardEvent } from 'react'

/*
 * 세 가지 구성요소 — 블루 아카이브 '학생명부'처럼 하나의 큰 상자 안에서
 * 위쪽 북마크(탭)를 하나씩 눌러 키워드별 사진·설명·사양을 넘겨 본다.
 */

const asset = (name: string) => `${import.meta.env.BASE_URL}product/${name}`

type Photo = { src: string; alt: string; contain?: boolean }

export const KEYWORDS: {
  no: string
  word: string
  en: string
  element: string
  summary: string
  rows: [string, string][]
  story: string
  photos: Photo[]
  visual: { src: string; kind: 'cutout' | 'game' }
}[] = [
  {
    no: '01',
    word: '흔들림',
    en: 'SWING',
    element: '그네 구조 프레임, 경첩, 자이로 센서',
    summary: 'A자 프레임에 상자를 매달아, 손끝으로 밀면 그네처럼 앞뒤로 흔들린다.',
    rows: [
      ['구조', '알루미늄 프로파일 A자 프레임'],
      ['경첩', '3D 프린팅 회전축, 흰색 축 캡'],
      ['센서', '자이로 센서가 흔들린 각도를 실시간으로 측정'],
    ],
    story:
      '그네의 회전축은 3D 프린팅으로 직접 설계해 출력했고, 흰색 축 캡이 프로파일 끝을 감싸 손에 닿는 모서리를 둥글게 만든다. 상자를 밀면 자이로 센서가 기울어진 각도를 읽어 빛과 화면 속 세계로 보낸다.',
    photos: [
      { src: 'pivot.webp', alt: '프레임 꼭대기의 흰색 회전축 캡' },
      { src: 'hinge-cad-1.webp', alt: '경첩 부품 3D 모델: 회전축 핀과 흡착판', contain: true },
      { src: 'hinge-cad-2.webp', alt: '경첩 축 캡 3D 모델', contain: true },
    ],
    visual: { src: 'lamp-front.webp', kind: 'cutout' },
  },
  {
    no: '02',
    word: '자연스러운 밝기 조절',
    en: 'Smooth Brightness Adjustment',
    element: 'LED 스트립, 반투명 아크릴, 아두이노',
    summary: '흔들림의 크기에 맞춰 LED 밝기가 툭 끊기지 않고 부드럽게 오르내린다.',
    rows: [
      ['광원', '상자 천장에 두른 LED 스트립'],
      ['확산', '반투명 아크릴 판으로 은은하게 퍼지는 빛'],
      ['제어', '아두이노 우노가 기울기에 맞춰 밝기를 천천히 보정'],
    ],
    story:
      '아두이노 우노는 센서 값이 갑자기 튀어도 밝기를 한 번에 바꾸지 않고 조금씩 따라가도록 보정한다. 그래서 상자를 크게 흔들어도 빛은 해가 뜨고 지듯 천천히 밝아지고 어두워진다.',
    photos: [
      { src: 'led.webp', alt: '상자 천장에서 빛나는 LED' },
      { src: 'circuit.webp', alt: '아두이노 우노와 LED 스트립, 센서를 연결한 회로' },
      { src: 'hand.webp', alt: '손으로 기울인 상자에서 번지는 빛' },
    ],
    visual: { src: 'lamp-night.webp', kind: 'cutout' },
  },
  {
    no: '03',
    word: '상자',
    en: 'BOX',
    element: '반투명 아크릴 큐브, 블루투스, 웹 게임',
    summary: '빛을 담는 반투명 상자가 화면 속에서는 하나의 작은 세계가 된다.',
    rows: [
      ['형태', '알루미늄 프레임으로 모서리를 잡은 반투명 아크릴 큐브'],
      ['통신', '블루투스 모듈로 기울기를 웹에 실시간 전송'],
      ['화면', 'Unity WebGL로 만든 상자 속 세계'],
    ],
    story:
      '상자의 모서리는 알루미늄 프레임이 잡아 주고, 면은 반투명 아크릴로 채워 안쪽의 빛이 밖으로 은은하게 번진다. 같은 상자가 웹 화면 속에도 그대로 들어 있어, 실제 상자를 기울이면 화면 속 상자 세계도 함께 기울어진다.',
    photos: [
      { src: 'game-barren.webp', alt: '태양이 켜지기 전 밤의 황무지' },
      { src: 'game-day.webp', alt: '태양이 켜져 생명이 깨어난 상자 속 세계' },
      { src: 'game-tilt.webp', alt: '상자를 기울여 함께 기울어진 세계' },
    ],
    visual: { src: 'game-day.webp', kind: 'game' },
  },
]

export const KEYWORD_ICONS = [
  // 흔들림: 그네
  <svg key="swing" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M8 40 18 8h12l10 32M14 8h20" />
    <path d="M24 8v12" />
    <rect x="17" y="20" width="14" height="12" rx="2" transform="rotate(-12 24 26)" />
  </svg>,
  // 햇님: 태양
  <svg key="sun" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="8" />
    <path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4 4M33 33l4 4M37 11l-4 4M15 33l-4 4" />
  </svg>,
  // 상자 속 세계: 큐브
  <svg key="world" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 6 40 15v18L24 42 8 33V15z" />
    <path d="M8 15l16 9 16-9M24 24v18" />
  </svg>,
]

export function KeywordRegistry() {
  const [active, setActive] = useState(0)
  const [photo, setPhoto] = useState(0)
  const k = KEYWORDS[active]
  const current = k.photos[Math.min(photo, k.photos.length - 1)]

  const select = (i: number) => {
    setActive(i)
    setPhoto(0)
  }
  const onTabKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next = (active + (event.key === 'ArrowRight' ? 1 : KEYWORDS.length - 1)) % KEYWORDS.length
    select(next)
    document.getElementById(`pi-tab-${next}`)?.focus()
  }

  return (
    <div className="reg">
      <div className="reg-tabs" role="tablist" aria-label="구성요소" onKeyDown={onTabKey}>
        {KEYWORDS.map((item, i) => (
          <button
            key={item.no}
            id={`pi-tab-${i}`}
            className="reg-tab"
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls="pi-reg-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => select(i)}
          >
            {KEYWORD_ICONS[i]}
            <span className="reg-tab-text">
              <b>{item.no}</b>
              {item.word}
            </span>
          </button>
        ))}
      </div>

      <div className="reg-body" id="pi-reg-panel" role="tabpanel" aria-labelledby={`pi-tab-${active}`}>
        <span className="reg-watermark" aria-hidden="true">{k.no}</span>

        <div className="reg-photo" key={`p-${active}-${photo}`}>
          <img
            className={current.contain ? 'is-contain' : undefined}
            src={asset(current.src)}
            alt={current.alt}
          />
        </div>

        <div className="reg-info" key={`i-${active}`}>
          <h4 className={k.word.length > 6 ? 'reg-name is-long' : 'reg-name'}>
            {k.word}
            <span>{k.en}</span>
          </h4>
          <p className="reg-element">구성 요소 : {k.element}</p>
          <p className="reg-summary">{k.summary}</p>
          <dl className="reg-rows">
            {k.rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="reg-story">{k.story}</p>
        </div>

        <div className={`reg-visual is-${k.visual.kind}`} aria-hidden="true" key={`v-${active}`}>
          <img src={asset(k.visual.src)} alt="" />
        </div>

        <ul className="reg-thumbs" aria-label="사진 더 보기">
          {k.photos.map((p, i) => (
            <li key={p.src}>
              <button
                type="button"
                className={i === photo ? 'is-on' : undefined}
                aria-pressed={i === photo}
                aria-label={p.alt}
                onClick={() => setPhoto(i)}
              >
                <img src={asset(p.src)} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
