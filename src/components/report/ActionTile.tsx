import { Icon, type IconName } from '../ui'
import { FileTag, type FileExt } from './letter'

/**
 * 받기·인쇄 버튼을 편지의 '첨부 파일' 카드처럼: 위에 파일 꼬리표(XLSX·DOCX·PDF)와 받기·인쇄 아이콘, 아래에 짧은 글.
 * 하는 일(받기·인쇄)은 그대로예요
 */
export function ActionTile({
  icon,
  ext,
  label,
  title,
  loading,
  disabled,
  onClick,
}: {
  /** 오른쪽 위 작은 아이콘 (받기 = download, 인쇄 = print) */
  icon: IconName
  /** 첨부 파일 꼬리표 */
  ext: FileExt
  /** 버튼에 보이는 짧은 글 (예: 엑셀) */
  label: string
  /** 화면 읽기·마우스 올렸을 때 보이는 긴 이름 (예: 엑셀로 받기) */
  title?: string
  loading?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  const name = title ?? label
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={loading ? `${name}, 만드는 중` : name}
      aria-busy={loading || undefined}
      title={name}
      className="flex min-h-[64px] min-w-0 flex-col justify-between gap-1.5 rounded-[16px] border border-line bg-surface px-2.5 py-2 text-left transition hover:bg-hover active:scale-[0.98] active:bg-muted disabled:opacity-60 max-[359px]:px-2 md:px-3"
    >
      {/* 320px 폭은 칸 하나가 80px 남짓이라 꼬리표·글을 조금 줄여요 ('인쇄·PDF'·'만드는 중'이 잘리지 않게) */}
      <span className="flex items-center justify-between gap-1">
        <FileTag ext={ext} className="max-[359px]:px-1" />
        {loading ? (
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden="true" />
        ) : (
          <Icon name={icon} size={17} strokeWidth={2} className="shrink-0 text-brand-ink" />
        )}
      </span>
      <span className="truncate text-[14px] leading-tight font-semibold text-ink max-[359px]:text-[13px] md:text-[15px]">{loading ? '만드는 중' : label}</span>
    </button>
  )
}
