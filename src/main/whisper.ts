import { spawn, type ChildProcess } from 'node:child_process'
import { promises as fs } from 'node:fs'

export interface WhisperSegment {
  fromMs: number
  toMs: number
  text: string
}

export interface WhisperOptions {
  bin: string
  model: string
  vadModel?: string
  wav: string
  threads: number
  /** Desliga a aceleração por GPU (Metal no Mac). */
  noGpu?: boolean
  onProgress?: (percent: number) => void
  /** Encerra o motor se ficar este tempo sem dar sinal (padrão: 10 min). */
  stallMs?: number
}

const running = new Set<ChildProcess>()

/** Encerra transcrições em andamento (ao fechar o app). */
export function killAllWhisper(): void {
  for (const child of running) child.kill()
}

/** Roda o whisper.cpp em um arquivo WAV e devolve as falas com tempos relativos ao início do arquivo. */
export async function runWhisper(opts: WhisperOptions): Promise<WhisperSegment[]> {
  const outBase = opts.wav.replace(/\.wav$/i, '') + '.whisper'
  const args = [
    '-m', opts.model,
    '-f', opts.wav,
    '-l', 'pt',
    '-t', String(opts.threads),
    '-bs', '5',
    '-sns',
    '-pp',
    '-oj',
    '-of', outBase
  ]
  if (opts.vadModel) args.push('--vad', '-vm', opts.vadModel)
  if (opts.noGpu) args.push('-ng')

  const stderrTail: string[] = []
  await new Promise<void>((resolveRaw, rejectRaw) => {
    let settled = false
    const resolve = (): void => {
      if (!settled) (settled = true), resolveRaw()
    }
    const reject = (e: Error): void => {
      if (!settled) (settled = true), rejectRaw(e)
    }
    const child = spawn(opts.bin, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    running.add(child)
    let lastActivity = Date.now()
    let stalled = false
    const stallMs = opts.stallMs ?? 10 * 60_000
    const watchdog = setInterval(() => {
      if (Date.now() - lastActivity > stallMs) {
        stalled = true
        clearInterval(watchdog)
        child.kill()
        reject(new Error('O motor de transcrição travou e foi encerrado.'))
      }
    }, Math.min(5000, stallMs))
    let buffer = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      lastActivity = Date.now()
      buffer += chunk
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const m = /progress\s*=\s*(\d+)%/.exec(line)
        if (m) opts.onProgress?.(Number(m[1]))
        stderrTail.push(line)
        if (stderrTail.length > 20) stderrTail.shift()
      }
    })
    child.on('error', (err) => {
      clearInterval(watchdog)
      running.delete(child)
      reject(new Error(`Não foi possível iniciar o motor de transcrição: ${err.message}`))
    })
    child.on('close', (code, signal) => {
      clearInterval(watchdog)
      running.delete(child)
      if (stalled) reject(new Error('O motor de transcrição travou e foi encerrado.'))
      else if (code === 0) resolve()
      else
        reject(
          new Error(
            `O motor de transcrição parou (${signal ?? `código ${code}`}). ` +
              stderrTail.filter((l) => /error|fail/i.test(l)).slice(-2).join(' ')
          )
        )
    })
  })

  const jsonPath = `${outBase}.json`
  try {
    const raw = await fs.readFile(jsonPath, 'utf8')
    return parseWhisperJson(raw)
  } finally {
    await fs.rm(jsonPath, { force: true })
  }
}

interface WhisperJson {
  transcription?: { offsets?: { from: number; to: number }; text?: string }[]
}

export function parseWhisperJson(raw: string): WhisperSegment[] {
  const data = JSON.parse(raw) as WhisperJson
  return (data.transcription ?? [])
    .map((t) => ({
      fromMs: t.offsets?.from ?? 0,
      toMs: t.offsets?.to ?? 0,
      text: (t.text ?? '').trim()
    }))
    .filter((s) => s.text.length > 0)
}
