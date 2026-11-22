/*
 * 히어로 섹션(#prototype) 스크롤 구간 (raw 0→1)
 *   0 ~ ANIM_END        조립 → 점등 → 흔들림 → 정지 (애니메이션 진행도 0→1)
 *   ANIM_END ~ EXIT_AT  정지 상태 유지 (조금 더 내려도 그대로)
 *   EXIT_AT ~           전환(로딩 화면) 후 흔들리는 햇님 섹션으로 이동
 * 흔들리는 햇님 섹션에서 위로 올라가면 전환 후 HOLD_AT(정지 상태)으로 돌아온다.
 */
export const ANIM_END = 0.8
export const EXIT_AT = 0.92
export const HOLD_AT = 0.85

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
