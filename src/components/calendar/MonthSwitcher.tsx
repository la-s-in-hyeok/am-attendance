import { labelMonth, monthKey, todayKST } from '../../lib/dates'
import { Icon, type IconName } from '../ui'
import { addMonths } from './calDates'
import { useCalendar } from './useCalendar'

/**
 * 연한 파랑 띠 안의 ‹ 2026년 11월 › (지난달 / 다음 달).
 * 출석부의 주일 고르기와 같은 모양: 흰 종이 막대 + 베이지 네모 화살표 + 복숭아색 '이번 달' 칩.
 * 화살표는 늘 양 끝 같은 자리, 달 이름은 가운데. 이번 달이 아니면 › 바로 왼쪽에 '오늘'이 살며시 나타나요
 * (오늘 버튼 때문에 화살표가 밀리지 않게 자리를 따로 둬요)
 */
export function MonthSwitcher() {
  const month = useCalendar((s) => s.viewMonth)
  const setMonth = useCalendar((s) => s.setMonth)
  const goToday = useCalendar((s) => s.goToday)
  const thisMonth = monthKey(todayKST())
  const isThis = month === thisMonth
  return (
    <div className="relative flex min-h-14 w-full items-center gap-1 rounded-[20px] bg-surface p-1.5 text-ink shadow-[0_1px_4px_rgb(31_95_140/0.1)]">
      <Arrow icon="chevronLeft" label="지난달" onClick={() => setMonth(addMonths(month, -1))} />
      <div className="flex min-w-0 flex-1 items-center justify-center gap-x-2" aria-live="polite">
        <span className="tabular truncate text-[16px] font-bold max-[359px]:text-[15px]">{labelMonth(month)}</span>
        {isThis && (
          <span className="anim-fade inline-flex h-[22px] shrink-0 items-center rounded-full bg-accent-soft px-2 text-[12px] font-bold text-accent-soft-ink">
            이번 달
          </span>
        )}
      </div>
      {/* 오늘: › 화살표 왼쪽 (화살표는 움직이지 않아요). 이번 달이면 숨어요. 좁은 휴대폰에서는 달 이름에 닿지 않게 조금 좁게 */}
      <button
        type="button"
        onClick={goToday}
        inert={isThis}
        aria-hidden={isThis}
        className={`absolute right-[3.375rem] h-8 shrink-0 rounded-full bg-brand px-2.5 text-[13px] font-semibold whitespace-nowrap text-white transition-[opacity,scale] duration-300 ease-[var(--ease-ios)] after:absolute after:inset-x-0 after:-inset-y-1.5 active:scale-95 max-[359px]:px-2 ${
          isThis ? 'pointer-events-none scale-90 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        오늘
      </button>
      <Arrow icon="chevronRight" label="다음 달" onClick={() => setMonth(addMonths(month, 1))} />
    </div>
  )
}

/**
 * 베이지 네모 화살표 (44px).
 * 공통 IconButton 의 둥근 모양(rounded-full)·크기(h-10)가 덧씌운 클래스보다 CSS 에서 뒤에 나와 이겨서, 따로 그려요
 */
function Arrow({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-muted text-ink-2 transition hover:bg-track active:bg-track"
    >
      <Icon name={icon} size={20} />
    </button>
  )
}
