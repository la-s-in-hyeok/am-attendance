/*
 * 편지함에 쓰는 시각 글 (한국 시간).
 * - sentParts: '11월 29일' · '(주일)' · '오후 1:12' (좁은 휴대폰에서 요일만 뺄 수 있게 나눠 둬요)
 * - shortWhen: 목록 오른쪽 위 짧은 시각 ('방금' · '오후 1:12' · '어제' · '11월 27일')
 * - stampDay: 소인 아래 날짜 ('11.29')
 */

const KST_MS = 9 * 60 * 60 * 1000
const WEEKDAY = ['주일', '월', '화', '수', '목', '금', '토']

interface KstParts {
  y: number
  m: number
  d: number
  wd: number
  h: number
  min: number
  /** 같은 날인지 견줄 때 쓰는 'YYYY-MM-DD' */
  day: string
}

function kst(ms: number): KstParts {
  const t = new Date(ms + KST_MS)
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth() + 1,
    d: t.getUTCDate(),
    wd: t.getUTCDay(),
    h: t.getUTCHours(),
    min: t.getUTCMinutes(),
    day: t.toISOString().slice(0, 10),
  }
}

function parse(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime()
  return Number.isNaN(ms) ? null : ms
}

/** '오후 1:12' */
function clock(p: KstParts): string {
  const h12 = p.h % 12 || 12
  return `${p.h < 12 ? '오전' : '오후'} ${h12}:${String(p.min).padStart(2, '0')}`
}

/** 보낸 때를 세 조각으로. 읽지 못하면 null */
export function sentParts(iso: string | null | undefined): { day: string; weekday: string; time: string } | null {
  const ms = parse(iso)
  if (ms === null) return null
  const p = kst(ms)
  return { day: `${p.m}월 ${p.d}일`, weekday: `(${WEEKDAY[p.wd]})`, time: clock(p) }
}

/** '11월 29일 (주일) 오후 1:12' */
export function sentText(iso: string | null | undefined): string {
  const s = sentParts(iso)
  return s ? `${s.day} ${s.weekday} ${s.time}` : ''
}

/** 목록 오른쪽 위 짧은 시각 */
export function shortWhen(iso: string | null | undefined, now: number = Date.now()): string {
  const ms = parse(iso)
  if (ms === null) return ''
  const diff = now - ms
  // 기기 시계가 조금 늦어도(앞선 시각) '방금'으로
  if (diff < 60_000 && diff > -5 * 60_000) return '방금'
  const p = kst(ms)
  const today = kst(now)
  if (p.day === today.day) return clock(p)
  if (p.day === kst(now - 24 * 60 * 60 * 1000).day) return '어제'
  if (p.y === today.y) return `${p.m}월 ${p.d}일`
  return `${String(p.y).slice(2)}.${String(p.m).padStart(2, '0')}.${String(p.d).padStart(2, '0')}`
}

/** 소인 날짜 '11.29' */
/** 소인 위 줄에 쓰는 해 ('2026', 한국 시간) */
export function stampYear(iso: string | null | undefined): string {
  const ms = parse(iso)
  if (ms === null) return ''
  return String(kst(ms).y)
}

export function stampDay(iso: string | null | undefined): string {
  const ms = parse(iso)
  if (ms === null) return ''
  const p = kst(ms)
  return `${String(p.m).padStart(2, '0')}.${String(p.d).padStart(2, '0')}`
}
