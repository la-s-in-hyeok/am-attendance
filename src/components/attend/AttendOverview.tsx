import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { groupDayKey, useStore } from '../../store'
import { useWeek } from '../../hooks'
import { Button, Card, Empty, Icon, PageHeader, SyncBadge, WeekSwitcher } from '../ui'
import { NotifyButton } from '../notify/NotifyButton'
import { AttendSectionTabs } from '../AttendSectionTabs'
import { NotesButton, SummaryCard } from './SummaryCard'
import { MemberSearch } from './MemberSearch'
import { GroupCard, staffLine } from './GroupCard'
import { WeekNoteSheet } from './WeekNoteSheet'
import { EnvelopeIcon } from '../mail'
import { useMyGroupId } from '../../lib/myGroup'

/** 목장에 들어갔다 나오면 보던 자리로 돌아오기 위한 스크롤 위치 */
let returnScrollY: number | null = null

/** 출석 탭 첫 화면: 주일 요약(새신자·방문 포함) + 이름 찾기 + 목장 목록 (메일함 목록처럼, 휴대폰 한 화면에 들어가게) */
export function AttendOverview() {
  const { date, week, totals } = useWeek()
  const openGroup = useStore((s) => s.openGroup)
  const setTab = useStore((s) => s.setTab)
  const president = useStore((s) => s.president)
  const groupDays = useStore((s) => s.groupDays)
  const myGroupId = useMyGroupId()
  /** 새신자·방문·바나바 창 */
  const [notes, setNotes] = useState(false)

  useLayoutEffect(() => {
    if (returnScrollY !== null) {
      window.scrollTo(0, returnScrollY)
      returnScrollY = null
    }
  }, [])

  const open = useCallback(
    (id: string) => {
      returnScrollY = window.scrollY
      openGroup(id)
    },
    [openGroup],
  )
  const openNotes = useCallback(() => setNotes(true), [])
  const closeNotes = useCallback(() => setNotes(false), [])

  const cards = useMemo(
    () => week.map((gw) => ({ gw, staff: staffLine(gw), dayState: groupDays[groupDayKey(date, gw.group.id)]?.state })),
    [week, groupDays, date],
  )
  // 목장원이 없는 목장은 '완료'를 누를 수 없으니 세지 않는다
  const countable = cards.filter((c) => c.gw.entries.length > 0)
  const doneCount = countable.filter((c) => c.dayState === 'done').length
  const allDone = countable.length > 0 && doneCount === countable.length

  return (
    <div className="anim-fade">
      <PageHeader
        title="출석"
        nav={<AttendSectionTabs />}
        right={
          // 휴대폰에서 한 줄에 안 들어가면 탭 제목을 밀지 않고 두 줄로 (알림 버튼 위, 저장 상태 아래).
          // 너비 = 화면 − 탭 제목(20px 글자 약 175px, 320px 폭은 18px 글자 약 157px) − 띠 여백
          <div className="flex max-w-[calc(100vw-14.5rem)] flex-wrap-reverse items-center justify-end gap-x-2.5 gap-y-1 max-[359px]:max-w-[7.5rem] md:max-w-none">
            <SyncBadge />
            <NotifyButton />
          </div>
        }
      >
        <WeekSwitcher />
      </PageHeader>

      <div className="space-y-3">
        {week.length === 0 ? (
          <Card>
            <Empty title="아직 목장이 없어요">
              {president && (
                <>
                  관리 탭에서 목장과 목장원을 먼저 추가해 주세요.
                  <div className="mt-5">
                    <Button icon="settings" onClick={() => setTab('manage')}>
                      관리 탭으로 가기
                    </Button>
                  </div>
                </>
              )}
            </Empty>
          </Card>
        ) : (
          <>
            <SummaryCard totals={totals} />

            <MemberSearch week={week} date={date} />

            {/* 목장 (메일함 목록처럼 카드 하나에 두 줄씩): 완료 4/10 + 작은 진행 막대 */}
            <Card className="px-2 pt-3 pb-2 md:px-3">
              <section aria-labelledby="attend-groups-title">
                <div className="mb-1.5 flex min-h-9 items-center justify-between gap-2 px-2">
                  <h2 id="attend-groups-title" className="flex items-center gap-2 text-[16px] font-bold">
                    <EnvelopeIcon size={22} className="shrink-0 text-[#cbbca5]" />
                    목장
                  </h2>
                  <span className="tabular inline-flex shrink-0 items-center gap-2 text-[13px] font-medium text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      {allDone && <Icon name="check" size={14} strokeWidth={2.8} className="text-ok" />}
                      완료 <b className="font-bold text-ok">{doneCount}</b> / {countable.length}
                    </span>
                    <span className="h-1.5 w-12 overflow-hidden rounded-full bg-track" aria-hidden="true">
                      <span
                        className="block h-full rounded-full bg-ok-icon transition-all"
                        style={{ width: countable.length > 0 ? `${(doneCount / countable.length) * 100}%` : '0%' }}
                      />
                    </span>
                  </span>
                </div>
                {/* 휴대폰 2줄, 목록 폭이 넓어지면 3·4줄 */}
                <div className="@container">
                  <div className="grid grid-cols-2 gap-x-1.5 gap-y-1 @2xl:grid-cols-3 @4xl:grid-cols-4">
                    {cards.map(({ gw, staff, dayState }) => (
                      <GroupCard
                        key={gw.group.id}
                        group={gw.group}
                        summary={gw.summary}
                        staff={staff}
                        dayState={dayState}
                        mine={gw.group.id === myGroupId}
                        onOpen={open}
                      />
                    ))}
                  </div>
                </div>
              </section>
            </Card>

            <NotesButton totals={totals} onOpen={openNotes} />
          </>
        )}
      </div>

      <WeekNoteSheet date={date} open={notes} onClose={closeNotes} />
    </div>
  )
}
