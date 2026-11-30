import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useStore, type AttendTab, type ReportTab, type Tab } from '../store'

const ATTEND_ITEMS: { id: AttendTab; label: string }[] = [
  { id: 'attend', label: '출석' },
  { id: 'report', label: '출석보고' },
  { id: 'stats', label: '통계' },
]

const REPORT_ITEMS: { id: ReportTab; label: string }[] = [
  { id: 'groupReport', label: '목장보고서' },
  { id: 'teamReport', label: '팀별보고서' },
]

/**
 * 키보드(← →)로 탭을 바꾸면 화면이 통째로 바뀌어서 초점이 사라진다.
 * 새 화면의 탭 줄이 그려질 때 이 탭에 초점을 다시 놓는다
 */
let focusOnMount: Tab | null = null

/** 출석부 안쪽 탭 (출석 · 출석보고 · 통계) */
export function AttendSectionTabs() {
  return <SectionTabs items={ATTEND_ITEMS} label="출석부" />
}

/** 보고서 안쪽 탭 (목장보고서 · 팀별보고서) */
export function ReportSectionTabs() {
  return <SectionTabs items={REPORT_ITEMS} label="보고서" />
}

/**
 * 큰 탭 안의 안쪽 탭. 연한 파랑 띠(PageHeader 의 nav) 맨 위에 칸(상자)을 나란히 그린다.
 * 칸마다 따로 상자가 있어서 탭끼리 또렷이 나뉘어 보이고, 같은 너비로 남는 폭을 나눠 가진다.
 * 고른 칸은 흰 종이 상자에 진한 파랑 굵은 글자, 나머지는 반투명 상자에 조금 옅은 파랑 글자 (4.5:1 이상).
 * 누르면 아래 탭과 같은 길(goTab)로 옮겨 간다
 */
function SectionTabs({ items, label }: { items: { id: Tab; label: string }[]; label: string }) {
  const tab = useStore((s) => s.tab)
  const goTab = useStore((s) => s.goTab)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!focusOnMount) return
    const want = focusOnMount
    focusOnMount = null
    if (want === tab) listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    // 처음 그릴 때만 본다 (그 뒤로 tab 이 바뀌면 이 화면은 사라지고 새 화면이 그려져요)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(0, items.findIndex((t) => t.id === tab))
    const n = items.length
    const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0 || items[next].id === tab) return
    e.preventDefault()
    focusOnMount = items[next].id
    goTab(items[next].id)
  }

  return (
    // 오른쪽 단추(저장 상태·알림)를 뺀 폭을 칸들이 똑같이 나눠 가져요
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex min-w-0 flex-1 items-center gap-1.5 max-[359px]:gap-1">
      {items.map((t) => {
        const on = t.id === tab
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => goTab(t.id)}
            className={`h-11 min-w-0 flex-1 rounded-[14px] px-1 text-[16px] leading-none tracking-tight whitespace-nowrap transition-colors focus-visible:outline-brand-ink focus-visible:outline-offset-2 max-[400px]:text-[15px] max-[359px]:text-[13px] md:text-[17px] ${
              on
                ? 'bg-surface font-bold text-brand-ink shadow-[0_2px_8px_rgb(31_95_140/0.16)]'
                : // 글자는 /90 까지만 옅게 (/80 이면 반투명 칸 위에서 4.0:1 로 4.5:1 에 못 미쳐요)
                  'bg-surface/45 font-semibold text-brand-ink/90 hover:bg-surface/70 hover:text-brand-ink active:bg-surface/80'
            }`}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
