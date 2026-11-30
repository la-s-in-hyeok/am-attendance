import { useState, type ReactNode } from 'react'
import { Button, Icon } from '../ui'
import type { Converted, FlowState } from './useUploadFlow'
import { PreviewStrip, PreviewViewer, usePreviewUrls } from './PagePreviews'

/*
 * 보고서 올리는 흐름 화면 (바꾸는 중 · 오류 · 미리 보기 · 올리는 중). 목장보고서·팀별보고서가 같이 써요
 */

export function ClosedNote({ children = '마감돼서 더 올릴 수 없어요.' }: { children?: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-muted p-4 text-[15px] leading-relaxed text-ink-2" role="note">
      <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-ink-3" />
      <span>{children}</span>
    </div>
  )
}

export function FlowView({
  state,
  closed,
  closedText,
  submitLabel = '이대로 제출',
  onSubmit,
  onRepick,
  onCancel,
  onClose,
}: {
  state: Exclude<FlowState, { step: 'idle' }>
  closed: boolean
  /** 더 올릴 수 없을 때 보여 줄 글 (없으면 '마감돼서 더 올릴 수 없어요.') */
  closedText?: string
  /** 미리 보기의 올리기 단추 글 */
  submitLabel?: string
  onSubmit: () => void
  onRepick: () => void
  onCancel: () => void
  onClose: () => void
}) {
  if (state.step === 'converting') {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" role="status" aria-live="polite">
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-line border-t-brand" aria-hidden="true" />
        <p className="text-[16px] font-bold">{state.text}</p>
        <p className="text-[13px] text-ink-3">파일은 이 기기 안에서 바뀌어요.</p>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          그만하기
        </Button>
      </div>
    )
  }
  if (state.step === 'closed' || (closed && state.step === 'preview')) {
    return (
      <>
        <ClosedNote>{closedText}</ClosedNote>
        <Button variant="secondary" className="mt-4 w-full" onClick={onClose}>
          닫기
        </Button>
      </>
    )
  }
  if (state.step === 'error') {
    return (
      <>
        <div className="rounded-2xl border border-danger-line bg-danger-soft p-4" role="alert">
          <p className="text-[15px] leading-relaxed font-semibold text-danger">{state.message}</p>
          {state.hint && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">한글·워드에서 'PDF로 저장'한 파일을 올려도 돼요.</p>}
        </div>
        {/* 좁은 휴대폰에서도 글자가 두 줄로 꺾이지 않게 위아래로 */}
        <div className="mt-4 flex flex-col gap-2 min-[400px]:flex-row-reverse">
          <Button className="min-[400px]:flex-1" icon="folder" onClick={onRepick}>
            다른 파일 고르기
          </Button>
          <Button variant="secondary" className="min-[400px]:flex-1" onClick={onCancel}>
            취소
          </Button>
        </div>
      </>
    )
  }
  return <PreviewStep result={state.result} uploading={state.step === 'uploading'} submitLabel={submitLabel} onSubmit={onSubmit} onRepick={onRepick} />
}

function PreviewStep({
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
      <p className="mb-2 text-[14px] leading-snug text-ink-2">
        <b className="font-bold text-ink [overflow-wrap:anywhere]">{result.fileName}</b>
        <span className="tabular"> · {result.pages}쪽</span>
      </p>
      {urls.length > 0 ? (
        <>
          <p className="mb-1.5 text-[13px] text-ink-3">이렇게 낼게요. 쪽을 누르면 크게 볼 수 있어요.</p>
          <PreviewStrip urls={urls} onOpen={setViewAt} />
        </>
      ) : (
        <div className="mb-3 flex items-center gap-3 rounded-2xl border border-line bg-hover p-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
            <Icon name="doc" size={22} />
          </span>
          <p className="tabular text-[16px] font-bold">{result.pages}쪽 PDF</p>
        </div>
      )}
      {result.warnings.length > 0 && (
        <ul className="mb-3 space-y-1 rounded-2xl bg-accent-soft p-3 text-[14px] leading-relaxed text-accent-soft-ink" role="note">
          {result.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {!result.isPdf && (
        <p className="mb-4 text-[13px] leading-relaxed text-ink-3">
          글꼴 모양은 원본과 조금 다를 수 있어요. 내용이 깨졌으면 한글·워드에서 PDF로 저장해서 올려 주세요.
        </p>
      )}
      <div className="flex flex-col gap-2 min-[400px]:flex-row-reverse">
        <Button className="min-[400px]:flex-1" onClick={onSubmit} disabled={uploading} aria-busy={uploading}>
          {uploading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
              올리는 중…
            </>
          ) : (
            submitLabel
          )}
        </Button>
        <Button variant="secondary" className="min-[400px]:flex-1" onClick={onRepick} disabled={uploading}>
          다른 파일 고르기
        </Button>
      </div>
      {viewAt !== null && urls.length > 0 && <PreviewViewer urls={urls} start={viewAt} onClose={() => setViewAt(null)} />}
    </>
  )
}
