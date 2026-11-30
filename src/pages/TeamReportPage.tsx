import { useEffect, useMemo, useRef, useState } from 'react'
import type { StorageUsage, TeamArchive, TeamFile, TeamId } from '../lib/types'
import { TEAMS, isTeamId, teamName, uploadStamp, uploadTime } from '../lib/teams'
import { mbLabel, storageLevel, storagePercent } from '../lib/storage'
import { useStore } from '../store'
import { Button, Card, Confirm, Empty, Icon, PageHeader, Segmented, Sheet } from '../components/ui'
import { ReportSectionTabs } from '../components/AttendSectionTabs'
import { useTeamReports } from '../components/teamReport/useTeamReports'
import { useUploadFlow } from '../components/groupReport/useUploadFlow'
import { FlowView } from '../components/groupReport/UploadFlowView'
import { PinSheet } from '../components/groupReport/PinSheet'
import { openPdfNow, usePdfUrl } from '../components/groupReport/ReportUrl'
import { useGroupReports } from '../components/groupReport/useGroupReports'
import { sizeLabel } from '../components/groupReport/format'

/** 화면 아래에 붙는 막대 (목장보고서의 '마감하기' 막대와 같은 자리·모양) */
const BAR =
  'kb-hide sticky bottom-[calc(65px+env(safe-area-inset-bottom))] z-10 mt-4 mr-[calc(-1*max(1rem,env(safe-area-inset-right)))] ml-[calc(-1*max(1rem,env(safe-area-inset-left)))] flex gap-2.5 border-t border-line bg-bg/95 py-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] backdrop-blur-xl md:pointer-events-none md:bottom-6 md:mx-0 md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none'

/** 마지막으로 본 팀 (이 기기에만 기억해요) */
const TEAM_PICK_KEY = 'am-attendance:team-pick'

function savedTeam(): TeamId {
  try {
    const v = localStorage.getItem(TEAM_PICK_KEY)
    if (isTeamId(v)) return v
  } catch {
    /* 기억 못 해도 첫 팀부터 */
  }
  return TEAMS[0].id
}

function saveTeam(id: TeamId) {
  try {
    localStorage.setItem(TEAM_PICK_KEY, id)
  } catch {
    /* 기억 못 해도 괜찮아요 */
  }
}

const teamUrl = (id: string) => useStore.getState().backend.teamFileUrl(id)

/** 이미 지워진 보고서를 열려고 했을 때의 오류인지 */
function isGone(e: unknown): boolean {
  const x = e as { kind?: string; code?: string } | null
  return x?.kind === 'conflict' && x.code === 'not_found'
}

/**
 * 팀별보고서 탭: 팀(예배·미디어·전도·새가족·절기)을 고르면 그 팀이 올린 보고서가 최신순으로 보여요.
 * 한글·워드·PDF·사진을 고르면 이 기기에서 PDF로 바꿔 올려요. 로그인한 사람은 누구나 볼 수 있어요
 */
