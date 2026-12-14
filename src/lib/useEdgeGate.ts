import { useEffect, useRef, useState } from 'react'
import { TRANSITION_CLASS } from '../components/PageTransition'

export type GateDir = 'up' | 'down'
export type GateState = { dir: GateDir | null; amount: number }

/*
 * 화면 끝에 닿은 뒤 한 번 더 미는 만큼을 모아 두었다가, 충분히 밀었을 때만 다음 화면으로 넘긴다.
 *  - 끝에 닿는 순간까지 이어진 관성 스크롤은 세지 않는다. 손을 떼고 다시 밀거나,
 *    같은 손짓이라도 끝에 닿은 뒤 다시 힘을 주면(휠 값이 커지면) 그때부터 쌓인다.
 *  - 모으는 동안 화면은 움직이지 않는다 (문서 끝이라 더 내려갈 곳이 없다).
 *  - 조금 밀다 1초 동안 멈추면 다시 0으로 돌아간다.
 */
const WHEEL_THRESHOLD = 420 // 휠/트랙패드 deltaY 합 (px)
const TOUCH_THRESHOLD = 170 // 손가락 이동 거리 (px)
const KEY_STEP = 140
const GESTURE_GAP = 180 // 이 시간(ms)보다 쉬었다가 들어온 휠은 새 동작으로 본다
const IDLE_RESET = 1000 // 이 시간 동안 아무 입력이 없으면 게이지를 비우고 안내를 치운다

type Options = {
  /** dir 방향으로 더 밀면 넘어갈 수 있는 상태(화면 끝)인지 */
  atEdge: (dir: GateDir, target: EventTarget | null) => boolean
  onPass: (dir: GateDir) => void
}

const isTransitioning = () => document.documentElement.classList.contains(TRANSITION_CLASS)

function wheelDelta(event: WheelEvent) {
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
  return event.deltaY * scale
}

export function useEdgeGate({ atEdge, onPass }: Options): GateState {
  const [state, setState] = useState<GateState>({ dir: null, amount: 0 })
  const optionsRef = useRef({ atEdge, onPass })
  optionsRef.current = { atEdge, onPass }

  useEffect(() => {
    let pull = 0
    let pullDir: GateDir | null = null
    let lastWheel = 0
    let wheelGestureOk = false
    let lastAbs = 0
    let touchY: number | null = null
    let touchGestureOk: boolean | null = null
    let idleTimer = 0
    let frame = 0

    const publish = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const threshold = touchY !== null ? TOUCH_THRESHOLD : WHEEL_THRESHOLD
        setState({ dir: pull > 0 ? pullDir : null, amount: Math.min(1, pull / threshold) })
      })
    }
    const reset = () => {
      window.clearTimeout(idleTimer)
      if (pull === 0 && pullDir === null) return
      pull = 0
      pullDir = null
      publish()
    }
    const add = (dir: GateDir, amount: number, threshold: number) => {
      if (pullDir !== dir) {
        pull = 0
        pullDir = dir
      }
      pull += amount
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(reset, IDLE_RESET)
      if (pull >= threshold) {
        reset()
        wheelGestureOk = false
        touchGestureOk = false
        optionsRef.current.onPass(dir)
        return
      }
      publish()
    }

    const onWheel = (event: WheelEvent) => {
      // 게임 화면의 확대·축소(preventDefault)나 핀치 확대는 세지 않는다.
      if (event.defaultPrevented || event.ctrlKey || isTransitioning()) return
      const delta = wheelDelta(event)
      if (delta === 0) return
      const dir: GateDir = delta > 0 ? 'down' : 'up'
      const now = performance.now()
      const newGesture = now - lastWheel > GESTURE_GAP
      lastWheel = now
      const abs = Math.abs(delta)
      // 관성은 값이 줄어들기만 한다. 끝에서 값이 다시 커지면 손으로 미는 중이다.
      const pushing = abs > lastAbs + 1
      lastAbs = abs
      const edge = optionsRef.current.atEdge(dir, event.target)
      if (newGesture || (edge && pushing)) wheelGestureOk = wheelGestureOk || edge
      if (!edge) {
        wheelGestureOk = false
        reset()
        return
      }
      if (!wheelGestureOk) return
      add(dir, Math.min(Math.abs(delta), 120), WHEEL_THRESHOLD)
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      touchY = event.touches[0].clientY
      touchGestureOk = null
    }
    const onTouchMove = (event: TouchEvent) => {
      if (touchY === null || event.touches.length !== 1 || isTransitioning()) return
      const y = event.touches[0].clientY
      const dy = touchY - y // 손가락을 올리면 + (아래로 스크롤)
      touchY = y
      if (dy === 0) return
      const dir: GateDir = dy > 0 ? 'down' : 'up'
      const edge = optionsRef.current.atEdge(dir, event.target)
      // 끝에 닿은 상태에서 시작한 손짓만 센다.
      if (touchGestureOk === null) touchGestureOk = edge
      if (!edge) {
        touchGestureOk = false
        reset()
        return
      }
      if (!touchGestureOk) return
      add(dir, Math.abs(dy), TOUCH_THRESHOLD)
    }
    const onTouchEnd = () => {
      touchY = null
      touchGestureOk = null
      reset()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTransitioning() || event.altKey || event.metaKey || event.ctrlKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      const down = ['PageDown', 'ArrowDown', 'End'].includes(event.key) || (event.key === ' ' && !event.shiftKey)
      const up = ['PageUp', 'ArrowUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)
      const dir: GateDir | null = down ? 'down' : up ? 'up' : null
      if (!dir || !optionsRef.current.atEdge(dir, event.target)) return
      add(dir, KEY_STEP, WHEEL_THRESHOLD)
    }

    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd)
    window.addEventListener('touchcancel', onTouchEnd)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(idleTimer)
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return state
}

/** target에서 위로 올라가며, 그 방향으로 아직 스크롤할 수 있는 상자가 있는지 */
export function canScrollInside(target: EventTarget | null, dir: GateDir) {
  let element = target instanceof Element ? target : null
  while (element && element !== document.body && element !== document.documentElement) {
    if (element instanceof HTMLElement) {
      const style = getComputedStyle(element)
      if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1) {
        if (dir === 'up' && element.scrollTop > 0) return true
        if (dir === 'down' && element.scrollTop + element.clientHeight < element.scrollHeight - 1) return true
      }
    }
    element = element.parentElement
  }
  return false
}
