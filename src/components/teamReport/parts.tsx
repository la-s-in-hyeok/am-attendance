import { useEffect, useMemo, useState } from 'react'
import type { StorageUsage, TeamFile, TeamId } from '../../lib/types'
import { TEAMS, uploadTime } from '../../lib/teams'
import { todayKST } from '../../lib/dates'
import { storageLevel, storagePercent } from '../../lib/storage'
import { GROUP_TONES, initialOf, type GroupTone } from '../mail'
import { Icon } from '../ui'

/*
 * 팀별보고서 메일함 조각 (2026-11-30).
 * 팀 = 편지함 폴더, 보고서 = 편지. 팀 색은 목장 동그라미와 같은 6색을 팀 순서대로 써요
 */

/** 팀 색 (팀 순서대로) */
export function teamTone(team: TeamId): GroupTone {
  const i = Math.max(0, TEAMS.findIndex((t) => t.id === team))
  return GROUP_TONES[i % GROUP_TONES.length]
}

/** 팀 첫 글자 동그라미 ('예배' → 예) */
export function TeamAvatar({ team, size = 36, className = '' }: { team: TeamId; size?: number; className?: string }) {
  const tone = teamTone(team)
  const short = TEAMS.find((t) => t.id === team)?.short ?? '팀'
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${className}`}
      style={{ width: size, height: size, background: tone.bg, color: tone.ink, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {initialOf(short)}
    </span>
  )
}

/**
 * 팀 고르기 = 편지함 폴더 다섯 칸 (머리띠 안의 흰 종이 막대).
 * 칸마다 팀 색 동그라미 안에 보고서 수, 아래에 팀 이름. 새로 온 보고서가 있는 팀은 동그라미에 파란 점
 */
export function TeamFolders({
  value,
  onChange,
  counts,
  fresh,
}: {
  value: TeamId
  onChange: (id: TeamId) => void
  counts: Map<TeamId, number>
  fresh: Set<TeamId>
}) {
  return (
    <div role="group" aria-label="팀 고르기" className="flex w-full gap-1 rounded-[18px] bg-surface p-1.5 shadow-[0_1px_4px_rgb(31_95_140/0.12)] md:max-w-xl">
      {TEAMS.map((t) => {
        const on = t.id === value
        const n = counts.get(t.id) ?? 0
        const isNew = fresh.has(t.id)
        const tone = teamTone(t.id)
        return (
          <button
            key={t.id}
            type="button"
            aria-pressed={on}
            aria-label={`${t.name} 보고서 ${n}개${isNew ? ', 새로 옴' : ''}`}
            onClick={() => onChange(t.id)}
            className={`relative flex min-h-[62px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[13px] px-0.5 pt-1.5 pb-2.5 transition-colors ${
              on ? 'bg-brand-soft text-brand-ink' : 'text-ink-2 hover:bg-hover active:bg-muted'
            }`}
          >
            <span className="relative">
              <span
                className={`tabular flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[13px] leading-none font-bold ${n > 0 ? '' : 'bg-muted text-ink-3'}`}
                style={n > 0 ? { background: tone.bg, color: tone.ink } : undefined}
              >
                {n}
              </span>
              {isNew && <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-surface" />}
            </span>
            <span className={`max-w-full truncate text-[13px] leading-tight ${on ? 'font-bold' : 'font-medium'}`}>{t.short}</span>
            {/* 고른 칸: 아래 작은 막대 (색만으로 구분하지 않게) */}
            {on && <span className="absolute bottom-1 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-brand-ink" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

/**
 * 목록 앞의 종이 그림. 쪽수만큼 종이가 겹쳐 보여요 (1쪽 · 2쪽 · 3쪽 이상).
 * 맨 앞 종이의 제목 줄은 팀 색
 */
export function PaperStack({ pages, team, className = '' }: { pages: number; team: TeamId; className?: string }) {
  const tone = teamTone(team)
  const n = pages >= 3 ? 3 : pages === 2 ? 2 : 1
  return (
    <svg width={36} height={40} viewBox="0 0 36 40" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      {n >= 3 && <rect x="10.5" y="0.75" width="24" height="31" rx="3" fill="#f3ede3" stroke="#d9cfbf" strokeWidth="1.2" />}
      {n >= 2 && <rect x="6.5" y="4.25" width="24" height="31" rx="3" fill="#f7f2ea" stroke="#d9cfbf" strokeWidth="1.2" />}
      <rect x="2.5" y="8.25" width="24" height="31" rx="3" fill="#fffdf9" stroke="#cbbca5" strokeWidth="1.2" />
      <rect x="6.5" y="13" width="11" height="3.4" rx="1.7" fill={tone.ink} fillOpacity="0.4" />
      <rect x="6.5" y="20" width="16" height="2" rx="1" fill="#e3dacb" />
      <rect x="6.5" y="24.5" width="16" height="2" rx="1" fill="#e3dacb" />
      <rect x="6.5" y="29" width="10" height="2" rx="1" fill="#e3dacb" />
    </svg>
  )
}

/** 첨부 파일 네모 ('PDF') */
export function PdfBadge({ size = 40 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[11px] border border-danger-line/70 bg-danger-soft text-[11px] leading-none font-extrabold tracking-wide text-danger"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      PDF
    </span>
  )
}

/** '내가 올림' (이 기기에서 올린 보고서) 작은 딱지 */
export function SentChip({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 text-[11.5px] leading-none font-bold whitespace-nowrap text-brand-ink ${className}`}
    >
      <Icon name="send" size={11} strokeWidth={2.3} />
      내가 올림
    </span>
  )
}

