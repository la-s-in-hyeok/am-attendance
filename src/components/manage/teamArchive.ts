import type { TeamFile } from '../../lib/types'
import { teamName } from '../../lib/teams'

/*
 * 팀별보고서 따로 저장하기: 고른 해의 보고서를 ZIP 몇 개로 나눠 묶어요.
 * - 메모리가 모자라지 않게 ZIP 하나는 컴퓨터 150MB, 휴대폰 60MB (또는 300개)까지
 * - ZIP 안: '예배팀/2027.01.05 1월 회의록.pdf' + 목록.csv (엑셀로 열 수 있게)
 * - 파일 이름은 모든 ZIP 을 통틀어 겹치지 않게 정해요 (여러 ZIP 을 한 폴더에 풀어도 덮어쓰지 않게)
 */

/** ZIP 하나에 넣는 최대 크기·개수 */
const PART_BYTES_DESKTOP = 150 * 1024 * 1024
const PART_BYTES_PHONE = 60 * 1024 * 1024
export const PART_FILES = 300

/** 이 기기의 ZIP 하나 크기 한도 (손가락으로 쓰는 기기 = 휴대폰·태블릿은 작게) */
export function partBytes(): number {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) return PART_BYTES_PHONE
  } catch {
    /* 모르면 컴퓨터 크기 */
  }
  return PART_BYTES_DESKTOP
}

/** 올린 해 (한국 시간) */
export function kstYear(iso: string): number {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return 0
  return Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Seoul' }).format(t))
}

/** '2027.01.05' · '15:10' (한국 시간) */
function kstParts(iso: string): { day: string; time: string } {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return { day: '날짜 모름', time: '' }
  const f = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Seoul',
  }).formatToParts(t)
  const get = (type: string) => f.find((p) => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return { day: `${get('year')}.${get('month')}.${get('day')}`, time: `${hour}:${get('minute')}` }
}

/** 해마다 몇 개 · 몇 바이트 (최근 해부터) */
export function yearsOf(files: TeamFile[]): { year: number; count: number; bytes: number }[] {
  const m = new Map<number, { count: number; bytes: number }>()
  for (const f of files) {
    const y = kstYear(f.uploadedAt)
    const cur = m.get(y) ?? { count: 0, bytes: 0 }
    cur.count++
    cur.bytes += Math.max(0, f.sizeBytes || 0)
    m.set(y, cur)
  }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([year, v]) => ({ year, ...v }))
}

/** 먼저 올린 것부터 ZIP 크기·개수 한도에 맞춰 나눠요 (보고서 하나가 한도보다 커도 혼자 한 묶음) */
export function splitParts(files: TeamFile[], maxBytes = partBytes()): TeamFile[][] {
  const sorted = [...files].sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt) || a.id.localeCompare(b.id))
  const parts: TeamFile[][] = []
  let cur: TeamFile[] = []
  let bytes = 0
  for (const f of sorted) {
    const size = Math.max(0, f.sizeBytes || 0)
    if (cur.length > 0 && (bytes + size > maxBytes || cur.length >= PART_FILES)) {
      parts.push(cur)
      cur = []
      bytes = 0
    }
    cur.push(f)
    bytes += size
  }
  if (cur.length) parts.push(cur)
  return parts
}

/** 파일 이름에 쓸 수 없는 글자를 빼고, 끝을 .pdf 로 (앱이 PDF 로 바꿔 올렸어요) */
function safeBase(name: string): string {
  const base = name
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\.(hwpx?|docx?|pdf|jpe?g|png|heic|heif|webp|gif)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return base || '보고서'
}

/** ZIP 안의 경로: '예배팀/2027.01.05 1월 회의록.pdf' (같은 이름이면 ' (2)') */
export function zipPaths(files: TeamFile[]): Map<string, string> {
  const used = new Set<string>()
  const out = new Map<string, string>()
  for (const f of files) {
    const dir = teamName(f.team)
    const stem = `${dir}/${kstParts(f.uploadedAt).day} ${safeBase(f.fileName)}`
    let path = `${stem}.pdf`
    for (let n = 2; used.has(path.toLowerCase()); n++) path = `${stem} (${n}).pdf`
    used.add(path.toLowerCase())
    out.set(f.id, path)
  }
  return out
}

function csvCell(v: string | number): string {
  let s = String(v)
  // 엑셀이 수식으로 읽지 않게 (= + - @ 로 시작하는 파일 이름 등) 앞에 ' 를 붙여요
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** 목록.csv (엑셀에서 한글이 깨지지 않게 BOM 을 붙여요) */
export function listCsv(files: TeamFile[], paths: Map<string, string>): string {
  const rows = [['팀', '올린 날', '올린 시각', '처음 파일 이름', '쪽수', 'ZIP 안 파일']]
  for (const f of files) {
    const { day, time } = kstParts(f.uploadedAt)
    rows.push([teamName(f.team), day, time, f.fileName, String(f.pages || ''), paths.get(f.id) ?? ''])
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** ZIP 안 목록 파일 이름: 묶음이 여럿이면 '목록 (1-3).csv' */
export function listName(index: number, total: number): string {
  return total > 1 ? `목록 (${index + 1}-${total}).csv` : '목록.csv'
}

/** 'AM청년회 팀별보고서 2027-2028 (1-3).zip' */
export function zipName(years: number[], index: number, total: number): string {
  const ys = [...new Set(years)].filter((y) => y > 0).sort((a, b) => a - b)
  const range = ys.length === 0 ? '' : ys.length === 1 ? ` ${ys[0]}` : ` ${ys[0]}-${ys[ys.length - 1]}`
  const part = total > 1 ? ` (${index + 1}-${total})` : ''
  return `AM청년회 팀별보고서${range}${part}.zip`
}

/**
 * 받은 PDF 들을 ZIP 하나로 (PDF 는 이미 압축돼 있어서 그대로 담아요).
 * 조각으로 만들어 바로 Blob 으로 모아요 (한 덩어리로 이어 붙이는 복사를 줄여 휴대폰 메모리를 아껴요)
 */
export async function makeZip(entries: { path: string; bytes: Uint8Array }[], csv: string, csvName = '목록.csv'): Promise<Blob> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (const e of entries) zip.file(e.path, e.bytes, { binary: true, createFolders: true })
  zip.file(csvName, csv)
  const chunks: BlobPart[] = []
  await new Promise<void>((resolve, reject) => {
    zip
      .generateInternalStream({ type: 'uint8array', compression: 'STORE', streamFiles: true })
      .on('data', (data: Uint8Array) => {
        chunks.push(data as Uint8Array<ArrayBuffer>)
      })
      .on('error', reject)
      .on('end', () => resolve())
      .resume()
  })
  return new Blob(chunks, { type: 'application/zip' })
}
