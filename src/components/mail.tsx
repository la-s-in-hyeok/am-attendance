import type { ReactNode } from 'react'
import { useStore } from '../store'
import { sortGroups } from '../lib/compute'
import { useMyGroupId } from '../lib/myGroup'

/*
 * 메일함 디자인의 작은 조각들 (2026-11-30).
 * 보고서는 '편지', 목장은 '보내는 사람', 보고서 담당은 '받는 사람'.
 * - GroupAvatar: 목장 첫 글자 동그라미 (목장마다 정해진 색). 내 목장은 동그라미 대신 '우표'로 그려요
 * - MineStamp: '내 목장' 작은 우표 딱지
 * - PdfTag · UnreadDot · EnvelopeIcon · Postmark(소인) · InboxHeader · PendingBox(점선 상자)
 */

/** 목장 동그라미 색 (목장 순서대로 돌아가며). bg = 바탕, ink = 글자 (4.5:1 이상) */
export const GROUP_TONES = [
  { bg: '#cfe3f3', ink: '#1f5f8c' }, // 파랑
  { bg: '#d5f1e4', ink: '#0d5c40' }, // 초록
  { bg: '#fde0cc', ink: '#93400c' }, // 살구
  { bg: '#ece0f8', ink: '#6a3db0' }, // 보라
  { bg: '#fdf0c4', ink: '#7a5800' }, // 노랑
  { bg: '#f9dde3', ink: '#a12a47' }, // 분홍
] as const

export type GroupTone = (typeof GROUP_TONES)[number]

/** 목장 id → 색 (지금 목장 순서 기준. 모르는 목장은 이름으로 정해요) */
export function useGroupTone(groupId: string | null | undefined, name?: string): GroupTone {
  const groups = useStore((s) => s.groups)
  return toneOf(groups, groupId, name)
}

export function toneOf(groups: { id: string; name: string; order: number; archived: boolean }[], groupId: string | null | undefined, name?: string): GroupTone {
  const i = groupId ? sortGroups(groups).findIndex((g) => g.id === groupId) : -1
  if (i >= 0) return GROUP_TONES[i % GROUP_TONES.length]
  let h = 0
  for (const ch of name ?? groupId ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return GROUP_TONES[h % GROUP_TONES.length]
}

/** 목장 이름의 첫 글자 ('Living hope' → 'L') */
export function initialOf(name: string): string {
  const t = name.trim()
  return t ? Array.from(t)[0].toUpperCase() : '?'
}

/**
 * 목장 동그라미. 내 목장이면 톱니 테두리 우표로 그려요 (mine 을 주지 않으면 '내 목장' 설정을 따라요).
 * size: 지름(px). 우표는 톱니가 고르게 나오게 8의 배수로 맞춰요
 */
export function GroupAvatar({
  groupId,
  name,
  size = 36,
  mine,
  className = '',
}: {
  groupId: string | null | undefined
  name: string
  size?: number
  mine?: boolean
  className?: string
}) {
  const tone = useGroupTone(groupId, name)
  const myId = useMyGroupId()
  const isMine = mine ?? (!!groupId && groupId === myId)
  const letter = initialOf(name)
  const font = Math.round(size * 0.42)
  if (isMine) {
    const s = Math.max(24, Math.round((size + 4) / 8) * 8)
    return (
      <span
        className={`stamp-shadow relative inline-flex shrink-0 ${className}`}
        style={{ width: s, height: s }}
        role="img"
        aria-label={`${name} (내 목장)`}
      >
        <span className="stamp-edge flex h-full w-full bg-surface">
          <span
            className="flex flex-1 items-center justify-center rounded-[3px] font-bold"
            style={{ background: tone.bg, color: tone.ink, fontSize: font }}
            aria-hidden="true"
          >
            {letter}
          </span>
        </span>
      </span>
    )
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${className}`}
      style={{ width: size, height: size, background: tone.bg, color: tone.ink, fontSize: font }}
      aria-hidden="true"
    >
      {letter}
    </span>
  )
}

/** '내 목장' 작은 우표 딱지 (이름 옆에) */
export function MineStamp({ className = '' }: { className?: string }) {
  return (
    <span
      className={`stamp-chip inline-flex h-[22px] shrink-0 items-center gap-1 px-2 text-[11.5px] leading-none font-bold tracking-tight whitespace-nowrap text-brand-ink ${className}`}
    >
      내 목장
    </span>
  )
}

/** 첨부 파일 꼬리표 ('PDF') */
export function PdfTag({ children = 'PDF', className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-[18px] shrink-0 items-center rounded-[5px] bg-muted px-1.5 text-[10.5px] leading-none font-extrabold tracking-wide text-danger ${className}`}
    >
      {children}
    </span>
  )
}

