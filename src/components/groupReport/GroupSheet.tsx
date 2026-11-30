import { useRef, useState } from 'react'
import type { Group, ISODate, ReportFile } from '../../lib/types'
import { useStore } from '../../store'
import { Button, Confirm, Icon, Sheet } from '../ui'
import { StateIcon } from '../report/StatusGrid'
import { useGroupReports } from './useGroupReports'
import { useUploadFlow } from './useUploadFlow'
import { ClosedNote, FlowView } from './UploadFlowView'
import { openReportPdf, useReportUrl } from './ReportUrl'
import { PinSheet } from './PinSheet'
import { kstDateTime, sizeLabel } from './format'

/** 2주가 지난 주 (마감하지 않았어도 더 올리거나 지울 수 없어요) */
const EXPIRED_TEXT = '2주가 지난 주라 더 올릴 수 없어요.'

/**
 * 목장 하나의 보고서 창.
 * - 마감 전·안 냄: '보고서 올리기' → PDF로 바꾸기 → 미리 보기 → [이대로 제출]
 * - 내가 냄: 파일 카드 + [PDF 보기] (+ 마감 전 [다른 파일로 바꾸기] [삭제])
 * - 남이 냄: '제출했어요 · 쪽수 · 낸 시각' + 자물쇠 안내만 (열기·바꾸기·지우기 없음).
 *   마감 전이면 작은 '담당 비밀번호로 지우기' (잘못 낸 것 정리용)
 * - 마감 후·2주 지난 주: 낸 목장은 (내 것이면) 보기만, 안 낸 목장은 안내만
 * - 2주가 지나 파일을 지운 보고서(record)는 남이 낸 것처럼 '제출했어요'만
 * - 보관함이 다 찼으면 올리기 대신 안내만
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
  return (
    <Sheet open={group !== null} onClose={onClose} title={group ? `${group.name} 목장 보고서` : undefined}>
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

  // 올리는 흐름 중이면 그 화면
  if (st.step !== 'idle') {
    return (
      <>
        {picker}
        <FlowView
          state={st}
          closed={locked}
          closedText={lockedText}
          onSubmit={() => void flow.submit()}
          onRepick={choose}
          onCancel={flow.reset}
          onClose={onClose}
        />
      </>
    )
  }

  return (
    <>
      {picker}
      <StatusLine done={!!file} closed={closed} />
      {file && !mine ? (
        <>
          <OtherFileCard pages={file.pages} uploadedAt={file.uploadedAt} record={!!file.record} expired={expired} />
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
          <FileCard file={file} />
          <div className="mt-4 space-y-2">
            <ViewPdfButton path={file.path} />
            {!locked && (
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" icon="folder" onClick={choose} disabled={deleting || storageFull}>
                  다른 파일로 바꾸기
                </Button>
                <Button variant="secondary" className="shrink-0 text-danger" icon="trash" onClick={() => setAskDelete(true)} disabled={deleting}>
                  {deleting ? '지우는 중…' : '삭제'}
                </Button>
              </div>
            )}
          </div>
          {locked && (
            <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
              {closed ? '마감돼서 바꾸거나 지울 수 없어요.' : '2주가 지난 주라 바꾸거나 지울 수 없어요.'}
            </p>
          )}
          {!locked && storageFull && <StorageFullNote className="mt-3" />}
        </>
      ) : locked ? (
        <ClosedNote>{lockedText}</ClosedNote>
      ) : storageFull ? (
        <StorageFullNote />
      ) : (
        <>
          <Button size="lg" icon="folder" className="w-full" onClick={choose}>
            보고서 올리기
          </Button>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
            한글(hwp·hwpx), 워드(docx), PDF, 사진을 고르면 PDF로 바꿔서 내요. 마감 전에는 언제든 지우고 다시 올릴 수 있어요.
          </p>
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-relaxed text-ink-3">
            <Icon name="lock" size={14} className="mt-[3px] shrink-0" />
            낸 보고서는 낸 사람만 볼 수 있어요. 올린 휴대폰의 이 앱(홈 화면 앱이면 홈 화면 앱)에서 열어 주세요.
          </p>
        </>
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

/** 남이 낸 보고서: 냈다는 것만 (파일 이름·내용은 낸 사람만 볼 수 있어요) */
function OtherFileCard({ pages, uploadedAt, record, expired }: { pages: number; uploadedAt: string; record: boolean; expired: boolean }) {
  const when = kstDateTime(uploadedAt)
  return (
    <div className="rounded-2xl border border-line bg-hover p-3.5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok" aria-hidden="true">
          <Icon name="doc" size={22} />
        </span>
        <p className="tabular min-w-0 text-[15px] leading-snug font-bold">
          제출했어요
          {pages > 0 && <span className="font-semibold text-ink-2"> · {pages}쪽</span>}
          {when && <span className="font-semibold text-ink-2"> · {when}</span>}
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
    <div className={`flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft p-4 text-[14px] leading-relaxed text-ink-2 ${className}`} role="note">
      <Icon name="alert" size={18} className="mt-0.5 shrink-0 text-danger" />
      <span>
        <b className="font-bold text-danger">보관함이 거의 다 차서 지금은 올릴 수 없어요.</b>
        <span className="mt-0.5 block">보고서 담당에게 알려 주세요. 담당이 관리 탭의 '보관함'에서 팀별보고서를 따로 저장하고 비우면 다시 올릴 수 있어요.</span>
      </span>
    </div>
  )
}

function StatusLine({ done, closed }: { done: boolean; closed: boolean }) {
  return (
    <p className={`mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold ${done ? 'text-ok' : 'text-danger'}`}>
      <StateIcon done={done} />
      {done ? '제출' : '미제출'}
      {closed && (
        <span className="ml-1 inline-flex items-center gap-1 font-semibold text-ink-3">
          <Icon name="lock" size={14} /> 마감됨
        </span>
      )}
    </p>
  )
}

function FileCard({ file }: { file: ReportFile }) {
  const when = kstDateTime(file.uploadedAt)
  const size = sizeLabel(file.sizeBytes ?? 0)
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-hover p-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok" aria-hidden="true">
        <Icon name="doc" size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{file.fileName ?? '보고서.pdf'}</p>
        <p className="tabular mt-0.5 text-[13px] text-ink-2">
          {file.pages > 0 ? `${file.pages}쪽` : 'PDF'}
          {size && ` · ${size}`}
        </p>
        {when && <p className="mt-0.5 text-[13px] text-ink-3">{when}에 냄</p>}
      </div>
    </div>
  )
}

/** 'PDF 보기': 주소를 미리 받아 두었으면 링크로 바로, 아니면 누를 때 받아서 */
function ViewPdfButton({ path }: { path: string }) {
  const url = useReportUrl(path)
  const look =
    'inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgb(10_114_180/0.25)] transition hover:bg-brand-deep active:bg-brand-deep'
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
