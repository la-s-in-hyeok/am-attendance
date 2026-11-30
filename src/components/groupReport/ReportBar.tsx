import { useMemo, useState } from 'react'
import type { Group, ISODate } from '../../lib/types'
import { useStore } from '../../store'
import { Button, Confirm, Icon } from '../ui'
import { downloadBlob } from '../report/share'
import { useGroupReports, type MergePart, type MergeState } from './useGroupReports'
import { PinSheet } from './PinSheet'
import { canShareFile, kstDateTime, mergedFileName } from './format'
import { BigButton, PdfFileIcon, Spinner } from './mailParts'

/**
 * 마감 전: [마감하고 한 통으로 받기] → 보고서 담당 비밀번호 (이미 넣었으면 건너뛰어요)
 * → 안 낸 목장을 알려 주는 확인 창 → 마감하고 합치기
 */
export function CloseAction({
  date,
  missing,
  submitted,
  order: labels,
}: {
  date: ISODate
  groups: Group[]
  missing: Group[]
  submitted: number
  /** 실제로 합치는 보고서의 목장 이름 (합치는 순서대로) */
  order: string[]
}) {
  const hasPin = useGroupReports((s) => s.hasPin)
  const [askPin, setAskPin] = useState(false)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  // 합쳐지는 보고서의 처음 → 끝 목장 (예: 리더 → 부흥). 안 낸 목장은 빠져요
  const first = labels[0]
  const last = labels[labels.length - 1]
  const order = labels.length > 1 ? `${first} → ${last} 순서로 ` : ''
  const merge = submitted > 0 ? `낸 보고서 ${submitted}개를 ${order}한 PDF로 합쳐요.` : '아직 낸 보고서가 없어요.'
  const message =
    missing.length > 0
      ? `아직 안 낸 목장 ${missing.length}곳: ${missing.map((g) => g.name).join(', ')}. 마감하면 이 목장들은 더 올릴 수 없어요. ${merge}`
      : `모든 목장이 냈어요. 마감하면 더 바꾸거나 지울 수 없어요. ${merge}`
  const note =
    submitted > 0
      ? labels.length > 1
        ? `받은 보고서 ${submitted}개를 ${first} → ${last} 순서로 PDF 한 권`
        : `받은 보고서 ${submitted}개를 PDF 한 권으로`
      : '아직 받은 보고서가 없어요'

  const run = async () => {
    if (busy) return
    setBusy(true)
    const ok = await useGroupReports.getState().close(date)
    setBusy(false)
    if (ok) useStore.getState().toast(submitted > 0 ? '마감했어요. 보고서를 합치는 중이에요' : '마감했어요', 'success')
  }

  return (
    <>
      <div className="mt-4 md:mx-auto md:max-w-md">
        <BigButton
          onClick={() => (hasPin ? setAsk(true) : setAskPin(true))}
          disabled={busy}
          aria-busy={busy}
          icon={busy ? <Spinner light /> : <Icon name="lock" size={18} />}
          title={busy ? '마감하는 중…' : submitted > 0 ? '마감하고 한 통으로 받기' : '마감하기'}
          note={note}
        />
      </div>
      <PinSheet
        open={askPin}
        title="이번 주 보고서 마감하기"
        message="마감은 보고서 담당만 할 수 있어요. 담당 비밀번호를 넣어 주세요."
        confirmLabel="다음"
        onClose={() => setAskPin(false)}
        // 비밀번호가 맞으면 같은 창에서 바로 확인 단계로 (창 두 개가 엇갈려 움직이지 않게)
        next={{ message, confirmLabel: submitted > 0 ? '마감하고 합치기' : '마감하기', onConfirm: () => void run() }}
      />
      <Confirm
        open={ask}
        title="이번 주 보고서 마감하기"
        message={message}
        confirmLabel={submitted > 0 ? '마감하고 합치기' : '마감하기'}
        onClose={() => setAsk(false)}
        onConfirm={() => void run()}
      />
    </>
  )
}

/**
 * 마감 후: 파란 카드 '마감했어요 · N개를 한 통으로' + 합친 PDF 첨부 카드 + [받기] [공유].
 * 합친 PDF 는 미리 준비해 둬요 (담당 비밀번호를 기억하고 있을 때).
 * 담당 비밀번호를 아직 안 넣었으면 [받기]를 누를 때 물어보고, 맞으면 그때 합쳐요.
 * 2주가 지나 합칠 파일이 하나도 없으면 '마감했어요'만 보여요
 */
