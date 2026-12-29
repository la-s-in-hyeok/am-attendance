import { useStore } from '../../store'
import { yearWeeks, type WeekData } from '../../lib/yearWeeks'
import type { ISODate } from '../../lib/types'

/** 엑셀에 넣을 한 해 주일들. 그 해 기록이 아직 다 안 왔으면 받아 온 뒤에 (보통은 이미 다 있어요) */
export async function loadYearWeeks(date: ISODate): Promise<WeekData[]> {
  await useStore.getState().ensureLoadedFrom(`${date.slice(0, 4)}-01-01`)
  return yearWeeks(date, useStore.getState())
}
