/**
 * 엑셀(.xlsx) 출석부 만들기 — 원래 쓰던 엑셀 출석부와 같은 모양
 * 한 해 파일 하나에 주일마다 탭 하나 (예: '11.15'), 최신 주일이 맨 앞
 * 탭마다: 제목(A2:N3 병합) · 머리글 · 목장별 명단 · 새신자/방문/바나바 · 총 출석
 *   1부 출석 = 노란 칸(FFFFD700), 2부 출석 = 민트 칸(FF9BE5C8) — 원래 엑셀과 같은 색
 * '출석 명단'·'결석 사유' 탭은 없앴어요 (2026-12-29 결정: 결석 사유는 목장심방 현황으로 낸다)
 *
 * 이 파일은 화면에서 동적으로 불러온다 (exceljs 라이브러리가 커서 따로 나뉜다).
 */
import type * as Excel from 'exceljs'
import { fileYear, type WeekData } from './yearWeeks'
import type { ISODate, Service } from './types'
import { labelDot } from './dates'
import {
  buildSheet,
  GRAND_TOTAL_LABEL,
  GRAND_TOTAL_NOTE,
  leadSplit,
  SERVICE_HEX,
  type SheetCell,
  type SheetData,
  yearSheetFileName,
} from './report'
import { downloadBlob, MIME } from '../components/report/share'

type ExcelModule = typeof import('exceljs')

/** 브라우저용 exceljs 는 CommonJS 묶음이라 default 로 올 때와 아닐 때가 있다 */
export async function loadExcel(): Promise<ExcelModule> {
  const mod = (await import('exceljs')) as ExcelModule & { default?: ExcelModule }
  return mod.default ?? mod
}

export const FONT = '맑은 고딕'

export const FILL = {
  title: 'FFFFE7D8',
  header: 'FFFFCEB0',
  grand: 'FFFFFF00',
}

/** 예배별 출석 칸: 1부 = FFFFD700(노랑), 2부 = FF9BE5C8(민트) */
const SERVICE_FILL: Record<Service, string> = { 1: `FF${SERVICE_HEX[1]}`, 2: `FF${SERVICE_HEX[2]}` }

const THIN: Partial<Excel.Border> = { style: 'thin', color: { argb: 'FF000000' } }
export const BORDER: Partial<Excel.Borders> = { top: THIN, left: THIN, bottom: THIN, right: THIN }

export interface CellStyle {
  bold?: boolean
  size?: number
  fill?: string
  align?: 'left' | 'center' | 'right'
  /** 글자 색 (ARGB) */
  color?: string
}

export function put(ws: Excel.Worksheet, row: number, col: number, value: string | number | null, s: CellStyle = {}) {
  const c = ws.getCell(row, col)
  c.value = value === '' ? null : value
  c.font = { name: FONT, size: s.size ?? 10, bold: s.bold ?? false, ...(s.color ? { color: { argb: s.color } } : {}) }
  c.alignment = { horizontal: s.align ?? 'center', vertical: 'middle', wrapText: true }
  if (s.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.fill } }
}

/** 출석부 칸: 26년 엑셀처럼 글자 11 */
function putSheet(ws: Excel.Worksheet, row: number, col: number, value: string | number | null, st: CellStyle = {}) {
  put(ws, row, col, value, { size: 11, ...st })
}

/** 이름 칸: 줄을 바꾸지 않고, 칸보다 길면 엑셀이 글자를 줄여 한 줄로 ('박지환A' 처럼 같은 이름 표시가 붙은 이름) */
function putName(ws: Excel.Worksheet, row: number, col: number, c: SheetCell | null) {
  putSheet(ws, row, col, c?.name ?? null, { fill: c?.status === 'present' ? SERVICE_FILL[c.service ?? 1] : undefined })
  ws.getCell(row, col).alignment = { horizontal: 'center', vertical: 'middle', wrapText: false, shrinkToFit: true }
}

/** 세로로 rows 줄을 합친 이름 칸 (rows = 1 이면 합치지 않는다). 출석 색은 합친 칸 전체에 */
function putNameSpan(ws: Excel.Worksheet, row: number, col: number, rows: number, c: SheetCell | null) {
  if (rows > 1) ws.mergeCells(row, col, row + rows - 1, col)
  putName(ws, row, col, c)
  if (rows > 1 && c?.status === 'present') fillRange(ws, row, col, row + rows - 1, col, SERVICE_FILL[c.service ?? 1])
}

