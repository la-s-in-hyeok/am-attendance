import { useEffect, useMemo, useState } from 'react'
import type { Group, ReportYear } from '../../lib/types'
import { currentSunday } from '../../lib/dates'
import { useStore } from '../../store'
import { Button, Card, Icon } from '../ui'
import { handleReportAuthError, koreanMessage } from './useGroupReports'
import { rankGroups, type RankRow } from './yearRank'

/*
 * 목장보고서 1년 제출 현황 · 순위 (그 해 1월~12월).
 * 보는 주일의 해를 보여 줘요. 낸 보고서가 바뀌면(refreshKey) 다시 받아요.
 */

/** 해마다 마지막으로 받은 것 (탭을 오가도 바로 보이게. 로그아웃하면 비워요) */
const cache = new Map<number, ReportYear>()
/** 해마다 보낸 요청 번호 (늦게 도착한 예전 답이 새 답을 덮지 않게) */
const asked = new Map<number, number>()
useStore.subscribe((s, prev) => {
  if (prev.authed && !s.authed) {
    cache.clear()
    asked.clear()
  }
})

type Loaded = { year: number; status: 'loading' | 'ready' | 'error'; data: ReportYear | null; message: string | null }

function useReportYear(year: number, refreshKey: string) {
  const [state, setState] = useState<Loaded>(() => {
    const data = cache.get(year) ?? null
    return { year, status: data ? 'ready' : 'loading', data, message: null }
  })
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let alive = true
    const have = cache.get(year) ?? null
    setState((s) => (s.year === year && s.data ? s : { year, status: have ? 'ready' : 'loading', data: have, message: null }))
    // 한 주에 여러 목장이 잇달아 내도 한 번만 받게 잠깐 모아요
    const t = setTimeout(
      () => {
        const n = (asked.get(year) ?? 0) + 1
        asked.set(year, n)
        useStore
          .getState()
          .backend.fetchReportYear(year)
          .then((data) => {
            if (asked.get(year) !== n) return
            cache.set(year, data)
            if (alive) setState({ year, status: 'ready', data, message: null })
          })
          .catch((e) => {
            console.error(e)
            if (handleReportAuthError(e) || !alive) return
            // 받아 둔 것이 있으면 그대로 보여 줘요 (새로 받기만 실패)
            setState((s) =>
              s.year === year && s.data
                ? s
                : { year, status: 'error', data: null, message: koreanMessage(e, '제출 현황을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.') },
            )
          })
      },
      have ? 400 : 0,
    )
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [year, refreshKey, retry])

  return { ...(state.year === year ? state : { year, status: 'loading' as const, data: null, message: null }), retry: () => setRetry((n) => n + 1) }
}

export function YearRanking({ year, groups, refreshKey }: { year: number; groups: Group[]; refreshKey: string }) {
  const { status, data, message, retry } = useReportYear(year, refreshKey)
  const rank = useMemo(() => (data ? rankGroups(data, groups, currentSunday()) : null), [data, groups])

  return (
    <section aria-labelledby="gr-year" className="mt-6">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-0.5">
        <h2 id="gr-year" className="inline-flex items-center gap-1.5 text-[16px] font-bold">
          <Icon name="trophy" size={18} className="text-accent" />
          {year}년 제출 순위
        </h2>
        {rank && rank.weeks > 0 && <span className="tabular text-[13px] font-medium text-ink-3">보고서를 받은 {rank.weeks}주 기준</span>}
      </div>
      {status === 'error' ? (
        <Card className="flex items-center gap-3 p-4" role="alert">
          <p className="min-w-0 flex-1 text-[14px] font-semibold text-danger">{message}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            다시 시도
          </Button>
        </Card>
      ) : !rank ? (
        <p className="py-6 text-center text-[14px] text-ink-3">제출 현황을 불러오는 중…</p>
      ) : rank.weeks === 0 ? (
        <p className="rounded-2xl bg-muted px-4 py-3 text-[14px] leading-relaxed text-ink-2">{year}년에는 아직 낸 보고서가 없어요.</p>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <ol className="divide-y divide-line">
              {rank.rows.map((r) => (
                <li key={r.groupId}>
                  <Row row={r} weeks={rank.weeks} />
                </li>
              ))}
            </ol>
          </Card>
          <p className="mt-2 px-1 text-[13px] leading-relaxed text-ink-3">
            한 목장이라도 보고서를 낸 주를 세요. 낸 주가 같으면 같은 순위예요.
          </p>
        </>
      )}
    </section>
  )
}

/** 1·2·3위 표시 색 (1위 노랑 · 2위 은색 · 3위 주황) */
const MEDAL: Record<number, string> = {
  1: 'bg-present text-present-ink',
  2: 'bg-track text-ink-2',
  3: 'bg-accent-soft text-accent-soft-ink',
}

function Row({ row, weeks }: { row: RankRow; weeks: number }) {
  const medal = row.count > 0 ? MEDAL[row.rank] : undefined
  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5">
      <span className="sr-only">{`${row.rank}위 ${row.name} 목장, ${weeks}주 중 ${row.count}주 냄, ${row.percent}%`}</span>
      <span
        className={`tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${medal ?? 'text-ink-3'}`}
        aria-hidden="true"
      >
        {row.rank}
      </span>
      <div className="min-w-0 flex-1" aria-hidden="true">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 text-[15px] leading-snug font-bold break-keep [overflow-wrap:anywhere]">{row.name}</span>
          <span className="tabular shrink-0 text-[13px] text-ink-2">
            <b className="text-[15px] font-bold text-ink">{row.percent}%</b> · {row.count}/{weeks}주
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track">
          <div className={`h-full rounded-full ${row.percent >= 100 ? 'bg-ok-icon' : 'bg-brand'}`} style={{ width: `${row.percent}%` }} />
        </div>
      </div>
    </div>
  )
}
