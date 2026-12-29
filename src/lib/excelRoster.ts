/**
 * 엑셀 출석부 파일(.xlsx)에서 목장·명단을 읽는다.
 *
 * 한컴오피스로 저장한 파일은 일반 엑셀 라이브러리(exceljs 등)가 열지 못해서,
 * 압축을 직접 풀고 XML 을 읽는다. 기대하는 시트 모양(지금 쓰는 출석부와 같다):
 *   A열 = 목장(명) (여러 줄 병합) / B열 = 첫 줄 목자, 둘째 줄 총무 / C열부터 '총원' 칸 앞까지 = 목장 가족
 *   '목장' 또는 '목장명' 머리글 줄 아래부터, '*' 로 시작하는 줄이나 새친구·바나바·방문·합계 줄 전까지
 *   (김진욱) 처럼 괄호로 감싼 이름은 엑셀 총원에도 안 들어가서 명단에 넣지 않는다
 */
import type JSZipType from 'jszip'

export interface ParsedGroup {
  name: string
  members: { name: string; role: 'leader' | 'manager' | null }[]
}

export interface ParsedSheet {
  name: string
  groups: ParsedGroup[]
  memberCount: number
  /** 괄호로 감싸서 넣지 않은 이름 */
  skipped: string[]
  /** 여러 목장에 나오는 이름 (같은 목장 안에서 두 번 나오면 한 번만 넣는다) */
  dupes: string[]
}

/** 읽는 열 (A~Z). 이름 칸은 머리글의 '총원' 칸 앞까지 */
const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

function byLocal(el: Element | Document, local: string): Element[] {
  return Array.from(el.getElementsByTagNameNS('*', local))
}

function textOf(el: Element): string {
  return byLocal(el, 't')
    .map((t) => t.textContent ?? '')
    .join('')
}

function colOf(ref: string): string {
  return ref.replace(/[0-9]/g, '')
}

function rowOf(ref: string): number {
  return Number(ref.replace(/[A-Z]/gi, ''))
}

