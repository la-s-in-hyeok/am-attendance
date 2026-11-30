import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { useActiveGroups } from '../hooks'
import { Button, Card, Confirm, Empty, Icon, PageHeader, WeekSwitcher } from '../components/ui'
import { mergeKey, useGroupReports, type MergePart } from '../components/groupReport/useGroupReports'
import { GroupSheet } from '../components/groupReport/GroupSheet'
import { ClosedLetter, CloseAction } from '../components/groupReport/ReportBar'
import { ComposeShortcut, InboxCard, MissingLine, PendingSenders } from '../components/groupReport/Inbox'
import { PinSheet } from '../components/groupReport/PinSheet'
import { YearRanking } from '../components/groupReport/YearRanking'
import { ReportSectionTabs } from '../components/AttendSectionTabs'
import { useMyGroupId } from '../lib/myGroup'

/**
 * 목장보고서 탭 (받은 편지함 모양): 이번 주 받은 보고서 · 아직 안 보낸 목장 · 보내기(올리기) ·
 * 마감하고 한 PDF로 합치기(한 통으로) · 1년 제출 순위
 */
export function GroupReportPage() {
  const mode = useStore((s) => s.backend.mode)
  const date = useStore((s) => s.date)
  const allGroups = useStore((s) => s.groups)
  const setTab = useStore((s) => s.setTab)
  const groups = useActiveGroups()
  const week = useGroupReports((s) => s.weeks[date])
  const status = useGroupReports((s) => s.status[date])
  const error = useGroupReports((s) => (s.error?.date === date ? s.error : null))
  const merge = useGroupReports((s) => (s.merge?.date === date ? s.merge : null))
  const hasPin = useGroupReports((s) => s.hasPin)
  const [openId, setOpenId] = useState<string | null>(null)
  const [askReopen, setAskReopen] = useState(false)
  /** 마감 풀기 전에 담당 비밀번호 묻기 (아직 기억하지 않았을 때) */
  const [reopenPin, setReopenPin] = useState(false)
  /** 이 휴대폰의 '내 목장' (우표로 그리고, 아직 안 보냈으면 맨 위에 보내기 카드) */
  const myId = useMyGroupId()

  // 화면이 보이는 동안: 실시간 알림 + 30초 새로고침
  useEffect(() => useGroupReports.getState().start(), [])
  // 보는 주일이 바뀌면 그 주 목록을 받아요
  useEffect(() => {
    void useGroupReports.getState().load(date)
  }, [date])

  const files = week?.files
  const fileMap = useMemo(() => new Map((files ?? []).map((f) => [f.groupId, f])), [files])
  const fileOf = useCallback((id: string) => fileMap.get(id), [fileMap])
  const closed = !!week?.closedAt
  /** 2주가 지난 주 (더 올리거나 지우거나 마감할 일이 없어요. 제출 현황만 봐요) */
  const expired = !!week?.expired

  // 합칠 순서 = 앱의 목장 순서 (보관한 목장의 보고서도 그 자리에)
  const parts = useMemo<MergePart[]>(() => {
    if (!files?.length) return []
    const sorted = [...allGroups].sort((a, b) => Number(a.archived) - Number(b.archived) || a.order - b.order)
    const out: MergePart[] = []
    const used = new Set<string>()
    for (const g of sorted) {
      const f = fileMap.get(g.id)
      // 2주가 지나 파일을 지운 보고서(기록만 남음)는 합칠 게 없어요
      if (!f || f.record) continue
      out.push({ groupId: f.groupId, label: g.name, stamp: f.uploadedAt })
      used.add(g.id)
    }
    for (const f of files) if (!used.has(f.groupId) && !f.record) out.push({ groupId: f.groupId, label: '목장', stamp: f.uploadedAt })
    return out
  }, [files, fileMap, allGroups])

  // 마감된 주를 열면 미리 합쳐 둬요 (누르자마자 받을 수 있게). 담당 비밀번호를 기억하고 있을 때만
  const partsKey = mergeKey(parts)
  useEffect(() => {
    if (closed && hasPin && parts.length > 0) void useGroupReports.getState().prepareMerge(date, parts)
    // parts 는 partsKey 가 같으면 같은 내용이라 partsKey 만 봐요
  }, [closed, hasPin, date, partsKey])

  const missing = groups.filter((g) => !fileMap.has(g.id))
  const openGroup = openId ? (allGroups.find((g) => g.id === openId) ?? null) : null
  const ready = status === 'ready' && !!week
  /** 더 보내거나 지울 수 없는 주 (마감됐거나 2주가 지남) */
  const locked = closed || expired
  const myGroup = myId ? (groups.find((g) => g.id === myId) ?? null) : null
  const onReopen = expired ? undefined : () => (hasPin ? setAskReopen(true) : setReopenPin(true))

  return (
    <div className="anim-fade">
      <PageHeader title="목장보고서" nav={<ReportSectionTabs />} sub={mode === 'local' ? '체험 모드: 올린 파일은 이 기기에만 있어요' : undefined}>
        <WeekSwitcher noun="보고서" />
      </PageHeader>

      {error?.setup && (
        <div className="mb-3 rounded-[var(--radius-card)] border border-accent bg-accent-soft p-4" role="alert">
          <p className="font-bold text-accent-soft-ink">목장보고서를 쓰려면 서버 설정을 새로 해야 해요</p>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{error.message}</p>
        </div>
      )}
      {error && !error.setup && (
        <Card className="mb-3 flex items-center gap-3 p-4" role="alert">
          <p className="min-w-0 flex-1 text-[15px] font-semibold text-danger">{error.message}</p>
          <Button variant="secondary" size="sm" onClick={() => void useGroupReports.getState().load(date)}>
            다시 시도
          </Button>
        </Card>
      )}

      {groups.length === 0 ? (
        <Card>
          <Empty title="아직 목장이 없어요">
            관리 탭에서 목장을 먼저 추가해 주세요.
            <div className="mt-5">
              <Button icon="settings" onClick={() => setTab('manage')}>
                관리 탭으로 가기
              </Button>
            </div>
          </Empty>
        </Card>
      ) : !ready ? (
        status !== 'error' && <p className="py-10 text-center text-[14px] text-ink-3">보고서 목록을 불러오는 중…</p>
      ) : (
        <>
          {/* 마감 후: 맨 위에 '한 통으로' 묶은 파란 카드 (합친 PDF 받기·공유) */}
          {closed && <ClosedLetter date={date} closedAt={week.closedAt} merge={merge} parts={parts} expired={expired} />}
          {/* 내 목장이 아직 안 보냈으면: 보낼 편지 카드 */}
          {myGroup && !locked && !week.storageFull && !fileMap.has(myGroup.id) && (
            <ComposeShortcut group={myGroup} onOpen={() => setOpenId(myGroup.id)} />
          )}
          <InboxCard
            className={closed ? 'mt-3' : ''}
            date={date}
            groups={groups}
            files={week.files}
            fileOf={fileOf}
            closed={closed}
            expired={expired}
            myId={myId}
            onOpen={setOpenId}
          />
          {missing.length > 0 && (locked ? <MissingLine missing={missing} myId={myId} /> : <PendingSenders missing={missing} myId={myId} onOpen={setOpenId} />)}
          {closed && onReopen && (
            <p className={`${missing.length > 0 ? 'mt-0.5' : 'mt-2'} flex flex-wrap items-center gap-x-1 px-1 text-[13px] leading-relaxed text-ink-3`}>
              <span>마감 풀기는 보고서 담당만 할 수 있어요.</span>
              <button
                type="button"
                onClick={onReopen}
                className="relative h-8 rounded-full px-2 text-[13px] font-semibold text-ink-2 underline underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:text-ink"
              >
                마감 풀기
              </button>
            </p>
          )}
          {expired && <p className="mt-3 px-1 text-[13px] leading-relaxed text-ink-3">2주가 지난 주예요. 제출 현황만 볼 수 있어요.</p>}
          {!locked && <CloseAction date={date} groups={groups} missing={missing} submitted={parts.length} order={parts.map((p) => p.label)} />}
          <p className="mt-4 flex items-start gap-1.5 px-1 text-[13px] leading-relaxed text-ink-3">
            <Icon name="lock" size={14} className="mt-[3px] shrink-0" />
            <span>
              보고서는 낸 사람(올린 휴대폰)만 열어 볼 수 있어요. 마감·합친 PDF는 보고서 담당만 할 수 있어요.
            </span>
          </p>
          <YearRanking year={Number(date.slice(0, 4))} groups={groups} refreshKey={`${date}|${partsKey}`} />
        </>
      )}

      <GroupSheet
        date={date}
        group={openGroup}
        file={openGroup ? fileMap.get(openGroup.id) : undefined}
        closed={closed}
        expired={!!week?.expired}
        storageFull={!!week?.storageFull}
        onClose={() => setOpenId(null)}
      />
      <PinSheet
        open={reopenPin}
        title="마감 풀기"
        message="마감을 풀면 목장들이 다시 올리거나 지울 수 있어요. 보고서 담당 비밀번호를 넣어 주세요."
        confirmLabel="마감 풀기"
        onClose={() => setReopenPin(false)}
        onVerified={() => {
          setReopenPin(false)
          void useGroupReports
            .getState()
            .reopen(date)
            .then((ok) => ok && useStore.getState().toast('마감을 풀었어요', 'info'))
        }}
      />
      <Confirm
        open={askReopen}
        title="마감 풀기"
        message="마감을 풀면 목장들이 다시 올리거나 지울 수 있어요. 다 되면 다시 마감해 주세요."
        confirmLabel="마감 풀기"
        onClose={() => setAskReopen(false)}
        onConfirm={() => {
          void useGroupReports
            .getState()
            .reopen(date)
            .then((ok) => ok && useStore.getState().toast('마감을 풀었어요', 'info'))
        }}
      />
    </div>
  )
}
