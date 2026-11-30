import { useState, type ReactNode } from 'react'
import type { Group, ISODate } from '../../lib/types'
import { labelMD } from '../../lib/dates'
import { useMyGroupId } from '../../lib/myGroup'
import { Button, Icon } from '../ui'
import { GroupAvatar, MineStamp } from '../mail'
import type { Converted, FlowState } from './useUploadFlow'
import { PreviewViewer, usePreviewUrls } from './PagePreviews'
import { ClosedNote } from './UploadFlowView'
import { AirmailEdge, BigButton, PdfFileIcon, Spinner } from './mailParts'

/*
 * 목장보고서 '메일 쓰기' 화면 (올리기 흐름을 편지 모양으로).
 * 위: 보내는 목장 · 받는 사람 · 제목 / 아래: 첨부 (빈 칸 → 바꾸는 중 → 첨부 카드 + 쪽 미리 보기) → [이대로 보내기]
 * 흐름(useUploadFlow)은 그대로이고 모양만 달라요. 팀별보고서는 UploadFlowView 의 FlowView 를 그대로 써요
 */

export function ComposeView({
  date,
  group,
  state,
  locked,
  lockedText,
  onPick,
  onSubmit,
  onCancel,
  onClose,
}: {
  date: ISODate
  group: Group
  state: FlowState
  /** 더 보낼 수 없는 주 (마감됐거나 2주가 지남) */
  locked: boolean
  lockedText?: string
  onPick: () => void
  onSubmit: () => void
  onCancel: () => void
  onClose: () => void
}) {
  // 보내는 사이 마감됐으면 안내만
  if (state.step === 'closed' || (locked && state.step === 'preview')) {
    return (
      <>
        <ClosedNote>{lockedText}</ClosedNote>
        <Button variant="secondary" className="mt-4 w-full" onClick={onClose}>
          닫기
        </Button>
      </>
    )
  }
  return (
    <>
      <ComposeFields date={date} group={group} />
      <div className="mt-3">
        {state.step === 'idle' ? (
          <AttachSlot onPick={onPick} />
        ) : state.step === 'converting' ? (
          <Converting text={state.text} onCancel={onCancel} />
        ) : state.step === 'error' ? (
          <ConvertError message={state.message} hint={state.hint} onRepick={onPick} onCancel={onCancel} />
        ) : (
          <Attached result={state.result} uploading={state.step === 'uploading'} onRepick={onPick} onSubmit={onSubmit} />
        )}
      </div>
    </>
  )
}

/** 편지 머리: 보내는 목장 · 받는 사람 · 제목 */
function ComposeFields({ date, group }: { date: ISODate; group: Group }) {
  const mine = useMyGroupId() === group.id
  return (
    <div className="relative overflow-hidden rounded-[18px] border border-line bg-bg/70 px-4 pt-1.5">
      <AirmailEdge />
      <dl className="text-[15px]">
        <Field label="보내는 목장">
          <span className="flex min-w-0 items-center gap-2">
            <GroupAvatar groupId={group.id} name={group.name} size={24} />
            {/* 우표 + '내 목장' 딱지 옆이라 좁아요: 줄이지 않고 줄을 바꿔요 */}
            <span className="min-w-0 leading-snug font-bold break-keep [overflow-wrap:anywhere]">{group.name}</span>
            {mine && <MineStamp />}
          </span>
        </Field>
        <Field label="받는 사람">
          <span className="font-medium text-ink-2">보고서 담당</span>
        </Field>
        <Field label="제목" last>
          <span className="font-bold [overflow-wrap:anywhere]">
            {labelMD(date)} {group.name} 목장보고서
          </span>
        </Field>
      </dl>
    </div>
  )
}

