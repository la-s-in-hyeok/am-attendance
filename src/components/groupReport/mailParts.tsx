import type { ButtonHTMLAttributes, ReactNode } from 'react'

/*
 * 목장보고서 화면만 쓰는 편지 조각 (공통 조각은 components/mail.tsx).
 * - PdfFileIcon: 귀퉁이가 접힌 종이 + 빨간 'PDF' 띠 (첨부 카드 앞)
 * - AirmailEdge: 항공 우편 봉투의 빨강·파랑 빗금 테두리 (보낼 편지 위쪽)
 * - Chip: '✓ 제출됨' 같은 작은 알약
 * - BigButton: 큰 글 한 줄 + 작은 설명 한 줄 버튼 ('이대로 보내기', '마감하고 한 통으로 받기')
 */

/** 첨부 PDF 그림. size = 높이(px) */
export function PdfFileIcon({ size = 40, className = '' }: { size?: number; className?: string }) {
  const w = Math.round(size * 0.8)
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} style={{ width: w, height: size }} aria-hidden="true">
      <svg width={w} height={size} viewBox="0 0 32 40" fill="none">
        <path d="M5 1h16.4L31 10.6V35a4 4 0 01-4 4H5a4 4 0 01-4-4V5a4 4 0 014-4z" fill="#fffdf9" stroke="#cbbca5" strokeWidth="1.4" />
        <path d="M21.2 1.3V7a3.4 3.4 0 003.4 3.4h6.1" stroke="#cbbca5" strokeWidth="1.4" />
        <path d="M7 15.5h11M7 20h17M7 24.5h13" stroke="#e6dccd" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="absolute bottom-[13%] -left-1 rounded-[4px] bg-danger px-[3px] py-[2px] text-[9px] leading-none font-extrabold tracking-wide text-white">
        PDF
      </span>
    </span>
  )
}

/** 항공 우편 빗금 (부모에 relative + overflow-hidden) */
export function AirmailEdge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${className}`}
      style={{
        background:
          'repeating-linear-gradient(135deg, var(--color-danger-line) 0 10px, transparent 10px 20px, var(--color-band-line) 20px 30px, transparent 30px 40px)',
      }}
      aria-hidden="true"
    />
  )
}

const CHIP_TONE = {
  ok: 'bg-ok-soft text-ok',
  danger: 'bg-danger-soft text-danger',
  quiet: 'bg-muted text-ink-2',
} as const

export function Chip({ tone = 'quiet', icon, children }: { tone?: keyof typeof CHIP_TONE; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] leading-none font-bold whitespace-nowrap ${CHIP_TONE[tone]}`}>
      {icon}
      {children}
    </span>
  )
}

/** 흰 바탕 위 돌아가는 동그라미 (light: 파란 바탕 위) */
export function Spinner({ light = false, className = '' }: { light?: boolean; className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 ${light ? 'border-white/40 border-t-white' : 'border-line border-t-brand'} ${className}`}
      aria-hidden="true"
    />
  )
}

/** 큰 파란 버튼: 굵은 글 + 아래 작은 설명 */
export function BigButton({
  icon,
  title,
  note,
  className = '',
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & { icon?: ReactNode; title: ReactNode; note?: ReactNode }) {
  return (
    <button
      type="button"
      className={`flex min-h-16 w-full flex-col items-center justify-center rounded-[20px] bg-brand px-5 py-2.5 text-center text-white shadow-[0_6px_16px_rgb(42_118_173/0.28)] transition hover:bg-brand-deep active:scale-[0.99] active:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none ${className}`}
      {...rest}
    >
      <span className="inline-flex items-center gap-2 text-[17px] leading-snug font-bold">
        {icon}
        {title}
      </span>
      {note && <span className="mt-0.5 text-[12.5px] leading-snug font-medium [overflow-wrap:anywhere]">{note}</span>}
    </button>
  )
}
