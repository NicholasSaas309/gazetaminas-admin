# GAZETA MINAS — Painel de administração

Painel de admin do GAZETA MINAS, em **repositório e domínio próprios**, separado do site.
Ele edita o repositório do site (`gazetaminas-backup`) pela API do GitHub e dispara a
coleta automática — **sem editor de notícia à mão** (as notícias são automáticas).

## Estrutura
```
gazetaminas-admin/
├─ index.html        ← painel (tela de login + app)
├─ css/painel.css
├─ js/github.js      ← cliente que fala com /api
├─ js/painel.js      ← telas (Dashboard, Fontes, Identidade & Cores, Atualização & Moderação)
└─ api/              ← backend (funções serverless do Vercel)
   ├─ _lib.js  login.js  me.js  read.js  save.js  dispatch.js  status.js
```

## Publicar no Vercel (projeto separado, domínio diferente)
1. **Vercel → Add New → Project →** importe o repositório `gazetaminas-admin`.
2. **Framework Preset:** Other. **Root Directory:** `./`. Sem build.
3. **Settings → Environment Variables** (Production + Preview + Development):

   | Variável | Obrigatória | Valor |
   |---|---|---|
   | `ADMIN_USER` | — | `Autor` (padrão `admin`) |
   | `ADMIN_PASSWORD` | ✅ | a senha do painel |
   | `GITHUB_TOKEN` | ✅ | fine-grained PAT com acesso ao repo **gazetaminas-backup**, *Contents: RW* e *Actions: RW* |
   | `SESSION_SECRET` | recomendado | texto aleatório longo |
   | `GITHUB_OWNER` / `GITHUB_REPO` / `GITHUB_BRANCH` | — | padrão `NicholasSaas309` / `gazetaminas-backup` / `main` |

4. **Deploy.** Em **Settings → Domains**, adicione o domínio que quiser para o painel.

## Ajuste no código
- `js/painel.js` → constante `SITE_URL`: troque pelo endereço público do **site**
  (usado só no link "Ver o site").

## Observações
- O painel só funciona publicado (ou com `vercel dev`), pois depende do backend `/api/*`.
- O token do GitHub fica **só** nas variáveis do Vercel — nunca no código nem no navegador.
- A sessão de login expira em 12h.