function Field({ label, last = false, children }: { label: string; last?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-h-12 items-center gap-3 py-2 ${last ? '' : 'border-b border-line'}`}>
      <dt className="w-[4.75rem] shrink-0 text-[13px] leading-tight font-semibold text-ink-3">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  )
}

/** 아직 첨부 전: 점선 칸을 누르면 파일 고르기 */
function AttachSlot({ onPick }: { onPick: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onPick}
        className="flex min-h-[84px] w-full items-center gap-3.5 rounded-[18px] border-[1.5px] border-dashed border-[#d6c9b4] bg-surface px-4 py-3.5 text-left transition hover:border-brand/60 hover:bg-brand-soft/30 active:scale-[0.99]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_4px_10px_rgb(42_118_173/0.25)]" aria-hidden="true">
          <Icon name="paperclip" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] leading-snug font-bold">보고서 파일 첨부하기</span>
          <span className="mt-0.5 block text-[13px] text-ink-3">한글 · 워드 · PDF · 사진</span>
        </span>
        <Icon name="chevronRight" size={20} className="shrink-0 text-ink-3" />
      </button>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
        한글(hwp·hwpx), 워드(docx), PDF, 사진을 고르면 PDF로 바꿔서 보내요. 마감 전에는 언제든 지우고 다시 보낼 수 있어요.
      </p>
      <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-relaxed text-ink-3">
        <Icon name="lock" size={14} className="mt-[3px] shrink-0" />
        낸 보고서는 낸 사람만 볼 수 있어요. 올린 휴대폰의 이 앱(홈 화면 앱이면 홈 화면 앱)에서 열어 주세요.
      </p>
    </>
  )
}

function Converting({ text, onCancel }: { text: string; onCancel: () => void }) {
  return (
    <>
      <div className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-4" role="status" aria-live="polite">
        <span className="h-9 w-9 shrink-0 animate-spin rounded-full border-[3px] border-line border-t-brand" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug font-bold">{text}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">파일은 이 기기 안에서 바뀌어요.</p>
        </div>
      </div>
      <div className="mt-3 flex justify-center">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          그만하기
        </Button>
      </div>
    </>
  )
}

function ConvertError({ message, hint, onRepick, onCancel }: { message: string; hint: boolean; onRepick: () => void; onCancel: () => void }) {
  return (
    <>
      <div className="rounded-[18px] border border-danger-line bg-danger-soft p-4" role="alert">
        <p className="flex items-start gap-2 text-[15px] leading-relaxed font-semibold text-danger">
          <Icon name="alert" size={18} className="mt-[3px] shrink-0" />
          <span>{message}</span>
        </p>
        {hint && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">한글·워드에서 'PDF로 저장'한 파일을 올려도 돼요.</p>}
      </div>
      {/* 좁은 휴대폰에서도 글자가 두 줄로 꺾이지 않게 위아래로 */}
      <div className="mt-4 flex flex-col gap-2 min-[400px]:flex-row-reverse">
        <Button className="min-[400px]:flex-1" icon="paperclip" onClick={onRepick}>
          다른 파일 고르기
        </Button>
        <Button variant="secondary" className="min-[400px]:flex-1" onClick={onCancel}>
          취소
        </Button>
      </div>
    </>
  )
}

/** 첨부 카드 (바꾼 PDF) + 쪽 미리 보기 + [이대로 보내기] */
function Attached({ result, uploading, onRepick, onSubmit }: { result: Converted; uploading: boolean; onRepick: () => void; onSubmit: () => void }) {
  const urls = usePreviewUrls(result.previews)
  const [viewAt, setViewAt] = useState<number | null>(null)
  return (
    <>
      <div className="overflow-hidden rounded-[18px] border border-line bg-surface">
        <div className="flex items-start gap-3 p-3.5">
          <PdfFileIcon size={42} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{result.fileName}</p>
            <p className="tabular mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-snug">
              {result.isPdf ? (
                <span className="font-semibold text-ink-2">PDF</span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-ok">
                  <Icon name="check" size={14} strokeWidth={2.6} className="shrink-0" />이 휴대폰에서 PDF로 바꿨어요
                </span>
              )}
              <span className="text-ink-3">· {result.pages}쪽</span>
            </p>
          </div>
          <Button variant="secondary" size="sm" className="shrink-0" onClick={onRepick} disabled={uploading}>
            다른 파일
          </Button>
        </div>
        {urls.length > 0 && <PageTray urls={urls} onOpen={setViewAt} />}
      </div>
      {result.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-2xl bg-accent-soft p-3 text-[14px] leading-relaxed text-accent-soft-ink" role="note">
          {result.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {!result.isPdf && (
        <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
          글꼴 모양은 원본과 조금 다를 수 있어요. 내용이 깨졌으면 한글·워드에서 PDF로 저장해서 올려 주세요.
        </p>
      )}
      <BigButton
        className="mt-4"
        onClick={onSubmit}
        disabled={uploading}
        aria-busy={uploading}
        icon={uploading ? <Spinner light /> : <Icon name="send" size={18} />}
        title={uploading ? '보내는 중…' : '이대로 보내기'}
        note="마감 전까지는 지우고 다시 보낼 수 있어요"
      />
      {viewAt !== null && urls.length > 0 && <PreviewViewer urls={urls} start={viewAt} onClose={() => setViewAt(null)} />}
    </>
  )
}

/** 쪽 미리 보기: 베이지 쟁반 위 종이들. 누르면 크게 */
function PageTray({ urls, onOpen }: { urls: string[]; onOpen: (index: number) => void }) {
  return (
    <div className="border-t border-line bg-muted/70">
      <p className="px-3.5 pt-2.5 text-[12.5px] text-ink-3">이렇게 보낼게요. 쪽을 누르면 크게 볼 수 있어요.</p>
      <ul className="flex snap-x gap-2.5 overflow-x-auto overscroll-x-contain px-3.5 pt-2 pb-3" aria-label={`미리 보기 ${urls.length}쪽`}>
        {urls.map((u, i) => (
          <li key={u} className="shrink-0 snap-start">
            <button
              type="button"
              onClick={() => onOpen(i)}
              aria-label={`${i + 1}쪽 크게 보기`}
              className="block w-[88px] overflow-hidden rounded-[8px] bg-white shadow-[0_1px_3px_rgb(70_52_24/0.18)] transition active:scale-[0.98]"
            >
              <img src={u} alt="" className="block aspect-[210/297] w-full bg-white object-contain" draggable={false} />
            </button>
            <span className="tabular mt-1 block text-center text-[11.5px] font-semibold text-ink-3" aria-hidden="true">
              {i + 1}쪽
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
