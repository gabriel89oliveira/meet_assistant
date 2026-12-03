import type { Segment, Session } from './types'

const pad = (n: number): string => String(n).padStart(2, '0')

/** Formata como "03/12/2026 14:02:15" no fuso horário local. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return (
    `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

/** Ordena por horário e junta falas consecutivas da mesma pessoa. */
export function mergeSegments(segments: Segment[]): Segment[] {
  const sorted = [...segments].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const merged: Segment[] = []
  for (const seg of sorted) {
    const text = seg.text.trim()
    if (!text) continue
    const last = merged[merged.length - 1]
    if (last && last.speaker === seg.speaker) {
      last.text = `${last.text} ${text}`
    } else {
      merged.push({ ...seg, text })
    }
  }
  return merged
}

export function sessionToTxt(session: Session): string {
  const lines = [`Sessão: ${session.name}`]
  if (session.startedAt) lines.push(`Início: ${formatDateTime(session.startedAt)}`)
  if (session.endedAt) lines.push(`Fim: ${formatDateTime(session.endedAt)}`)
  lines.push('')
  const merged = mergeSegments(session.segments)
  if (merged.length === 0) lines.push('(sem falas transcritas)')
  for (const seg of merged) {
    lines.push(`[${formatDateTime(seg.start)}] ${seg.speaker}: ${seg.text}`)
  }
  return lines.join('\r\n') + '\r\n'
}

/** Nome de arquivo seguro para Windows e macOS. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim()
  return cleaned || 'transcricao'
}
