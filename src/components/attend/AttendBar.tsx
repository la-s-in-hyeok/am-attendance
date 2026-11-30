import type { Counts } from '../../lib/compute'

/*
 * 출석 쌓인 막대 (메일함 디자인): 1부(노랑) · 2부(민트) · 결석(연보라: 타지·연락두절·기타를 합쳐서) · 미확인(베이지 바닥).
 * 요약 카드와 목장 줄이 같은 색을 써요. 숫자는 늘 글자로 함께 보여 줘요 (색만으로 구분하지 않게)
 */

/** 결석(타지·연락두절·기타 합) 칸 색 */
export const ABSENT_FILL = 'bg-away/45'

/** 범례 점 색 */
export const BAR_DOT = {
  service1: 'bg-present',
  service2: 'bg-present2',
  absent: ABSENT_FILL,
  unchecked: 'bg-track ring-1 ring-ink-3/25',
} as const

/** 결석 인원 (타지 + 연락두절 + 기타) */
export function absentOf(c: Pick<Counts, 'away' | 'nocontact' | 'other'>): number {
  return c.away + c.nocontact + c.other
}

export function AttendBar({ counts, className = 'h-2' }: { counts: Counts; className?: string }) {
  const w = (n: number) => (counts.total > 0 ? `${(n / counts.total) * 100}%` : '0%')
  return (
    // span 으로: 목장 줄(button) 안에도 들어가요 (button 안에는 div 를 둘 수 없어요)
    <span className={`flex w-full overflow-hidden rounded-full bg-track ${className}`} aria-hidden="true">
      <span className="bg-present transition-all" style={{ width: w(counts.present - counts.service2) }} />
      <span className="bg-present2 transition-all" style={{ width: w(counts.service2) }} />
      <span className={`${ABSENT_FILL} transition-all`} style={{ width: w(absentOf(counts)) }} />
    </span>
  )
}
