/*
 * 히어로 섹션(#prototype) 스크롤 구간 (raw 0→1)
 *   0 ~ ANIM_END   조립 → 점등 → 흔들림 → 정지 (애니메이션 진행도 0→1)
 *   ANIM_END ~ 1   정지 상태 유지 (조금 더 내려도 그대로)
 *   1 (문서 끝)    여기서 한 번 더 충분히 밀면 전환 후 상자 속 세계로 (useEdgeGate)
 * 상자 속 세계 맨 위에서 충분히 올리면 전환 후 다시 이 끝(정지 상태)으로 돌아온다.
 */
export const ANIM_END = 0.9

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
