/**
 * 한 해 엑셀(주일마다 탭 하나)에 넣을 주일들을 모은다.
 * - 보고 있는 주일의 해 (2027-01-03 전 주일을 보고 있으면 2027년)
 * - 출석 기록이나 새신자·방문·바나바·메모가 있는 주일 + 보고 있는 주일
 * - 2027-01-03 전 주일은 시험 기록이라 빼요 (그 주일을 보고 있을 때만 넣는다)
 * - 아직 오지 않은 주일은 미리 체크해 두었어도 빼요 (그 주일을 보고 있을 때만 넣는다)
 * - 최신 주일이 맨 앞 (26년 엑셀과 같은 순서)
 */
import { buildWeek, indexRecords, weekTotals, type GroupWeek, type WeekTotals } from './compute'
import { currentSunday } from './dates'
import { CARE_FROM } from '../components/stats/statsCompute'
import type { AttendanceRecord, Group, ISODate, Member, WeekNote } from './types'

export interface WeekData {
  date: ISODate
  week: GroupWeek[]
  totals: WeekTotals
  note: WeekNote | undefined
}

export interface YearSource {
  groups: Group[]
  members: Member[]
  records: Record<string, AttendanceRecord>
  notes: Record<ISODate, WeekNote>
}

function hasNote(n: WeekNote): boolean {
  return n.newcomers.some((x) => x.name.trim()) || n.visitors.some((x) => x.name.trim()) || !!n.barnabas.trim() || !!n.memo.trim()
}

/** 엑셀 파일의 해: 2027년부터 쌓으므로 그 전 주일을 보고 받아도 '2027' */
export function fileYear(viewDate: ISODate): string {
  return (viewDate < CARE_FROM ? CARE_FROM : viewDate).slice(0, 4)
}

export function yearDates(viewDate: ISODate, src: Pick<YearSource, 'records' | 'notes'>, now: Date = new Date()): ISODate[] {
  const year = fileYear(viewDate)
  const today = currentSunday(now)
  const dates = new Set<ISODate>([viewDate])
  const add = (d: ISODate) => {
    if (d.startsWith(year) && d >= CARE_FROM && d <= today) dates.add(d)
  }
  for (const r of Object.values(src.records)) add(r.date)
  for (const n of Object.values(src.notes)) if (hasNote(n)) add(n.date)
  return [...dates].sort().reverse()
}

export function yearWeeks(viewDate: ISODate, src: YearSource): WeekData[] {
  const index = indexRecords(Object.values(src.records))
  return yearDates(viewDate, src).map((date) => {
    // 나중에 생긴 목장이 지난 주일 탭에 빈 줄로 들어가지 않게, 그 주에 사람이 없는 목장은 뺀다
    const week = buildWeek(src.groups, src.members, index, date).filter((g) => g.entries.length > 0)
    const note = src.notes[date]
    return { date, week, totals: weekTotals(week, note), note }
  })
}
