import { useMemo, useState } from 'react'
import { useStore } from '../store'
import { sortGroups } from '../lib/compute'
import { askMyGroupLater, currentMyGroupChoice, setMyGroup, shouldAskMyGroup, useMyGroupChoice, useMyGroupId } from '../lib/myGroup'
import { Button, Icon, Sheet } from './ui'
import { EnvelopeIcon, GroupAvatar } from './mail'

/**
 * "어느 목장을 맡고 계세요?" — 내 목장 고르기 창.
 * 위에는 편지 봉투의 '보내는 사람' 칸이 있어서, 목장을 고르면 거기에 그 목장 우표가 붙어요.
 * 고른 목장은 이 휴대폰에서만 '내 목장'(우표)으로 보이고, 아직 보고서를 안 냈으면 목장보고서 맨 위에 바로 보내기 카드가 떠요.
 */
export function MyGroupSheet({ open, onClose, first = false }: { open: boolean; onClose: () => void; first?: boolean }) {
  return (
    <Sheet open={open} onClose={onClose} title="어느 목장을 맡고 계세요?">
      {open && <MyGroupPicker onDone={onClose} first={first} />}
    </Sheet>
  )
}

function MyGroupPicker({ onDone, first }: { onDone: () => void; first: boolean }) {
  const groups = useStore((s) => s.groups)
  const toast = useStore((s) => s.toast)
  /** 지금 내 목장 (고른 목장이 없어졌으면 null 이라 '비우기' 대신 '맡은 목장이 없어요'를 보여요) */
  const myId = useMyGroupId()
  const list = useMemo(() => sortGroups(groups).filter((g) => !g.archived), [groups])
  const [pick, setPick] = useState<string | null>(myId)
  const picked = list.find((g) => g.id === pick) ?? null

  const save = () => {
    if (!picked) return
    setMyGroup(picked.id)
    toast(`${picked.name} 목장을 내 목장으로 정했어요`, 'success')
    onDone()
  }
  const none = () => {
    setMyGroup('none')
    if (!first && myId) toast('내 목장을 비웠어요', 'info')
    onDone()
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed text-ink-2">
        고른 목장은 <b className="font-semibold text-ink">이 휴대폰에서만</b> 우표가 붙은 '내 목장'으로 보이고, 아직 보고서를 안 냈으면 목장보고서 맨 위에 바로 보내기 카드가 떠요.
      </p>

      {/* 봉투: 보내는 사람 칸 */}
      <div className="relative mt-4 overflow-hidden rounded-[18px] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{
            background:
              'repeating-linear-gradient(135deg, var(--color-danger-line) 0 10px, transparent 10px 20px, var(--color-band-line) 20px 30px, transparent 30px 40px)',
          }}
          aria-hidden="true"
        />
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold tracking-wide text-ink-3">보내는 사람</p>
            <p className="mt-1 truncate border-b border-dashed border-track pb-1 text-[17px] font-bold" aria-live="polite">
              {picked ? `${picked.name} 목장` : <span className="font-medium text-ink-3">목장을 골라 주세요</span>}
            </p>
            <p className="mt-2 text-[12px] font-semibold tracking-wide text-ink-3">받는 사람</p>
            <p className="mt-0.5 text-[14px] font-medium text-ink-2">AM청년회 보고서 담당</p>
          </div>
          {picked ? (
            <GroupAvatar groupId={picked.id} name={picked.name} size={52} mine className="rotate-3" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-dashed border-track text-[11px] font-semibold text-ink-3">
              우표
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="내 목장">
        {list.map((g) => {
          const on = g.id === pick
          return (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPick(g.id)}
              className={`flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl border-[1.5px] px-3 py-2 text-left transition ${
                on ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-hover'
              }`}
            >
              <GroupAvatar groupId={g.id} name={g.name} size={32} mine={false} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{g.name}</span>
              {on && <Icon name="check" size={18} className="shrink-0 text-brand-ink" strokeWidth={2.6} />}
            </button>
          )
        })}
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <Button size="lg" className="w-full" disabled={!picked} onClick={save}>
          <EnvelopeIcon size={20} />
          {picked ? `${picked.name} 목장으로 정하기` : '목장을 골라 주세요'}
        </Button>
        <button type="button" onClick={none} className="h-11 rounded-2xl text-[15px] font-semibold text-ink-2 hover:bg-hover">
          {myId ? '내 목장 비우기' : '맡은 목장이 없어요'}
        </button>
      </div>
      <p className="mt-2 text-center text-[13px] text-ink-3">관리 탭 › 설정에서 언제든 바꿀 수 있어요.</p>
    </div>
  )
}

/**
 * 처음 들어왔을 때 한 번 묻기 (앱이 다 열린 뒤). 닫으면 이번엔 그만 묻고 다음에 앱을 열 때 다시 물어요.
 * 고른 목장이 없어졌으면(보관·삭제) 다음에 앱을 열 때 다시 물어요
 */
export function MyGroupAsk() {
  const groups = useStore((s) => s.groups)
  const choice = useMyGroupChoice()
  const ids = useMemo(() => groups.filter((g) => !g.archived).map((g) => g.id), [groups])
  /**
   * 물어볼지는 앱이 다 열린 때(이 화면이 처음 그려질 때, 목장 목록은 이미 받아 둠) 한 번만 정해요.
   * 쓰는 도중에 다른 휴대폰에서 내 목장을 보관·삭제해도 갑자기 창이 뜨지 않고, 다음에 앱을 열 때 물어요
   */
  const [open, setOpen] = useState(() => ids.length > 0 && shouldAskMyGroup(choice, ids))
  return (
    <MyGroupSheet
      open={open}
      first
      onClose={() => {
        // 고르지 않고 닫으면(아직 안 골랐거나, 고른 목장이 없어진 채로) 이번에 열린 동안은 그만 물어요.
        // (없어진 목장일 때도 미뤄 둬야 새로고침할 때마다 다시 뜨지 않아요)
        const c = currentMyGroupChoice()
        if (!c || (c !== 'none' && !ids.includes(c))) askMyGroupLater()
        setOpen(false)
      }}
    />
  )
}

