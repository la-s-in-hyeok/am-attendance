import { useEffect, useState } from 'react'
import type { Group, ISODate, ReportFile } from '../../lib/types'
import { Card, Icon } from '../ui'
import { EnvelopeIcon, GroupAvatar, InboxHeader, MineStamp, PdfTag, PendingBox, UnreadDot } from '../mail'
import { useUnread } from './inboxSeen'
import { sentParts, shortWhen } from './mailFormat'
import { AirmailEdge } from './mailParts'

/*
 * 목장보고서 받은 편지함.
 * - InboxCard: '받은 보고서 6 / 10' + 낸 목장 줄 (목장 순서 = 합친 PDF 순서). 새로 온 것은 파란 점
 * - PendingSenders: 점선 상자 '아직 안 보낸 목장 4' + 목장 칩 (누르면 그 목장 창 = 보내기)
 * - MissingLine: 마감 후·2주 지난 주의 '보내지 않은 목장: …' 글
 * - ComposeShortcut: 내 목장이 아직 안 보냈으면 맨 위에 '보낼 편지' 카드 (누르면 내 목장 창)
 */

/** 1분마다 다시 그려요 ('방금' → '오후 1:12') */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function InboxCard({
  date,
  groups,
  files,
  fileOf,
  closed,
  expired,
  myId,
  onOpen,
  className = '',
}: {
  date: ISODate
  /** 지금 쓰는 목장 (목장 순서) */
  groups: Group[]
  /** 그 주의 보고서 전부 (새로 온 것 기억용) */
  files: ReportFile[]
  fileOf: (groupId: string) => ReportFile | undefined
  closed: boolean
  expired: boolean
  myId: string | null
  onOpen: (groupId: string) => void
  className?: string
}) {
  const now = useNow()
  const { isUnread, markRead } = useUnread(date, files)
  const sent = groups.filter((g) => fileOf(g.id))
  // 320px 폭에서 '받은 보고서 10 / 10' 이 잘리지 않게 칩·봉투를 조금 작게
  const chip = closed ? (
    <span className="inline-flex h-8 items-center gap-1 rounded-full bg-muted px-2.5 text-[13px] font-semibold whitespace-nowrap text-ink-2">
      <Icon name="lock" size={13} strokeWidth={2.2} />
      마감됨
    </span>
  ) : expired ? undefined : (
    <span className="inline-flex h-8 items-center rounded-full bg-muted px-2.5 text-[13px] font-semibold whitespace-nowrap text-ink-2">마감 전</span>
  )

  return (
    <Card className={`overflow-hidden p-0 ${className}`}>
      <section aria-label="받은 보고서">
        <div className="px-4 pt-2 pb-1.5">
          <InboxHeader
            title="받은 보고서"
            count={sent.length}
            total={closed ? undefined : groups.length}
            right={chip}
            icon={<EnvelopeIcon size={30} className="shrink-0 text-[#cbbca5] max-[359px]:h-auto max-[359px]:w-6" />}
          />
        </div>
        {sent.length === 0 ? (
          <div className="flex flex-col items-center border-t border-line px-6 py-8 text-center">
            <EnvelopeIcon size={40} open className="text-[#cbbca5]" />
            <p className="mt-3 text-[15px] font-bold text-ink-2">아직 받은 보고서가 없어요</p>
            {!closed && !expired && <p className="mt-1 text-[13px] text-ink-3">아래에서 목장을 눌러 보낼 수 있어요</p>}
          </div>
        ) : (
          <ul>
            {sent.map((g) => {
              const f = fileOf(g.id)!
              const unread = isUnread(f)
              return (
                <li key={g.id} className="border-t border-line">
                  <Row
                    group={g}
                    file={f}
                    mine={g.id === myId}
                    unread={unread}
                    compact={closed}
                    now={now}
                    onOpen={() => {
                      if (unread) markRead(f)
                      onOpen(g.id)
                    }}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </Card>
  )
}

/** 편지함 한 줄: 목장 동그라미(내 목장은 우표) · 이름 · 짧은 시각 / PDF 꼬리표 · 올린 때 */
function Row({
  group,
  file,
  mine,
  unread,
  compact,
  now,
  onOpen,
}: {
  group: Group
  file: ReportFile
  mine: boolean
  unread: boolean
  /** 마감 후: 이름 · 시각만 */
  compact: boolean
  now: number
  onOpen: () => void
}) {
  const sent = sentParts(file.uploadedAt)
  const short = shortWhen(file.uploadedAt, now)
  const label = `${group.name} 목장${mine ? ' (내 목장)' : ''} 보고서, ${sent ? `${sent.day} ${sent.weekday} ${sent.time}에 올림` : '제출'}${unread ? ', 새로 옴' : ''}`
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      onClick={onOpen}
      className={`flex w-full items-center gap-3 px-4 text-left transition focus-visible:-outline-offset-2 active:bg-muted ${
        compact ? 'min-h-14 py-2' : 'min-h-[68px] py-3'
      } ${mine ? 'bg-brand-soft/40 hover:bg-brand-soft/70' : 'hover:bg-hover'}`}
    >
      <GroupAvatar groupId={group.id} name={group.name} size={compact ? 32 : 36} />
      <span className="min-w-0 flex-1" aria-hidden="true">
        <span className="flex items-center gap-2">
          {/* 긴 목장 이름은 줄여 쓰지 않고 줄을 바꿔요 (예전 목장 칸과 같게) */}
          <span className={`min-w-0 leading-snug font-bold break-keep [overflow-wrap:anywhere] ${compact ? 'text-[15px]' : 'text-[16px]'}`}>
            {compact ? `${group.name} 목장` : group.name}
          </span>
          {mine && <MineStamp />}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {unread && <UnreadDot />}
            <span className={`tabular text-[13px] ${unread ? 'font-bold text-brand-ink' : 'font-semibold text-ink-3'}`}>{short}</span>
          </span>
        </span>
        {!compact && (
          <span className="mt-1 flex items-center gap-1.5">
            {/* 2주가 지나 기록만 남은 보고서는 꼬리표 없이 (그냥 낸 목장으로) */}
            {!file.record && <PdfTag />}
            <span className="tabular min-w-0 truncate text-[13px] text-ink-2">
              {sent ? (
                <>
                  {sent.day}
                  <span className="max-[374px]:hidden"> {sent.weekday}</span> {sent.time}에 올림
                </>
              ) : (
                '제출'
              )}
            </span>
          </span>
        )}
      </span>
    </button>
  )
}

/** 아직 안 보낸 목장 (마감 전): 점선 상자 + 목장 칩. 내 목장 칩은 우표 + 파란 테두리 */
export function PendingSenders({ missing, myId, onOpen }: { missing: Group[]; myId: string | null; onOpen: (groupId: string) => void }) {
  return (
    <PendingBox
      className="mt-3"
      title={
        <>
          아직 안 보낸 목장 <span className="tabular">{missing.length}</span>
        </>
      }
    >
      <ul className="flex flex-wrap gap-2">
        {missing.map((g) => {
          const mine = g.id === myId
          return (
            <li key={g.id} className="flex max-w-full min-w-0">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`${g.name} 목장 보고서 보내기${mine ? ' (내 목장)' : ''}`}
                onClick={() => onOpen(g.id)}
                className={`relative inline-flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-surface text-[14px] font-semibold shadow-[0_1px_2px_rgb(70_52_24/0.08)] transition after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-hover active:scale-[0.97] ${
                  mine ? 'pr-3.5 pl-1.5 text-brand-ink ring-[1.5px] ring-brand/45' : 'px-3.5 text-ink-2'
                }`}
              >
                {mine && <GroupAvatar groupId={g.id} name={g.name} size={20} />}
                <span className="min-w-0 truncate" aria-hidden="true">
                  {g.name}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </PendingBox>
  )
}

/** 마감 후·2주 지난 주: '보내지 않은 목장: …' (내 목장은 굵게) */
export function MissingLine({ missing, myId }: { missing: Group[]; myId: string | null }) {
  return (
    <p className="mt-3 px-1 text-[13px] leading-relaxed text-ink-3">
      보내지 않은 목장:{' '}
      {missing.map((g, i) => (
        <span key={g.id}>
          {i > 0 && ', '}
          {g.id === myId ? <b className="font-bold text-brand-ink">{g.name}(내 목장)</b> : g.name}
        </span>
      ))}
    </p>
  )
}

/** 내 목장이 아직 안 보냈을 때: 항공 우편 봉투 모양 '보낼 편지' 카드 */
export function ComposeShortcut({ group, onOpen }: { group: Group; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`${group.name} 목장 보고서 보내기 (내 목장), 아직 보내지 않았어요`}
      onClick={onOpen}
      className="relative mb-3 flex w-full items-center gap-3 overflow-hidden rounded-[var(--radius-card)] bg-surface px-4 pt-[18px] pb-3.5 text-left shadow-[var(--shadow-card)] transition hover:bg-hover active:scale-[0.99]"
    >
      <AirmailEdge />
      <GroupAvatar groupId={group.id} name={group.name} size={36} mine className="-rotate-3" />
      <span className="min-w-0 flex-1" aria-hidden="true">
        {/* 320px 폭에서는 '보내기' 단추 때문에 한 줄에 다 안 들어가요: 줄이지 않고 줄을 바꿔요 */}
        <span className="block text-[16px] leading-snug font-bold break-keep [overflow-wrap:anywhere]">{group.name} 목장 보고서</span>
        <span className="mt-0.5 block text-[13px] text-ink-3">아직 보내지 않았어요</span>
      </span>
      <span
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-bold text-white shadow-[0_4px_10px_rgb(42_118_173/0.25)] max-[359px]:w-10 max-[359px]:justify-center max-[359px]:px-0"
        aria-hidden="true"
      >
        <Icon name="send" size={16} />
        {/* 320px 폭에서는 아이콘만 (제목이 네 줄로 꺾이지 않게. 이름은 단추 전체의 aria-label 에 있어요) */}
        <span className="max-[359px]:hidden">보내기</span>
      </span>
    </button>
  )
}
