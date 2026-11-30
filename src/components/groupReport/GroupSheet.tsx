import { useRef, useState } from 'react'
import type { Group, ISODate, ReportFile } from '../../lib/types'
import { useStore } from '../../store'
import { useMyGroupId } from '../../lib/myGroup'
import { Button, Confirm, Icon, Sheet } from '../ui'
import { EnvelopeIcon, GroupAvatar, MineStamp, Postmark } from '../mail'
import { StateIcon } from '../report/StatusGrid'
import { useGroupReports } from './useGroupReports'
import { useUploadFlow } from './useUploadFlow'
import { ClosedNote } from './UploadFlowView'
import { ComposeView } from './ComposeView'
import { openReportPdf, useReportUrl } from './ReportUrl'
import { PinSheet } from './PinSheet'
import { sizeLabel } from './format'
import { sentText, stampDay, stampYear } from './mailFormat'
import { Chip, PdfFileIcon } from './mailParts'

/** 2주가 지난 주 (마감하지 않았어도 더 올리거나 지울 수 없어요) */
const EXPIRED_TEXT = '2주가 지난 주라 더 올릴 수 없어요.'

/**
 * 목장 하나의 보고서 창 (편지 모양).
 * - 마감 전·안 냄: '메일 쓰기' (보내는 목장 · 받는 사람 · 제목 → 파일 첨부 → PDF로 바꾸기 → 첨부 카드 → [이대로 보내기])
 * - 내가 냄: 보낸 목장 머리(소인) + 첨부 카드 + [PDF 보기] (+ 마감 전 [다른 파일로 바꾸기] [지우기])
 * - 남이 냄: 보낸 목장 머리 + 봉한 편지 ('제출했어요 · 쪽수' + 자물쇠 안내만. 열기·바꾸기·지우기 없음).
 *   마감 전이면 작은 '담당 비밀번호로 지우기' (잘못 낸 것 정리용)
 * - 마감 후·2주 지난 주: 낸 목장은 (내 것이면) 보기만, 안 낸 목장은 안내만
 * - 2주가 지나 파일을 지운 보고서(record)는 남이 낸 것처럼 '제출했어요'만
 * - 보관함이 다 찼으면 보내기 대신 안내만
 */
export function GroupSheet({
  date,
  group,
  file,
  closed,
  expired = false,
  storageFull = false,
  onClose,
}: {
  date: ISODate
  group: Group | null
  file: ReportFile | undefined
  closed: boolean
  expired?: boolean
  storageFull?: boolean
  onClose: () => void
}) {
  // 아직 안 낸 목장에 보낼 수 있으면 '보고서 보내기' (편지 쓰기 창)
  const composing = !file && !closed && !expired && !storageFull
  return (
    <Sheet open={group !== null} onClose={onClose} title={group ? (composing ? '보고서 보내기' : `${group.name} 목장 보고서`) : undefined}>
      {group && (
        <SheetBody
          key={`${date}|${group.id}`}
          date={date}
          group={group}
          file={file}
          closed={closed}
          expired={expired}
          storageFull={storageFull}
          onClose={onClose}
        />
      )}
    </Sheet>
  )
}