/** 이름 칸 정리: 공백·줄바꿈 제거. 비었으면 '' */
function cleanCell(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

const squash = (s: string) => s.replace(/\s/g, '')
/** 같은 사람인지 비교할 때 (rosterSync 의 normName 과 같게: 띄어쓰기 없이, 영문 소문자) */
const keyOf = (s: string) => squash(s).toLowerCase()
const isWrapped = (s: string) => /^[(（].*[)）]$/.test(s)

async function readXml(zip: JSZipType, path: string): Promise<Document | null> {
  const f = zip.file(path) ?? zip.file(path.replace(/^\//, ''))
  if (!f) return null
  const text = await f.async('string')
  return new DOMParser().parseFromString(text, 'application/xml')
}

/** 파일 안의 모든 시트를 읽어 목장 명단으로 만든다 (명단이 있는 시트만) */
export async function parseRosterWorkbook(file: Blob): Promise<ParsedSheet[]> {
  const { default: JSZip } = await import('jszip')
  // Blob 을 바로 넘기면 일부 브라우저에서 읽지 못해서 ArrayBuffer 로 넘긴다
  const zip = await JSZip.loadAsync(await file.arrayBuffer())

  const wb = await readXml(zip, 'xl/workbook.xml')
  if (!wb) throw new Error('엑셀(.xlsx) 파일이 아니에요')
  const rels = await readXml(zip, 'xl/_rels/workbook.xml.rels')
  const relMap = new Map<string, string>()
  if (rels) for (const r of byLocal(rels, 'Relationship')) relMap.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '')

  const ssDoc = await readXml(zip, 'xl/sharedStrings.xml')
  const shared = ssDoc ? byLocal(ssDoc, 'si').map(textOf) : []

  const out: ParsedSheet[] = []
  for (const s of byLocal(wb, 'sheet')) {
    const name = s.getAttribute('name') ?? ''
    const rid =
      s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? s.getAttribute('r:id') ?? ''
    let target = relMap.get(rid) ?? ''
    if (!target) continue
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const doc = await readXml(zip, target)
    if (!doc) continue

    // 행 → { 열: 값 }
    const rows = new Map<number, Record<string, string>>()
    for (const c of byLocal(doc, 'c')) {
      const ref = c.getAttribute('r') ?? ''
      const col = colOf(ref)
      if (col.length !== 1 || !COLS.includes(col)) continue
      const t = c.getAttribute('t')
      let v = ''
      if (t === 'inlineStr') v = textOf(c)
      else {
        const vEl = byLocal(c, 'v')[0]
        const raw = vEl?.textContent ?? ''
        v = t === 's' ? (shared[Number(raw)] ?? '') : raw
      }
      v = cleanCell(v)
      if (!v) continue
      const r = rowOf(ref)
      const row = rows.get(r) ?? {}
      row[col] = v
      rows.set(r, row)
    }
    const { groups, skipped, dupes } = extractGroups(rows)
    const memberCount = groups.reduce((n, g) => n + g.members.length, 0)
    if (memberCount > 0) out.push({ name, groups, memberCount, skipped, dupes })
  }
  return out
}

export function extractGroups(rows: Map<number, Record<string, string>>): { groups: ParsedGroup[]; skipped: string[]; dupes: string[] } {
  const nums = [...rows.keys()].sort((a, b) => a - b)
  // '목장' / '목장명' 머리글 줄 찾기
  const header = nums.find((r) => /^목장(명|이름)?$/.test(squash(rows.get(r)?.A ?? '')))
  if (header === undefined) return { groups: [], skipped: [], dupes: [] }
  // 이름 칸: C열부터 '총원'·'출석' 머리글 앞까지 (그런 머리글이 없으면 M열까지)
  const head = rows.get(header)!
  // 목장심방 현황 파일은 명단이 아니다 (한 칸에 이름이 여러 개라 한 사람 이름으로 읽힌다)
  if (/^출석자/.test(squash(head.B ?? ''))) return { groups: [], skipped: [], dupes: [] }
  const cols = [...COLS]
  const stop = cols.slice(2).find((c) => /총원|출석|합계|비고/.test(squash(head[c] ?? '')))
  // 예전 양식('목장명' 머리글)은 C~L, 새 양식은 M까지
  const nameCols = cols.slice(2, stop ? cols.indexOf(stop) : squash(head.A ?? '') === '목장명' ? 12 : 13)

  const groups: ParsedGroup[] = []
  const skipped: string[] = []
  let cur: { g: ParsedGroup; bCount: number; seen: Set<string> } | null = null
  const add = (raw: string, role: 'leader' | 'manager' | null) => {
    if (!cur || looksLikeNumber(raw)) return
    if (isWrapped(raw)) {
      skipped.push(raw.replace(/^[(（]\s*|\s*[)）]$/g, ''))
      return
    }
    const key = keyOf(raw)
    if (cur.seen.has(key)) return
    cur.seen.add(key)
    cur.g.members.push({ name: raw, role })
  }

  for (const r of nums) {
    if (r <= header) continue
    const row = rows.get(r)!
    const a = row.A ?? ''
    const sa = squash(a)
    // 아래쪽 '* 새친구 / 바나바 / 방문 / 전체 합계' 줄부터는 명단이 아니다
    if (a.startsWith('*') || a.includes(':') || /^(총계|계)$/.test(sa) || /^(새친구|새신자|방문|바나바)/.test(sa) || sa.includes('합계')) break
    if (a) {
      cur = { g: { name: a, members: [] }, bCount: 0, seen: new Set() }
      groups.push(cur.g)
    }
    if (!cur) continue
    // B열: 첫 줄 목자, 둘째 줄 총무 (괄호 이름도 줄은 차지해요)
    if (row.B && !looksLikeNumber(row.B)) {
      const role = cur.bCount === 0 ? 'leader' : cur.bCount === 1 ? 'manager' : null
      cur.bCount++
      add(row.B, role)
    }
    for (const c of nameCols) {
      const v = row[c]
      if (v) add(v, null)
    }
  }
  // 목자·총무를 앞으로
  for (const g of groups) g.members.sort((x, y) => rank(x.role) - rank(y.role))
  // 여러 목장에 나오는 이름
  const count = new Map<string, number>()
  const shown = new Map<string, string>()
  for (const g of groups)
    for (const m of g.members) {
      const k = keyOf(m.name)
      count.set(k, (count.get(k) ?? 0) + 1)
      if (!shown.has(k)) shown.set(k, m.name)
    }
  const dupes = [...count].filter(([, n]) => n > 1).map(([k]) => shown.get(k) ?? k)
  return { groups: groups.filter((g) => g.members.length > 0), skipped, dupes }
}

function rank(r: 'leader' | 'manager' | null) {
  return r === 'leader' ? 0 : r === 'manager' ? 1 : 2
}

function looksLikeNumber(s: string) {
  return /^[0-9.,\s]+$/.test(s)
}
