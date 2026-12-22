/* ==========================================================================
   Painel GAZETA MINAS — administração do sistema (sem publicar notícia à mão)
   ========================================================================== */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => (s == null ? "" : String(s)).replace(/[&<>"]/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const raiz = () => $("#raiz");

// extrai o objeto {...} de um arquivo tipo "window.X = {...};"
function objDeJs(texto) {
  const i = texto.indexOf("{"), j = texto.lastIndexOf("}");
  return JSON.parse(texto.slice(i, j + 1));
}
function dataBR(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleString("pt-BR");
}
const MESES_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function diaCurto(iso) { const [, m, d] = iso.split("-"); return `${d}/${m}`; }       // 2026-12-07 -> 07/12
function mesCurto(iso) { const [a, m] = iso.split("-"); return `${MESES_PT[(+m) - 1]}/${a.slice(2)}`; } // 2026-12 -> dez/26
function nBR(n) { return (n || 0).toLocaleString("pt-BR"); }
function barrasVisitas(itens, rotulo) {
  const max = Math.max(1, ...itens.map(x => x.n));
  return itens.map(x => {
    const pct = Math.round((x.n / max) * 100);
    return `<div class="vbar-row"><span class="vbar-rot">${esc(rotulo(x))}</span>
      <span class="vbar-track"><span class="vbar-fill" style="width:${pct}%"></span></span>
      <span class="vbar-num">${nBR(x.n)}</span></div>`;
  }).join("");
}

let SECAO = "dashboard";
let CACHE_NOTICIAS = null;

// >>> Endereço do SITE publicado (usado no botão "Ver o site" e na prévia de anúncios) <<<
const SITE_URL = "https://gazetaminas.org.br";

/* ---------------------------- NOTÍCIAS --------------------------------- */
// Lê via backend (o painel tem domínio próprio, separado do site).
async function lerNoticias() {
  if (CACHE_NOTICIAS) return CACHE_NOTICIAS;
  const { texto } = await GH.lerArquivo("jornal/dados/noticias.js");
  CACHE_NOTICIAS = objDeJs(texto);
  return CACHE_NOTICIAS;
}

/* =============================== TELA DE ACESSO ========================= */
function telaLogin(erro) {
  raiz().innerHTML = `
  <div class="login-fundo">
    <form class="login-card" onsubmit="return entrar(event)">
      <div class="login-logo"><span>GAZETA</span><b>MINAS</b></div>
      <div class="login-sub">Painel de administração</div>
      ${erro ? `<div class="alerta erro">${esc(erro)}</div>` : ""}
      <label>Usuário</label>
      <input id="in-user" type="text" autocomplete="username" required>
      <label>Senha</label>
      <input id="in-senha" type="password" autocomplete="current-password" required>
      <button class="btn-primary" type="submit">Entrar</button>
    </form>
  </div>`;
}

async function entrar(ev) {
  ev.preventDefault();
  const btn = $(".login-card button");
  btn.disabled = true; btn.textContent = "Entrando...";
  try {
    await GH.login($("#in-user").value, $("#in-senha").value);
    mostrarApp();
    toast("Bem-vindo!");
  } catch (e) {
    telaLogin(e.message);
  }
  return false;
}
window.entrar = entrar;

function sair() { GH.sair(); CACHE_NOTICIAS = null; telaLogin(); }
window.sair = sair;

/* =============================== APP (layout) ========================== */
const MENU = [
  ["dashboard",  "Painel",                "▦"],
  ["jornalistas","Jornalistas",           "📝"],
  ["fontes",     "Fontes (feeds)",        "📡"],
  ["publicidade","Publicidade",           "🖼"],
  ["identidade", "Identidade & Cores",    "🎨"],
  ["atualizacao","Atualização & Moderação","⟳"]
];

function mostrarApp() {
  raiz().innerHTML = `
  <div class="wrap">
    <aside class="side">
      <div class="side-logo"><span>GAZETA</span><b>MINAS</b></div>
      <nav>${MENU.map(([id, nome, ic]) =>
        `<a href="#" data-sec="${id}" onclick="return irPara('${id}')">
           <i>${ic}</i> ${esc(nome)}</a>`).join("")}</nav>
      <a class="site-link" href="${SITE_URL}" target="_blank">↗ Ver o site</a>
    </aside>
    <div class="conteudo-wrap">
      <header class="topo">
        <div id="titulo-secao"></div>
        <div class="topo-dir">
          <span class="repo-chip">Administração</span>
          <button class="btn-ghost" onclick="sair()">Sair</button>
        </div>
      </header>
      <main id="conteudo"></main>
    </div>
  </div>
  <div id="toast" class="toast"></div>`;
  irPara(SECAO);
}

function irPara(sec) {
  SECAO = sec;
  document.querySelectorAll(".side nav a").forEach(a =>
    a.classList.toggle("ativo", a.dataset.sec === sec));
  const titulo = (MENU.find(m => m[0] === sec) || [, "Painel"])[1];
  $("#titulo-secao").innerHTML = `<h1>${esc(titulo)}</h1>`;
  if (sec === "dashboard") viewDashboard();
  else if (sec === "jornalistas") viewJornalistas();
  else if (sec === "fontes") viewFontes();
  else if (sec === "publicidade") viewPublicidade();
  else if (sec === "identidade") viewIdentidade();
  else if (sec === "atualizacao") viewAtualizacao();
  return false;
}
window.irPara = irPara;

function toast(msg, erro) {
  const t = $("#toast"); if (!t) return;
  t.textContent = msg; t.className = "toast mostra" + (erro ? " erro" : "");
  setTimeout(() => (t.className = "toast"), 3800);
}
const carregando = (txt) => `<div class="carregando">${esc(txt || "Carregando...")}</div>`;

/* =============================== DASHBOARD ============================= */
async function viewDashboard() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Lendo status do sistema...");
  try {
    const d = await lerNoticias();
    const ns = d.noticias || [];
    const porEd = {}, porFonte = {};
    ns.forEach(n => {
      porEd[n.editoria] = (porEd[n.editoria] || 0) + 1;
      porFonte[n.fonte || "—"] = (porFonte[n.fonte || "—"] || 0) + 1;
    });
    let run = null;
    try { run = await GH.ultimaExecucao(); } catch (e) { /* ignora */ }
    let vis = null;
    try { vis = await GH.visitas(); } catch (e) { /* ignora */ }

    const runHtml = run
      ? `<b>${esc(run.conclusion || run.status)}</b> — ${dataBR(run.run_started_at || run.created_at)}
         <a href="${esc(run.html_url)}" target="_blank">ver log ↗</a>`
      : "sem execuções registradas";

    const linha = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v}</td></tr>`).join("");

    const visCards = (vis && vis.configurado) ? `
        <div class="card destaque"><div class="card-num">${nBR(vis.hoje)}</div><div class="card-rot">Visitas hoje</div></div>
        <div class="card destaque"><div class="card-num">${nBR(vis.mes)}</div><div class="card-rot">Visitas no mês</div></div>
        <div class="card destaque"><div class="card-num">${nBR(vis.total)}</div><div class="card-rot">Visitas no total</div></div>` : "";

    const visSecao = (vis && vis.configurado) ? `
      <div class="colunas">
        <div class="painel-box"><h3>Visitas por dia <small style="color:var(--cinza);font-weight:500">· últimos 14 dias</small></h3>
          <div class="vbars">${barrasVisitas(vis.dias, x => diaCurto(x.d))}</div></div>
        <div class="painel-box"><h3>Visitas por mês <small style="color:var(--cinza);font-weight:500">· últimos 6 meses</small></h3>
          <div class="vbars">${barrasVisitas(vis.meses, x => mesCurto(x.m))}</div></div>
      </div>` : `
      <div class="painel-box">
        <h3>Visitas</h3>
        <p class="dica">O contador de visitas ainda não está ativado. É preciso ligar o banco
          (Upstash Redis) no Vercel do painel. Assim que ligar, os números aparecem aqui
          automaticamente — por dia e por mês.</p>
      </div>`;

    alvo.innerHTML = `
      <div class="cards">
        <div class="card"><div class="card-num">${ns.length}</div><div class="card-rot">Notícias publicadas</div></div>
        <div class="card"><div class="card-num">${(d.editorias || []).length}</div><div class="card-rot">Editorias</div></div>
        <div class="card"><div class="card-num">${(d.fontes || []).length}</div><div class="card-rot">Fontes</div></div>
        <div class="card"><div class="card-num pequeno">${dataBR(d.atualizado_em)}</div><div class="card-rot">Última coleta</div></div>
        ${visCards}
      </div>
      ${visSecao}
      <div class="painel-box">
        <h3>Última atualização automática (GitHub Actions)</h3>
        <p>${runHtml}</p>
        <button class="btn-primary" onclick="irPara('atualizacao')">Ir para Atualização →</button>
      </div>
      <div class="colunas">
        <div class="painel-box"><h3>Por editoria</h3>
          <table class="tab"><thead><tr><th>Editoria</th><th class="num">Qtd</th></tr></thead>
          <tbody>${linha(porEd)}</tbody></table></div>
        <div class="painel-box"><h3>Por fonte</h3>
          <table class="tab"><thead><tr><th>Fonte</th><th class="num">Qtd</th></tr></thead>
          <tbody>${linha(porFonte)}</tbody></table></div>
      </div>`;
  } catch (e) {
    alvo.innerHTML = `<div class="alerta erro">${esc(e.message)}</div>`;
  }
}

/* =============================== JORNALISTAS ========================== */
let JOR_FILA = [];

async function viewJornalistas() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Carregando área de jornalistas...");
  let link = { url: "", codigo: "" };
  try { link = await GH.jorLink(); } catch (e) { /* usa vazio */ }
  try { JOR_FILA = await GH.jorFila(); }
  catch (e) {
    alvo.innerHTML = `<div class="alerta erro">${esc(e.message)}</div>
      <p class="dica">A área de jornalistas precisa do banco (Upstash Redis) ligado no Vercel —
      o mesmo do contador de visitas.</p>`;
    return;
  }
  const linhas = JOR_FILA.length
    ? JOR_FILA.map(m => `<tr>
        <td>${esc(m.autor || "—")}</td>
        <td class="tit">${esc(m.titulo)}</td>
        <td>${esc(m.editoria || "")}</td>
        <td>${dataBR(m.enviado_em)}</td>
        <td class="centro"><button class="btn-primary" onclick="jorLer('${m.id}')">Ler</button></td>
      </tr>`).join("")
    : `<tr><td colspan="5" style="color:var(--cinza)">Nenhuma matéria aguardando aprovação.</td></tr>`;

  alvo.innerHTML = `
    <div class="painel-box">
      <h3>Convidar jornalistas</h3>
      <p class="dica">Envie este link para cada jornalista <b>criar a própria conta</b> (usuário e senha).
        Depois, eles entram com os mesmos dados nessa mesma página. As matérias que enviarem
        aparecem aqui embaixo para você ler e aprovar.</p>
      <div class="jor-link">
        <input id="jor-url" readonly value="${esc(link.url)}">
        <button class="btn-ghost" type="button" onclick="jorCopiar()">Copiar link</button>
        <a class="btn-ghost" href="${esc(link.url)}" target="_blank">Abrir</a>
      </div>
    </div>
    <div class="painel-box">
      <h3>Matérias aguardando aprovação <small style="color:var(--cinza);font-weight:500">· ${JOR_FILA.length}</small></h3>
      <table class="tab"><thead><tr><th>Autor</th><th>Título</th><th>Editoria</th><th>Enviada</th><th></th></tr></thead>
        <tbody>${linhas}</tbody></table>
    </div>
    <div id="jor-modal"></div>`;
}

function jorCopiar() {
  const inp = $("#jor-url"); if (!inp) return;
  inp.select();
  if (navigator.clipboard) navigator.clipboard.writeText(inp.value).then(() => toast("Link copiado!"));
  else { document.execCommand("copy"); toast("Link copiado!"); }
}
window.jorCopiar = jorCopiar;

async function jorLer(id) {
  toast("Abrindo matéria...");
  try {
    const m = await GH.jorVer(id);
    const mime = (m.imagem_ext === "jpg" || !m.imagem_ext) ? "jpeg" : m.imagem_ext;
    const foto = (m.tem_imagem && m.imagem_b64)
      ? `<img class="jor-foto" src="data:image/${mime};base64,${m.imagem_b64}">` : "";
    const corpo = esc(m.corpo || "").replace(/\n/g, "<br>");
    $("#jor-modal").innerHTML = `
      <div class="modal-fundo" onclick="jorFechar(event)">
        <div class="modal" onclick="event.stopPropagation()">
          <div class="modal-topo">
            <div><span class="selo azul">Aguardando</span> <b>${esc(m.editoria || "")}</b></div>
            <button class="btn-x" type="button" onclick="jorFechar()">✕</button>
          </div>
          <h2 class="jor-tit">${esc(m.titulo || "")}</h2>
          ${m.subtitulo ? `<p class="jor-sub">${esc(m.subtitulo)}</p>` : ""}
          <p class="jor-autor">Por ${esc(m.autor || m.usuario)} · ${dataBR(m.enviado_em)}</p>
          ${foto}
          <div class="jor-corpo">${corpo}</div>
          <div class="modal-acoes">
            <input id="jor-nota" placeholder="Motivo (preencha se for rejeitar)">
            <span class="espaco"></span>
            <button class="btn-ghost" type="button" onclick="jorRejeitar('${m.id}')">Rejeitar</button>
            <button class="btn-primary" type="button" onclick="jorAprovar('${m.id}')">Aprovar e publicar</button>
          </div>
        </div>
      </div>`;
  } catch (e) { toast(e.message, true); }
}
window.jorLer = jorLer;

function jorFechar(ev) {
  if (ev && ev.type === "click" && ev.target !== ev.currentTarget) return;
  const el = $("#jor-modal"); if (el) el.innerHTML = "";
}
window.jorFechar = jorFechar;

async function jorAprovar(id) {
  if (!confirm("Aprovar e publicar esta matéria no site?")) return;
  try { toast("Publicando..."); await GH.jorAprovar(id); toast("Matéria publicada no site!"); jorFechar(); viewJornalistas(); }
  catch (e) { toast(e.message, true); }
}
window.jorAprovar = jorAprovar;

async function jorRejeitar(id) {
  const nota = (($("#jor-nota") || {}).value || "").trim();
  if (!nota && !confirm("Rejeitar sem informar o motivo?")) return;
  try { toast("Rejeitando..."); await GH.jorRejeitar(id, nota); toast("Matéria rejeitada."); jorFechar(); viewJornalistas(); }
  catch (e) { toast(e.message, true); }
}
window.jorRejeitar = jorRejeitar;

/* =============================== FONTES =============================== */
let FEEDS_OBJ = null;

async function viewFontes() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Lendo feeds.json...");
  try {
    const { texto } = await GH.lerArquivo("feeds.json");
    FEEDS_OBJ = JSON.parse(texto);
    renderFontes();
  } catch (e) {
    alvo.innerHTML = `<div class="alerta erro">${esc(e.message)}</div>`;
  }
}

function renderFontes() {
  const fontes = FEEDS_OBJ.fontes || FEEDS_OBJ.editorias || [];
  const linhas = fontes.map((f, i) => `
    <tr>
      <td><input value="${esc(f.nome)}" data-i="${i}" data-k="nome"></td>
      <td><input value="${esc(f.fonte || "")}" data-i="${i}" data-k="fonte"></td>
      <td><input value="${esc(f.feed)}" data-i="${i}" data-k="feed" class="wide"></td>
      <td class="centro"><input type="checkbox" data-i="${i}" data-k="ativo"
          ${f.ativo === false ? "" : "checked"}></td>
      <td class="centro"><button class="btn-x" onclick="removerFonte(${i})" title="Remover">✕</button></td>
    </tr>`).join("");

  $("#conteudo").innerHTML = `
    <div class="painel-box">
      <p class="dica">Fontes de RSS que alimentam o site. Desmarque <b>Ativa</b> para pausar sem apagar.
         As notícias são coletadas automaticamente destas fontes.</p>
      <table class="tab editavel">
        <thead><tr><th>Editoria</th><th>Crédito (fonte)</th><th>Feed (URL do RSS)</th>
          <th class="centro">Ativa</th><th></th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
      <div class="acoes">
        <button class="btn-ghost" onclick="addFonte()">+ Adicionar fonte</button>
        <span class="espaco"></span>
        <button class="btn-primary" onclick="salvarFontes(false)">Salvar</button>
        <button class="btn-primary alt" onclick="salvarFontes(true)">Salvar e atualizar agora</button>
      </div>
    </div>`;
}

function coletarFontesDaTela() {
  const fontes = [];
  const base = FEEDS_OBJ.fontes || FEEDS_OBJ.editorias || [];
  base.forEach((_, i) => fontes.push({ nome: "", fonte: "", feed: "", ativo: true }));
  document.querySelectorAll("#conteudo .editavel input").forEach(inp => {
    const i = +inp.dataset.i, k = inp.dataset.k;
    if (k === "ativo") fontes[i][k] = inp.checked;
    else fontes[i][k] = inp.value.trim();
  });
  return fontes.filter(f => f.feed);   // descarta linhas sem URL
}

function addFonte() {
  const arr = coletarFontesDaTela();
  arr.push({ nome: "Geral", fonte: "", feed: "", ativo: true });
  (FEEDS_OBJ.fontes ? (FEEDS_OBJ.fontes = arr) : (FEEDS_OBJ.editorias = arr));
  renderFontes();
}
window.addFonte = addFonte;

function removerFonte(i) {
  const arr = coletarFontesDaTela();
  arr.splice(i, 1);
  (FEEDS_OBJ.fontes ? (FEEDS_OBJ.fontes = arr) : (FEEDS_OBJ.editorias = arr));
  renderFontes();
}
window.removerFonte = removerFonte;

async function salvarFontes(tambemAtualizar) {
  const arr = coletarFontesDaTela();
  if (FEEDS_OBJ.fontes) FEEDS_OBJ.fontes = arr; else FEEDS_OBJ.editorias = arr;
  const texto = JSON.stringify(FEEDS_OBJ, null, 2) + "\n";
  try {
    toast("Salvando feeds.json...");
    await GH.gravarArquivo("feeds.json", texto, "Painel: atualiza fontes (feeds.json)");
    if (tambemAtualizar) { await GH.atualizarAgora(); toast("Salvo. Coleta disparada!"); }
    else toast("Fontes salvas. O site será republicado.");
  } catch (e) { toast("Erro: " + e.message, true); }
}
window.salvarFontes = salvarFontes;

/* =============================== PUBLICIDADE ========================== */
let PUB_OBJ = null;
let PUB_KEY = 0;   // contador p/ ids únicos dos editores de item
const CAMINHO_PUB = "jornal/dados/anuncios.js";
const SLOTS_PUB = [
  ["superior", "Topo (full)",       "1500×250"],
  ["meio",     "Meio (full)",       "1500×250"],
  ["inferior", "Inferior (full)",   "1500×250"],
  ["lateral",  "Lateral (sidebar)", "300×250"]
];
const nomeSlot = (id) => (SLOTS_PUB.find(s => s[0] === id) || [, id])[1];

// Normaliza qualquer formato antigo ({...} por slot) para o novo (lista [] por slot).
function normalizaPub(obj) {
  const out = {};
  for (const [id] of SLOTS_PUB) {
    const v = obj ? obj[id] : null;
    if (Array.isArray(v)) out[id] = v.slice();
    else if (v && (v.imagem || v.video || v.legenda || v.link)) out[id] = [v];
    else out[id] = [];
  }
  return out;
}

// Editor de UM anúncio dentro de um espaço.
function itemEditorHTML(slot, key, a) {
  a = a || {};
  const k = slot + "-" + key;
  const midia = a.video || a.imagem || "";
  const ehVideo = !!a.video;
  const src = midia ? (SITE_URL + "/" + midia) : "";
  const previa = src
    ? (ehVideo
        ? `<video class="pub-previa" src="${esc(src)}" muted loop autoplay playsinline></video>`
        : `<img class="pub-previa" src="${esc(src)}" alt="" onerror="this.style.display='none'">`)
    : `<div class="pub-previa vazia">sem mídia</div>`;
  return `<div class="pub-edit-item" data-slot="${slot}" data-key="${key}"
      data-imagem="${esc(a.imagem || "")}" data-video="${esc(a.video || "")}">
    <button class="btn-x pub-rem" type="button" onclick="removerItemPub(this)" title="Remover este anúncio">✕</button>
    <div class="pub-previa-wrap" id="prev-${k}">${previa}</div>
    <label>Mídia — imagem (JPG/PNG/WEBP/GIF) ou vídeo (MP4/WEBM)</label>
    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
           onchange="previewPub('${k}', this)">
    <label>Legenda / texto abaixo (opcional)</label>
    <input type="text" id="lg-${k}" value="${esc(a.legenda || "")}" placeholder="Texto embaixo do anúncio">
    <label>Link ao clicar (opcional)</label>
    <input type="url" id="lk-${k}" value="${esc(a.link || "")}" placeholder="https://...">
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px">
      <input type="checkbox" id="at-${k}" ${a.ativo === false ? "" : "checked"} style="width:auto"> Ativo
    </label>
  </div>`;
}

async function viewPublicidade() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Lendo publicidade...");
  try { PUB_OBJ = normalizaPub(objDeJs((await GH.lerArquivo(CAMINHO_PUB)).texto)); }
  catch (e) { PUB_OBJ = normalizaPub({}); }
  PUB_KEY = 0;

  const secoes = SLOTS_PUB.map(([id, nome, tam]) => {
    const itens = PUB_OBJ[id].map(a => itemEditorHTML(id, PUB_KEY++, a)).join("");
    return `<div class="painel-box pub-slot">
      <h3>${esc(nome)} <small style="color:var(--cinza);font-weight:500">· recomendado ${esc(tam)} · pode ter vários</small></h3>
      <div class="pub-itens" id="itens-${id}">${itens}</div>
      <button class="btn-ghost" type="button" onclick="adicionarItemPub('${id}')">+ Adicionar anúncio neste espaço</button>
    </div>`;
  }).join("");

  alvo.innerHTML = `
    <p class="dica">Cada espaço aceita <b>vários anúncios</b> (ex.: 3 no Topo, 2 no Meio). Envie
      <b>imagem</b> ou <b>vídeo</b> em cada um — vídeo toca em <b>loop e mudo</b> no site, com botão
      de som. A <b>legenda</b> aparece embaixo (vale p/ imagem, vídeo ou texto puro). No site, vários
      anúncios do mesmo espaço se organizam sozinhos lado a lado. Máx. <b>~3 MB</b> por arquivo
      (vídeo: clipe curto e leve).</p>
    ${secoes}
    <div class="acoes"><span class="espaco"></span>
      <button class="btn-primary" onclick="salvarPublicidade(this)">Salvar publicidade</button></div>`;
}

function adicionarItemPub(id) {
  const cont = document.getElementById("itens-" + id);
  if (cont) cont.insertAdjacentHTML("beforeend", itemEditorHTML(id, PUB_KEY++, {}));
}
window.adicionarItemPub = adicionarItemPub;

function removerItemPub(btn) {
  const it = btn.closest(".pub-edit-item");
  if (it) it.remove();
}
window.removerItemPub = removerItemPub;

function previewPub(id, input) {
  const f = input.files && input.files[0]; if (!f) return;
  const ehVideo = (f.type || "").startsWith("video");
  const r = new FileReader();
  r.onload = () => {
    $("#prev-" + id).innerHTML = ehVideo
      ? `<video class="pub-previa" src="${r.result}" muted loop autoplay playsinline></video>`
      : `<img class="pub-previa" src="${r.result}" alt="">`;
  };
  r.readAsDataURL(f);
}
window.previewPub = previewPub;

function lerArquivoBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      const base64 = s.slice(s.indexOf(",") + 1);
      let ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!/^(jpe?g|png|webp|gif|mp4|webm|ogg)$/.test(ext)) {
        const t = file.type || "";
        ext = t.includes("png") ? "png" : t.includes("webp") ? "webp" : t.includes("gif") ? "gif"
            : t.includes("mp4") ? "mp4" : t.includes("webm") ? "webm" : t.includes("ogg") ? "ogg"
            : t.startsWith("video") ? "mp4" : "jpg";
      }
      if (ext === "jpeg") ext = "jpg";
      const ehVideo = /^(mp4|webm|ogg)$/.test(ext);
      resolve({ base64, ext, ehVideo });
    };
    r.onerror = () => reject(new Error("Falha ao ler o arquivo."));
    r.readAsDataURL(file);
  });
}

async function salvarPublicidade(btn) {
  btn.disabled = true; btn.textContent = "Salvando...";
  const erros = [];
  try {
    const novo = {};
    for (const [id] of SLOTS_PUB) {
      novo[id] = [];
      const blocos = document.querySelectorAll('#itens-' + id + ' .pub-edit-item');
      let idx = 0;
      for (const bloco of blocos) {
        idx++;
        const k = id + "-" + bloco.dataset.key;
        const legenda = (($("#lg-" + k) || {}).value || "").trim();
        const link = (($("#lk-" + k) || {}).value || "").trim();
        const ativo = $("#at-" + k) ? $("#at-" + k).checked : true;
        let imagem = bloco.dataset.imagem || "";
        let video = bloco.dataset.video || "";
        const inp = bloco.querySelector('input[type=file]');
        if (inp && inp.files && inp.files[0]) {
          const f = inp.files[0];
          if (f.size > 3 * 1024 * 1024) {
            erros.push(nomeSlot(id) + " #" + idx + ": arquivo > 3 MB (não enviado)");
          } else {
            try {
              const { base64, ext, ehVideo } = await lerArquivoBase64(f);
              const arq = id + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + "." + ext;
              toast("Enviando: " + nomeSlot(id) + " #" + idx + "...");
              await GH.enviarImagem("jornal/dados/anuncios/" + arq, base64, "Painel: publicidade " + arq);
              const caminho = "dados/anuncios/" + arq + "?v=" + Date.now();
              if (ehVideo) { video = caminho; imagem = ""; }
              else { imagem = caminho; video = ""; }
            } catch (e) { erros.push(nomeSlot(id) + " #" + idx + ": " + e.message); }
          }
        }
        if (!imagem && !video && !legenda) continue;   // pula item vazio
        novo[id].push({ imagem, video, legenda, link, ativo });
      }
    }
    PUB_OBJ = novo;
    const texto = "// Publicidade do GAZETA MINAS. Editável pelo Painel.\n" +
      "window.GM_ANUNCIOS = " + JSON.stringify(PUB_OBJ, null, 2) + ";\n";
    toast("Salvando publicidade...");
    await GH.gravarArquivo(CAMINHO_PUB, texto, "Painel: atualiza publicidade");
    toast(erros.length ? ("Salvo com avisos: " + erros.join(" | ")) : "Publicidade salva. O site será republicado.", erros.length > 0);
    viewPublicidade();
  } catch (e) { toast("Erro: " + e.message, true); }
  btn.disabled = false; btn.textContent = "Salvar publicidade";
}
window.salvarPublicidade = salvarPublicidade;

/* =============================== IDENTIDADE =========================== */
let CFG_OBJ = null;
const CAMINHO_CFG = "jornal/dados/config.js";

async function viewIdentidade() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Lendo config.js...");
  try {
    const { texto } = await GH.lerArquivo(CAMINHO_CFG);
    CFG_OBJ = objDeJs(texto);
    const c = CFG_OBJ, r = c.redes || {}, p = c.paleta || {};
    const campo = (id, rot, val) =>
      `<label>${rot}</label><input id="cf-${id}" value="${esc(val)}">`;
    const cor = (id, rot, val) =>
      `<div class="cor"><label>${rot}</label>
        <input type="color" id="cf-${id}" value="${esc(val || "#000000")}"></div>`;
    alvo.innerHTML = `
      <div class="colunas">
        <div class="painel-box">
          <h3>Marca</h3>
          ${campo("nome", "Nome (parte 1)", c.nome)}
          ${campo("nome_uf", "Nome (parte 2, destaque)", c.nome_uf)}
          ${campo("tagline", "Slogan (tagline)", c.tagline)}
          ${campo("sobre", "Texto do rodapé", c.sobre)}
        </div>
        <div class="painel-box">
          <h3>Contato</h3>
          ${campo("telefone", "Telefone", c.telefone)}
          ${campo("whatsapp", "WhatsApp (só números, c/ DDI)", c.whatsapp)}
          ${campo("email", "E-mail", c.email)}
          ${campo("horario", "Horário", c.horario)}
          ${campo("cidade", "Cidade/Região", c.cidade)}
        </div>
        <div class="painel-box">
          <h3>Redes sociais</h3>
          ${campo("facebook", "Facebook (URL)", r.facebook)}
          ${campo("instagram", "Instagram (URL)", r.instagram)}
          ${campo("youtube", "YouTube (URL)", r.youtube)}
          ${campo("twitter", "X/Twitter (URL)", r.twitter)}
        </div>
        <div class="painel-box">
          <h3>Cores</h3>
          <div class="cores">
            ${cor("marinho", "Principal", p.marinho)}
            ${cor("marinho2", "Principal (clara)", p.marinho2)}
            ${cor("vermelho", "Acento", p.vermelho)}
            ${cor("vermelho2", "Acento (escuro)", p.vermelho2)}
          </div>
          <div class="previa" id="previa"></div>
        </div>
      </div>
      <div class="acoes">
        <span class="espaco"></span>
        <button class="btn-primary" onclick="salvarIdentidade()">Salvar identidade</button>
      </div>`;
    atualizarPrevia();
    ["marinho", "marinho2", "vermelho", "vermelho2"].forEach(id =>
      $("#cf-" + id).addEventListener("input", atualizarPrevia));
  } catch (e) {
    alvo.innerHTML = `<div class="alerta erro">${esc(e.message)}</div>`;
  }
}