/** 보관함이 얼마나 찼는지 얇은 막대 (숫자는 옆 글에 있어서 화면 읽기에서는 건너뛰어요) */
export function StorageMeter({ usage }: { usage: StorageUsage }) {
  const full = storageLevel(usage) === 'full'
  return (
    <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface ring-1 ring-black/5 ring-inset" aria-hidden="true">
      <span className={`block h-full rounded-full ${full ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${storagePercent(usage)}%` }} />
    </span>
  )
}

/* ───────────── 날짜 ───────────── */

const DAY_MS = 86_400_000

function kstDay(iso: string): string | null {
  const t = new Date(iso)
  return Number.isNaN(t.getTime()) ? null : todayKST(t)
}

/** 최근에 올린 것만 짧게: 오늘이면 '오후 3:10', 어제면 '어제', 엿새 전까지 'N일 전'. 그보다 오래면 '' */
export function recentLabel(iso: string, now: Date = new Date()): string {
  const day = kstDay(iso)
  if (!day) return ''
  const diff = Math.round((Date.parse(`${todayKST(now)}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY_MS)
  if (diff === 0) return uploadTime(iso)
  if (diff === 1) return '어제'
  if (diff > 1 && diff < 7) return `${diff}일 전`
  return ''
}

/** 최신순 목록을 올린 달로 묶어요 ('11월', 올해가 아니면 '2025년 11월'). 같은 달은 한 묶음 (key 가 겹치지 않게) */
export function byMonth(list: TeamFile[], now: Date = new Date()): { key: string; label: string; files: TeamFile[] }[] {
  const year = todayKST(now).slice(0, 4)
  const out: { key: string; label: string; files: TeamFile[] }[] = []
  const byKey = new Map<string, (typeof out)[number]>()
  for (const f of list) {
    const key = kstDay(f.uploadedAt)?.slice(0, 7) ?? ''
    let g = byKey.get(key)
    if (!g) {
      const [y, m] = key.split('-')
      const label = !key ? '올린 날 모름' : y === year ? `${Number(m)}월` : `${y}년 ${Number(m)}월`
      g = { key, label, files: [] }
      byKey.set(key, g)
      out.push(g)
    }
    g.files.push(f)
  }
  return out
}

/* ───────────── 새로 온 보고서 (파란 점) ───────────── */

/** 팀마다 이 기기가 그 편지함을 마지막으로 봤을 때까지 올라온 가장 늦은 시각 (ms) */
const SEEN_KEY = 'am-attendance:team-seen'
type Seen = Partial<Record<TeamId, number>>

function readSeen(): Seen {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')
    const out: Seen = {}
    if (!v || typeof v !== 'object') return out
    for (const t of TEAMS) {
      const x = (v as Record<string, unknown>)[t.id]
      if (typeof x === 'number' && Number.isFinite(x)) out[t.id] = x
    }
    return out
  } catch {
    return {}
  }
}

function writeSeen(s: Seen) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(s))
  } catch {
    /* 기억 못 해도 점만 안 보여요 */
  }
}

const atOf = (f: TeamFile) => {
  const n = Date.parse(f.uploadedAt)
  return Number.isNaN(n) ? 0 : n
}

/**
 * 새로 온 보고서 = 이 기기가 그 팀 편지함을 지난번에 본 뒤에 다른 기기에서 올린 것 (내가 올린 것은 빼요).
 * - 이 기기에서 처음 보면 점 없이 시작하고, 그때부터 올라오는 것에 점을 찍어요
 * - 편지함을 여는 순간의 기억을 붙잡아 두어서, 보는 동안에는 점이 남고 다음에 열면 없어져요
 * - 줄을 눌러 열어 본 보고서는 바로 점을 지워요 (목장보고서 편지함과 같게)
 * 서버와는 상관없이 이 기기에만 기억해요
 */
export function useFreshReports(files: TeamFile[], team: TeamId, ready: boolean) {
  const [seen, setSeen] = useState<Seen>(readSeen)
  /** 지금 연 편지함을 열 때의 기억 */
  const [snap, setSnap] = useState<{ team: TeamId; at: number | undefined } | null>(null)
  /** 이번에 열어 본 보고서 id */
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())

  useEffect(() => {
    if (!ready) return
    setSnap((cur) => (cur?.team === team ? cur : { team, at: readSeen()[team] }))
  }, [ready, team])

  const latest = useMemo(() => {
    const m = new Map<TeamId, number>()
    for (const f of files) m.set(f.team, Math.max(m.get(f.team) ?? 0, atOf(f)))
    return m
  }, [files])
  const latestHere = latest.get(team) ?? 0

  // 본 것으로 기억: 지금 연 팀은 가장 늦은 것까지, 처음 보는 다른 팀은 지금까지 올라온 것까지
  useEffect(() => {
    if (!ready) return
    const all = readSeen()
    let changed = false
    for (const t of TEAMS) {
      const prev = all[t.id]
      const want = t.id === team ? Math.max(prev ?? 0, latestHere) : (prev ?? latest.get(t.id) ?? 0)
      if (prev !== want) {
        all[t.id] = want
        changed = true
      }
    }
    if (!changed) return
    writeSeen(all)
    setSeen(all)
  }, [ready, team, latestHere, latest])

  const isNew = (f: TeamFile) =>
    !f.mine && !opened.has(f.id) && snap !== null && snap.team === f.team && snap.at !== undefined && atOf(f) > snap.at
  const markRead = (id: string) => setOpened((prev) => (prev.has(id) ? prev : new Set(prev).add(id)))
  const fresh = useMemo(() => {
    const s = new Set<TeamId>()
    for (const f of files) {
      if (f.mine || f.team === team) continue
      const v = seen[f.team]
      if (v !== undefined && atOf(f) > v) s.add(f.team)
    }
    return s
  }, [files, seen, team])
  return { isNew, markRead, fresh }
}
