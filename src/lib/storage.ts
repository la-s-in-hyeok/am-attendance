import type { StorageUsage } from './types'

/*
 * 보관함(파일 저장 공간) 한도. 서버의 am__storage_json 과 같게 맞춰요 (바꾸려면 둘 다).
 * Supabase 무료 요금제의 보관함은 조직 전체에 1GB 예요. 넘기면 출석부까지 앱 전체가 막힐 수 있어서,
 * 700MB(기준치)가 넘으면 알리고, 900MB 에서 팀별보고서, 950MB 에서 목장보고서 새로 올리기를 막아요.
 * 1GB = 1,000,000,000 바이트, 1MB = 1,000,000 바이트로 세요 (1024 로 세는 것보다 작아서 어느 쪽이든 안전해요).
 */
const MB = 1_000_000
const GB = 1_000_000_000
export const STORAGE_LIMITS = {
  warnBytes: 700 * MB,
  fullBytes: 900 * MB,
  totalBytes: GB,
} as const
/** 목장보고서까지 막는 선 (목장보고서는 작고 2주 뒤 저절로 지워져서 더 높게 둬요) */
export const REPORT_FULL_BYTES = 950 * MB

export type StorageLevel = 'ok' | 'warn' | 'full'

/** full = 팀별보고서를 더 올릴 수 없어요 */
export function storageLevel(u: StorageUsage | null | undefined): StorageLevel {
  if (!u) return 'ok'
  if (u.usedBytes >= u.fullBytes) return 'full'
  if (u.usedBytes >= u.warnBytes) return 'warn'
  return 'ok'
}

/** '123MB', '1.5MB', '820KB', '1GB' (보관함 크기 표시용) */
export function mbLabel(bytes: number): string {
  const b = Math.max(0, bytes || 0)
  if (b === 0) return '0MB'
  if (b >= GB && b % GB === 0) return `${b / GB}GB`
  if (b < MB) return `${Math.max(1, Math.round(b / 1000))}KB`
  const mb = b / MB
  if (mb < 10) return `${mb.toFixed(1)}MB`
  return `${Math.round(mb)}MB`
}

/** 쓴 비율 (0~100, 정수) */
export function storagePercent(u: StorageUsage): number {
  if (!u.totalBytes) return 0
  return Math.min(100, Math.round((u.usedBytes / u.totalBytes) * 100))
}
