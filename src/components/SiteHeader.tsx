import { useEffect, useState } from 'react'
import { PRODUCT } from '../product'
import { SunMark } from './SunMark'

const NAV = [
  { id: 'prototype', label: '프로토타입' },
  { id: 'live', label: '실시간' },
  { id: 'control', label: '제어' },
]

export function SiteHeader({ onNavigate }: { onNavigate: (id: string) => void }) {
  const [active, setActive] = useState(NAV[0].id)

  // 헤더 바로 아래 기준선을 지난 마지막 섹션을 활성으로 본다.
  // (#control은 #live 안에 있어서 교차 비율로 고르면 '제어'가 먼저 잡힌다)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0
      const line = header + 120
      let current = NAV[0].id
      for (const { id } of NAV) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= line) current = id
      }
      setActive(current)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <header className="site-header">
      <a
        className="site-logo"
        href="#prototype"
        aria-label={`${PRODUCT.name} 처음으로`}
        onClick={(event) => {
          event.preventDefault()
          onNavigate('prototype')
        }}
      >
        <SunMark className="site-logo-mark" />
        <span>{PRODUCT.name}</span>
      </a>
      <nav className="gnb" aria-label="주요 메뉴">
        {NAV.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            className={active === id ? 'is-active' : undefined}
            aria-current={active === id ? 'location' : undefined}
            onClick={(event) => {
              event.preventDefault()
              onNavigate(id)
            }}
          >
            {label}
          </a>
        ))}
      </nav>
    </header>
  )
}

export function SiteFooter({ onNavigate }: { onNavigate: (id: string) => void }) {
  return (
    <footer className="site-footer">
      <p className="site-footer-copy">© 2026 {PRODUCT.name} · Design Prototyping</p>
      <a
        className="footer-chip"
        href="#prototype"
        onClick={(event) => {
          event.preventDefault()
          onNavigate('prototype')
        }}
      >
        맨 위로
      </a>
    </footer>
  )
}