function SheetBody({
  date,
  group,
  file,
  closed,
  expired,
  storageFull,
  onClose,
}: {
  date: ISODate
  group: Group
  file: ReportFile | undefined
  closed: boolean
  expired: boolean
  storageFull: boolean
  onClose: () => void
}) {
  const flow = useUploadFlow(
    (r) => useGroupReports.getState().upload(date, group.id, r.pdf, r.fileName, r.pages),
    `${group.name} 목장 보고서를 냈어요`,
    onClose,
  )
  const input = useRef<HTMLInputElement>(null)
  const [askDelete, setAskDelete] = useState(false)
  const [askPin, setAskPin] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const hasPin = useGroupReports((s) => s.hasPin)
  const mine = !!file?.mine && !!file.path
  /** 더 올리거나 지울 수 없는 주 (마감됐거나 2주가 지남) */
  const locked = closed || expired
  const lockedText = closed ? undefined : EXPIRED_TEXT

  const choose = () => input.current?.click()
  const st = flow.state

  const picker = (
    <input
      ref={input}
      type="file"
      // 확장자로 좁히지 않아요: 아이폰에서 hwp 가 회색으로 막혀서 고를 수 없어요. 고른 뒤에 검사해요
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const f = e.target.files?.[0]
        // 같은 파일을 다시 골라도 알 수 있게 비워 둬요
        e.target.value = ''
        if (f) void flow.pick(f)
      }}
    />
  )

  const del = async () => {
    if (deleting) return
    setDeleting(true)
    // 남이 낸 보고서는 담당 비밀번호로만 지워요
    const ok = await useGroupReports.getState().remove(date, group.id, !mine)
    setDeleting(false)
    if (ok) useStore.getState().toast(`${group.name} 목장 보고서를 지웠어요`, 'info')
  }

  // 올리는 흐름 중이거나, 아직 안 낸 목장이 보낼 수 있으면 '메일 쓰기' 화면
  if (st.step !== 'idle' || (!file && !locked && !storageFull)) {
    return (
      <>
        {picker}
        <ComposeView
          date={date}
          group={group}
          state={st}
          locked={locked}
          lockedText={lockedText}
          onPick={choose}
          onSubmit={() => void flow.submit()}
          onCancel={flow.reset}
          onClose={onClose}
        />
      </>
    )
  }

  return (
    <>
      {picker}
      <SenderHead group={group} file={file} fromHere={mine} closed={closed} />
      {file && !mine ? (
        <>
          <SealedLetter pages={file.pages} record={!!file.record} expired={expired} />
          {!locked && !file.record && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => (hasPin ? setAskDelete(true) : setAskPin(true))}
                disabled={deleting}
                className="relative h-9 rounded-full px-2 text-[13px] font-medium text-ink-3 underline underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-1 hover:text-danger disabled:opacity-60"
              >
                {deleting ? '지우는 중…' : '담당 비밀번호로 지우기'}
              </button>
            </div>
          )}
        </>
      ) : file?.path ? (
        <>
          <AttachmentCard file={file} />
          <div className="mt-4 space-y-2">
            <ViewPdfButton path={file.path} />
            {!locked && (
              // 320px 폭(창 안 280px)에서는 두 단추가 한 줄에 안 들어가서 위아래로
              <div className="flex flex-col gap-2 min-[360px]:flex-row">
                <Button variant="secondary" className="min-w-0 whitespace-nowrap min-[360px]:flex-1" icon="paperclip" onClick={choose} disabled={deleting || storageFull}>
                  다른 파일로 바꾸기
                </Button>
                {/* 연한 빨강 (지우기) */}
                <button
                  type="button"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border border-danger-line bg-danger-soft px-4 text-[15px] font-semibold whitespace-nowrap text-danger transition hover:bg-[#ffe9e3] active:bg-[#ffe1d9] disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => setAskDelete(true)}
                  disabled={deleting}
                >
                  <Icon name="trash" size={18} />
                  {deleting ? '지우는 중…' : '지우기'}
                </button>
              </div>
            )}
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
            {locked
              ? closed
                ? '마감돼서 바꾸거나 지울 수 없어요.'
                : '2주가 지난 주라 바꾸거나 지울 수 없어요.'
              : '다른 휴대폰에서는 이 보고서가 왔다는 것과 올린 시간만 보여요.'}
          </p>
          {!locked && storageFull && <StorageFullNote className="mt-3" />}
        </>
      ) : locked ? (
        <ClosedNote>{lockedText}</ClosedNote>
      ) : (
        <StorageFullNote />
      )}
      <PinSheet
        open={askPin}
        title="담당 비밀번호로 지우기"
        message={`${group.name} 목장 보고서는 다른 사람이 냈어요. 보고서 담당 비밀번호를 넣으면 지울 수 있어요.`}
        confirmLabel="다음"
        onClose={() => setAskPin(false)}
        // 비밀번호가 맞으면 같은 창에서 바로 확인 단계로
        next={{
          message: `다른 사람이 낸 ${group.name} 목장 보고서를 지울까요? 지우면 그 목장이 다시 올려야 해요.`,
          confirmLabel: '지우기',
          danger: true,
          onConfirm: () => void del(),
        }}
      />
      <Confirm
        open={askDelete}
        title="보고서 지우기"
        message={
          mine
            ? `${group.name} 목장 보고서를 지울까요? 지우면 다시 올릴 수 있어요.`
            : `다른 사람이 낸 ${group.name} 목장 보고서를 지울까요? 지우면 그 목장이 다시 올려야 해요.`
        }
        confirmLabel="지우기"
        danger
        onClose={() => setAskDelete(false)}
        onConfirm={() => void del()}
      />
    </>
  )
}

/**
 * 보낸 목장 머리: 목장 동그라미(내 목장은 우표) · 이름 · 올린 때, 낸 보고서면 오른쪽에 소인.
 * 아래 작은 알약: 제출됨/미제출 · 이 휴대폰에서 보냄 · 마감됨
 */
