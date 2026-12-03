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

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.']

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** Data curta no estilo G4: "3 de dez." (com o ano só se for outro ano). */
export function formatShortDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const base = `${d.getDate()} de ${MONTHS[d.getMonth()]}`
  return d.getFullYear() === now.getFullYear() ? base : `${base} de ${d.getFullYear()}`
}

/** Rótulo do grupo de dia na lista de sessões: "Hoje", "Ontem" ou "3 de dez.". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  if (sameDay(d, now)) return 'Hoje'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, yesterday)) return 'Ontem'
  return formatShortDate(iso, now)
}

/** "14:02" */
export function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Duração no estilo G4: "45 s", "12 min 5 s", "1 h 3 min". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`
  if (m > 0) return s > 0 ? `${m} min ${s} s` : `${m} min`
  return `${s} s`
}
