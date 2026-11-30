import { useEffect, useMemo, useRef, useState } from 'react'
import type { TeamFile } from '../../lib/types'
import { mbLabel } from '../../lib/storage'
import { useStore } from '../../store'
import { Button, Confirm, Icon, Sheet } from '../ui'
import { PinSheet } from '../groupReport/PinSheet'
import { handleReportAuthError, isPinError, koreanMessage, useGroupReports } from '../groupReport/useGroupReports'
import { useTeamReports } from '../teamReport/useTeamReports'
import { downloadBlob } from '../report/share'
import { canShareFile } from '../groupReport/format'
import { kstYear, listCsv, listName, makeZip, splitParts, yearsOf, zipName, zipPaths } from './teamArchive'

/*
 * 팀별보고서 따로 저장하고 서버에서 비우기 (보관함이 차 갈 때 보고서 담당이 해요).
 * 1) 해 고르기  2) ZIP 묶음을 하나씩 만들어 받기 (누르는 순간 받아야 아이폰에서도 받아져요)
 * 3) 다 받았으면 '따로 저장했어요'를 체크하고 담당 비밀번호로 서버에서 지우기.
 * 받지 못한 보고서는 지우지 않아요. 중간에 창을 닫으면 아무것도 지우지 않아요.
 * 메모리를 아끼려고 묶음은 하나씩 만들어요: 앞 묶음을 받으면(또는 건너뛰면) 다음 묶음을 만들기 시작해요.
 */

/** 한 번에 받는 보고서 수 (진행 상황을 보여 주려고 나눠 받아요) */
const FETCH_BATCH = 8

interface Part {
  files: TeamFile[]
  /** skipped = 하나도 받지 못해서 건너뜀 (그 보고서는 지우지 않아요) */
  status: 'wait' | 'working' | 'ready' | 'saved' | 'skipped' | 'error'
  /** 받은(또는 못 받은) 보고서 수 */
  done: number
  blob: Blob | null
  /** ZIP 에 담은 보고서 id (서버에서 지울 것) */
  got: string[]
  /** 받지 못한 보고서 id (지우지 않아요) */
  missed: string[]
  message?: string
}

type Stage =
  | { step: 'loading' }
  | { step: 'error'; message: string }
  | { step: 'pick' }
  | { step: 'download' }
  | { step: 'purging' }
  /** asked = 지우라고 보낸 수, count = 서버가 이번에 지운 수 (적으면 그만큼은 이미 지워져 있었어요) */
  | { step: 'done'; asked: number; count: number }

export function TeamArchiveSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  return (
    <Sheet open onClose={onClose} title="팀별보고서 따로 저장하기">
      <ArchiveBody onClose={onClose} onDone={onDone} />
    </Sheet>
  )
}

