import { useEffect, useRef, useState } from 'react'

export type Screen = 'hero' | 'intro' | 'world' | 'software'

export const SCREEN_NAMES: Record<Screen, string> = {
  hero: '메인',
  intro: '제품 소개',
  world: '상자 속 세계',
  software: '소프트웨어',
}

export const SCREEN_ORDER: Screen[] = ['hero', 'intro', 'world', 'software']
/** 화면이 바뀐 뒤 이름까지 다 보여 주는 시간 */
const SHOW_MS = 2000

function Compass() {
  return (
    <svg className="loc-icon" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" />
      <path className="loc-needle" d="M21.5 10.5 17.8 17.8 10.5 21.5 14.2 14.2Z" />
      <circle className="loc-pin" cx="16" cy="16" r="1.6" />
    </svg>
  )
}

/**
 * 오른쪽 위의 위치 띠. 화면이 바뀌면 2초 동안 이름까지 펼쳐 보이고, 그 뒤에는 아이콘만 남는다.
 * 커서를 올리면 다시 펼쳐지고, 누르면 다른 화면으로 가는 버튼이 아래로 나온다.
 */
export function LocationBand({
  screen,
  hold,
  onNavigate,
}: {
  screen: Screen
  /** 화면 전환 장면이 덮고 있는 동안: 접어 두었다가, 끝난 뒤에 펼쳐 2초를 센다 */
  hold: boolean
  onNavigate: (next: Screen) => void
}) {
  const [shown, setShown] = useState(false)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    setOpen(false)
  }, [screen])

  // 전환 화면이 덮고 있는 동안에는 접어 둔다. 전환이 끝나 새 화면이 드러난 뒤에 펼쳐 2초간 보여 준다.
  useEffect(() => {
    if (hold) {
      setShown(false)
      return
    }
    setShown(true)
    const timer = window.setTimeout(() => setShown(false), SHOW_MS)
    return () => window.clearTimeout(timer)
  }, [screen, hold])

  // 띠 바깥을 누르거나 Esc를 누르면 메뉴를 닫는다.
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const esc = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const others = SCREEN_ORDER.filter((s) => s !== screen)

  return (
    <nav ref={root} className={`loc${shown || open ? ' is-shown' : ''}${open ? ' is-open' : ''}`} aria-label="현재 위치">
      <button
        className="loc-band"
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
      >
        <Compass />
        <span className="loc-label">
          <span>{SCREEN_NAMES[screen]}</span>
        </span>
      </button>
      <ul className="loc-menu" hidden={!open}>
        {others.map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNavigate(s)
              }}
            >
              {SCREEN_NAMES[s]}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
