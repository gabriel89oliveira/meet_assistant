# Meet Assistant

Aplicativo desktop (Windows e macOS) que grava o **microfone** e o **áudio do computador** e
transcreve a conversa **no próprio computador**, sem serviços pagos. O resultado fica em
formato de chat e pode ser baixado em TXT:

```
[03/12/2026 14:02:15] Você: Bom dia, pessoal.
[03/12/2026 14:02:19] Outros: Bom dia. Vamos começar?
```

## Baixar e instalar

Os instaladores são gerados automaticamente pelo GitHub Actions a cada push
(workflow **Build**).

- **Versões publicadas:** aba **Releases** do repositório (para lançar uma versão nova, mude
  `version` no `package.json` e faça o merge na `main`: o build cria a tag `v<versão>` e a
  Release com os instaladores. Também funciona criar uma release com uma tag nova na página
  de Releases).
- **Builds de qualquer branch:** aba **Actions** › execução do workflow **Build** ›
  seção **Artifacts** (precisa estar logado no GitHub; o arquivo vem em `.zip`).

| Sistema | Arquivo |
|---|---|
| Windows 10/11 | `Meet-Assistant-<versão>-win-x64.exe` |
| macOS 13+ com chip Apple (M1 ou mais novo) | `Meet-Assistant-<versão>-mac-arm64.dmg` |
| macOS 13+ com Intel | `Meet-Assistant-<versão>-mac-x64.dmg` |

### Primeira abertura

O app não tem certificado pago da Microsoft nem da Apple, então o sistema pede uma
confirmação na primeira vez:

- **Windows:** na tela "O Windows protegeu o computador", clique em **Mais informações** ›
  **Executar assim mesmo**.
- **macOS:** arraste o app para Aplicativos e abra. Se aparecer "não foi possível verificar",
  vá em **Ajustes do Sistema › Privacidade e Segurança** e clique em **Abrir Mesmo Assim**.
  Se aparecer "está danificado", rode no Terminal:
  `xattr -cr "/Applications/Meet Assistant.app"`.
- Na primeira gravação, autorize o **Microfone** e, no macOS, a **Gravação de Tela e Áudio
  do Sistema** (o macOS exige essa permissão para capturar o áudio do computador; o vídeo
  não é gravado).
- Na primeira transcrição, o app baixa o modelo escolhido (550 MB no Preciso, 190 MB no
  Rápido). Depois disso funciona sem internet.

### Atualizações

O app procura versão nova nas Releases do GitHub ao abrir e a cada 4 horas.

- **Windows:** baixa sozinho em segundo plano e instala quando você fecha o app, ou na hora,
  pelo botão **Reiniciar e atualizar**.
- **macOS:** mostra um aviso com o botão **Baixar**. A troca automática no Mac exige um
  certificado pago da Apple (Apple Developer Program).

### Janela flutuante

Enquanto grava, se você minimizar o app ou trocar para outro programa (por exemplo, a reunião),
aparece uma janelinha por cima de tudo com o tempo de gravação, os níveis do microfone e do
áudio do computador e o botão **Parar**. Dá para arrastar para qualquer canto; o **×** esconde
(a gravação continua) e o outro botão volta para o app.

### Dicas para uma boa transcrição

- Use **fone de ouvido**. Sem fone, o microfone capta o som do alto-falante; o app remove
  a maior parte dessas repetições, mas o resultado é melhor com fone.
- A transcrição roda quando você para a gravação e leva alguns minutos por hora de áudio
  (mais rápido em Macs com chip Apple).

## Como funciona

| Parte | Decisão |
|---|---|
| App | Electron + React + TypeScript (electron-vite), visual do guia **G4** |
| Captura | Microfone e áudio do computador em trilhas separadas, WAV 16 kHz mono |
| Áudio do computador | Windows: loopback do sistema. macOS 13+: captura de áudio do sistema do Chromium |
| Transcrição | [whisper.cpp](https://github.com/ggml-org/whisper.cpp) `v1.9.6` embutido, em português, com VAD Silero para pular silêncios |
| Modelos | `large-v3-turbo` q5_0 (Preciso, padrão) ou `small` q5_1 (Rápido), baixados no 1º uso |
| Quem fala | Microfone = "Você", áudio do computador = "Outros" |
| Pós-processamento | Remove eco do alto-falante, frases inventadas em silêncio e ajusta o início de cada fala |
| Arquivos | Cada sessão ganha uma pasta (`2026-12-04 14-30 - Nome da sessão`) com o TXT e, se escolhido, o áudio. Padrão: `Documentos/Meet Assistant`; dá para trocar em **Configurações › Pasta dos arquivos** |
| Histórico | Lista de sessões e modelos ficam na pasta de dados do app (Windows: `%APPDATA%\Meet Assistant`; macOS: `~/Library/Application Support/Meet Assistant`) |
| Ícone | `build/icon.svg` (ícone "sparkles" do Lucide) → `build/icon.png`, usado pelo electron-builder |

## Desenvolvimento

Requer Node.js 20+, CMake e um compilador C++ (Visual Studio Build Tools no Windows,
Xcode Command Line Tools no macOS).

```bash
npm install
npm run whisper    # compila o whisper.cpp para o seu sistema (uma vez)
npm run dev        # abre o app com recarregamento automático
npm test           # testes
npm run typecheck  # checagem de tipos
npm run dist:win   # instalador do Windows (rodar no Windows)
npm run dist:mac   # .dmg para Mac com chip Apple (rodar no Mac)
```

Teste da transcrição com o whisper.cpp de verdade (usa os áudios de `test/fixtures`):

```bash
WHISPER_BIN=resources/bin/<os>-<arch>/whisper-cli \
WHISPER_MODEL=/caminho/ggml-small-q5_1.bin \
WHISPER_VAD=/caminho/ggml-silero-v5.1.2.bin \
npx vitest run src/main/transcriber.integration.test.ts
```

### Estrutura

```
src/
  main/              processo principal: gravação dos WAVs, modelos, whisper.cpp, IPC
  preload/           ponte segura entre a interface e o processo principal
  renderer/          interface em React (captura de áudio em renderer/src/recorder.ts)
  renderer/src/g4/   tokens e componentes do guia G4 (atualizar a partir do guia)
  shared/            tipos e formatação da transcrição
scripts/             compilação do whisper.cpp
.github/workflows/   build automático dos instaladores
```
