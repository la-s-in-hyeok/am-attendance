import type { Group, ISODate, ReportYear } from '../../lib/types'

/** 목장 하나의 1년 제출 현황 */
export interface RankRow {
  groupId: string
  name: string
  /** 낸 주 수 */
  count: number
  /** 낸 비율 (0~100, 반올림) */
  percent: number
  /** 순위 (같은 주 수면 같은 순위: 1, 1, 3 …) */
  rank: number
}

export interface YearRank {
  /** 보고서를 받은 주 = 한 목장이라도 낸 주일 수 */
  weeks: number
  rows: RankRow[]
}

/**
 * 1년 제출 현황·순위.
 * - 보고서를 받은 주 = 그 해에 한 목장이라도 보고서를 낸 주일 (모두 쉬는 주는 세지 않아요)
 * - 목장마다 그중 몇 주를 냈는지 · 비율. 모든 목장이 같은 주 수로 나눠서 공평해요
 * - 순위는 낸 주 수로 (같으면 같은 순위, 화면 순서는 목장 순서)
 * groups: 지금 쓰는 목장 (보관한 목장은 순위에 넣지 않아요)
 * upTo: 이 주일까지만 세요 (다음 주 보고서를 미리 냈어도 그 주가 오기 전에는 세지 않아요)
 */
export function rankGroups(data: ReportYear, groups: Group[], upTo?: ISODate): YearRank {
  const counted = upTo ? data.rows.filter((r) => r.date <= upTo) : data.rows
  const weeks = new Set(counted.map((r) => r.date)).size
  const byGroup = new Map<string, Set<string>>()
  for (const r of counted) {
    const key = r.groupId.toLowerCase()
    let set = byGroup.get(key)
    if (!set) byGroup.set(key, (set = new Set()))
    set.add(r.date)
  }
  const sorted = groups
    .map((g) => ({ g, count: byGroup.get(g.id.toLowerCase())?.size ?? 0 }))
    .sort((a, b) => b.count - a.count || a.g.order - b.g.order || a.g.name.localeCompare(b.g.name))
  const rows: RankRow[] = []
  sorted.forEach(({ g, count }, i) => {
    const prev = rows[i - 1]
    rows.push({
      groupId: g.id,
      name: g.name,
      count,
      percent: weeks > 0 ? Math.round((count / weeks) * 100) : 0,
      rank: prev && prev.count === count ? prev.rank : i + 1,
    })
  })
  return { weeks, rows }
}
