import { useState, type ReactNode } from 'react'
import type { TeamId } from '../../lib/types'
import { teamName } from '../../lib/teams'
import { Button, Icon } from '../ui'
import type { Converted, FlowState } from '../groupReport/useUploadFlow'
import { PreviewStrip, PreviewViewer, usePreviewUrls } from '../groupReport/PagePreviews'
import { PdfBadge, TeamAvatar } from './parts'

/*
 * 팀별보고서 올리기 창 ('메일 쓰기' 모양).
 * 위에 봉투(보내는 팀 · 받는 곳), 아래에 첨부 카드(바꾼 PDF · 쪽 미리 보기), 맨 아래 [이대로 올리기].
 * 흐름과 단추가 하는 일은 목장보고서의 올리기 화면(FlowView)과 같아요:
 * 바꾸는 중(그만하기) → 미리 보기(다른 파일 고르기 · 올리기) → 올리는 중, 오류면 다른 파일 고르기 · 취소
 */
export function TeamCompose({
  team,
  state,
  submitLabel,
  onSubmit,
  onRepick,
  onCancel,
  onClose,
}: {
  team: TeamId
  state: Exclude<FlowState, { step: 'idle' }>
  submitLabel: string
  onSubmit: () => void
  onRepick: () => void
  onCancel: () => void
  onClose: () => void
}) {
  let body: ReactNode
  if (state.step === 'converting') {
    body = (
      <div className="flex flex-col items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-7 text-center" role="status" aria-live="polite">
        <span className="relative flex h-11 w-11 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-line border-t-brand" />
          <Icon name="paperclip" size={17} className="text-brand-ink" />
        </span>
        <p className="text-[16px] font-bold">{state.text}</p>
        <p className="text-[13px] text-ink-3">파일은 이 기기 안에서 바뀌어요.</p>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          그만하기
        </Button>
      </div>
    )
  } else if (state.step === 'closed') {
    body = (
      <>
        <div className="flex items-start gap-2.5 rounded-2xl bg-muted p-4 text-[15px] leading-relaxed text-ink-2" role="note">
          <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-ink-3" />
          <span>마감돼서 더 올릴 수 없어요.</span>
        </div>
        <Button variant="secondary" className="mt-4 w-full" onClick={onClose}>
          닫기
        </Button>
      </>
    )
  } else if (state.step === 'error') {
    body = (
      <>
        <div className="rounded-2xl border border-danger-line bg-danger-soft p-4" role="alert">
          <p className="text-[15px] leading-relaxed font-semibold text-danger">{state.message}</p>
          {state.hint && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">한글·워드에서 'PDF로 저장'한 파일을 올려도 돼요.</p>}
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
  } else {
    body = <Attachment result={state.result} uploading={state.step === 'uploading'} submitLabel={submitLabel} onSubmit={onSubmit} onRepick={onRepick} />
  }

  return (
    <>
      <Envelope team={team} />
      <div className="mt-3">{body}</div>
    </>
  )
}

/** 봉투 머리: 보내는 팀 · 받는 곳 (위 가장자리에 항공 우편 줄무늬) */
function Envelope({ team }: { team: TeamId }) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-line bg-bg">
      <div
        className="h-1.5"
        style={{
          background:
            'repeating-linear-gradient(135deg, var(--color-danger-line) 0 10px, transparent 10px 20px, var(--color-band-line) 20px 30px, transparent 30px 40px)',
        }}
        aria-hidden="true"
      />
      <dl className="divide-y divide-line px-3.5">
        <div className="flex min-h-12 items-center gap-3 py-2">
          <dt className="w-[60px] shrink-0 text-[13px] font-semibold text-ink-3">보내는 팀</dt>
          <dd className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-bold">
            <TeamAvatar team={team} size={26} />
            <span className="truncate">{teamName(team)}</span>
          </dd>
        </div>
        <div className="flex min-h-11 items-center gap-3 py-2">
          <dt className="w-[60px] shrink-0 text-[13px] font-semibold text-ink-3">받는 곳</dt>
          <dd className="flex min-w-0 flex-1 items-center gap-1.5 text-[15px] font-semibold text-ink-2">
            <Icon name="archive" size={16} className="shrink-0 text-ink-3" />
            AM청년회 보관함
          </dd>
        </div>
      </dl>
    </div>
  )
}

/** 첨부 카드 + 올리기 단추 (미리 보기 · 올리는 중) */
function Attachment({
  result,
  uploading,
  submitLabel,
  onSubmit,
  onRepick,
}: {
  result: Converted
  uploading: boolean
  submitLabel: string
  onSubmit: () => void
  onRepick: () => void
}) {
  const urls = usePreviewUrls(result.previews)
  const [viewAt, setViewAt] = useState<number | null>(null)
  return (
    <>
      <div className="overflow-hidden rounded-[18px] border border-line bg-surface">
        <div className="p-3.5">
          <div className="flex items-start gap-3">
            <PdfBadge />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{result.fileName}</p>
              <p className="tabular mt-0.5 text-[13px] text-ink-2">{result.pages}쪽 PDF</p>
            </div>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={onRepick} disabled={uploading} aria-label="다른 파일 고르기">
              다른 파일
            </Button>
          </div>
          {/* 단추 옆 좁은 칸에서 두 줄로 꺾이지 않게 아래 줄에 (PDF 네모 40px + 사이 12px 만큼 들여서) */}
          {!result.isPdf && (
            <p className="mt-1 ml-[52px] flex items-center gap-1 text-[13px] font-semibold text-ok">
              <Icon name="check" size={14} strokeWidth={2.6} className="shrink-0" />
              이 기기에서 PDF로 바꿨어요
            </p>
          )}
        </div>
        {urls.length > 0 && (
          // 쪽 그림 줄은 양옆 끝까지 밀어 볼 수 있게 (PreviewStrip 이 px-5 만큼 밖으로 나가요)
          <div className="border-t border-line bg-muted/70 px-5 pt-2.5">
            <p className="mb-1 text-[13px] text-ink-2">이렇게 낼게요. 쪽을 누르면 크게 볼 수 있어요.</p>
            <PreviewStrip urls={urls} onOpen={setViewAt} />
          </div>
        )}
      </div>
      {result.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-2xl bg-accent-soft p-3 text-[14px] leading-relaxed text-accent-soft-ink" role="note">
          {result.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {!result.isPdf && (
        <p className="mt-3 px-0.5 text-[13px] leading-relaxed text-ink-3">
          글꼴 모양은 원본과 조금 다를 수 있어요. 내용이 깨졌으면 한글·워드에서 PDF로 저장해서 올려 주세요.
        </p>
      )}
      <button
        type="button"
        onClick={onSubmit}
        disabled={uploading}
        aria-busy={uploading}
        className="mt-4 flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-brand px-4 py-2 text-white shadow-[0_4px_12px_rgb(42_118_173/0.25)] transition hover:bg-brand-deep active:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
      >
        {uploading ? (
          <span className="flex items-center gap-2 text-[16px] font-bold">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
            올리는 중…
          </span>
        ) : (
          <>
            <span className="flex items-center gap-2 text-[16px] font-bold">
              <Icon name="send" size={17} />
              {submitLabel}
            </span>
            <span className="text-[12.5px] font-medium">앱에 들어온 사람 누구나 볼 수 있어요</span>
          </>
        )}
      </button>
      {viewAt !== null && urls.length > 0 && <PreviewViewer urls={urls} start={viewAt} onClose={() => setViewAt(null)} />}
    </>
  )
}