function ArchiveBody({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useStore((s) => s.toast)
  const hasPin = useGroupReports((s) => s.hasPin)
  const [stage, setStage] = useState<Stage>({ step: 'loading' })
  const [files, setFiles] = useState<TeamFile[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [parts, setParts] = useState<Part[]>([])
  const [stored, setStored] = useState(false)
  const [askPin, setAskPin] = useState(false)
  const [askPurge, setAskPurge] = useState(false)
  /** ZIP 안 경로 (고른 보고서 전체를 통틀어 정해서 묶음 사이에도 겹치지 않아요) */
  const zipPathsRef = useRef<Map<string, string>>(new Map())
  /** 저절로 만들기 시작한 묶음 (같은 묶음을 두 번 시작하지 않게) */
  const launched = useRef<number | null>(null)
  /** 창을 닫으면 하던 받기를 멈춰요 */
  const alive = useRef(true)
  useEffect(() => {
    // 화면을 다시 그릴 때(개발 모드의 두 번 그리기 등)도 '열려 있음'으로 되돌려요
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const loadList = async () => {
    setStage({ step: 'loading' })
    try {
      const list = await useStore.getState().backend.fetchTeamFiles()
      if (!alive.current) return
      setFiles(list.files)
      setPicked(new Set(yearsOf(list.files).map((y) => y.year)))
      setStage({ step: 'pick' })
    } catch (e) {
      console.error(e)
      if (handleReportAuthError(e)) return
      if (alive.current) setStage({ step: 'error', message: koreanMessage(e, '팀별보고서 목록을 받지 못했어요. 인터넷 연결을 확인해 주세요.') })
    }
  }
  useEffect(() => {
    void loadList()
  }, [])

  const years = useMemo(() => yearsOf(files), [files])
  const chosen = useMemo(() => files.filter((f) => picked.has(kstYear(f.uploadedAt))), [files, picked])
  const chosenBytes = chosen.reduce((n, f) => n + Math.max(0, f.sizeBytes || 0), 0)
  const partCount = useMemo(() => splitParts(chosen).length, [chosen])
  const total = parts.length
  const chosenYears = useMemo(() => [...picked].filter((y) => years.some((x) => x.year === y)), [picked, years])

  const patchPart = (i: number, fn: (p: Part) => Part) => setParts((cur) => cur.map((p, k) => (k === i ? fn(p) : p)))

  /** i 번째 묶음: 보고서를 받아 ZIP 으로 묶어 둬요 (누르면 바로 받을 수 있게) */
  const prepare = async (i: number, files: TeamFile[], count: number) => {
    patchPart(i, (p) => ({ ...p, status: 'working', done: 0, blob: null, got: [], missed: [], message: undefined }))
    try {
      const paths = zipPathsRef.current
      const entries: { path: string; bytes: Uint8Array }[] = []
      const got: string[] = []
      const missed: string[] = []
      for (let k = 0; k < files.length; k += FETCH_BATCH) {
        const batch = files.slice(k, k + FETCH_BATCH)
        const res = await useStore.getState().backend.downloadTeamFiles(batch.map((f) => f.id))
        if (!alive.current) return
        const byId = new Map(res.map((r) => [r.id.toLowerCase(), r.bytes]))
        for (const f of batch) {
          const bytes = byId.get(f.id.toLowerCase())
          if (bytes && bytes.byteLength > 0) {
            entries.push({ path: paths.get(f.id) ?? `${f.id}.pdf`, bytes })
            got.push(f.id)
          } else missed.push(f.id)
        }
        patchPart(i, (p) => ({ ...p, done: Math.min(files.length, k + batch.length) }))
      }
      if (got.length === 0) throw new Error('보고서를 받지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.')
      const inZip = files.filter((f) => got.includes(f.id))
      const blob = await makeZip(entries, listCsv(inZip, paths), listName(i, count))
      if (!alive.current) return
      patchPart(i, (p) => ({ ...p, status: 'ready', blob, got, missed }))
    } catch (e) {
      console.error(e)
      if (handleReportAuthError(e)) return
      if (!alive.current) return
      patchPart(i, (p) => ({ ...p, status: 'error', message: koreanMessage(e, '묶음을 만들지 못했어요. 다시 해 주세요.') }))
    }
  }

  const start = () => {
    const list: Part[] = splitParts(chosen).map((fs) => ({ files: fs, status: 'wait', done: 0, blob: null, got: [], missed: [] }))
    if (list.length === 0) return
    zipPathsRef.current = zipPaths(list.flatMap((p) => p.files))
    launched.current = null
    setParts(list)
    setStored(false)
    setStage({ step: 'download' })
  }

  // 만드는 중이거나 받기를 기다리는 묶음이 없으면, 기다리는 다음 묶음을 만들기 시작해요 (메모리를 아끼려고 하나씩)
  useEffect(() => {
    if (stage.step !== 'download') return
    if (parts.some((p) => p.status === 'working' || p.status === 'ready')) return
    const i = parts.findIndex((p) => p.status === 'wait')
    if (i < 0 || launched.current === i) return
    launched.current = i
    void prepare(i, parts[i].files, parts.length)
    // prepare 는 그릴 때마다 새로 만들어지지만 상태는 함수로만 바꿔서 괜찮아요
  }, [parts, stage.step])

  /** 묶음 하나 끝 (받음·건너뜀). 다른 묶음의 갱신을 덮지 않게 함수로 바꿔요 */
  const finish = (i: number, change: Partial<Part>) => patchPart(i, (p) => ({ ...p, ...change }))

  /** 받기: 누른 순간 받아요 (아이폰은 누른 바로 그때 받아야 해요) */
  const save = (i: number) => {
    const part = parts[i]
    if (!part?.blob) return
    downloadBlob(part.blob, zipName(chosenYears, i, total))
    finish(i, { status: 'saved', blob: null })
  }

  /** 휴대폰 공유 창으로 보내기 ('파일에 저장'·드라이브 등). 보냈으면 받은 것으로 쳐요 */
  const share = async (i: number) => {
    const part = parts[i]
    if (!part?.blob) return
    const file = new File([part.blob], zipName(chosenYears, i, total), { type: 'application/zip' })
    try {
      await navigator.share({ files: [file] })
      finish(i, { status: 'saved', blob: null })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      console.error(e)
      toast("공유하지 못했어요. 'ZIP 받기'로 받아 주세요.", 'error')
    }
  }

  /** 하나도 받지 못한 묶음은 건너뛰어요 (그 보고서는 서버에 그대로 남겨요) */
  const skip = (i: number) => {
    const part = parts[i]
    if (!part) return
    finish(i, { status: 'skipped', blob: null, got: [], missed: part.files.map((f) => f.id) })
  }

  const busy = parts.some((p) => p.status === 'working')
  const allSaved = parts.length > 0 && parts.every((p) => p.status === 'saved' || p.status === 'skipped') && parts.some((p) => p.got.length > 0)
  const allDone = parts.length > 0 && parts.every((p) => p.status === 'saved' || p.status === 'skipped')
  const purgeIds = useMemo(() => parts.flatMap((p) => p.got), [parts])
  const missedCount = parts.reduce((n, p) => n + p.missed.length, 0)

  const purge = async () => {
    const pin = useGroupReports.getState().pinNow()
    if (!pin) {
      toast('담당 비밀번호를 다시 넣어 주세요', 'error')
      return
    }
    setStage({ step: 'purging' })
    const asked = purgeIds.length
    try {
      const count = await useStore.getState().backend.purgeTeamFiles(purgeIds, pin)
      void useTeamReports.getState().refresh()
      onDone()
      if (alive.current) setStage({ step: 'done', asked, count })
    } catch (e) {
      if (!isPinError(e)) console.error(e)
      if (handleReportAuthError(e)) return
      if (isPinError(e)) useGroupReports.getState().forgetPin()
      toast(koreanMessage(e, '서버에서 지우지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'), 'error')
      // 지워졌는지 모를 수 있어요: 목록·사용량을 새로 받아 두고, 다시 누르면 서버가 남은 파일까지 다시 찾아 지워요
      void useTeamReports.getState().refresh()
      onDone()
      if (alive.current) setStage({ step: 'download' })
    }
  }

  if (stage.step === 'loading') return <p className="py-10 text-center text-[14px] text-ink-3">팀별보고서 목록을 받는 중…</p>
  if (stage.step === 'error')
    return (
      <div className="space-y-3">
        <p className="rounded-2xl border border-danger-line bg-danger-soft p-4 text-[15px] font-semibold text-danger" role="alert">
          {stage.message}
        </p>
        <Button variant="secondary" className="w-full" onClick={() => void loadList()}>
          다시 시도
        </Button>
      </div>
    )
  if (stage.step === 'done')
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl bg-ok-soft p-4" role="status">
          <Icon name="check" size={22} className="mt-0.5 shrink-0 text-ok" />
          <p className="text-[15px] leading-relaxed font-semibold text-ink">
            보고서 {stage.asked}개를 서버에서 비웠어요.
            {stage.count < stage.asked && (
              <span className="mt-1 block text-[14px] font-normal text-ink-2">그중 {stage.asked - stage.count}개는 이미 지워져 있었어요.</span>
            )}
            <span className="mt-1 block text-[14px] font-normal text-ink-2">받은 ZIP 파일은 잘 보관해 주세요. 팀 화면에는 '따로 저장했어요' 안내가 남아요.</span>
          </p>
        </div>
        <Button className="w-full" onClick={onClose}>
          닫기
        </Button>
      </div>
    )

  if (stage.step === 'pick') {
    if (files.length === 0)
      return (
        <div className="space-y-4">
          <p className="rounded-2xl bg-muted p-4 text-[15px] leading-relaxed text-ink-2">서버에 있는 팀별보고서가 없어요.</p>
          <Button variant="secondary" className="w-full" onClick={onClose}>
            닫기
          </Button>
        </div>
      )
    return (
      <div className="space-y-4">
        <p className="text-[14px] leading-relaxed text-ink-2">
          고른 해의 팀별보고서를 ZIP 파일로 받아요. 받은 ZIP은 네이버 MYBOX·구글 드라이브 같은 곳에 따로 저장해 두고, 그다음 서버에서 지워 보관함을 비워요.
        </p>
        <fieldset>
          <legend className="mb-2 text-[14px] font-bold">어느 해 보고서를 따로 저장할까요?</legend>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {years.map((y) => {
              const on = picked.has(y.year)
              return (
                <li key={y.year}>
                  <label className="flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-hover">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-brand"
                      checked={on}
                      onChange={(e) =>
                        setPicked((cur) => {
                          const next = new Set(cur)
                          if (e.target.checked) next.add(y.year)
                          else next.delete(y.year)
                          return next
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 text-[15px] font-semibold">{y.year > 0 ? `${y.year}년` : '날짜 모름'}</span>
                    <span className="tabular shrink-0 text-[14px] text-ink-2">
                      {y.count}개 · {mbLabel(y.bytes)}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>
        <p className="tabular text-[14px] text-ink-2">
          고른 보고서 <b className="font-bold text-ink">{chosen.length}개</b> · {mbLabel(chosenBytes)}
          {partCount > 1 && ` → ZIP ${partCount}개로 나눠 받아요`}
        </p>
        <p className="flex items-start gap-1.5 text-[13px] leading-relaxed text-ink-3">
          <Icon name="download" size={14} className="mt-[3px] shrink-0" />
          컴퓨터에서 하면 편해요. 휴대폰은 큰 파일을 받다가 멈출 수 있어요.
        </p>
        <Button size="lg" icon="download" className="w-full" disabled={chosen.length === 0} onClick={start}>
          내려받기 시작
        </Button>
      </div>
    )
  }

  // 받기 · 지우기
  const purging = stage.step === 'purging'
  return (
    <div className="space-y-4">
      <ol className="space-y-2">
        {parts.map((p, i) => (
          <li key={i} className="rounded-2xl border border-line p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-[15px] font-bold">
                {parts.length > 1 ? `${i + 1}번 묶음` : 'ZIP 파일'}
                <span className="tabular ml-1.5 text-[13px] font-medium text-ink-3">
                  보고서 {p.files.length}개 · {mbLabel(p.files.reduce((n, f) => n + Math.max(0, f.sizeBytes || 0), 0))}
                </span>
              </p>
              {p.status === 'saved' && (
                <span className="inline-flex items-center gap-1 text-[13px] font-bold text-ok">
                  <Icon name="check" size={15} /> 받음
                </span>
              )}
            </div>
            {p.status === 'wait' && <p className="mt-1.5 text-[13px] text-ink-3">앞 묶음을 받으면 이어서 만들어요.</p>}
            {p.status === 'working' && (
              <p className="mt-1.5 text-[14px] font-semibold text-ink-2" role="status" aria-live="polite">
                보고서를 받는 중… <span className="tabular">{p.done} / {p.files.length}</span>
              </p>
            )}
            {p.status === 'ready' && p.blob && (
              <ReadyActions
                blob={p.blob}
                name={zipName(chosenYears, i, total)}
                label={total > 1 ? `${i + 1}번 ZIP 받기` : 'ZIP 받기'}
                onSave={() => save(i)}
                onShare={() => void share(i)}
              />
            )}
            {p.status === 'error' && (
              <div className="mt-2 space-y-2">
                <p className="text-[14px] font-semibold text-danger">{p.message}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="undo"
                    disabled={busy || parts.some((x) => x.status === 'ready')}
                    onClick={() => void prepare(i, p.files, total)}
                  >
                    다시 만들기
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => skip(i)}>
                    건너뛰기
                  </Button>
                </div>
              </div>
            )}
            {p.status === 'skipped' && (
              <p className="mt-1 text-[13px] text-ink-3">건너뛰었어요. 이 묶음의 보고서 {p.files.length}개는 서버에 그대로 남겨요.</p>
            )}
            {p.status === 'saved' && (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
                <p className="min-w-0 text-[13px] text-ink-3">
                  {zipName(chosenYears, i, total)}
                  {p.missed.length > 0 && <span className="text-danger"> · 받지 못한 {p.missed.length}개는 빠졌어요</span>}
                </p>
                <button
                  type="button"
                  disabled={busy || purging || parts.some((x) => x.status === 'ready')}
                  onClick={() => void prepare(i, p.files, total)}
                  className="relative h-8 rounded-full px-1 text-[13px] font-medium text-ink-3 underline underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:text-ink disabled:opacity-50"
                >
                  다시 받기
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>

      {allSaved ? (
        <div className="space-y-3 rounded-2xl border border-danger-line bg-danger-soft/50 p-4">
          <p className="text-[15px] leading-relaxed font-semibold">
            ZIP 파일을 열어서 보고서가 잘 들어 있는지 확인하고, 네이버 MYBOX·구글 드라이브 같은 곳에 따로 저장해 주세요.
          </p>
          {missedCount > 0 && (
            <p className="text-[14px] leading-relaxed text-ink-2">받지 못한 보고서 {missedCount}개는 지우지 않고 서버에 남겨요.</p>
          )}
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
              checked={stored}
              disabled={purging}
              onChange={(e) => setStored(e.target.checked)}
            />
            <span className="text-[15px] leading-relaxed">ZIP 파일을 다 받아서 따로 저장했어요</span>
          </label>
          <Button
            variant="danger"
            icon="trash"
            className="w-full"
            disabled={!stored || purging || purgeIds.length === 0}
            onClick={() => (hasPin ? setAskPurge(true) : setAskPin(true))}
          >
            {purging ? '서버에서 지우는 중…' : `서버에서 지우기 (${purgeIds.length}개)`}
          </Button>
          <p className="text-[13px] leading-relaxed text-ink-3">지우면 앱에서는 더 볼 수 없어요. 보고서 담당 비밀번호가 필요해요.</p>
        </div>
      ) : allDone ? (
        <p className="rounded-2xl bg-muted p-4 text-[14px] leading-relaxed text-ink-2">받은 보고서가 없어서 서버에서 지울 것이 없어요.</p>
      ) : (
        <p className="text-[13px] leading-relaxed text-ink-3">
          묶음을 다 받으면 서버에서 지울 수 있어요. 창을 닫으면 서버의 보고서는 그대로 남아요.
        </p>
      )}

      <PinSheet
        open={askPin}
        title="서버에서 지우기"
        message="따로 저장한 팀별보고서를 서버에서 지우려면 보고서 담당 비밀번호를 넣어 주세요."
        confirmLabel="다음"
        onClose={() => setAskPin(false)}
        next={{
          message: `팀별보고서 ${purgeIds.length}개를 서버에서 지울까요? 지우면 앱에서는 더 볼 수 없어요.`,
          confirmLabel: '지우기',
          danger: true,
          onConfirm: () => void purge(),
        }}
      />
      <Confirm
        open={askPurge}
        title="서버에서 지우기"
        message={`팀별보고서 ${purgeIds.length}개를 서버에서 지울까요? 지우면 앱에서는 더 볼 수 없어요.`}
        confirmLabel="지우기"
        danger
        onClose={() => setAskPurge(false)}
        onConfirm={() => void purge()}
      />
    </div>
  )
}

/** 다 만든 묶음: [ZIP 받기] (+ 휴대폰이면 [공유·파일에 저장]) */
function ReadyActions({ blob, name, label, onSave, onShare }: { blob: Blob; name: string; label: string; onSave: () => void; onShare: () => void }) {
  const shareable = useMemo(() => canShareFile(new File([blob], name, { type: 'application/zip' })), [blob, name])
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      <Button icon="download" className="min-w-[10rem] flex-1" onClick={onSave}>
        {label}
      </Button>
      {shareable && (
        <Button variant="secondary" icon="share" className="min-w-[10rem] flex-1" onClick={onShare}>
          공유·파일에 저장
        </Button>
      )}
    </div>
  )
}
