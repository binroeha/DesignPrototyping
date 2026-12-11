/*
 * 히어로 섹션(#prototype) 스크롤 구간 (raw 0→1)
 *   0 ~ ANIM_END   조립 → 점등 → 흔들림 → 정지 (애니메이션 진행도 0→1)
 *   ANIM_END ~ 1   정지 상태 유지 (조금 더 내려도 그대로)
 *   1 (문서 끝)    여기서 한 번 더 충분히 밀면 전환 후 상자 속 세계로 (useEdgeGate)
 * 상자 속 세계 맨 위에서 충분히 올리면 전환 후 다시 이 끝(정지 상태)으로 돌아온다.
 */
export const ANIM_END = 0.97
/** 애니메이션 진행도에서 '정지' 단계가 시작되는 지점 */
export const STOP_AT = 0.93
/** 정지에 닿는 히어로 스크롤 진행도 (여기서부터 다음 화면 안내를 보인다) */
export const HERO_STOP_RAW = STOP_AT * ANIM_END

/** 현재 히어로 스크롤 진행도 (raw 0→1). 섹션이 없으면 null */
export function heroProgress() {
  const section = document.getElementById('prototype')
  const stage = section?.querySelector<HTMLElement>('.sun-stage')
  if (!section || !stage) return null
  const stickyTop = parseFloat(getComputedStyle(stage).top) || 0
  const sectionTop = section.getBoundingClientRect().top + window.scrollY
  const scrollable = Math.max(1, section.offsetHeight - stage.clientHeight)
  return (window.scrollY - (sectionTop - stickyTop)) / scrollable
}

/** 전환이 화면을 덮은 동안 히어로의 특정 진행도 위치로 즉시 이동 */
export function jumpToHeroProgress(raw: number) {
  const section = document.getElementById('prototype')
  const stage = section?.querySelector<HTMLElement>('.sun-stage')
  if (!section || !stage) return
  const stickyTop = parseFloat(getComputedStyle(stage).top) || 0
  const sectionTop = section.getBoundingClientRect().top + window.scrollY
  const scrollable = Math.max(1, section.offsetHeight - stage.clientHeight)
  window.scrollTo({ top: sectionTop - stickyTop + raw * scrollable, behavior: 'instant' })
}
