import { useCallback, useEffect, useRef, useState } from 'react'

/** 꾹 누르고 있어야 끌기가 시작되는 시간 */
const HOLD_MS = 380
/** 이만큼 움직이면 꾹 누르기가 아니라 스크롤로 본다 */
const SLOP = 8
/** 화면 위·아래 끝에서 이 거리 안이면 저절로 스크롤 */
const EDGE = 72

/**
 * 목록을 꾹 눌러 끌어서 순서 바꾸기 (휴대폰·마우스 모두).
 * ids 순서를 끄는 동안 바꿔 보여 주고, 손을 떼면 onDrop(새 순서)를 부른다.
 * canDrag 가 false 인 줄(목자·총무)은 잡을 수 없고, 그 줄 위로도 들어가지 않는다.
 *
 * 휴대폰에서 끊기지 않게:
 * - touchmove 차단 리스너(passive:false)는 처음부터 붙여 둔다. 크롬은 손가락이 닿는 순간 막을 수 있는지 정해서, 나중에 붙이면 막지 못한다.
 * - 끄는 동안 움직임·손 떼기는 window 에서 받는다. 줄 순서가 바뀌며 잡은 줄이 DOM 에서 옮겨져도 놓치지 않게.
 */
export function useLongPressSort(ids: string[], canDrag: (id: string) => boolean, onDrop: (ids: string[]) => void) {
  const [order, setOrder] = useState<string[] | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const rows = useRef(new Map<string, HTMLElement>())
  const latest = useRef({ ids, canDrag, onDrop })
  latest.current = { ids, canDrag, onDrop }
  const s = useRef({
    timer: 0,
    startX: 0,
    startY: 0,
    y: 0,
    id: null as string | null,
    order: null as string[] | null,
    raf: 0,
    blockClick: false,
    detach: null as (() => void) | null,
  })

  const shown = order ?? ids

  const rowRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) rows.current.set(id, el)
      else rows.current.delete(id)
    },
    [],
  )

  const place = useCallback(() => {
    const st = s.current
    if (!st.id || !st.order) return
    const can = latest.current.canDrag
    const pinned = st.order.filter((x) => !can(x))
    const others = st.order.filter((x) => x !== st.id && can(x))
    // 손가락 위치보다 가운데가 위에 있는 줄 수 = 들어갈 자리
    let at = 0
    for (const x of others) {
      const r = rows.current.get(x)?.getBoundingClientRect()
      if (r && r.top + r.height / 2 < st.y) at++
    }
    others.splice(at, 0, st.id)
    const next = [...pinned, ...others]
    if (next.join() !== st.order.join()) {
      st.order = next
      setOrder(next)
    }
  }, [])

  /** blockClick: 손을 뗀 곳이 목록 줄 위라서 곧 눌림(click)이 올 때만 그 한 번을 막는다 */
  const stop = useCallback((commit: boolean, blockClick = false) => {
    const st = s.current
    clearTimeout(st.timer)
    cancelAnimationFrame(st.raf)
    st.detach?.()
    st.detach = null
    if (st.id) {
      if (blockClick) {
        st.blockClick = true
        setTimeout(() => (s.current.blockClick = false), 600)
      }
      const { ids: now, onDrop: drop } = latest.current
      if (commit && st.order) {
        // 끄는 동안 다른 기기에서 명단이 바뀌었으면 맞춰서: 없어진 사람은 빼고, 새로 온 사람은 뒤에
        const keep = st.order.filter((x) => now.includes(x))
        const final = [...keep, ...now.filter((x) => !keep.includes(x))]
        if (final.join() !== now.join()) drop(final)
      }
    }
    st.id = null
    st.order = null
    setDragId(null)
    setOrder(null)
  }, [])

  // 끄는 동안에만 화면 스크롤 막기 (리스너는 늘 붙여 둔다)
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (s.current.id && e.cancelable) e.preventDefault()
    }
    document.addEventListener('touchmove', block, { passive: false })
    const st = s.current
    return () => {
      document.removeEventListener('touchmove', block)
      clearTimeout(st.timer)
      cancelAnimationFrame(st.raf)
      st.detach?.()
    }
  }, [])

  function start(id: string) {
    const st = s.current
    st.id = id
    st.order = latest.current.ids
    const move = (e: PointerEvent) => {
      st.y = e.clientY
      place()
    }
    const up = (e: PointerEvent) => {
      const t = e.target as Node | null
      stop(true, !!t && [...rows.current.values()].some((el) => el.contains(t)))
    }
    const cancel = () => stop(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    st.detach = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
    // 화면 끝에서 저절로 스크롤
    const tick = () => {
      const h = window.innerHeight
      const dy = st.y < EDGE ? -(EDGE - st.y) / 4 : st.y > h - EDGE ? (st.y - (h - EDGE)) / 4 : 0
      if (dy) {
        window.scrollBy(0, dy)
        place()
      }
      st.raf = requestAnimationFrame(tick)
    }
    st.raf = requestAnimationFrame(tick)
    navigator.vibrate?.(12)
    setDragId(id)
    setOrder(st.order)
  }

  const handlers = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (!canDrag(id) || (e.pointerType === 'mouse' && e.button !== 0)) return
      const st = s.current
      st.startX = e.clientX
      st.startY = e.clientY
      st.y = e.clientY
      clearTimeout(st.timer)
      st.timer = window.setTimeout(() => start(id), HOLD_MS)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const st = s.current
      if (st.id) return
      if (Math.abs(e.clientX - st.startX) > SLOP || Math.abs(e.clientY - st.startY) > SLOP) clearTimeout(st.timer)
    },
    onPointerUp: () => {
      if (!s.current.id) clearTimeout(s.current.timer)
    },
    onPointerCancel: () => {
      if (!s.current.id) clearTimeout(s.current.timer)
    },
    onContextMenu: (e: React.MouseEvent) => {
      if (canDrag(id)) e.preventDefault()
    },
    /** 끌고 난 뒤 손을 뗄 때 눌림(시트 열기)으로 처리되지 않게 (다음 한 번만) */
    onClickCapture: (e: React.MouseEvent) => {
      if (s.current.blockClick) {
        s.current.blockClick = false
        e.preventDefault()
        e.stopPropagation()
      }
    },
  })

  return { shown, dragId, rowRef, handlers }
}
