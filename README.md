# Meet Assistant

Aplicativo desktop (Windows e macOS) que grava o **microfone** e o **áudio do sistema** e
transcreve a conversa **localmente**, sem depender de serviços pagos. O resultado fica em
formato de chat e pode ser baixado em TXT:

```
[03/12/2026 14:02:15] Você: Bom dia, pessoal.
[03/12/2026 14:02:19] Outros: Bom dia! Vamos começar?
```

## Decisões do projeto

| Tema | Decisão |
|---|---|
| Plataformas | Windows 10/11 e macOS 13+ |
| Tecnologia | Electron + React + TypeScript (electron-vite) |
| Visual | Guia de estilo **G4** (tokens e componentes `g4-*`, fonte Inter embutida, ícones Lucide) |
| Transcrição | whisper.cpp local, em português, processada ao **parar** a gravação |
| Modelo | `large-v3-turbo` (padrão, ~550 MB) ou `small` (rápido, ~190 MB), baixado no primeiro uso |
| Quem fala | Microfone = "Você", áudio do sistema = "Outros" |
| Exportação | TXT |
| Áudio | O usuário escolhe, por sessão, se quer manter a gravação |
| Histórico | Mantido localmente até o usuário excluir |

## Roteiro

- [x] **Etapa 1** – Estrutura do app: sessões com nome, iniciar/parar, histórico, exclusão,
      exportação TXT e configurações do modelo.
- [ ] **Etapa 2** – Captura do microfone e do áudio do sistema em trilhas separadas.
- [ ] **Etapa 3** – Transcrição com whisper.cpp (download do modelo e progresso).
- [ ] **Etapa 4** – Junção das trilhas em formato de chat com data e hora de cada fala.
- [ ] **Etapa 5** – Instaladores para Windows (`.exe`) e macOS (`.dmg`).

## Desenvolvimento

Requer Node.js 20+.

```bash
npm install
npm run dev        # abre o app com recarregamento automático
npm test           # testes
npm run typecheck  # checagem de tipos
npm run dist:win   # gera o instalador do Windows (rodar no Windows)
npm run dist:mac   # gera o .dmg do macOS (rodar no Mac)
```

Os dados ficam na pasta de dados do app:

- Windows: `%APPDATA%\Meet Assistant\sessions`
- macOS: `~/Library/Application Support/Meet Assistant/sessions`

## Estrutura

```
src/
  main/       processo principal do Electron (armazenamento, IPC, diálogos)
  preload/    ponte segura entre a interface e o processo principal
  renderer/   interface em React
  renderer/src/g4/  tokens e componentes do guia G4 (não editar à mão; atualizar a partir do guia)
  shared/     tipos e formatação da transcrição (usados nos dois lados)
```