export function TeamReportPage() {
  const mode = useStore((s) => s.backend.mode)
  const files = useTeamReports((s) => s.files)
  const status = useTeamReports((s) => s.status)
  const error = useTeamReports((s) => s.error)
  const storage = useTeamReports((s) => s.storage)
  const archives = useTeamReports((s) => s.archives)
  const setTab = useStore((s) => s.setTab)
  const level = storageLevel(storage)
  const [team, setTeam] = useState<TeamId>(savedTeam)
  const [openId, setOpenId] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  /** 파일을 고를 때의 팀 (올리는 동안 다른 팀을 골라도 고른 팀에 올라가게) */
  const pickTeam = useRef<TeamId>(team)

  // 화면이 보이는 동안: 실시간 알림 + 30초 새로고침
  useEffect(() => useTeamReports.getState().start(), [])
  useEffect(() => {
    void useTeamReports.getState().load()
  }, [])

  const flow = useUploadFlow(
    (r) => useTeamReports.getState().upload(pickTeam.current, r.pdf, r.fileName, r.pages),
    `${teamName(pickTeam.current)} 보고서를 올렸어요`,
    () => undefined,
  )

  const counts = useMemo(() => {
    const m = new Map<TeamId, number>()
    for (const f of files) m.set(f.team, (m.get(f.team) ?? 0) + 1)
    return m
  }, [files])
  const list = useMemo(() => files.filter((f) => f.team === team), [files, team])
  const open = openId ? (files.find((f) => f.id === openId) ?? null) : null
  const deletingOpen = useTeamReports((s) => openId !== null && s.deleting.includes(openId))
  // 다른 기기에서 지워져 목록에서 빠졌으면 그 창은 닫아요 (이 기기에서 지우는 중이면 끝날 때까지 둬요)
  useEffect(() => {
    if (openId && status === 'ready' && !open && !deletingOpen) setOpenId(null)
  }, [openId, open, deletingOpen, status])
  /** 그 보고서의 창만 닫기 (늦게 끝난 지우기가 그사이 연 다른 보고서 창을 닫지 않게) */
  const closeFile = (id: string) => setOpenId((cur) => (cur === id ? null : cur))

  const choose = (id: TeamId) => {
    setTeam(id)
    saveTeam(id)
  }
  const pick = () => {
    pickTeam.current = team
    input.current?.click()
  }
  const name = teamName(team)
  const ready = status === 'ready'
  const archived = useMemo(() => archivedFor(archives, team), [archives, team])

  return (
    <div className="anim-fade">
      <PageHeader title="팀별보고서" nav={<ReportSectionTabs />} sub={mode === 'local' ? '체험 모드: 올린 파일은 이 기기에만 있어요' : undefined}>
        <div role="group" aria-label="팀 고르기">
          <Segmented<TeamId>
            value={team}
            onChange={choose}
            options={TEAMS.map((t) => ({ value: t.id, label: t.short }))}
            // 휴대폰(320px)에서도 다섯 칸이 한 줄에 같은 너비로 들어가게 칸 안 여백을 줄여요
            className="w-full *:min-w-0 *:px-1 md:max-w-xl"
          />
        </div>
      </PageHeader>

      {error?.setup && (
        <div className="mb-3 rounded-[var(--radius-card)] border border-accent bg-accent-soft p-4" role="alert">
          <p className="font-bold text-accent-soft-ink">팀별보고서를 쓰려면 서버 설정을 새로 해야 해요</p>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{error.message}</p>
        </div>
      )}
      {error && !error.setup && (
        <Card className="mb-3 flex items-center gap-3 p-4" role="alert">
          <p className="min-w-0 flex-1 text-[15px] font-semibold text-danger">{error.message}</p>
          <Button variant="secondary" size="sm" onClick={() => void useTeamReports.getState().load()}>
            다시 시도
          </Button>
        </Card>
      )}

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

      {ready && storage && level !== 'ok' && (
        <StorageBanner
          usage={storage}
          onManage={() => {
            setTab('manage')
            // 관리 탭이 그려진 뒤 보관함 카드로 내려가요
            setTimeout(() => document.getElementById('storage-title')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120)
          }}
        />
      )}

      {!ready ? (
        status !== 'error' && <p className="py-10 text-center text-[14px] text-ink-3">팀별보고서를 불러오는 중…</p>
      ) : (
        <section aria-labelledby="team-title">
          <h2 id="team-title" className="mb-2.5 flex items-baseline gap-2 px-0.5 text-[16px] font-bold">
            {name} 보고서
            <span className="tabular text-[14px] font-medium text-ink-3">{counts.get(team) ?? 0}개</span>
          </h2>
          {list.length === 0 ? (
            <Card>
              {archived ? (
                <Empty title={`지금 서버에 있는 ${name} 보고서가 없어요`}>새 보고서는 아래 '보고서 올리기'로 올려 주세요.</Empty>
              ) : (
                <Empty title={`아직 ${name}이 올린 보고서가 없어요`}>아래 '보고서 올리기'를 눌러 첫 보고서를 올려 주세요.</Empty>
              )}
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-line">
                {list.map((f) => (
                  <li key={f.id}>
                    <FileRow file={f} onOpen={() => setOpenId(f.id)} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {archived && (
            <p className="mt-3 flex items-start gap-1.5 rounded-2xl bg-muted px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-2">
              <Icon name="archive" size={15} className="mt-[3px] shrink-0 text-ink-3" />
              <span>
                예전 {name} 보고서 {archived.count}개는 보고서 담당이 내려받아 따로 저장했어요 ({uploadStamp(archived.at)} 정리). 필요하면 보고서 담당에게 말해 주세요.
              </span>
            </p>
          )}
          <p className="mt-3 px-1 text-[13px] leading-relaxed text-ink-3">
            한글(hwp·hwpx), 워드(docx), PDF, 사진을 고르면 이 휴대폰에서 PDF로 바꿔서 올려요. 올린 보고서는 지우기 전까지 남아요. 보관함이 차면 보고서 담당이 모아서
            따로 저장하고 서버에서 비워요.
          </p>
          <p className="mt-1.5 flex items-start gap-1.5 px-1 text-[13px] leading-relaxed text-ink-3">
            <Icon name="users" size={14} className="mt-[3px] shrink-0" />
            <span>올린 보고서는 앱에 들어온 사람 누구나 볼 수 있어요. 지우기는 올린 사람(올린 휴대폰)이나 보고서 담당만 할 수 있어요.</span>
          </p>
        </section>
      )}

      {ready && (
        <div className={BAR}>
          <Button icon="folder" className="pointer-events-auto flex-1 md:min-w-64 md:flex-none" onClick={pick} disabled={level === 'full'}>
            {level === 'full' ? '보관함이 차서 올릴 수 없어요' : `${name} 보고서 올리기`}
          </Button>
        </div>
      )}

      {/* 올리는 흐름 (바꾸는 중 → 미리 보기 → 올리기) */}
      <Sheet open={flow.state.step !== 'idle'} onClose={flow.reset} title={`${teamName(pickTeam.current)} 보고서 올리기`}>
        {flow.state.step !== 'idle' && (
          <FlowView
            state={flow.state}
            closed={false}
            submitLabel="이대로 올리기"
            onSubmit={() => void flow.submit()}
            onRepick={() => input.current?.click()}
            onCancel={flow.reset}
            onClose={flow.reset}
          />
        )}
      </Sheet>

      <FileSheet open={openId !== null} keep={deletingOpen} file={open} onClose={() => setOpenId(null)} onDone={closeFile} />
    </div>
  )
}

/** 그 팀의 '따로 저장하고 지운' 보고서 수와 가장 최근에 정리한 때 (없으면 null) */
function archivedFor(archives: TeamArchive[], team: TeamId): { count: number; at: string } | null {
  let count = 0
  let at = ''
  for (const a of archives) {
    const n = a.teams[team] ?? 0
    if (n <= 0) continue
    count += n
    if (a.archivedAt > at) at = a.archivedAt
  }
  return count > 0 ? { count, at } : null
}

/** 보관함이 기준치(700MB)를 넘었거나 다 찼을 때 (모두에게 보여요. 비우기는 보고서 담당이 관리 탭에서) */
function StorageBanner({ usage, onManage }: { usage: StorageUsage; onManage: () => void }) {
  const full = storageLevel(usage) === 'full'
  return (
    <div
      className={`mb-3 flex items-start gap-3 rounded-[var(--radius-card)] border p-4 ${full ? 'border-danger-line bg-danger-soft' : 'border-accent bg-accent-soft'}`}
      role={full ? 'alert' : 'status'}
    >
      <Icon name="alert" size={20} className={`mt-0.5 shrink-0 ${full ? 'text-danger' : 'text-accent-soft-ink'}`} />
      <div className="min-w-0 flex-1">
        <p className={`text-[15px] font-bold ${full ? 'text-danger' : 'text-accent-soft-ink'}`}>
          {full ? '보관함이 다 차서 지금은 올릴 수 없어요' : '보관함이 기준치를 넘었어요'}
          <span className="tabular ml-1.5 text-[13px] font-semibold text-ink-2">
            {mbLabel(usage.usedBytes)} / {mbLabel(usage.totalBytes)} ({storagePercent(usage)}%)
          </span>
        </p>
        <p className="mt-1 text-[14px] leading-relaxed text-ink-2">
          보고서 담당이 관리 탭의 '보관함'에서 팀별보고서를 내려받아 따로 저장하고, 서버에서 비워 주세요.
        </p>
        <Button variant="secondary" size="sm" className="mt-2.5" icon="settings" onClick={onManage}>
          관리 탭으로 가기
        </Button>
      </div>
    </div>
  )
}

/** 목록 한 줄: 파일 이름 · 올린 날(27.01.01) · 쪽수. 누르면 보고서 창 */
function FileRow({ file, onOpen }: { file: TeamFile; onOpen: () => void }) {
  const stamp = uploadStamp(file.uploadedAt)
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 px-3.5 py-3 text-left transition hover:bg-hover active:bg-muted"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
        <Icon name="doc" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{file.fileName}</span>
        <span className="tabular mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-2">
          <span className="font-semibold text-ink">{stamp}</span>
          {file.pages > 0 && <span>· {file.pages}쪽</span>}
          {file.mine && <span className="text-brand-ink">· 내가 올림</span>}
        </span>
      </span>
      <Icon name="chevronRight" size={18} className="shrink-0 text-ink-3" />
    </button>
  )
}

/**
 * 보고서 하나의 창: 파일 정보 + [PDF 보기] (+ 올린 기기면 [삭제], 아니면 작은 '담당 비밀번호로 지우기').
 * 이 기기에서 지우는 동안(keep) 목록에서 먼저 빠져도 창은 그대로 두고('지우는 중…'), 다 지우면 닫아요.
 * 실패하면 창이 그대로 남아요. onDone(id): 다 끝난 뒤 그 보고서의 창만 닫기
 */
function FileSheet({
  open,
  keep,
  file,
  onClose,
  onDone,
}: {
  open: boolean
  keep: boolean
  file: TeamFile | null
  onClose: () => void
  onDone: (id: string) => void
}) {
  // 지우는 동안 목록에서 빠져도 창이 갑자기 비지 않게 마지막 파일을 들고 있어요
  const [shown, setShown] = useState<TeamFile | null>(file)
  useEffect(() => {
    if (file) setShown(file)
  }, [file])
  const f = file ?? (open && keep ? shown : null)
  return (
    <Sheet open={open && f !== null} onClose={onClose} title={f ? `${teamName(f.team)} 보고서` : undefined}>
      {f && <FileSheetBody key={f.id} file={f} onDone={() => onDone(f.id)} />}
    </Sheet>
  )
}

function FileSheetBody({ file, onDone }: { file: TeamFile; onDone: () => void }) {
  const url = usePdfUrl(file.id, teamUrl)
  const hasPin = useGroupReports((s) => s.hasPin)
  const [askDelete, setAskDelete] = useState(false)
  const [askPin, setAskPin] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const time = uploadTime(file.uploadedAt)
  const size = sizeLabel(file.sizeBytes)

  const del = async () => {
    if (deleting) return
    setDeleting(true)
    const ok = await useTeamReports.getState().remove(file.id, !file.mine)
    setDeleting(false)
    if (ok) {
      useStore.getState().toast('보고서를 지웠어요', 'info')
      onDone()
    }
  }

  const openNow = async () => {
    const e = await openPdfNow(() => teamUrl(file.id))
    if (isGone(e)) {
      useTeamReports.getState().gone(file.id)
      onDone()
    }
  }

  const look =
    'inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgb(10_114_180/0.25)] transition hover:bg-brand-deep active:bg-brand-deep'

  return (
    <>
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-hover p-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
          <Icon name="doc" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{file.fileName}</p>
          <p className="tabular mt-0.5 text-[13px] text-ink-2">
            {file.pages > 0 ? `${file.pages}쪽 PDF` : 'PDF'}
            {size && ` · ${size}`}
          </p>
          <p className="tabular mt-0.5 flex flex-wrap gap-x-1.5 text-[13px] text-ink-3">
            <span>
              {uploadStamp(file.uploadedAt)}
              {time && ` · ${time}`} 올림
            </span>
            {file.mine && <span className="text-brand-ink">· 내가 올림</span>}
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {url ? (
          <a href={url} target="_blank" rel="noopener" className={look}>
            <Icon name="doc" size={18} />
            PDF 보기
          </a>
        ) : (
          <button type="button" className={look} onClick={() => void openNow()}>
            <Icon name="doc" size={18} />
            PDF 보기
          </button>
        )}
        {file.mine && (
          <Button variant="secondary" className="w-full text-danger" icon="trash" onClick={() => setAskDelete(true)} disabled={deleting}>
            {deleting ? '지우는 중…' : '삭제'}
          </Button>
        )}
      </div>
      {!file.mine && (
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
      <PinSheet
        open={askPin}
        title="담당 비밀번호로 지우기"
        message="다른 기기에서 올린 보고서예요. 보고서 담당 비밀번호를 넣으면 지울 수 있어요."
        confirmLabel="다음"
        onClose={() => setAskPin(false)}
        // 비밀번호가 맞으면 같은 창에서 바로 확인 단계로
        next={{
          message: `'${file.fileName}' 보고서를 지울까요? 지우면 되돌릴 수 없어요.`,
          confirmLabel: '지우기',
          danger: true,
          onConfirm: () => void del(),
        }}
      />
      <Confirm
        open={askDelete}
        title="보고서 지우기"
        message={`'${file.fileName}' 보고서를 지울까요? 지우면 되돌릴 수 없어요.`}
        confirmLabel="지우기"
        danger
        onClose={() => setAskDelete(false)}
        onConfirm={() => void del()}
      />
    </>
  )
}
