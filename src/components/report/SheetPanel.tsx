import { useState } from 'react'
import type { GroupWeek, WeekTotals } from '../../lib/compute'
import type { ISODate, WeekNote } from '../../lib/types'
import { cellStatusText, reportFileName, type SheetCell, type SheetData } from '../../lib/report'
import { useStore } from '../../store'
import { Card, Icon } from '../ui'
import { Postmark } from '../mail'
import { labelDot } from '../../lib/dates'
import { AirmailEdge, LetterField } from './letter'
import { ActionTile } from './ActionTile'
import { loadYearWeeks } from './loadYearWeeks'
import { SheetTable } from './SheetTable'
import { ServiceLegend } from './ServiceBits'
import type { PrintLayout } from './PrintView'

type Busy = 'docx' | 'xlsx' | null

/** 출석부 표: 보낼 편지처럼 — 제목·요약 + 첨부(엑셀·Word 받기, 인쇄) + 엑셀 모양 표 */
export function SheetPanel({
  date,
  week,
  totals,
  note,
  sheet,
  onPrint,
}: {
  date: ISODate
  week: GroupWeek[]
  totals: WeekTotals
  note: WeekNote | undefined
  sheet: SheetData
  onPrint: (layout: PrintLayout) => void
}) {
  const toast = useStore((s) => s.toast)
  const [busy, setBusy] = useState<Busy>(null)

  async function download(kind: 'docx' | 'xlsx') {
    if (busy) return
    setBusy(kind)
    try {
      if (kind === 'docx') {
        const { exportDocx } = await import('../../lib/exportDocx')
        await exportDocx(date, week, totals, note)
        toast('Word 파일을 만들었어요', 'success')
      } else {
        const { exportXlsx } = await import('../../lib/exportXlsx')
        await exportXlsx(date, await loadYearWeeks(date))
        toast('엑셀 파일을 만들었어요', 'success')
      }
    } catch (e) {
      console.error(e)
      toast('파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.', 'error')
    } finally {
      setBusy(null)
    }
  }

  function onCellClick(c: SheetCell) {
    const s = cellStatusText(c)
    toast(c.reason ? `${c.name} · ${s} (${c.reason})` : `${c.name} · ${s}`)
  }

  const fileBase = reportFileName(date, 'docx').replace(/\.docx$/, '')

  return (
    <div>
      {/* 보낼 편지 한 통: 머리(제목·요약·소인) → 첨부 파일(엑셀·Word·인쇄) → 본문(출석부 표) */}
      <Card className="overflow-hidden">
        <AirmailEdge />
        <div className="relative px-4 pt-1.5 pb-4 sm:px-5">
          {/* 소인: 이 출석부의 주일 */}
          <Postmark top={date.slice(0, 4)} bottom={labelDot(date)} size={54} className="absolute top-3 right-4 sm:right-5" />
          <div className="pr-[64px]">
            <LetterField label="제목">
              <h2 className="text-[16px] leading-snug font-extrabold tracking-tight">{sheet.title}</h2>
            </LetterField>
            <LetterField label="요약">
              {/* 출석부에는 숫자만: 1부·2부 인원은 나누지 않는다 (이름 칸 색으로 구분) */}
              <p className="tabular text-[14px] font-medium text-ink-2">
                목장원 {sheet.memberPresent}/{sheet.memberTotal}명 · 총 출석 <b className="font-bold text-ink">{sheet.grandTotal}명</b>
              </p>
            </LetterField>
          </div>

          {/* 첨부 파일 = 받기·인쇄 */}
          <div className="mt-3">
            <p className="mb-2 flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink-3">
              <Icon name="paperclip" size={15} strokeWidth={2} className="shrink-0" />
              <span className="shrink-0">첨부</span>
              <span className="min-w-0 truncate font-medium">· {fileBase}</span>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <ActionTile icon="download" ext="XLSX" label="엑셀" title="엑셀로 받기" loading={busy === 'xlsx'} disabled={!!busy} onClick={() => download('xlsx')} />
              <ActionTile icon="download" ext="DOCX" label="Word" title="Word로 받기" loading={busy === 'docx'} disabled={!!busy} onClick={() => download('docx')} />
              <ActionTile icon="print" ext="PDF" label="인쇄·PDF" title="전체 출석부 인쇄 또는 PDF로 저장" onClick={() => onPrint({ kind: 'all' })} />
            </div>
          </div>
        </div>

        {/*
          표만 옆으로 민다.
          - w-0 min-w-full: 넓은 표가 화면 전체 폭을 밀어내지 않게 (PC 왼쪽 메뉴 옆에서 페이지가 옆으로 밀리던 문제)
          - 여백(px)은 스크롤 안쪽에 둔다: 바깥에 두면 고정된 '목장명' 칸 왼쪽 틈으로 밀린 이름이 비쳐 보인다
          - 표 최소 폭: 휴대폰 720px, PC 700px (PC 본문 폭 안에 옆 스크롤 없이 들어가게)
        */}
        <div className="w-0 min-w-full overflow-x-auto overscroll-x-contain border-t border-line pt-4 [-webkit-overflow-scrolling:touch]">
          <div className="min-w-[720px] px-5 pb-4 md:min-w-[700px]">
            <SheetTable sheet={sheet} variant="screen" onCellClick={onCellClick} />
          </div>
        </div>
        <Legend />
      </Card>
    </div>
  )
}

function Legend() {
  const items: { key: Exclude<SheetCell['status'], 'present'>; label: string; cls: string }[] = [
    { key: 'away', label: '타지역', cls: 'bg-away-soft ring-1 ring-away/40' },
    { key: 'nocontact', label: '연락두절', cls: 'bg-nocontact-soft ring-1 ring-nocontact/40' },
    { key: 'other', label: '기타', cls: 'bg-other-soft ring-1 ring-other/40' },
    { key: 'unchecked', label: '미확인', cls: 'bg-surface ring-1 ring-line' },
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-5 py-3 text-[13px] text-ink-3">
      <ServiceLegend className="font-semibold text-ink-2" />
      <span className="h-3 w-px bg-line" aria-hidden="true" />
      {items.map((it) => (
        <span key={it.key} className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-[4px] ${it.cls}`} />
          {it.label}
        </span>
      ))}
    </div>
  )
}
