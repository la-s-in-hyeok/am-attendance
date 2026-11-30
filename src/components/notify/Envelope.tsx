import type { CSSProperties, ReactNode } from 'react'
import { labelDot, todayKST } from '../../lib/dates'
import { EnvelopeIcon, Postmark } from '../mail'

/*
 * 로그인·알림 켜기 화면의 편지 봉투 그림 (메일함 디자인).
 * - LetterEnvelope: 봉투 앞면 카드 (위 가장자리 항공우편 줄무늬, 오른쪽 위에 AM 우표와 오늘 날짜 소인).
 *   opening 이면 봉투 뒤에 든 편지가 위로 살짝 올라와요 (비밀번호를 확인하는 동안: '편지함을 여는 중')
 * - BellLetter: 봉투에 알림 종 딱지가 붙은 작은 그림
 */

/** 항공우편 봉투 가장자리 줄무늬 (빨강·파랑 사선) */
export const AIRMAIL =
  'repeating-linear-gradient(135deg, var(--color-danger-line) 0 10px, transparent 10px 20px, var(--color-band-line) 20px 30px, transparent 30px 40px)'

/** AM 로고 우표 (톱니 테두리) + 오늘 날짜 소인 */
function LogoStamp() {
  return (
    <span className="relative inline-flex shrink-0" aria-hidden="true">
      <span className="stamp-shadow relative inline-flex rotate-3" style={{ width: 56, height: 64 }}>
        <span className="stamp-edge flex h-full w-full bg-surface">
          <span className="flex flex-1 items-center justify-center rounded-[3px] bg-band p-1.5">
            <img src="./logo-mark.png" alt="" width={40} height={40} className="h-auto w-full" />
          </span>
        </span>
      </span>
      {/* 소인: 우표 왼쪽 아래 모서리에 걸쳐 찍혀요 (오늘 날짜) */}
      <Postmark top={todayKST().slice(0, 4)} bottom={labelDot(todayKST())} size={44} tone="ink" className="absolute top-8 -left-4" />
    </span>
  )
}

export function LetterEnvelope({
  opening = false,
  style,
  children,
  head,
}: {
  /** 봉투 안 편지가 위로 올라와 있는지 */
  opening?: boolean
  style?: CSSProperties
  /** 우표 왼쪽 (제목·안내) */
  head: ReactNode
  /** 우표 아래 (받는 사람 칸 같은 곳) */
  children?: ReactNode
}) {
  return (
    <div className="relative w-full max-w-xs pt-5" style={style}>
      {/* 봉투 안에 든 편지 (봉투 뒤에 숨어 있다가 확인하는 동안 위로 올라와요) */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-6 top-5 h-24 rounded-t-[10px] border border-line bg-surface px-4 pt-2.5 shadow-[0_-1px_3px_rgb(70_52_24/0.06)] transition-transform duration-500 ease-[var(--ease-ios)] motion-reduce:transition-none ${
          opening ? '-translate-y-4' : 'translate-y-0'
        }`}
      >
        <span className="block h-1.5 w-3/5 rounded-full bg-band-line" />
        <span className="mt-1.5 block h-1.5 w-2/5 rounded-full bg-track" />
      </div>
      <div className="relative overflow-hidden rounded-[20px] bg-surface text-left shadow-[var(--shadow-card)]">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1.5" style={{ background: AIRMAIL }} aria-hidden="true" />
        <div className="px-5 pt-6 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">{head}</div>
            <LogoStamp />
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

/** 봉투 + 알림 종 딱지 (알림 켜기 화면) */
export function BellLetter({ className = '' }: { className?: string }) {
  return (
    <span className={`relative inline-flex h-16 w-16 items-center justify-center rounded-[20px] bg-band text-[#b7a68c] ${className}`} aria-hidden="true">
      <EnvelopeIcon size={36} />
      <span className="absolute -top-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-brand text-white ring-[3px] ring-bg">
        <svg width={15} height={15} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 01-3.46 0" fill="none" />
        </svg>
      </span>
    </span>
  )
}