/** 새로 온 편지 점 */
export function UnreadDot({ label = '새로 옴', className = '' }: { label?: string; className?: string }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-brand ${className}`} role="img" aria-label={label} />
}

/** 편지 봉투 그림 (선만) */
export function EnvelopeIcon({ size = 28, className = '', open = false }: { size?: number; className?: string; open?: boolean }) {
  return (
    <svg width={size} height={(size * 22) / 28} viewBox="0 0 28 22" fill="none" className={className} aria-hidden="true">
      {open ? (
        <>
          <path d="M2 9.5V19a1.8 1.8 0 001.8 1.8h20.4A1.8 1.8 0 0026 19V9.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M2 9.5L14 2l12 7.5M2 9.5l12 7.5 12-7.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <rect x="1.8" y="1.8" width="24.4" height="18.4" rx="2.6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M2.6 3l11.4 9 11.4-9" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

/**
 * 소인 (우체국 날짜 도장). 둥근 테두리 안에 두 줄 (예: '2026' / '11.29').
 * 위 줄은 해(연도)를 넣어요. 'AM' 은 '오전'으로 읽힐 수 있어서 기본값으로만 남겨 둬요
 * 제출을 '도장 찍힘'으로 보여 줄 때. 글자는 화면 읽기에서는 label 로 읽어요
 */
export function Postmark({
  top = 'AM',
  bottom,
  size = 52,
  label,
  className = '',
  tone = 'brand',
}: {
  top?: string
  bottom: string
  size?: number
  label?: string
  className?: string
  tone?: 'brand' | 'ok' | 'ink'
}) {
  const color = tone === 'ok' ? 'text-ok' : tone === 'ink' ? 'text-ink-3' : 'text-brand-ink'
  return (
    <span
      className={`inline-flex shrink-0 -rotate-12 flex-col items-center justify-center rounded-full border-[1.5px] border-current leading-none font-bold opacity-80 ${color} ${className}`}
      style={{ width: size, height: size, boxShadow: 'inset 0 0 0 3px var(--color-surface), inset 0 0 0 4.5px currentColor' }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span style={{ fontSize: size * 0.19 }} className="tracking-[0.12em]">
        {top}
      </span>
      <span style={{ fontSize: size * 0.22 }} className="tabular mt-0.5">
        {bottom}
      </span>
    </span>
  )
}

/** 받은 편지함 제목 줄: 봉투 · 제목 · 숫자(받은/전체) · 오른쪽 */
export function InboxHeader({
  title,
  count,
  total,
  right,
  icon,
}: {
  title: ReactNode
  count?: number
  total?: number
  right?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="flex min-h-12 items-center gap-2.5">
      {icon ?? <EnvelopeIcon size={30} className="shrink-0 text-[#cbbca5]" />}
      <h2 className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[18px] font-bold tracking-tight">
        <span className="truncate">{title}</span>
        {count !== undefined && (
          <span className="tabular shrink-0">
            <span className="text-ok">{count}</span>
            {total !== undefined && <span className="text-[15px] font-semibold text-ink-3"> / {total}</span>}
          </span>
        )}
      </h2>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

/** 점선 상자 (아직 안 보낸 목장 같은 '기다리는 것'): danger = 연한 빨강, quiet = 베이지 */
export function PendingBox({
  title,
  children,
  tone = 'danger',
  className = '',
}: {
  title?: ReactNode
  children: ReactNode
  tone?: 'danger' | 'quiet'
  className?: string
}) {
  const look = tone === 'danger' ? 'border-danger-line bg-danger-soft' : 'border-track bg-surface/60'
  return (
    <div className={`rounded-[20px] border-[1.5px] border-dashed p-3.5 ${look} ${className}`}>
      {title && <p className={`mb-2.5 text-[14px] font-bold ${tone === 'danger' ? 'text-danger' : 'text-ink-2'}`}>{title}</p>}
      {children}
    </div>
  )
}
