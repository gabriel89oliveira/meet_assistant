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

/**
 * Ordena por horário e junta falas seguidas da mesma pessoa. Uma pausa maior
 * que `maxGapMs` abre uma nova fala, porque entre os "Outros" ela costuma
 * indicar que outra pessoa começou a falar.
 */
export function mergeSegments(segments: Segment[], maxGapMs = 1500): Segment[] {
  const sorted = [...segments].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const merged: Segment[] = []
  for (const seg of sorted) {
    const text = seg.text.trim()
    if (!text) continue
    const last = merged[merged.length - 1]
    const gap = last?.end ? Date.parse(seg.start) - Date.parse(last.end) : 0
    if (last && last.speaker === seg.speaker && gap <= maxGapMs) {
      last.text = `${last.text} ${text}`
      if (seg.end) last.end = seg.end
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
/** Compara versões "1.2.3" (aceita "v" na frente). Positivo se `a` for mais nova. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string): number[] => v.replace(/^v/, '').split('-')[0].split('.').map((n) => Number(n) || 0)
  const pa = parts(a)
  const pb = parts(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/** Cronômetro compacto: "4:07" ou "1:02:09". */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`
  if (m > 0) return s > 0 ? `${m} min ${s} s` : `${m} min`
  return `${s} s`
}

/** Palavras normalizadas (minúsculas, sem acento e sem pontuação). */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * Remove falas do microfone que são só o eco do áudio do computador (quando a
 * pessoa usa alto-falante em vez de fone). Uma fala "Você" é eco quando a
 * maioria das suas palavras aparece em falas "Outros" no mesmo intervalo.
 */
export function removeEcho(segments: Segment[], windowMs = 2500, minOverlap = 0.6): Segment[] {
  const others = segments.filter((s) => s.speaker === 'Outros')
  if (others.length === 0) return segments
  return segments.filter((seg) => {
    if (seg.speaker !== 'Você') return true
    const words = normalizeWords(seg.text)
    if (words.length === 0) return false
    const start = Date.parse(seg.start)
    const end = seg.end ? Date.parse(seg.end) : start
    const nearby = new Set(
      others
        .filter((o) => {
          const oStart = Date.parse(o.start)
          const oEnd = o.end ? Date.parse(o.end) : oStart
          return oStart <= end + windowMs && oEnd >= start - windowMs
        })
        .flatMap((o) => normalizeWords(o.text))
    )
    if (nearby.size === 0) return true
    const shared = words.filter((w) => nearby.has(w)).length
    return shared / words.length < minOverlap
  })
}

/** Frases que o Whisper costuma inventar em trechos de silêncio ou ruído. */
const HALLUCINATIONS = [
  /legendas? (pela|por|da) comunidade/,
  /amara\.?org/,
  /^obrigad[oa] (por|pela) (assistir|atencao)\.?$/,
  /inscreva-?se no canal/,
  /^(legendas?|legendado|traducao)( e legendas?)? (por|:)/,
  /^\[?(musica|aplausos|risos|silencio)\]?\.?$/
]

export function isHallucination(text: string): boolean {
  const t = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
  if (!t || /^[\s.,!?…-]*$/.test(t)) return true
  return HALLUCINATIONS.some((re) => re.test(t))
}
