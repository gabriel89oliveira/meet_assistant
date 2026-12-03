import type { TrackId } from '@shared/types'

export type Levels = Record<TrackId, number>

interface Active {
  sessionId: string
  ctx: AudioContext
  streams: MediaStream[]
  nodes: AudioNode[]
}

function errorText(e: unknown): string {
  if (e instanceof DOMException) {
    if (e.name === 'NotAllowedError') return 'o acesso foi negado'
    if (e.name === 'NotFoundError') return 'nenhum dispositivo encontrado'
    if (e.name === 'NotReadableError') return 'o dispositivo está em uso por outro programa'
    if (e.name === 'NotSupportedError') return 'este sistema não permite'
  }
  return e instanceof Error ? e.message : String(e)
}

/**
 * Grava o microfone e o áudio do computador em trilhas separadas (16 kHz mono)
 * e envia os blocos ao processo principal, que grava os WAVs.
 */
export class Recorder {
  private active: Active | null = null
  private levels: Levels = { mic: 0, system: 0 }

  get recordingId(): string | null {
    return this.active?.sessionId ?? null
  }

  getLevels(): Levels {
    return { ...this.levels }
  }

  /**
   * Abre os dispositivos, marca a sessão como gravando e começa a enviar áudio.
   * Falha se o microfone não abrir; o áudio do computador é opcional (vira aviso).
   */
  async start(sessionId: string): Promise<void> {
    if (this.active) throw new Error('Já existe uma gravação em andamento.')
    if (!(await window.meet.ensureMicPermission())) {
      throw new Error(
        'O Meet Assistant não tem permissão para usar o microfone. Libere em Ajustes do Sistema › Privacidade e Segurança › Microfone.'
      )
    }

    let mic: MediaStream
    try {
      mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      })
    } catch (e) {
      throw new Error(`Não foi possível usar o microfone: ${errorText(e)}.`)
    }

    const warnings: string[] = []
    let system: MediaStream | null = null
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: { frameRate: 1, width: 320, height: 180 }
      })
      if (display.getAudioTracks().length > 0) {
        system = display
      } else {
        display.getTracks().forEach((t) => t.stop())
        warnings.push('O áudio do computador não está disponível neste sistema. Só o microfone foi gravado.')
      }
    } catch (e) {
      warnings.push(`O áudio do computador não foi gravado (${errorText(e)}). Só o microfone foi gravado.`)
    }

    const streams = system ? [mic, system] : [mic]
    const stopStreams = (): void => streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))

    let ctx: AudioContext | null = null
    try {
      await window.meet.startSession(sessionId)
      ctx = new AudioContext({ sampleRate: 16000 })
      await ctx.audioWorklet.addModule(new URL('pcm-recorder.js', document.baseURI).href)

      const sink = ctx.createGain()
      sink.gain.value = 0
      sink.connect(ctx.destination)

      const tracks: [TrackId, MediaStream][] = system ? [['mic', mic], ['system', system]] : [['mic', mic]]
      const nodes: AudioNode[] = [sink]
      const pending: (() => void)[] = []
      for (const [id, stream] of tracks) {
        const source = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()))
        const node = new AudioWorkletNode(ctx, 'pcm-recorder', { numberOfInputs: 1, numberOfOutputs: 1 })
        node.port.onmessage = (ev: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => {
          this.levels[id] = Math.min(1, ev.data.rms * 6)
          window.meet.sendAudio(sessionId, id, ev.data.pcm)
        }
        nodes.push(source, node)
        pending.push(() => {
          source.connect(node)
          node.connect(sink)
        })
      }

      await window.meet.beginCapture(
        sessionId,
        new Date().toISOString(),
        tracks.map(([id]) => id),
        warnings
      )
      // Conecta todas as trilhas juntas, para começarem no mesmo instante.
      pending.forEach((connect) => connect())
      this.active = { sessionId, ctx, streams, nodes }
    } catch (e) {
      stopStreams()
      await ctx?.close().catch(() => undefined)
      throw e
    }
  }

  /** Para os dispositivos. O processo principal fecha os arquivos ao encerrar a sessão. */
  async stop(): Promise<void> {
    const a = this.active
    if (!a) return
    this.active = null
    this.levels = { mic: 0, system: 0 }
    // Continua gravando um instante para o último bloco de áudio completar.
    await new Promise((r) => setTimeout(r, 600))
    a.nodes.forEach((n) => n.disconnect())
    a.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
    await a.ctx.close().catch(() => undefined)
  }
}

export const recorder = new Recorder()
