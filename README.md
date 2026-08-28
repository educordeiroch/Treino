# Treinos — PWA de academia para iPhone

App pessoal de registro de treinos. HTML, CSS e JavaScript puros (ES modules), **sem
framework, sem build, sem npm, sem CDN e sem servidor**. Todos os dados ficam no
IndexedDB do próprio aparelho. Funciona 100% offline depois do primeiro carregamento.

---

## 1. Arquivos

| Arquivo | O que faz |
| --- | --- |
| `index.html` | Casca do app: metatags de iOS/PWA, navegação inferior, barra de descanso |
| `styles.css` | Tema escuro por padrão (`prefers-color-scheme`), safe areas, alvos de toque de 48px |
| `app.js` | Rotas por hash, troca de telas, barra de descanso, boot e registro do service worker |
| `roteador.js` | Roteamento `#/treinar`, `#/historico/:id`, … |
| `db.js` | Wrapper próprio de IndexedDB (stores, índices, transações) |
| `seed.js` | Biblioteca inicial de 50 exercícios + divisão PPL + Upper/Lower em 6 dias |
| `estado.js` | Preferências do app e sessão em andamento |
| `sessao.js` | Regras da sessão: iniciar, registrar série, cardio, finalizar, descartar |
| `estatisticas.js` | Volume, recordes, 1RM de Epley, estagnação, resumo semanal |
| `timer.js` | Descanso por timestamp, som via Web Audio, vibração, Screen Wake Lock |
| `charts.js` | Gráficos de linha e barras desenhados à mão em `<canvas>` |
| `backup.js` | Exportação JSON/CSV, importação com validação, lembrete de 14 dias |
| `ui.js` | Avisos, folhas modais, ícones SVG inline |
| `seletores.js` | Folhas de escolher exercício / criar exercício / escolher treino |
| `vista-*.js` | As telas: treinar, sessão, histórico, exercícios, modelos, ajustes |
| `sw.js` | Service worker cache-first, versionado, com atualização em segundo plano |
| `manifest.webmanifest` | `display: standalone`, ícones 192/512 e 180 em base64 embutido |
| `icon.svg` | Ícone vetorial |

Nenhum arquivo binário: os PNGs do manifesto e o `apple-touch-icon` estão embutidos
como data URI, então dá para copiar o projeto inteiro em texto.

---

## 2. Testar no computador

Um servidor estático qualquer serve. Com Python (já vem no macOS e no Windows via
Microsoft Store):

```bash
python -m http.server 8765
```

Abra `http://localhost:8765`. O service worker também funciona em `localhost`.

Alternativas: `npx serve .` ou a extensão *Live Server* do VS Code.

Para testar como no celular: DevTools → ícone de dispositivo → iPhone.
Para ver o app offline de verdade: carregue uma vez, pare o servidor e recarregue.

---

## 3. Publicar de graça em HTTPS (GitHub Pages)

O iPhone só instala PWA a partir de HTTPS. Passo a passo:

1. Crie uma conta em <https://github.com> (se ainda não tiver).
2. Clique em **New repository**, nome `treinos`, visibilidade **Public**, e crie.
3. Na página do repositório vazio, clique em **uploading an existing file** e arraste
   **todos** os arquivos desta pasta (menos o `prompt-app-treinos-pwa.md`, se preferir).
   Confirme em **Commit changes**.
4. Vá em **Settings → Pages**.
5. Em *Build and deployment* → *Source*, escolha **Deploy from a branch**;
   em *Branch*, escolha `main` e a pasta `/ (root)`. Clique em **Save**.
6. Aguarde 1–2 minutos e recarregue a página. O endereço aparece no topo, no formato
   `https://SEU-USUARIO.github.io/treinos/`.

Como todos os caminhos do app são relativos (`./app.js`, `./sw.js`, `start_url: "./index.html"`),
funciona em subpasta sem nenhum ajuste.

Para atualizar depois: suba os arquivos alterados **e** aumente a constante `VERSAO`
em `sw.js` (e em `versao.js`), senão o navegador continua servindo a versão em cache.

---

## 4. Instalar no iPhone

1. Abra o endereço `https://…github.io/treinos/` **no Safari** (não funciona pelo
   Chrome ou pelo app do Instagram — precisa ser o Safari).
