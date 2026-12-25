import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../../store'
import { compareMembers } from '../../lib/compute'
import { useMyGroupId } from '../../lib/myGroup'
import { Card, Empty, Icon, PageHeader } from '../ui'
import { GroupAvatar, MineStamp } from '../mail'
import { AddMembers } from './AddMembers'
import { GroupDeleteSheet } from './GroupDeleteSheet'
import { GroupNameSheet } from './GroupNameSheet'
import { MemberSheet } from './MemberSheet'
import { ListCard, MenuRow, RoleTag, SectionTitle, ViewingDateNotice } from './parts'
import { labelDay } from './lib'
import { useLongPressSort } from './useLongPressSort'

/** 목장 하나의 목장원 관리 화면 (회장이 아니면 명단 보기만) */
export function GroupDetail({ groupId, onBack }: { groupId: string; onBack: () => void }) {
  const group = useStore((s) => s.groups.find((g) => g.id === groupId))
  const members = useStore((s) => s.members)
  const date = useStore((s) => s.date)
  const president = useStore((s) => s.president)
  const [memberId, setMemberId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const myId = useMyGroupId()

  const current = useMemo(
    () => members.filter((m) => m.groupId === groupId && m.removedOn === null).sort(compareMembers),
    [members, groupId],
  )

  const reorderMembers = useStore((s) => s.reorderMembers)
  const ids = useMemo(() => current.map((m) => m.id), [current])
  const byId = useMemo(() => new Map(current.map((m) => [m.id, m])), [current])
  // 목자·총무는 늘 맨 위라서 잡을 수 없어요
  const canDrag = useCallback((id: string) => president && !byId.get(id)?.role, [byId, president])
  const onDrop = useCallback((next: string[]) => void reorderMembers(next), [reorderMembers])
  const sort = useLongPressSort(ids, canDrag, onDrop)

  // 삭제되었거나(다른 기기 포함) 없어지면 목록으로 돌아간다
  // (삭제 창이 열려 있으면 그 창이 닫힌 다음에. 먼저 나가면 '뒤로 가기'가 창 닫기에 쓰여서 이 화면에 남아요)
  useEffect(() => {
    if (group && !group.archived) return
    const leave = () => {
      if (history.state?.amSheet) return
      window.removeEventListener('popstate', leave)
      onBack()
    }
    window.addEventListener('popstate', leave)
    leave()
    return () => window.removeEventListener('popstate', leave)
  }, [group, onBack])

  if (!group) return null

  const leader = current.find((m) => m.role === 'leader')
  const manager = current.find((m) => m.role === 'manager')
  const mine = group.id === myId

  return (
    <div className="anim-fade contain-inline-size">
      {/* 연한 파랑 띠(편지 봉투 머리): 위에는 목장 이름과 목장 동그라미(내 목장이면 우표), 아래 줄에 '‹ 관리'(돌아가기)와 '이름 바꾸기' */}
      <PageHeader
        title={`${group.name} 목장`}
        sub={
          <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>
              {leader ? `목자 ${leader.name}` : '목자 미정'} · {manager ? `총무 ${manager.name}` : '총무 미정'} · {current.length}명
            </span>
            {mine && <MineStamp />}
          </span>
        }
        right={
          <span className="flex" aria-hidden="true">
            <GroupAvatar groupId={group.id} name={group.name} size={44} className={mine ? 'rotate-3' : ''} />
          </span>
        }
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="관리로 돌아가기"
            className="inline-flex h-11 items-center gap-0.5 rounded-full border-[1.5px] border-brand-ink/25 pr-4 pl-2 text-[15px] font-semibold text-brand-ink transition hover:bg-surface/50 active:bg-surface/70"
          >
            <Icon name="chevronLeft" size={20} strokeWidth={2.2} />
            관리
          </button>
          {president && (
            <button
              type="button"
              onClick={() => setRenaming(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] font-bold text-brand-ink shadow-[0_1px_4px_rgb(31_95_140/0.14)] transition hover:bg-hover active:bg-muted"
            >
              <Icon name="edit" size={16} />
              이름 바꾸기
            </button>
          )}
        </div>
      </PageHeader>

      {president && <ViewingDateNotice className="mb-3" />}

      {/* 휴대폰: 추가 → 목장원 → 정리 차례로. 넓은 PC: 왼쪽에 추가·정리, 오른쪽에 목장원 */}
      <div className={president ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-5' : ''}>
        {president && <AddMembers group={group} />}

        <section className={president ? 'mt-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0' : ''}>
          <SectionTitle>
            목장원 <span className="text-[15px] font-semibold text-ink-3">{current.length}명</span>
          </SectionTitle>
          {current.length === 0 ? (
            <Card>
              <Empty title="아직 목장원이 없어요">{president && '이름을 넣어 추가해 보세요.'}</Empty>
            </Card>
          ) : (
            <>
              <ListCard>
                {sort.shown.map((id) => {
                  const m = byId.get(id)
                  if (!m) return null
                  const later = m.joinedOn > date
                  const dragging = sort.dragId === m.id
                  return (
                    <button
                      key={m.id}
                      ref={sort.rowRef(m.id)}
                      type="button"
                      disabled={!president}
                      onClick={() => setMemberId(m.id)}
                      {...sort.handlers(m.id)}
                      className={`flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition select-none [-webkit-touch-callout:none] ${
                        dragging ? 'relative z-10 scale-[1.02] bg-brand-soft shadow-[0_6px_18px_rgb(31_95_140/0.22)]' : 'enabled:hover:bg-hover enabled:active:bg-muted'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[16px] font-semibold">{m.name}</span>
                          <RoleTag role={m.role} />
                        </span>
                        {(later || m.note) && (
                          <span className="mt-0.5 block truncate text-[13px] text-ink-3">
                            {later && (
                              <span className="font-semibold text-accent-soft-ink">
                                {labelDay(m.joinedOn)} 출석부부터{m.note ? ' · ' : ''}
                              </span>
                            )}
                            {m.note}
                          </span>
                        )}
                      </span>
                      {president && <Icon name="more" size={20} className="shrink-0 text-ink-3" />}
                    </button>
                  )
                })}
              </ListCard>
            </>
          )}
        </section>

        {president && (
          <section className="mt-8 lg:col-start-1 lg:row-start-2">
            <SectionTitle>목장 정리</SectionTitle>
            <ListCard>
              <MenuRow icon="trash" danger title="목장 삭제" onClick={() => setDeleting(true)} />
            </ListCard>
          </section>
        )}
      </div>

      {president && memberId && <MemberSheet key={memberId} memberId={memberId} onClose={() => setMemberId(null)} />}
      {president && renaming && <GroupNameSheet group={group} onClose={() => setRenaming(false)} />}
      {president && deleting && <GroupDeleteSheet group={group} onClose={() => setDeleting(false)} />}
    </div>
  )
}
