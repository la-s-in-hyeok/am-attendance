import { create } from 'zustand'
import type { StorageUsage, TeamArchive, TeamFile, TeamId } from '../../lib/types'
import { useStore } from '../../store'
import { handleReportAuthError, isPinError, koreanMessage, useGroupReports, type UploadOutcome } from '../groupReport/useGroupReports'

/*
 * 팀별보고서 데이터 (이 화면만 쓰는 작은 저장소).
 * - 모든 팀의 목록을 한 번에 받아요 (최신순). 팀은 화면에서 골라 보여 줘요.
 * - 다른 기기에서 바뀌면(backend.subscribe 'teams') 1초 모아서 한 번, 화면이 보이는 동안 30초마다,
 *   앱으로 돌아올 때도 새로 받아요.
 * - 담당으로 지우기는 목장보고서 화면과 같은 '보고서 담당 비밀번호'를 써요 (useGroupReports 가 기억해요).
 * - 목록과 함께 보관함 사용량(기준치 알림용)과 '따로 저장하고 지운 기록'도 받아요.
 */

export type TeamStatus = 'idle' | 'loading' | 'ready' | 'error'

interface TeamState {
  files: TeamFile[]
  /** 보관함 사용량 (예전 서버라 모르면 null) */
  storage: StorageUsage | null
  /** 따로 저장하고 서버에서 지운 기록 (최근 것부터) */
  archives: TeamArchive[]
  /** 이 기기에서 지우는 중인 보고서 id (그동안 그 창을 열어 둬요) */
  deleting: string[]
  status: TeamStatus
  error: { message: string; setup: boolean } | null

  load(): Promise<void>
  /** 조용히 새로 받기 (실패해도 알리지 않아요) */
  refresh(): Promise<void>
  /** 화면이 보이는 동안: 실시간 알림 + 30초 새로고침. 반환값은 정리 함수 */
  start(): () => void
  upload(team: TeamId, pdf: Uint8Array, fileName: string, pages: number): Promise<UploadOutcome>
  /** 지우기. asAdmin 이면 기억해 둔 담당 비밀번호로 (다른 기기가 올린 것) */
  remove(id: string, asAdmin?: boolean): Promise<boolean>
  /** 이미 지워진 보고서를 열려고 했을 때: 목록에서 빼고 새로 받아요 */
  gone(id: string): void
  reset(): void
}

const GATHER_MS = 1_000
const POLL_MS = 30_000

function errKind(e: unknown): string | undefined {
  return (e as { kind?: string } | null)?.kind
}

function failToast(e: unknown, fallback: string) {
  console.error(e)
  if (handleReportAuthError(e)) return
  useStore.getState().toast(koreanMessage(e, fallback), 'error')
}

/** 최신순 (같은 시각이면 id 순) */
function newestFirst(list: TeamFile[]): TeamFile[] {
  return [...list].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt) || a.id.localeCompare(b.id))
}

