import { useCallback, useEffect, useRef, useState } from 'react'
import type { ISODate, ReportFile } from '../../lib/types'

/*
 * 편지함의 '새로 온 것' (파란 점).
 * - 이 기기가 그 주 편지함을 지난번에 봤을 때 있던 보고서(목장 + 올린 시각)를 기억해요 (localStorage, 서버와 무관).
 * - 지금 열었을 때 그 목록에 없던 보고서 = 새로 온 것. 이 기기에서 낸 것(mine)은 빼요.
 * - 그 주를 처음 보는 기기는 그때 있던 것에 점을 그리지 않아요 (전부 새것처럼 보이지 않게).
 * - 보는 동안 새로 올라온 것은 (처음 보는 주라도) 점이 붙고, 다음에 열 때는 본 것으로 쳐요. 줄을 누르면 바로 지워요.
 */

const KEY = 'am-attendance:report-seen'
/** 기억해 둘 주일 수 (오래된 주부터 지워요) */
const KEEP_WEEKS = 12

type SeenAll = Record<string, string[]>

export function fileKey(f: ReportFile): string {
  return `${f.groupId}@${f.uploadedAt}`
}

function readAll(): SeenAll {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as SeenAll) : {}
  } catch {
    return {}
  }
}

/** 그 주에 지난번 본 보고서들. 처음이면 null */
function readSeen(date: ISODate): Set<string> | null {
  const v = readAll()[date]
  return Array.isArray(v) ? new Set(v.filter((x): x is string => typeof x === 'string')) : null
}

function writeSeen(date: ISODate, keys: string[]) {
  try {
    const all = readAll()
    all[date] = keys
    const dates = Object.keys(all).sort().reverse()
    for (const d of dates.slice(KEEP_WEEKS)) delete all[d]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* 저장이 막힌 브라우저는 점 없이 */
  }
}

/** files: 그 주의 보고서들 (아직 못 받았으면 undefined) */
export function useUnread(date: ISODate, files: ReportFile[] | undefined) {
  /** 이번에 화면을 연 동안 주일마다 처음 읽어 둔 '지난번 본 것' (보는 동안에는 그대로 둬요) */
  const snaps = useRef(new Map<ISODate, Set<string>>())
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  // 읽기만 해요 (쓰기는 아래 effect 에서). 같은 주는 한 번만 읽어서 두 번 그려도 같아요.
  // 그 주를 처음 보면 지금 있는 것을 다 본 것으로 쳐요 (점 없이 시작하고, 보는 동안 새로 온 것만 점)
  if (files && !snaps.current.has(date)) snaps.current.set(date, readSeen(date) ?? new Set(files.map(fileKey)))
  const seen = snaps.current.get(date) ?? null

  useEffect(() => {
    if (files) writeSeen(date, files.map(fileKey))
  }, [date, files])

  const isUnread = useCallback(
    (f: ReportFile) => seen !== null && !f.mine && !seen.has(fileKey(f)) && !opened.has(fileKey(f)),
    [seen, opened],
  )
  const markRead = useCallback((f: ReportFile) => {
    const k = fileKey(f)
    setOpened((prev) => (prev.has(k) ? prev : new Set(prev).add(k)))
  }, [])
  return { isUnread, markRead }
}
