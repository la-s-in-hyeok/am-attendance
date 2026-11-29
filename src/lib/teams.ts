import type { TeamId } from './types'
import { todayKST } from './dates'

/**
 * 청년회 팀 (팀별보고서). 순서 = 화면 순서.
 * 팀을 더하거나 바꾸려면 서버 supabase/schema.sql 의 am__team_ok 도 같이 고쳐요
 */
export const TEAMS: readonly { id: TeamId; name: string; short: string }[] = [
  { id: 'worship', name: '예배팀', short: '예배' },
  { id: 'media', name: '미디어팀', short: '미디어' },
  { id: 'evangelism', name: '전도팀', short: '전도' },
  { id: 'newcomer', name: '새가족팀', short: '새가족' },
  { id: 'season', name: '절기팀', short: '절기' },
]

export function isTeamId(v: unknown): v is TeamId {
  return typeof v === 'string' && TEAMS.some((t) => t.id === v)
}

export function teamName(id: TeamId): string {
  return TEAMS.find((t) => t.id === id)?.name ?? '팀'
}

/** 올린 날 '27.01.01' (한국 시간). 읽지 못하면 '' */
export function uploadStamp(iso: string): string {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  const d = todayKST(t)
  return `${d.slice(2, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}`
}

/** 올린 시각 '오후 3:10' (한국 시간). 읽지 못하면 '' */
export function uploadTime(iso: string): string {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  try {
    return t.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' })
  } catch {
    return ''
  }
}
