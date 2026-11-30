import { memo } from 'react'
import type { Counts, GroupWeek } from '../../lib/compute'
import type { Group, GroupDayState } from '../../lib/types'
import { MineStamp } from '../mail'
import { AttendBar } from './AttendBar'

/** "목자 홍길동 · 총무 김철수" (없으면 인원 수) */
export function staffLine(gw: GroupWeek): string {
  const leaders = gw.entries.filter((e) => e.member.role === 'leader').map((e) => e.member.name)
  const managers = gw.entries.filter((e) => e.member.role === 'manager').map((e) => e.member.name)
  const parts: string[] = []
  if (leaders.length) parts.push(`목자 ${leaders.join(', ')}`)
  if (managers.length) parts.push(`총무 ${managers.join(', ')}`)
  return parts.length ? parts.join(' · ') : `목장원 ${gw.entries.length}명`
}

interface Props {
  group: Group
  summary: Counts
  /** 목자·총무 (PC 에서 마우스를 올리면 보인다) */
  staff: string
  /** 완료 상태 (없으면 아직 완료 전) */
  dayState?: GroupDayState
  /** 이 휴대폰의 '내 목장' (우표 모양으로 눈에 띄게) */
  mine?: boolean
  onOpen: (groupId: string) => void
}

type Look = 'done' | 'editing' | 'unchecked' | 'checked' | 'empty'

/** 상태 동그라미: 완료 = 초록 체크, 수정 중 = 주황 반쪽, 미확인 = 빈 동그라미, 다 확인(완료 전) = 옅은 체크 */
function StateDot({ look }: { look: Look }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
      {look === 'done' ? (
        <>
          <circle cx="9" cy="9" r="9" className="fill-ok-icon" />
          <path d="M5.2 9.3l2.5 2.5 5.1-5.2" fill="none" className="stroke-white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : look === 'editing' ? (
        <>
          <circle cx="9" cy="9" r="7.6" fill="none" className="stroke-accent" strokeWidth="2.2" />
          <path d="M9 1.4a7.6 7.6 0 010 15.2z" className="fill-accent" />
        </>
      ) : look === 'checked' ? (
        <>
          <circle cx="9" cy="9" r="7.8" fill="none" className="stroke-ok-icon/70" strokeWidth="1.8" />
          <path d="M5.6 9.3l2.2 2.2 4.6-4.6" fill="none" className="stroke-ok-icon" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <circle
          cx="9"
          cy="9"
          r="7.8"
          fill="none"
          className="stroke-ink-3/45"
          strokeWidth="1.8"
          strokeDasharray={look === 'empty' ? '2.5 2.5' : undefined}
        />
      )}
    </svg>
  )
}

/**
 * 목장 줄 하나 (메일함 목록처럼): [상태 동그라미] 이름 ……… 17/21, 아래에 얇은 쌓인 막대와 상태 글(완료 / 수정 중 / 미확인 N).
 * 내 목장은 칸 가장자리를 우표처럼 톱니로 그리고 '내 목장' 딱지를 붙여요. 칸 전체가 하나의 버튼
 */
function GroupCardView({ group, summary, staff, dayState, mine = false, onOpen }: Props) {
  const done = dayState === 'done'
  const editing = dayState === 'editing'
  const state = done ? '완료' : editing ? '수정 중' : summary.unchecked > 0 ? `미확인 ${summary.unchecked}명` : ''
  const look: Look = done ? 'done' : editing ? 'editing' : summary.unchecked > 0 ? 'unchecked' : summary.total > 0 ? 'checked' : 'empty'
  const stateText = done ? (
    <span className="font-bold text-ok">완료</span>
  ) : editing ? (
    <span className="font-bold text-accent-soft-ink">수정 중</span>
  ) : summary.unchecked > 0 ? (
    <span className="tabular font-medium text-ink-3">미확인 {summary.unchecked}</span>
  ) : summary.total > 0 ? (
    <span className="font-semibold text-ink-2">모두 확인</span>
  ) : null
  return (
    <button
      type="button"
      onClick={() => onOpen(group.id)}
      title={staff}
      aria-label={`${group.name}${group.archived ? ' (보관됨)' : ''}${mine ? ' (내 목장)' : ''}, ${summary.present}/${summary.total}명${state ? `, ${state}` : ''}`}
      className={`relative flex w-full min-w-0 flex-col items-stretch gap-1.5 rounded-[14px] px-2.5 py-2.5 text-left max-[359px]:px-2 transition active:scale-[0.98] ${
        mine ? '' : 'hover:bg-hover'
      }`}
    >
      {/* 내 목장: 우표처럼 톱니 가장자리 (그림만. 초점 테두리가 가려지지 않게 버튼과 따로 그려요) */}
      {mine && <span className="stamp-edge pointer-events-none absolute inset-0 bg-brand-soft/70" aria-hidden="true" />}

      {/* 아주 좁은 휴대폰에서 이름과 숫자가 한 줄에 안 들어가면 숫자를 아래 줄 오른쪽으로 보내요 (이름이 글자 중간에서 끊기지 않게) */}
      <span className="relative flex min-w-0 flex-wrap items-start gap-x-1.5 gap-y-0.5">
        <span className="flex min-w-0 flex-auto items-start gap-1.5">
          <span className="mt-px">
            <StateDot look={look} />
          </span>
          {/* 긴 목장 이름은 줄여 쓰지 않고 줄을 바꾼다 */}
          <span className="min-w-0 flex-1 text-[15px] leading-tight font-bold [overflow-wrap:anywhere]">{group.name}</span>
        </span>
        <span className="tabular ml-auto shrink-0 pt-px text-[12px] leading-tight font-medium text-ink-3">
          <b className="text-[13px] font-bold text-ink">{summary.present}</b>/{summary.total}
        </span>
      </span>

      <AttendBar counts={summary} className="relative h-1.5" />

      <span className="relative flex min-h-[22px] min-w-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
        <span className="min-w-0 text-[12px] leading-snug">
          {/* 보관된 목장은 '보관됨' (뒤에 상태 글이 있을 때만 · 로 잇기) */}
          {group.archived && <span className="font-semibold text-ink-3">{stateText ? '보관됨 · ' : '보관됨'}</span>}
          {stateText}
        </span>
        {mine && <MineStamp />}
      </span>
    </button>
  )
}

function sameCounts(a: Counts, b: Counts) {
  return (
    a.total === b.total &&
    a.present === b.present &&
    a.service2 === b.service2 &&
    a.away === b.away &&
    a.nocontact === b.nocontact &&
    a.other === b.other &&
    a.unchecked === b.unchecked
  )
}

/** 목장 줄. 보이는 숫자가 그대로면 다시 그리지 않는다 */
export const GroupCard = memo(
  GroupCardView,
  (a, b) =>
    a.group === b.group &&
    a.staff === b.staff &&
    a.dayState === b.dayState &&
    a.mine === b.mine &&
    a.onOpen === b.onOpen &&
    sameCounts(a.summary, b.summary),
)