2. Toque no botão **Compartilhar** (o quadrado com a seta para cima).
3. Role e toque em **Adicionar à Tela de Início**.
4. Ajuste o nome (“Treinos”) e toque em **Adicionar**.
5. Abra o app pelo ícone criado. Ele roda em tela cheia, sem barra do Safari.
6. Ainda com internet, navegue pelas quatro abas uma vez para o service worker
   terminar de cachear tudo. Depois disso pode desligar os dados: abre offline.
7. Em **Ajustes**, toque em *Solicitar armazenamento persistente* — instalado na tela
   de início, o iOS costuma conceder, e aí o sistema não apaga o banco por falta de uso.

---

## 5. Usar no dia a dia

- **Treinar** mostra o treino do dia (segunda a sábado; domingo é descanso) e o botão
  *Iniciar treino*. Dá para escolher outro treino a qualquer momento.
- Cada série já vem **pré-preenchida**: primeiro com o que você fez hoje nesse
  exercício, senão com a última vez que treinou ele. Confirmar é **um toque** no ✓.
- A barra sob a linha ativa tem **±2,5 kg**, **±1 rep** e **repetir anterior**, além dos
  marcadores *aquecimento* e *falha* (séries de aquecimento não contam em volume nem em recordes).
- O **descanso** começa sozinho ao confirmar cada série e é calculado por timestamp:
  pode bloquear a tela ou sair do app que o tempo continua certo. Se acabar enquanto o
  app estava fechado, ele avisa ao voltar.
- Fechou o app no meio do treino? Ao reabrir, a tela inicial oferece **Retomar**.
- **Histórico** filtra por tipo de treino e por período; cada sessão abre em detalhe.
- **Exercícios → toque em um exercício** mostra recordes (maior carga, maior volume
  numa série, 1RM estimado por Epley), gráfico de carga, gráfico de volume, histórico
  completo e o aviso de **progresso parado** (3+ sessões sem recorde novo).
- **Ajustes** guarda backup, preferências e o gerenciador de modelos.

---

## 6. Backup

- **Exportar JSON** gera o arquivo completo (tudo que dá para reimportar). No iPhone,
  abre a folha de compartilhamento — salve em *Arquivos*, no iCloud Drive ou mande para
  você mesmo. No computador, cai na pasta de downloads.
- **CSV de séries** e **CSV de cardio** são para análise em planilha (separador `;` e
  vírgula decimal, prontos para Excel/Numbers em português).
- **Importar JSON** aceita dois modos: *mesclar* (sobrescreve registros com o mesmo id
  e mantém o resto) ou *substituir tudo*.
- Se passarem 14 dias sem exportar, aparece um lembrete discreto na tela inicial.

> O iOS pode limpar dados de sites pouco usados. Instalar na tela de início + conceder
> armazenamento persistente + exportar de vez em quando resolve na prática.

---

## 7. Personalizar

- **Ajustes → Gerenciar modelos**: renomear, trocar o dia da semana, reordenar
  exercícios com as setas, mudar séries/repetições/descanso, criar e apagar modelos.
- **Exercícios → Novo exercício**: nome, grupo muscular, equipamento, descanso padrão
  e observações. Também dá para criar um exercício direto de dentro do treino.
- **Ajustes → Restaurar a divisão padrão** devolve a PPL + Upper/Lower original sem
  tocar no histórico.

---

## 8. Notas técnicas

- Object stores: `exercicios`, `modelos`, `sessoes`, `series`, `cardio`, `meta`.
  O índice composto `series.exercicio_data` (`[exercicioId, dataEm]`) é o que permite
  puxar todo o histórico de um exercício já em ordem cronológica.
- Volume = Σ(carga × reps) das séries que não são de aquecimento.
- 1RM de Epley: `carga × (1 + reps / 30)`.
- Estagnação: conta quantas sessões se passaram desde o último recorde de carga
  máxima e de volume; 3 ou mais em qualquer um dos dois acende o aviso.
- Campos de entrada usam `font-size` ≥ 16px (o Safari não dá zoom ao focar),
  `inputmode="decimal"` na carga e `inputmode="numeric"` nas repetições.
- O layout respeita `env(safe-area-inset-*)`, então nada colide com a Dynamic Island
  nem com a barra inferior.
- Vibração: `navigator.vibrate` não existe no Safari do iOS; o alerta sonoro (Web Audio)
  cobre esse caso. O som é liberado no primeiro toque na tela, exigência do iOS.
- Screen Wake Lock funciona no iOS 16.4+; há um botão para desligar durante o treino.
- Depuração: `window.__treinos` expõe `bd`, `app` e `timer` no console do Safari.
