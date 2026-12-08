import type { WeekTotals } from '../../lib/compute'
import { pct, rate } from '../../lib/compute'
import { Card, Icon } from '../ui'
import { AirmailEdge } from '../report/letter'
import { absentOf, AttendBar, BAR_DOT } from './AttendBar'

/**
 * 그 주일 전체 요약 (편지 봉투처럼 위에 항공 우편 빗금): 총 출석(목장원 + 새신자 + 방문 + 바나바), 목장원 출석률,
 * 1부·2부·결석·미확인 쌓인 막대와 범례.
 */
export function SummaryCard({ totals }: { totals: WeekTotals }) {
  const r = rate(totals.present, totals.total)
  const allChecked = totals.total > 0 && totals.unchecked === 0
  const absent = absentOf(totals)

  return (
    <>
      <Card className="overflow-hidden">
        <AirmailEdge />
        <div className="flex flex-col gap-3 px-[18px] pt-3.5 pb-4">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink-2">총 출석</p>
              <p className="mt-1 flex items-baseline gap-0.5 text-brand-ink">
                <span className="tabular text-[44px] leading-none font-bold tracking-[-0.02em]">{totals.grandTotal}</span>
                <span className="text-[20px] leading-none font-bold">명</span>
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[12px] font-semibold text-ink-2">목장원 출석률</p>
              <p className="tabular mt-1 flex flex-wrap items-baseline justify-end gap-x-1 leading-none">
                <span className="text-[26px] font-bold tracking-tight text-ink">{pct(r)}</span>
                <span className="text-[13px] font-medium whitespace-nowrap text-ink-3">
                  · {totals.present}/{totals.total}
                </span>
              </p>
            </div>
          </div>

          <AttendBar counts={totals} className="h-2.5" />

          {/* ● 1부 68  ● 2부 34  ● 결석 33  ● 미확인 59 (다 확인했으면 ✓ 모두 확인) */}
          <ul className="tabular flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ink-2" aria-label="출석 내역">
            <LegendItem dot={BAR_DOT.service1} label="1부" value={totals.service1} />
            <LegendItem dot={BAR_DOT.service2} label="2부" value={totals.service2} />
            <LegendItem dot={BAR_DOT.absent} label="결석" value={absent} />
            {allChecked ? (
              <li className="ml-auto inline-flex items-center gap-1 font-bold text-ok">
                <Icon name="check" size={14} strokeWidth={2.8} />
                모두 확인
              </li>
            ) : (
              totals.total > 0 && <LegendItem dot={BAR_DOT.unchecked} label="미확인" value={totals.unchecked} />
            )}
          </ul>
        </div>
      </Card>

    </>
  )
}

function LegendItem({ dot, label, value }: { dot: string; label: string; value: number }) {
  return (
    <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      {label} <b className="font-bold text-ink">{value}</b>
    </li>
  )
}

/** 새신자 · 방문 · 바나바를 적는 버튼 하나 (목장 목록 아래). 누르면 적는 창이 열린다 */
export function NotesButton({ totals, onOpen }: { totals: WeekTotals; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="flex min-h-[56px] w-full items-center gap-3 rounded-[18px] bg-surface py-2 pr-3 pl-4 text-left shadow-[var(--shadow-card)] transition hover:bg-hover active:scale-[0.99]"
    >
      <span className="tabular min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-2">
        새신자 <b className="font-bold text-ink">{totals.newcomers}</b>
        <span className="mx-1.5 text-ink-3">·</span>
        방문 <b className="font-bold text-ink">{totals.visitors}</b>
        <span className="mx-1.5 text-ink-3">·</span>
        바나바 <b className="font-bold text-ink">{totals.barnabas}</b>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
        <Icon name="plus" size={17} strokeWidth={2.6} />
      </span>
    </button>
  )
}
