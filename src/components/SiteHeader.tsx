import { useEffect, useState } from 'react'
import { PRODUCT } from '../product'
import { SunMark } from './SunMark'

const NAV = [
  { id: 'prototype', label: '프로토타입' },
  { id: 'live', label: '실시간' },
  { id: 'control', label: '제어' },
]

export function SiteHeader() {
  const [active, setActive] = useState(NAV[0].id)

  useEffect(() => {
    const sections = NAV.map(({ id }) => document.getElementById(id)).filter(
      (element): element is HTMLElement => element !== null,
    )
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActive(visible.target.id)
      },
      { rootMargin: '-40% 0px -50% 0px', threshold: [0, 0.25, 0.5, 1] },
    )
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  return (
    <header className="site-header">
      <a className="site-logo" href="#prototype" aria-label={`${PRODUCT.name} 처음으로`}>
        <SunMark className="site-logo-mark" />
        <span>{PRODUCT.name}</span>
      </a>
      <nav className="gnb" aria-label="주요 메뉴">
        {NAV.map(({ id, label }) => (
          <a key={id} href={`#${id}`} className={active === id ? 'is-active' : undefined} aria-current={active === id ? 'location' : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p className="site-footer-copy">© 2026 {PRODUCT.name} · Design Prototyping</p>
      <a className="footer-chip" href="#prototype">
        맨 위로
      </a>
    </footer>
  )
}