function atualizarPrevia() {
  const g = id => ($("#cf-" + id) ? $("#cf-" + id).value : "");
  $("#previa").innerHTML =
    `<div class="previa-head" style="background:${g("marinho")}">
       <span style="color:#fff">${esc($("#cf-nome").value)}</span><span style="color:${g("vermelho")}">${esc($("#cf-nome_uf").value)}</span>
     </div>
     <div class="previa-barra" style="background:${g("vermelho")}"></div>`;
}

async function salvarIdentidade() {
  const g = id => $("#cf-" + id).value;
  CFG_OBJ.nome = g("nome"); CFG_OBJ.nome_uf = g("nome_uf"); CFG_OBJ.tagline = g("tagline");
  CFG_OBJ.sobre = g("sobre"); CFG_OBJ.telefone = g("telefone"); CFG_OBJ.whatsapp = g("whatsapp");
  CFG_OBJ.email = g("email"); CFG_OBJ.horario = g("horario"); CFG_OBJ.cidade = g("cidade");
  CFG_OBJ.redes = { facebook: g("facebook"), instagram: g("instagram"), youtube: g("youtube"), twitter: g("twitter") };
  CFG_OBJ.paleta = { marinho: g("marinho"), marinho2: g("marinho2"), vermelho: g("vermelho"), vermelho2: g("vermelho2") };
  const texto = "// Identidade do GAZETA MINAS. Editável pelo Painel.\n" +
    "window.GM_CONFIG = " + JSON.stringify(CFG_OBJ, null, 2) + ";\n";
  try {
    toast("Salvando identidade...");
    await GH.gravarArquivo(CAMINHO_CFG, texto, "Painel: atualiza identidade/cores");
    toast("Identidade salva. O site será republicado.");
  } catch (e) { toast("Erro: " + e.message, true); }
}
window.salvarIdentidade = salvarIdentidade;