function SenderHead({ group, file, fromHere, closed }: { group: Group; file: ReportFile | undefined; fromHere: boolean; closed: boolean }) {
  const isMine = useMyGroupId() === group.id
  const when = file ? sentText(file.uploadedAt) : ''
  const day = file ? stampDay(file.uploadedAt) : ''
  const year = file ? stampYear(file.uploadedAt) : ''
  return (
    <div className="mb-4">
      <div className="flex items-center gap-3">
        <GroupAvatar groupId={group.id} name={group.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5">
            {/* 긴 목장 이름은 줄여 쓰지 않고 줄을 바꿔요 */}
            <span className="min-w-0 text-[17px] leading-snug font-bold break-keep [overflow-wrap:anywhere]">{group.name} 목장</span>
            {isMine && <MineStamp />}
          </p>
          <p className="tabular mt-0.5 text-[13px] leading-snug text-ink-3">
            {file ? (when ? `${when}에 올림` : '보고서를 냈어요') : '아직 보내지 않았어요'}
          </p>
        </div>
        {/* 낸 보고서 = 소인이 찍힌 편지 (꾸밈이라 화면 읽기에서는 아래 '제출됨'으로 읽어요) */}
        {file && day && <Postmark top={year} bottom={day} size={50} tone="ok" className="mr-1" />}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Chip tone={file ? 'ok' : 'danger'} icon={<StateIcon done={!!file} size={14} />}>
          {file ? '제출됨' : '미제출'}
        </Chip>
        {file && fromHere && <Chip icon={<Icon name="send" size={13} strokeWidth={2.2} />}>이 휴대폰에서 보냄</Chip>}
        {closed && <Chip icon={<Icon name="lock" size={13} strokeWidth={2.2} />}>마감됨</Chip>}
      </div>
    </div>
  )
}

/** 남이 낸 보고서: 봉한 편지 (냈다는 것만. 파일 이름·내용은 낸 사람만 볼 수 있어요) */
function SealedLetter({ pages, record, expired }: { pages: number; record: boolean; expired: boolean }) {
  return (
    <div className="rounded-[18px] border border-line bg-bg/70 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-[#b9a88e] shadow-[0_1px_3px_rgb(70_52_24/0.1)]" aria-hidden="true">
          <EnvelopeIcon size={28} />
        </span>
        <p className="tabular min-w-0 text-[15px] leading-snug font-bold">
          제출했어요
          {pages > 0 && <span className="font-semibold text-ink-2"> · {pages}쪽</span>}
        </p>
      </div>
      {/* '냈다'는 기록만 남은 보고서는 제출했다는 것만 (열기·바꾸기 안내 없음) */}
      {!record && (
        <p className="mt-3 flex items-start gap-2 border-t border-line pt-3 text-[14px] leading-relaxed text-ink-2">
          <Icon name="lock" size={16} className="mt-[3px] shrink-0 text-ink-3" />
          <span>
            보고서는 낸 사람만 열어 볼 수 있어요.
            {!expired && (
              <span className="mt-0.5 block text-[13px] text-ink-3">바꾸려면 낸 사람에게 부탁하거나, 보고서 담당에게 지워 달라고 해 주세요.</span>
            )}
          </span>
        </p>
      )}
    </div>
  )
}

/** 보관함이 다 차서 지금은 올릴 수 없어요 */
function StorageFullNote({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-start gap-2.5 rounded-[18px] border border-danger-line bg-danger-soft p-4 text-[14px] leading-relaxed text-ink-2 ${className}`} role="note">
      <Icon name="alert" size={18} className="mt-0.5 shrink-0 text-danger" />
      <span>
        <b className="font-bold text-danger">보관함이 거의 다 차서 지금은 올릴 수 없어요.</b>
        <span className="mt-0.5 block">보고서 담당에게 알려 주세요. 담당이 관리 탭의 '보관함'에서 팀별보고서를 따로 저장하고 비우면 다시 올릴 수 있어요.</span>
      </span>
    </div>
  )
}

/** 내가 낸 보고서의 첨부 카드 */
function AttachmentCard({ file }: { file: ReportFile }) {
  const size = sizeLabel(file.sizeBytes ?? 0)
  return (
    <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface p-3.5">
      <PdfFileIcon size={42} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{file.fileName ?? '보고서.pdf'}</p>
        <p className="tabular mt-0.5 text-[13px] text-ink-2">
          {file.pages > 0 ? `${file.pages}쪽` : 'PDF'}
          {size && ` · ${size}`}
        </p>
      </div>
    </div>
  )
}

/** 'PDF 보기': 주소를 미리 받아 두었으면 링크로 바로, 아니면 누를 때 받아서 */
function ViewPdfButton({ path }: { path: string }) {
  const url = useReportUrl(path)
  const look =
    'inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-[16px] font-bold text-white shadow-[0_4px_12px_rgb(42_118_173/0.25)] transition hover:bg-brand-deep active:bg-brand-deep'
  if (url)
    return (
      <a href={url} target="_blank" rel="noopener" className={look}>
        <Icon name="doc" size={18} />
        PDF 보기
      </a>
    )
  return (
    <button type="button" className={look} onClick={() => void openReportPdf(path)}>
      <Icon name="doc" size={18} />
      PDF 보기
    </button>
  )
}