/** 병합 범위 안 모든 칸에 같은 배경 (병합된 칸 테두리·배경이 끊기지 않게) */
export function fillRange(ws: Excel.Worksheet, r1: number, c1: number, r2: number, c2: number, argb: string) {
  for (let r = r1; r <= r2; r++)
    for (let c = c1; c <= c2; c++) ws.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

function buildAttendanceSheet(wb: Excel.Workbook, sheet: SheetData) {
  const ws = wb.addWorksheet(labelDot(sheet.date), {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait', // 26년 엑셀처럼 A4 세로 한 장
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1, // 한 주가 한 장에 (0 이면 맨 아래 '총 출석' 줄이 다음 장으로 넘어간다)
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
    views: [{ showGridLines: false }],
  })

  // 열 너비 숫자·이름 줄 높이·글자 크기(11)는 26년 엑셀과 같게 (기본 글꼴이 달라 실제 폭은 조금 좁다)
  ws.columns = [
    { width: 12.125 }, // A 목장명
    ...Array.from({ length: 13 }, () => ({ width: 7.875 })), // B 목자/총무 · C~L 이름 · M 총원 · N 출석
  ]

  ws.getRow(1).height = 19.25

  // 제목 A2:N3
  ws.getRow(2).height = 30.6
  ws.getRow(3).height = 47.25
  ws.mergeCells(2, 1, 3, 14)
  putSheet(ws, 2, 1, sheet.title, { bold: true, size: 16, fill: FILL.title })
  fillRange(ws, 2, 1, 3, 14, FILL.title)

  // 머리글
  const H = 4
  ws.getRow(H).height = 24
  putSheet(ws, H, 1, '목장명', { bold: true, fill: FILL.header })
  putSheet(ws, H, 2, '목자', { bold: true, fill: FILL.header })
  ws.mergeCells(H, 3, H, 12)
  putSheet(ws, H, 3, '목 장 가 족', { bold: true, fill: FILL.header })
  fillRange(ws, H, 3, H, 12, FILL.header)
  putSheet(ws, H, 13, '총  원', { bold: true, fill: FILL.header })
  putSheet(ws, H, 14, '출  석', { bold: true, fill: FILL.header })

  // 목장별
  // B열은 늘 두 칸 (목자 / 총무, 높이 5:5). 이름 줄이 3줄처럼 홀수면 줄마다 반 높이 두 줄로 그려서 가운데에서 가른다
  let r = H + 1
  for (const block of sheet.blocks) {
    const top = r
    const { sub, span } = leadSplit(block.rows.length)
    const units = block.rows.length * sub
    for (let u = 0; u < units; u++) ws.getRow(top + u).height = 21 / sub
    block.rows.forEach((row, i) => row.cells.forEach((c, k) => putNameSpan(ws, top + i * sub, 3 + k, sub, c)))
    putNameSpan(ws, top, 2, span, block.leader)
    putNameSpan(ws, top + span, 2, span, block.manager)
    ws.mergeCells(top, 1, top + units - 1, 1)
    putSheet(ws, top, 1, block.group.name, { bold: true })
    ws.mergeCells(top, 13, top + units - 1, 13)
    putSheet(ws, top, 13, block.total)
    ws.mergeCells(top, 14, top + units - 1, 14)
    putSheet(ws, top, 14, block.present, { bold: true })
    r += units
  }

  // 새신자 / 방문 / 바나바
  for (const f of sheet.footer) {
    const line = f.text ? `${f.label} : ${f.text}` : `${f.label} :`
    // 글이 길면(바나바 명단 등) 줄이 바뀌므로 줄 수만큼 높인다 (A~M 병합 칸에 한글 약 48자)
    const lines = line.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / 48)), 0)
    ws.getRow(r).height = Math.min(409, Math.max(51, 17 * lines + 8))
    ws.mergeCells(r, 1, r, 13)
    putSheet(ws, r, 1, line, { align: 'left' })
    putSheet(ws, r, 14, f.count, { bold: true })
    r++
  }

  // 총 출석
  ws.getRow(r).height = 24
  ws.mergeCells(r, 1, r, 12)
  putSheet(ws, r, 1, `${GRAND_TOTAL_LABEL} ${GRAND_TOTAL_NOTE}`, { bold: true, align: 'right' })
  putSheet(ws, r, 13, sheet.memberTotal, { bold: true })
  putSheet(ws, r, 14, sheet.grandTotal, { bold: true, size: 12, fill: FILL.grand })
  const last = r

  // 얇은 테두리
  for (let y = 2; y <= last; y++) for (let x = 1; x <= 14; x++) ws.getCell(y, x).border = BORDER

  // 범례 줄은 넣지 않아요 (2026-12-09 결정: 다 아는 내용)
  ws.pageSetup.printArea = `A$1:N$${last}` // 줄 앞의 $ 까지 있어야 인쇄 영역이 고정된다
}

/**
 * 받은 파일을 열면 보고 있던 주일의 탭이 바로 나오게 한다 (열자마자 인쇄해도 그 주일만 나온다)
 * exceljs 는 tabSelected 를 형(type)에만 안 적어 두었다
 */
export function openAt(wb: Excel.Workbook, index: number) {
  const i = Math.max(0, index)
  wb.views = [{ x: 0, y: 0, width: 28000, height: 18000, firstSheet: 0, activeTab: i, visibility: 'visible' }]
  wb.worksheets.forEach((ws, k) => {
    const selected = { tabSelected: k === i }
    ws.views = ws.views.map((v) => ({ ...v, ...selected }))
  })
}

/** 한 해 출석부: 주일마다 탭 하나 (weeks 순서대로) */
export async function buildXlsx(date: ISODate, weeks: WeekData[]): Promise<Blob> {
  const ExcelJS = await loadExcel()
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AM청년회 출석부'
  wb.created = new Date()
  for (const w of weeks) buildAttendanceSheet(wb, buildSheet(w.date, w.week, w.totals, w.note))
  openAt(wb, weeks.findIndex((w) => w.date === date))
  const buf = await wb.xlsx.writeBuffer()
  return new Blob([buf], { type: MIME.xlsx })
}

export async function exportXlsx(date: ISODate, weeks: WeekData[]): Promise<void> {
  const blob = await buildXlsx(date, weeks)
  downloadBlob(blob, yearSheetFileName(fileYear(date)))
}