/* =========================== ATUALIZAÇÃO & MODERAÇÃO =================== */
let OVR_OBJ = null;
const CAMINHO_OVR = "jornal/dados/overrides.js";

async function viewAtualizacao() {
  const alvo = $("#conteudo");
  alvo.innerHTML = carregando("Carregando...");
  let run = null;
  try { run = await GH.ultimaExecucao(); } catch (e) {}
  let noticias = [], ovr = { ocultar: [], destacar: [] };
  try {
    noticias = (await lerNoticias()).noticias || [];
    const f = await GH.lerArquivo(CAMINHO_OVR);
    OVR_OBJ = objDeJs(f.texto);
    ovr = OVR_OBJ;
  } catch (e) { OVR_OBJ = ovr; }

  const runHtml = run
    ? `<b>${esc(run.conclusion || run.status)}</b> — ${dataBR(run.run_started_at || run.created_at)}
       <a href="${esc(run.html_url)}" target="_blank">ver log ↗</a>`
    : "sem execuções registradas";
  const oc = new Set(ovr.ocultar || []), de = new Set(ovr.destacar || []);

  const linhas = noticias.map(n => `
    <tr>
      <td>${esc(n.editoria)}</td>
      <td class="tit">${esc(n.titulo)}</td>
      <td class="centro"><input type="checkbox" data-id="${esc(n.id)}" data-k="destacar" ${de.has(n.id) ? "checked" : ""}></td>
      <td class="centro"><input type="checkbox" data-id="${esc(n.id)}" data-k="ocultar" ${oc.has(n.id) ? "checked" : ""}></td>
    </tr>`).join("");

  alvo.innerHTML = `
    <div class="painel-box">
      <h3>Atualização automática</h3>
      <p>O sistema coleta notícias sozinho <b>de hora em hora</b> (GitHub Actions) e republica o site.</p>
      <p>Última execução: ${runHtml}</p>
      <button class="btn-primary alt" onclick="dispararAgora(this)">⟳ Atualizar agora</button>
    </div>
    <div class="painel-box">
      <h3>Moderação da capa</h3>
      <p class="dica">Marque <b>Destacar</b> para fixar no topo/capa, ou <b>Ocultar</b> para remover do site.</p>
      <input class="filtro" id="filtro-mod" placeholder="Filtrar por título..." oninput="filtrarMod()">
      <table class="tab moderacao">
        <thead><tr><th>Editoria</th><th>Título</th><th class="centro">Destacar</th><th class="centro">Ocultar</th></tr></thead>
        <tbody id="tb-mod">${linhas}</tbody>
      </table>
      <div class="acoes"><span class="espaco"></span>
        <button class="btn-primary" onclick="salvarModeracao()">Salvar moderação</button></div>
    </div>`;
}

