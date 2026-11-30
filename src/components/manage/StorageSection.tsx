import { useCallback, useEffect, useRef, useState } from 'react'
import type { StorageDetail } from '../../lib/types'
import { mbLabel, storageLevel, storagePercent } from '../../lib/storage'
import { uploadStamp } from '../../lib/teams'
import { useStore } from '../../store'
import { Button, Card, Icon } from '../ui'
import { handleReportAuthError, koreanMessage } from '../groupReport/useGroupReports'
import { SectionTitle } from './parts'
import { TeamArchiveSheet } from './TeamArchiveSheet'

/**
 * 관리 탭의 보관함 카드: 보고서 파일이 쓰는 저장 공간 (Supabase 무료 1GB).
 * - 목장보고서는 2주가 지나면 파일을 지우고 '냈다'는 기록만 남아서 거의 늘지 않아요
 * - 팀별보고서는 계속 쌓여요. 기준치(700MB)가 넘으면 알리고, 900MB 가 되면 팀별보고서 새로 올리기를 막아요
 *   (목장보고서는 작고 2주 뒤 지워져서 950MB 까지는 낼 수 있어요)
 * - [팀별보고서 따로 저장하기]: ZIP 으로 받아 따로 저장하고 서버에서 비워요 (보고서 담당)
 */
export function StorageSection() {
  const backend = useStore((s) => s.backend)
  const [detail, setDetail] = useState<StorageDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const asked = useRef(0)

  const load = useCallback(async () => {
    const my = ++asked.current
    try {
      const d = await backend.fetchStorageUsage()
      if (my !== asked.current) return
      setDetail(d)
      setError(null)
    } catch (e) {
      console.error(e)
      if (handleReportAuthError(e) || my !== asked.current) return
      setError(koreanMessage(e, '보관함 사용량을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'))
    }
  }, [backend])

  useEffect(() => {
    void load()
    // 다른 기기에서 올리거나 지우면 다시 받아요 (1초 모아서)
    let t: ReturnType<typeof setTimeout> | null = null
    const unsub = backend.subscribe((scope) => {
      if ((scope !== 'teams' && scope !== 'reports') || t) return
      t = setTimeout(() => {
        t = null
        void load()
      }, 1_000)
    })
    return () => {
      unsub()
      if (t) clearTimeout(t)
    }
  }, [backend, load])

  const level = storageLevel(detail)
  const pct = detail ? storagePercent(detail) : 0
  const bar = level === 'full' ? 'bg-danger' : level === 'warn' ? 'bg-accent' : 'bg-brand'
  const mark = (bytes: number) => (detail && detail.totalBytes > 0 ? `${Math.min(100, (bytes / detail.totalBytes) * 100)}%` : '0%')
  const last = detail?.archives[0] ?? null

  return (
    <section className="mt-10" aria-labelledby="storage-title">
      <SectionTitle>
        <span id="storage-title">보관함</span>
      </SectionTitle>
      <Card className="p-5">
        {error && !detail ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-[15px] font-semibold text-danger">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              다시 시도
            </Button>
          </div>
        ) : !detail ? (
          <p className="py-2 text-[14px] text-ink-3">보관함 사용량을 불러오는 중…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-[15px] font-bold">보고서 파일 저장 공간</p>
              <p className="tabular text-[15px] font-bold">
                {mbLabel(detail.usedBytes)} <span className="font-medium text-ink-3">/ {mbLabel(detail.totalBytes)}</span>
                <span className="ml-1.5 text-[13px] font-semibold text-ink-2">{pct}%</span>
              </p>
            </div>
            <div
              className="relative mt-2.5 h-3 overflow-hidden rounded-full bg-muted"
              role="meter"
              aria-label="보관함 사용량"
              aria-valuemin={0}
              aria-valuemax={detail.totalBytes}
              aria-valuenow={Math.min(detail.usedBytes, detail.totalBytes)}
              aria-valuetext={`${mbLabel(detail.usedBytes)} / ${mbLabel(detail.totalBytes)} (${pct}%)`}
            >
              <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct > 0 ? 1.5 : 0, pct)}%` }} />
              {/* 기준치(700MB)·막는 선(900MB) */}
              <span className="absolute inset-y-0 w-0.5 bg-ink-3/60" style={{ left: mark(detail.warnBytes) }} aria-hidden="true" />
              <span className="absolute inset-y-0 w-0.5 bg-danger/70" style={{ left: mark(detail.fullBytes) }} aria-hidden="true" />
            </div>
            <p className="tabular mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-ink-3">
              <span>기준치 {mbLabel(detail.warnBytes)}</span>
              <span>{mbLabel(detail.fullBytes)}부터 팀별보고서 막음</span>
            </p>

            {level !== 'ok' && (
              <p
                className={`mt-3 flex items-start gap-2 rounded-2xl p-3 text-[14px] leading-relaxed font-semibold ${
                  level === 'full' ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-accent-soft-ink'
                }`}
                role={level === 'full' ? 'alert' : 'status'}
              >
                <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
                {level === 'full'
                  ? '보관함이 다 차서 팀별보고서를 새로 올릴 수 없어요. 곧 목장보고서도 막혀요. 팀별보고서를 따로 저장하고 서버에서 비워 주세요.'
                  : '기준치를 넘었어요. 팀별보고서를 따로 저장하고 서버에서 비워 주세요.'}
              </p>
            )}

            <dl className="mt-3 divide-y divide-line text-[14px]">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-ink-2">팀별보고서</dt>
                <dd className="tabular font-semibold">
                  {detail.teamCount}개 · {mbLabel(detail.teamBytes)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 py-2">
                <dt className="text-ink-2">
                  목장보고서
                  <span className="block text-[12px] text-ink-3">2주가 지나면 파일은 지우고 제출 기록만 남겨요</span>
                </dt>
                <dd className="tabular shrink-0 font-semibold">
                  {detail.reportCount}개 · {mbLabel(detail.reportBytes)}
                </dd>
              </div>
            </dl>

            <Button variant={level === 'ok' ? 'secondary' : 'primary'} icon="download" className="mt-3 w-full" onClick={() => setOpen(true)}>
              팀별보고서 따로 저장하고 비우기
            </Button>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              {last
                ? `마지막 정리: ${uploadStamp(last.archivedAt)} · 보고서 ${last.count}개. `
                : ''}
              기준치를 넘으면 팀별보고서 화면에도 알려요. 무료 1GB를 넘으면 앱 전체가 멈출 수 있어서 {mbLabel(detail.fullBytes)}부터 미리 막아요.
            </p>
          </>
        )}
      </Card>
      {open && (
        <TeamArchiveSheet
          onClose={() => setOpen(false)}
          onDone={() => void load()}
        />
      )}
    </section>
  )
}
