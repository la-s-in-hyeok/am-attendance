import type { ReactNode } from 'react'

/*
 * 출석보고·출석 화면의 편지 조각 (메일함 디자인 · 2026-11-30).
 * - AirmailEdge: 항공 우편 봉투 테두리 (빨강·파랑 빗금). 카드 맨 위에 얇게
 * - LetterField: 편지 머리의 한 줄 ([제목] 값)
 * - FileTag: 첨부 파일 꼬리표 (XLSX · DOCX · PDF)
 */

const AIRMAIL =
  'repeating-linear-gradient(135deg, var(--color-danger-line) 0 10px, transparent 10px 20px, var(--color-band-line) 20px 30px, transparent 30px 40px)'

/** 항공 우편 봉투 테두리 (장식) */
export function AirmailEdge({ className = '' }: { className?: string }) {
  return <div className={`pointer-events-none h-1.5 shrink-0 ${className}`} style={{ background: AIRMAIL }} aria-hidden="true" />
}

/** 편지 머리의 한 줄: 왼쪽 작은 이름표 + 오른쪽 값 */
export function LetterField({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-10 items-baseline gap-3 border-b border-dashed border-track py-2 ${className}`}>
      <span className="w-[52px] shrink-0 text-[13px] font-semibold text-ink-3">{label}</span>
      <div className="min-w-0 flex-1 text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">{children}</div>
    </div>
  )
}

export type FileExt = 'XLSX' | 'DOCX' | 'PDF'

/** 확장자마다 글자 색 (베이지 바탕에서 4.5:1 이상) */
const EXT_INK: Record<FileExt, string> = {
  XLSX: 'text-ok',
  DOCX: 'text-brand-ink',
  PDF: 'text-danger',
}

/** 첨부 파일 꼬리표 (베이지 바탕 + 확장자 글자) */
export function FileTag({ ext, className = '' }: { ext: FileExt; className?: string }) {
  return (
    <span
      className={`inline-flex h-[20px] shrink-0 items-center rounded-[6px] bg-muted px-1.5 text-[10.5px] leading-none font-extrabold tracking-wide ${EXT_INK[ext]} ${className}`}
      aria-hidden="true"
    >
      {ext}
    </span>
  )
}
