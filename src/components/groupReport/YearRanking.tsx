import { useEffect, useMemo, useState } from 'react'
import type { Group, ReportYear } from '../../lib/types'
import { currentSunday } from '../../lib/dates'
import { useStore } from '../../store'
import { Button, Card, Icon } from '../ui'
import { MineStamp } from '../mail'
import { useMyGroupId } from '../../lib/myGroup'
import { handleReportAuthError, koreanMessage } from './useGroupReports'
import { rankGroups, type RankRow } from './yearRank'

/*
 * 목장보고서 1년 제출 현황 · 순위 (그 해 1월~12월).
 * 보는 주일의 해를 보여 줘요. 낸 보고서가 바뀌면(refreshKey) 다시 받아요.
 * 목장마다 '받은 주' 줄: 보고서를 받은 주마다 한 칸, 그 목장이 낸 주는 채운 칸 (빠진 주가 한눈에 보여요).
 * 내 목장 줄은 살짝 파란 바탕 + '내 목장' 우표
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
  const myId = useMyGroupId()
  /** 순위는 접어 두고 '펼치기'를 누르면 보여요 */
  const [open, setOpen] = useState(false)
  const rank = useMemo(() => (data ? rankGroups(data, groups, currentSunday()) : null), [data, groups])
  /** 받은 주들(오래된 주부터)과 목장마다 낸 주 (순위와 같이 이번 주일까지만 세요) */
  const weekly = useMemo(() => {
    if (!data) return null
    const upTo = currentSunday()
    const counted = data.rows.filter((r) => r.date <= upTo)
    const weeks = [...new Set(counted.map((r) => r.date))].sort()
    const sent = new Map<string, Set<string>>()
    for (const r of counted) {
      const key = r.groupId.toLowerCase()
      let set = sent.get(key)
      if (!set) sent.set(key, (set = new Set()))
      set.add(r.date)
    }
    return { weeks, sent }
  }, [data])

  return (
    <section aria-labelledby="gr-year" id="gr-year-body" className="mt-7">
      <div className="mb-2.5 flex items-center justify-between gap-x-3 px-0.5">
        <h2 id="gr-year" className="inline-flex items-center gap-1.5 text-[16px] font-bold">
          <Icon name="trophy" size={18} className="text-accent" />
          {year}년 제출 순위
        </h2>
        {open && rank && rank.weeks > 0 && (
          <span className="tabular ml-auto text-[13px] font-medium text-ink-3">보고서를 받은 {rank.weeks}주 기준</span>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="gr-year-body"
          className="inline-flex h-9 shrink-0 items-center gap-1 self-center rounded-full px-3 text-[14px] font-semibold text-brand-ink transition hover:bg-brand-soft active:bg-brand-soft"
        >
          {open ? '접기' : '펼치기'}
          <Icon name="chevronDown" size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {!open ? null : status === 'error' ? (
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
            <ol>
              {rank.rows.map((r, i) => (
                <li key={r.groupId} className={i > 0 ? 'border-t border-line' : ''}>
                  <Row
                    row={r}
                    weeks={rank.weeks}
                    mine={r.groupId === myId}
                    weekList={weekly?.weeks ?? []}
                    sent={weekly?.sent.get(r.groupId.toLowerCase())}
                  />
                </li>
              ))}
            </ol>
          </Card>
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

function Row({
  row,
  weeks,
  mine,
  weekList,
  sent,
}: {
  row: RankRow
  weeks: number
  mine: boolean
  weekList: string[]
  sent: Set<string> | undefined
}) {
  const medal = row.count > 0 ? MEDAL[row.rank] : undefined
  const full = row.percent >= 100
  return (
    <div className={`flex items-center gap-3 px-3.5 py-3 ${mine ? 'bg-brand-soft/40' : ''}`}>
      <span className="sr-only">{`${row.rank}위 ${row.name} 목장${mine ? '(내 목장)' : ''}, ${weeks}주 중 ${row.count}주 냄, ${row.percent}%`}</span>
      <span
        className={`tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${medal ?? 'text-ink-3'}`}
        aria-hidden="true"
      >
        {row.rank}
      </span>
      <div className="min-w-0 flex-1" aria-hidden="true">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 text-[15px] leading-snug font-bold break-keep [overflow-wrap:anywhere]">{row.name}</span>
            {mine && <MineStamp />}
          </span>
          <b className="tabular shrink-0 text-[15px] font-bold">{row.percent}%</b>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          {/* 받은 주마다 한 칸 (낸 주 = 채운 칸) */}
          <span className="flex h-2 min-w-0 flex-1 gap-px">
            {weekList.map((d) => (
              <span
                key={d}
                className={`min-w-0 flex-1 rounded-[1.5px] ${sent?.has(d) ? (full ? 'bg-ok-icon' : 'bg-brand') : 'bg-track'}`}
              />
            ))}
          </span>
          <span className="tabular shrink-0 text-[12.5px] text-ink-3">
            {row.count}/{weeks}주
          </span>
        </div>
      </div>
    </div>
  )
}
