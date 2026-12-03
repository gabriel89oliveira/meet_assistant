#!/usr/bin/env node
/**
 * Compila o whisper-cli (whisper.cpp) e copia para resources/bin/<os>-<arch>/,
 * de onde o electron-builder o embute no instalador.
 *
 *   node scripts/build-whisper.mjs              # sistema e arquitetura atuais
 *   node scripts/build-whisper.mjs --arch x64   # macOS Intel a partir de um Mac com chip Apple
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const WHISPER_VERSION = 'v1.9.6'
const root = resolve(import.meta.dirname, '..')
const archArg = process.argv.indexOf('--arch')
const arch = archArg > 0 ? process.argv[archArg + 1] : process.arch
const platform = process.platform
const osDir = { win32: 'win', darwin: 'mac', linux: 'linux' }[platform]
if (!osDir) throw new Error(`Sistema não suportado: ${platform}`)

const run = (cmd, args, opts = {}) => {
  console.log(`> ${cmd} ${args.join(' ')}`)
  execFileSync(cmd, args, { stdio: 'inherit', ...opts })
}

const cache = join(root, '.cache')
const src = join(cache, `whisper.cpp-${WHISPER_VERSION}`)
if (!existsSync(src)) {
  mkdirSync(cache, { recursive: true })
  run('git', ['clone', '--depth', '1', '--branch', WHISPER_VERSION, 'https://github.com/ggml-org/whisper.cpp', src])
}

// O VAD (Silero) é minúsculo e roda em milhares de pedaços pequenos. Com 4 threads fixas,
// em máquinas com poucos núcleos livres as threads ficam esperando umas às outras e o VAD
// fica ~100x mais lento. Com 1 thread ele é rápido em qualquer máquina.
const whisperCpp = join(src, 'src', 'whisper.cpp')
const vadThreads = '/*.n_thread                = */ 4,'
const original = readFileSync(whisperCpp, 'utf8')
if (original.includes(vadThreads)) {
  writeFileSync(whisperCpp, original.replace(vadThreads, '/*.n_thread                = */ 1,'))
  console.log('VAD ajustado para 1 thread')
} else if (!original.includes('/*.n_thread                = */ 1,')) {
  throw new Error('Não encontrei a configuração de threads do VAD no whisper.cpp; revise o script.')
}

const build = join(cache, `whisper-build-${osDir}-${arch}`)
const flags = [
  '-DCMAKE_BUILD_TYPE=Release',
  '-DBUILD_SHARED_LIBS=OFF',
  '-DWHISPER_BUILD_TESTS=OFF',
  '-DWHISPER_BUILD_SERVER=OFF',
  '-DGGML_NATIVE=OFF'
]
// Em x86-64 exige AVX2 (praticamente todo PC desde 2013), bem mais rápido que o básico.
const x86 = ['-DGGML_AVX=ON', '-DGGML_AVX2=ON', '-DGGML_FMA=ON', '-DGGML_F16C=ON']

if (platform === 'win32') {
  // Runtime do Visual C++ embutido: o usuário não precisa instalar nada.
  flags.push('-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded', '-DCMAKE_POLICY_DEFAULT_CMP0091=NEW', ...x86)
} else if (platform === 'darwin') {
  // Sem BLAS (Accelerate): com ele o VAD (Silero) fica ~40x mais lento na CPU.
  flags.push(
    `-DCMAKE_OSX_ARCHITECTURES=${arch === 'arm64' ? 'arm64' : 'x86_64'}`,
    '-DCMAKE_OSX_DEPLOYMENT_TARGET=13.0',
    '-DGGML_BLAS=OFF'
  )
  if (arch === 'arm64') flags.push('-DGGML_METAL=ON', '-DGGML_METAL_EMBED_LIBRARY=ON')
  else flags.push('-DGGML_METAL=OFF', ...x86)
} else {
  flags.push(...x86)
}

run('cmake', ['-S', src, '-B', build, ...flags])
run('cmake', ['--build', build, '--config', 'Release', '--target', 'whisper-cli', '-j', '4'])

const exe = platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'
const built = [join(build, 'bin', 'Release', exe), join(build, 'bin', exe)].find(existsSync)
if (!built) throw new Error('whisper-cli não foi gerado.')
const destDir = join(root, 'resources', 'bin', `${osDir}-${arch}`)
mkdirSync(destDir, { recursive: true })
copyFileSync(built, join(destDir, exe))
if (platform !== 'win32') chmodSync(join(destDir, exe), 0o755)
console.log(`whisper-cli pronto em ${join(destDir, exe)}`)
