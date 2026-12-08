// 대시보드(#live) ↔ 상자 속 세계(#world) 사이 스크롤 위치 계산.

const headerHeight = () =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0

/** 세계 섹션 맨 위가 헤더 바로 아래에 오는 스크롤 위치 */
export function worldLine() {
  const world = document.getElementById('world')
  if (!world) return Number.POSITIVE_INFINITY
  return world.getBoundingClientRect().top + window.scrollY - headerHeight()
}

/** 대시보드 끝(세계 섹션이 화면 바로 아래에 붙은) 스크롤 위치 */
export function liveEndTop() {
  const world = document.getElementById('world')
  const live = document.getElementById('live')
  if (!world || !live) return 0
  const liveTop = live.getBoundingClientRect().top + window.scrollY - headerHeight()
  const worldTop = world.getBoundingClientRect().top + window.scrollY
  // 대시보드가 화면보다 짧아도 히어로로 되돌아가는 기준선 위로는 가지 않는다.
  return Math.max(liveTop, worldTop - window.innerHeight)
}

export function jumpToLiveEnd() {
  window.scrollTo({ top: liveEndTop(), behavior: 'instant' })
}
