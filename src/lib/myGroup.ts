import { useSyncExternalStore } from 'react'
import { useStore } from '../store'

/*
 * 내 목장: 이 휴대폰을 쓰는 사람이 맡은 목장 (처음에 "어느 목장을 맡고 계세요?" 로 물어요).
 * - 서버에 올리지 않고 이 기기(localStorage)에만 둬요. 화면에서 '내 목장'으로 눈에 띄게 그리고,
 *   아직 안 낸 목장보고서를 맨 위에 보내기 카드로 알려 주는 데만 써요 (권한과는 상관없어요)
 * - 값: 목장 id | 'none'(맡은 목장 없음) | 없음(아직 안 물음)
 */
const KEY = 'am-attendance:my-group'
/** 이번에 열린 동안 '나중에'로 닫았는지 (다음에 앱을 열면 다시 물어요) */
const LATER_KEY = 'am-attendance:my-group-later'

export type MyGroupChoice = string | null

function read(): MyGroupChoice {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let cache: MyGroupChoice = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** 다른 창(탭)에서 바꾸거나 저장소를 통째로 비워도(key = null) 따라가요 */
function onStorage(e: StorageEvent) {
  if (e.key !== null && e.key !== KEY) return
  const next = read()
  if (next === cache) return
  cache = next
  emit()
}

function subscribe(l: () => void): () => void {
  // 듣는 곳은 하나만 (우표 동그라미처럼 구독하는 곳이 많아도)
  if (listeners.size === 0) window.addEventListener('storage', onStorage)
  listeners.add(l)
  return () => {
    listeners.delete(l)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

/** 내 목장을 정해요. id = 그 목장, 'none' = 맡은 목장 없음, null = 다시 물어보기 */
export function setMyGroup(v: string | 'none' | null) {
  try {
    if (v === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, v)
  } catch {
    /* 저장이 막힌 브라우저(비공개 창 등)는 이번에 열린 동안만 기억해요 */
  }
  cache = v
  emit()
}

/** 지금 고른 값 (훅 밖에서 읽기) */
export function currentMyGroupChoice(): MyGroupChoice {
  return cache
}

/** 고른 값 그대로 (목장 id | 'none' | null) */
export function useMyGroupChoice(): MyGroupChoice {
  return useSyncExternalStore(subscribe, () => cache, () => null)
}

/** 내 목장 id. 고르지 않았거나, 고른 목장이 없어졌으면(삭제·보관) null */
export function useMyGroupId(): string | null {
  const choice = useMyGroupChoice()
  const groups = useStore((s) => s.groups)
  if (!choice || choice === 'none') return null
  return groups.some((g) => g.id === choice && !g.archived) ? choice : null
}

/** 처음 물어볼 때인지 (아직 안 골랐고, 이번에 '나중에'로 닫지도 않았고, 고른 목장이 없어졌으면 다시) */
export function shouldAskMyGroup(choice: MyGroupChoice, groupIds: string[]): boolean {
  try {
    if (sessionStorage.getItem(LATER_KEY)) return false
  } catch {
    /* 못 읽으면 물어봐요 */
  }
  if (choice === 'none') return false
  if (!choice) return true
  return groupIds.length > 0 && !groupIds.includes(choice)
}

/** '나중에': 이번에 열린 동안은 다시 묻지 않아요 */
export function askMyGroupLater() {
  try {
    sessionStorage.setItem(LATER_KEY, '1')
  } catch {
    /* 무시 */
  }
}
