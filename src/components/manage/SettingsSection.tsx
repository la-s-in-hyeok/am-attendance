import { useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../../store'
import { heldSundays } from '../../lib/compute'
import { useRecordList } from '../../hooks'
import { useMyGroupChoice, useMyGroupId } from '../../lib/myGroup'
import { Card, Confirm, Icon } from '../ui'
import { GroupAvatar } from '../mail'
import { MyGroupSheet } from '../MyGroupSheet'
import { HomeScreenHelpSheet } from './HomeScreenHelpSheet'
import { ReportPinSheet } from './ReportPinSheet'
import { RosterSyncSheet } from './RosterSyncSheet'
import { ListCard, MenuRow, SectionTitle } from './parts'
import { downloadBackup, resetDemoData } from './lib'
import { useRosterSplit } from './useManage'

type Open = null | 'myGroup' | 'sync' | 'reportPin' | 'help' | 'logout' | 'reset'

/** 설정: 내 목장, (회장만) 엑셀 명단·목장보고서 담당 비밀번호·백업, 홈 화면 추가, 로그아웃, 앱 정보 */
export function SettingsSection() {
  const mode = useStore((s) => s.backend.mode)
  const president = useStore((s) => s.president)
  const logout = useStore((s) => s.logout)
  const toast = useStore((s) => s.toast)
  const groups = useStore((s) => s.groups)
  const { current, removed } = useRosterSplit()
  const records = useRecordList()
  const [open, setOpen] = useState<Open>(null)
  const [backingUp, setBackingUp] = useState(false)

  const activeGroups = groups.filter((g) => !g.archived).length
  const sundays = useMemo(() => heldSundays(records).size, [records])

  async function backup() {
    if (backingUp) return
    setBackingUp(true)
    try {
      const res = await downloadBackup()
      toast(
        res.partial ? '서버에 연결이 안 돼서 지금 화면에 있는 내용으로 백업했어요' : `백업 파일을 저장했어요 (출석 기록 ${res.records}건)`,
        res.partial ? 'info' : 'success',
      )
    } catch (e) {
      console.error(e)
      toast('백업 파일을 만들지 못했어요. 다시 해 주세요', 'error')
    } finally {
      setBackingUp(false)
    }
  }

  // 넓은 PC: 왼쪽에 설정, 오른쪽에 앱 정보
  return (
    <section className="mt-10 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-5">
      <div>
        <SectionTitle>설정</SectionTitle>
        <ListCard>
          <MyGroupRow onClick={() => setOpen('myGroup')} />
          {president && (
            <>
              <MenuRow icon="sheet" title="엑셀 명단과 똑같이 맞추기" onClick={() => setOpen('sync')} />
              <MenuRow icon="doc" title="목장보고서 담당 비밀번호" onClick={() => setOpen('reportPin')} />
              <MenuRow
                icon="download"
                title="데이터 백업 받기"
                sub={backingUp ? '만드는 중…' : undefined}
                disabled={backingUp}
                onClick={() => void backup()}
              />
            </>
          )}
          <MenuRow icon="plus" title="홈 화면에 추가하는 방법" onClick={() => setOpen('help')} />
          <MenuRow icon="logout" title="로그아웃" onClick={() => setOpen('logout')} />
        </ListCard>
      </div>

      <div>
        <SectionTitle className="mt-8 lg:mt-0">앱 정보</SectionTitle>
        <Card className="divide-y divide-line px-5">
          <InfoRow label="저장 방식">
            {mode === 'cloud' ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-ok" />
                서버 연결됨
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" />
                체험 모드
              </span>
            )}
          </InfoRow>
          <InfoRow label="목장">{activeGroups}개</InfoRow>
          <InfoRow label="목장원">
            {current.length}명{removed.length > 0 && <span className="text-ink-3"> · 뺀 사람 {removed.length}명</span>}
          </InfoRow>
          <InfoRow label="출석 받은 주일">{sundays}번</InfoRow>
          <InfoRow label="만든 곳">남군산교회 AM청년회</InfoRow>
        </Card>

        {mode === 'local' && (
          <ListCard className="mt-4">
            <MenuRow
              icon="undo"
              danger
              title="체험 데이터 초기화"
              onClick={() => setOpen('reset')}
            />
          </ListCard>
        )}
      </div>

      <MyGroupSheet open={open === 'myGroup'} onClose={() => setOpen(null)} />
      {president && open === 'sync' && <RosterSyncSheet onClose={() => setOpen(null)} />}
      {president && open === 'reportPin' && <ReportPinSheet onClose={() => setOpen(null)} />}
      {open === 'help' && <HomeScreenHelpSheet onClose={() => setOpen(null)} />}
      <Confirm
        open={open === 'logout'}
        title="로그아웃할까요?"
        confirmLabel="로그아웃"
        message="다시 들어올 때 비밀번호를 넣어야 해요."
        onConfirm={logout}
        onClose={() => setOpen(null)}
      />
      <Confirm
        open={open === 'reset'}
        title="체험 데이터를 초기화할까요?"
        confirmLabel="초기화"
        danger
        message={
          <>
            이 기기에서 넣어 본 출석 체크·명단 변경이 모두 지워지고, 처음 명단(엑셀 출석부)으로 돌아가요. 비밀번호도 0000으로 돌아가요.
            <br />
            <span className="text-[13px] text-ink-3">서버에 저장된 실제 데이터와는 상관없어요.</span>
          </>
        }
        onConfirm={resetDemoData}
        onClose={() => setOpen(null)}
      />
    </section>
  )
}

/**
 * 설정 맨 위 '내 목장' 줄: 고른 목장의 우표(편지 봉투 오른쪽 위에 붙은 것처럼 살짝 기울여) + 이름.
 * 아직 안 골랐으면 점선 빈 우표 자리. 누르면 "어느 목장을 맡고 계세요?" 창
 */
function MyGroupRow({ onClick }: { onClick: () => void }) {
  const myId = useMyGroupId()
  const choice = useMyGroupChoice()
  const group = useStore((s) => (myId ? s.groups.find((g) => g.id === myId) : undefined))
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left transition active:bg-muted ${
        group ? 'bg-brand-soft/40 hover:bg-brand-soft/60' : 'hover:bg-hover'
      }`}
    >
      <span className="flex w-10 shrink-0 justify-center" aria-hidden="true">
        {group ? (
          <GroupAvatar groupId={group.id} name={group.name} size={36} mine className="rotate-3" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-[5px] border-[1.5px] border-dashed border-track text-[10.5px] font-semibold text-ink-3">
            우표
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">내 목장</span>
        <span className={`mt-0.5 block truncate text-[14px] ${group ? 'font-bold text-brand-ink' : 'font-medium text-ink-3'}`}>
          {group ? `${group.name} 목장` : choice === 'none' ? '맡은 목장 없음' : '정하지 않음'}
        </span>
      </span>
      <Icon name="chevronRight" size={18} className="shrink-0 text-ink-3" />
    </button>
  )
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-4 py-3 text-[15px]">
      <span className="shrink-0 text-ink-3">{label}</span>
      <span className="min-w-0 text-right font-semibold">{children}</span>
    </div>
  )
}