function filtrarMod() {
  const t = $("#filtro-mod").value.toLowerCase();
  document.querySelectorAll("#tb-mod tr").forEach(tr =>
    tr.style.display = tr.querySelector(".tit").textContent.toLowerCase().includes(t) ? "" : "none");
}
window.filtrarMod = filtrarMod;

async function dispararAgora(btn) {
  btn.disabled = true; btn.textContent = "Disparando...";
  try { await GH.atualizarAgora(); toast("Coleta disparada! Acompanhe em Actions."); }
  catch (e) { toast("Erro: " + e.message, true); }
  setTimeout(() => { btn.disabled = false; btn.textContent = "⟳ Atualizar agora"; }, 2500);
}
window.dispararAgora = dispararAgora;

async function salvarModeracao() {
  const ocultar = [], destacar = [];
  document.querySelectorAll("#tb-mod input:checked").forEach(inp => {
    (inp.dataset.k === "ocultar" ? ocultar : destacar).push(inp.dataset.id);
  });
  const obj = { ocultar, destacar };
  const texto = "// Moderação do GAZETA MINAS. Editável pelo Painel.\n" +
    "window.GM_OVERRIDES = " + JSON.stringify(obj, null, 2) + ";\n";
  try {
    toast("Salvando moderação...");
    await GH.gravarArquivo(CAMINHO_OVR, texto, "Painel: atualiza moderação");
    toast("Moderação salva. O site será republicado.");
  } catch (e) { toast("Erro: " + e.message, true); }
}
window.salvarModeracao = salvarModeracao;

/* =============================== BOOT ================================= */
document.addEventListener("DOMContentLoaded", async () => {
  if (!GH.temSessao()) { telaLogin(); return; }
  try { await GH.validarSessao(); mostrarApp(); }
  catch (e) { telaLogin("Sessão expirada. Entre de novo."); }
});