export function ClosedLetter({
  date,
  closedAt,
  merge,
  parts,
  expired,
}: {
  date: ISODate
  closedAt: string | null
  merge: MergeState | null
  parts: MergePart[]
  expired: boolean
}) {
  const hasPin = useGroupReports((s) => s.hasPin)
  const [askPin, setAskPin] = useState(false)
  const name = mergedFileName(date)
  const ready = merge?.status === 'ready' && merge.blob ? merge.blob : null
  const file = useMemo(() => (ready ? new File([ready], name, { type: 'application/pdf' }) : null), [ready, name])
  const shareable = file !== null && canShareFile(file)
  const empty = parts.length === 0
  const working = hasPin && !empty && (!merge || merge.status === 'working')
  const failed = hasPin && merge?.status === 'error'
  /** 담당 비밀번호를 물어봐야 받을 수 있어요 */
  const locked = !hasPin && !empty
  /** 합친 PDF 를 받을 일이 있는 주 (2주가 지나 합칠 파일이 다 없어졌으면 없어요) */
  const hasFile = !expired || !empty
  const when = kstDateTime(closedAt)
  const retry = () => void useGroupReports.getState().prepareMerge(date, parts, true)

  const download = () => {
    if (!ready) return
    downloadBlob(ready, name)
  }
  const share = async () => {
    if (!file) return
    try {
      await navigator.share({ files: [file], title: name.replace(/\.pdf$/, '') })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      console.error(e)
      useStore.getState().toast('공유하지 못했어요. [받기]로 받아서 보내 주세요.', 'error')
    }
  }

  const white =
    'inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface px-4 text-[15px] font-bold text-brand-ink transition hover:bg-brand-soft active:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-75'

  return (
    <section aria-labelledby="gr-closed" className="rounded-[var(--radius-card)] bg-brand p-4 text-white shadow-[0_8px_24px_rgb(42_118_173/0.25)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="gr-closed" className="inline-flex min-w-0 items-center gap-1.5 text-[16px] leading-snug font-bold">
          <Icon name="lock" size={16} strokeWidth={2.2} className="shrink-0" />
          {hasFile && !empty ? `마감했어요 · ${parts.length}개를 한 통으로` : '마감했어요'}
        </h2>
        {when && <span className="tabular text-[12.5px] font-semibold">{when}</span>}
      </div>

      {hasFile &&
        (empty ? (
          <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-[14px] leading-relaxed text-ink-2">낸 보고서가 없어서 합칠 게 없어요.</p>
        ) : (
          <>
            {/* 합친 PDF = 한 통의 편지에 붙은 첨부 */}
            <div className="mt-3 flex items-start gap-3 rounded-2xl bg-surface p-3.5 text-ink">
              <PdfFileIcon size={42} />
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] leading-snug font-bold [overflow-wrap:anywhere]">{name}</p>
                <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink-3">{parts.map((p) => p.label).join(' → ')}</p>
                <MergeStatus merge={merge} count={parts.length} hasPin={hasPin} onRetry={retry} />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              {locked ? (
                <button type="button" className={white} onClick={() => setAskPin(true)}>
                  <Icon name="download" size={18} />
                  받기
                </button>
              ) : failed ? (
                <button type="button" className={white} onClick={retry}>
                  <Icon name="undo" size={18} />
                  다시 합치기
                </button>
              ) : (
                <button type="button" className={white} disabled={!ready} aria-busy={working} onClick={download}>
                  {working ? <Spinner /> : <Icon name="download" size={18} />}
                  {working ? '합치는 중…' : '받기'}
                </button>
              )}
              {shareable && (
                <button
                  type="button"
                  className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-white/80 px-4 text-[15px] font-bold text-white transition hover:bg-white/10 active:bg-white/15"
                  onClick={() => void share()}
                >
                  <Icon name="share" size={18} />
                  공유
                </button>
              )}
            </div>
          </>
        ))}

      <PinSheet
        open={askPin}
        title="합친 PDF 받기"
        message="합친 PDF는 보고서 담당만 받을 수 있어요. 담당 비밀번호를 넣으면 목장 순서대로 한 PDF로 합쳐요."
        confirmLabel="합치기"
        onClose={() => setAskPin(false)}
        onVerified={() => {
          setAskPin(false)
          void useGroupReports.getState().prepareMerge(date, parts)
        }}
      />
    </section>
  )
}

/** 합친 PDF 준비 상태 · 빠진 목장 (담당 비밀번호를 기억할 때만 합쳐요) */
function MergeStatus({ merge, count, hasPin, onRetry }: { merge: MergeState | null; count: number; hasPin: boolean; onRetry: () => void }) {
  if (!hasPin)
    return (
      <p className="mt-1.5 flex items-center gap-1 text-[12.5px] font-semibold text-ink-2">
        <Icon name="lock" size={13} className="shrink-0" />
        보고서 담당만 받을 수 있어요
      </p>
    )
  let text: string
  let tone = 'text-ink-2'
  if (!merge || merge.status === 'working') text = merge?.step === 'merge' ? '한 PDF로 합치는 중…' : `보고서 ${count}개를 받는 중…`
  else if (merge.status === 'error') {
    text = merge.message ?? '보고서를 합치지 못했어요.'
    tone = 'text-danger'
  } else {
    text = `보고서 ${count - merge.skipped.length}개 · ${merge.pages}쪽을 목장 순서대로 한 PDF로 합쳐 두었어요.`
    tone = 'text-ok'
  }
  return (
    <div className="mt-1.5" role="status" aria-live="polite">
      <p className={`text-[13px] leading-snug font-semibold ${tone}`}>{text}</p>
      {merge?.status === 'ready' && merge.skipped.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-[13px] leading-snug font-semibold text-danger">{merge.skipped.join(', ')} 목장 보고서는 받지 못해서 빠졌어요.</p>
          <Button variant="secondary" size="sm" icon="undo" onClick={onRetry}>
            다시 합치기
          </Button>
        </div>
      )}
    </div>
  )
}