export const useTeamReports = create<TeamState>((set, get) => {
  /** 이 기기에서 목록을 바꾼 횟수 (받아 오는 사이 바뀌었으면 받은 것으로 덮지 않아요) */
  let changes = 0
  /** 서버로 보내는 중인 저장 수 */
  let writes = 0
  /** 저장이 끝나면 다시 받기 */
  let deferred = false
  /** 로그아웃으로 비울 때마다 올라가요 (그 전에 시작한 받아 오기는 버려요) */
  let epoch = 0
  let loading: Promise<void> | null = null
  let gatherTimer: ReturnType<typeof setTimeout> | null = null

  const backend = () => useStore.getState().backend

  const begin = () => {
    changes++
    writes++
  }
  /** 저장 끝 (로그아웃으로 비운 뒤에 끝난 예전 작업이면 아무것도 안 해요) */
  const settle = (startEpoch: number) => {
    if (startEpoch !== epoch) return
    writes = Math.max(0, writes - 1)
    if (writes > 0 || !deferred) return
    deferred = false
    void get().refresh()
  }

  const fetchInto = async () => {
    const start = changes
    const startEpoch = epoch
    const { files, storage, archives } = await backend().fetchTeamFiles()
    if (!useStore.getState().authed || startEpoch !== epoch) return
    // 보관함 사용량·기록은 이 기기의 저장과 상관없이 늘 새것으로
    set({ storage, archives })
    if (start !== changes || writes > 0) {
      // 받는 사이 이 기기에서 바꿨어요: 받은 것은 버리고, 저장이 끝나면 다시 받아요
      if (writes > 0) deferred = true
      else setTimeout(() => void get().refresh(), 0)
      return
    }
    set({ files: newestFirst(files), status: 'ready', error: null })
  }

  return {
    files: [],
    storage: null,
    archives: [],
    deleting: [],
    status: 'idle',
    error: null,

    async load() {
      if (!useStore.getState().authed) return
      if (get().status === 'ready') return get().refresh()
      if (loading) return loading
      set({ status: 'loading', error: null })
      const my = epoch
      const run = (async () => {
        try {
          await fetchInto()
        } catch (e) {
          console.error(e)
          // 로그아웃 전에 시작한 불러오기면 새 화면에 오류를 띄우지 않아요
          if (my !== epoch || handleReportAuthError(e)) return
          set({
            status: 'error',
            error: { message: koreanMessage(e, '팀별보고서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'), setup: errKind(e) === 'setup' },
          })
        } finally {
          // 로그아웃 뒤 새로 시작한 불러오기의 표시는 건드리지 않아요
          if (my === epoch) loading = null
        }
      })()
      loading = run
      return run
    },

    async refresh() {
      if (!useStore.getState().authed) return
      if (get().status !== 'ready') return get().load()
      if (writes > 0) {
        deferred = true
        return
      }
      const my = epoch
      try {
        await fetchInto()
      } catch (e) {
        // 새로고침 실패는 조용히 (30초 뒤 다시). 비밀번호가 바뀐 것만 알려요 (로그아웃 전에 시작한 것은 무시)
        console.error(e)
        if (my === epoch) handleReportAuthError(e)
      }
    },

    start() {
      const unsub = backend().subscribe((scope) => {
        if (scope !== 'teams' || gatherTimer) return
        gatherTimer = setTimeout(() => {
          gatherTimer = null
          void get().refresh()
        }, GATHER_MS)
      })
      const poll = setInterval(() => {
        if (document.visibilityState === 'visible') void get().refresh()
      }, POLL_MS)
      const onVisible = () => {
        if (document.visibilityState === 'visible') void get().refresh()
      }
      document.addEventListener('visibilitychange', onVisible)
      return () => {
        unsub()
        clearInterval(poll)
        document.removeEventListener('visibilitychange', onVisible)
        if (gatherTimer) clearTimeout(gatherTimer)
        gatherTimer = null
      }
    },

    async upload(team, pdf, fileName, pages) {
      const my = epoch
      begin()
      try {
        const file = await backend().uploadTeamFile(team, pdf, fileName, pages)
        if (my !== epoch) return 'ok'
        changes++
        if (file.id) set({ files: newestFirst([file, ...get().files.filter((f) => f.id !== file.id)]) })
        // 서버의 올린 시각·순서로 맞춰요
        deferred = true
        return 'ok'
      } catch (e) {
        if (my !== epoch) return 'fail'
        // 시간 초과처럼 결과를 모를 때는 서버에 들어갔을 수 있어요: 끝나면 서버 것을 다시 받아요
        deferred = true
        failToast(e, '보고서를 올리지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.')
        return 'fail'
      } finally {
        settle(my)
      }
    },

    async remove(id, asAdmin) {
      const reports = useGroupReports.getState()
      const pin = asAdmin ? reports.pinNow() : null
      if (asAdmin && !pin) {
        // 그사이 담당 비밀번호를 잊었어요 (다른 기기에서 바뀜 등)
        useStore.getState().toast('담당 비밀번호를 다시 넣어 주세요', 'error')
        return false
      }
      const my = epoch
      const removed = get().files.find((f) => f.id === id) ?? null
      begin()
      set({ files: get().files.filter((f) => f.id !== id), deleting: [...get().deleting, id] })
      try {
        await backend().deleteTeamFile(id, pin ?? undefined)
        return true
      } catch (e) {
        if (my !== epoch) return false
        changes++
        if (removed) set({ files: newestFirst([removed, ...get().files.filter((f) => f.id !== id)]) })
        deferred = true
        if (isPinError(e)) {
          // 다른 기기에서 담당 비밀번호를 바꿨어요: 잊고 다시 넣게
          reports.forgetPin()
          useStore.getState().toast(koreanMessage(e, '담당 비밀번호가 맞지 않아요'), 'error')
          return false
        }
        failToast(e, '지우지 못했어요. 인터넷 연결을 확인해 주세요.')
        return false
      } finally {
        if (my === epoch) set({ deleting: get().deleting.filter((x) => x !== id) })
        settle(my)
      }
    },

    gone(id) {
      changes++
      set({ files: get().files.filter((f) => f.id !== id) })
      void get().refresh()
    },

    reset() {
      epoch++
      changes = 0
      writes = 0
      deferred = false
      loading = null
      if (gatherTimer) clearTimeout(gatherTimer)
      gatherTimer = null
      set({ files: [], storage: null, archives: [], deleting: [], status: 'idle', error: null })
    },
  }
})

// 로그아웃하면 다른 사람이 볼 수 없게 비워요
useStore.subscribe((s, prev) => {
  if (prev.authed && !s.authed) useTeamReports.getState().reset()
})
