/* Área dos Jornalistas — UI (cadastro, login, escrever/enviar matéria). */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => (s == null ? "" : String(s)).replace(/[&<>"]/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const app = () => $("#app");
const EDITORIAS = ["Política", "Economia", "Justiça", "Internacional", "Saúde", "Educação",
  "Meio Ambiente", "Direitos Humanos", "Cultura", "Esporte", "Geral"];
const getParam = k => new URLSearchParams(location.search).get(k) || "";

let EDIT = null;   // matéria em edição (ou null p/ nova)
let FOTO = null;   // {base64, ext} da foto recém-escolhida

function toast(msg, erro) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "toast mostra" + (erro ? " erro" : "");
  setTimeout(() => (t.className = "toast"), 3600);
}

/* --------------------------- cadastro / login -------------------------- */
function telaLogin(erro) {
  app().innerHTML = `<div class="auth"><form class="card" onsubmit="return fazerLogin(event)">
    <div class="logo">GAZETA<b>MINAS</b></div>
    <div class="sub">Área dos Jornalistas</div>
    ${erro ? `<div class="erro">${esc(erro)}</div>` : ""}
    <label>Usuário</label><input id="u" autocomplete="username" required>
    <label>Senha</label><input id="s" type="password" autocomplete="current-password" required>
    <button class="btn azul" type="submit">Entrar</button>
    <p class="dica">Recebeu um convite? Abra o link enviado pelo editor para criar sua conta.</p>
  </form></div>`;
}
async function fazerLogin(ev) {
  ev.preventDefault();
  const b = $(".card .btn"); b.disabled = true; b.textContent = "Entrando...";
  try { await JOR.login($("#u").value, $("#s").value); abrirPainel(); }
  catch (e) { telaLogin(e.message); }
  return false;
}
window.fazerLogin = fazerLogin;

function telaCadastro(codigo, erro) {
  app().innerHTML = `<div class="auth"><form class="card" onsubmit="return fazerCadastro(event)">
    <div class="logo">GAZETA<b>MINAS</b></div>
    <div class="sub">Criar conta de jornalista</div>
    ${erro ? `<div class="erro">${esc(erro)}</div>` : ""}
    <label>Seu nome (aparece como autor)</label><input id="nome" required>
    <label>Usuário (para login)</label><input id="u" autocomplete="username" required>
    <label>Senha (mín. 6 caracteres)</label><input id="s" type="password" autocomplete="new-password" required>
    <input type="hidden" id="cod" value="${esc(codigo)}">
    <button class="btn azul" type="submit">Criar conta</button>
    <p class="dica">Já tem conta? <a href="#" onclick="return irLogin()">Entrar</a></p>
  </form></div>`;
}
window.irLogin = () => { telaLogin(); return false; };
async function fazerCadastro(ev) {
  ev.preventDefault();
  const b = $(".card .btn"); b.disabled = true; b.textContent = "Criando...";
  try { await JOR.registrar($("#cod").value, $("#u").value, $("#s").value, $("#nome").value); abrirPainel(); }
  catch (e) { telaCadastro($("#cod").value, e.message); }
  return false;
}
window.fazerCadastro = fazerCadastro;

/* ------------------------------- painel -------------------------------- */
async function abrirPainel() {
  app().innerHTML = `<header class="topo">
      <div class="logo-sm">GAZETA<b>MINAS</b> <span>· Jornalistas</span></div>
      <button class="btn-ghost" onclick="sair()">Sair</button>
    </header>
    <main class="wrap" id="main"></main>`;
  listar();
}
function sair() { JOR.sair(); telaLogin(); }
window.sair = sair;

const SELO = {
  rascunho: ["Rascunho", "cinza"], enviado: ["Aguardando aprovação", "azul"],
  aprovado: ["Publicada", "verde"], rejeitado: ["Rejeitada", "vermelho"]
};
function cardMateria(m) {
  const [rot, cor] = SELO[m.status] || ["—", "cinza"];
  return `<div class="item">
    <div class="item-cab"><span class="selo ${cor}">${rot}</span><span class="ed">${esc(m.editoria || "")}</span></div>
    <h3>${esc(m.titulo || "(sem título)")}</h3>
    ${m.status === "rejeitado" && m.nota ? `<p class="nota">Motivo da recusa: ${esc(m.nota)}</p>` : ""}
    <div class="item-acoes">
      ${m.status !== "aprovado"
        ? `<button class="btn-ghost" onclick="editar('${m.id}')">${m.status === "rejeitado" ? "Corrigir e reenviar" : "Editar"}</button>`
        : `<span class="pub">✓ no ar no site</span>`}
    </div>
  </div>`;
}

async function listar() {
  const main = $("#main"); main.innerHTML = `<div class="carregando">Carregando...</div>`;
  try {
    const ms = await JOR.meus();
    const linhas = ms.length ? ms.map(cardMateria).join("")
      : `<p class="vazio">Você ainda não escreveu matérias. Clique em “Nova matéria”.</p>`;
    main.innerHTML = `<div class="barra"><h1>Minhas matérias</h1>
        <button class="btn azul" onclick="novo()">+ Nova matéria</button></div>
      <div class="lista">${linhas}</div>`;
  } catch (e) { main.innerHTML = `<div class="erro">${esc(e.message)}</div>`; }
}
window.listar = listar;

/* ------------------------------- editor -------------------------------- */
function novo() { EDIT = null; FOTO = null; editor({}); }
window.novo = novo;

async function editar(id) {
  const main = $("#main"); main.innerHTML = `<div class="carregando">Abrindo...</div>`;
  try { EDIT = await JOR.ver(id); FOTO = null; editor(EDIT); }
  catch (e) { toast(e.message, true); listar(); }
}
window.editar = editar;

function editor(m) {
  const ops = EDITORIAS.map(e => `<option ${m.editoria === e ? "selected" : ""}>${e}</option>`).join("");
  const temImg = m.tem_imagem && m.imagem_b64;
  const mime = (m.imagem_ext === "jpg" || !m.imagem_ext) ? "jpeg" : m.imagem_ext;
  const previa = temImg
    ? `<img class="previa" src="data:image/${mime};base64,${m.imagem_b64}">`
    : `<div class="previa vazia">sem foto</div>`;
  $("#main").innerHTML = `<div class="barra"><h1>${m.id ? "Editar matéria" : "Nova matéria"}</h1>
      <button class="btn-ghost" onclick="listar()">← Voltar</button></div>
    <div class="form">
      <label>Título</label>
      <input id="f-tit" value="${esc(m.titulo || "")}" placeholder="Título da matéria">
      <label>Subtítulo / linha fina (opcional)</label>
      <input id="f-sub" value="${esc(m.subtitulo || "")}" placeholder="Resumo em uma frase">
      <label>Editoria</label>
      <select id="f-ed">${ops}</select>
      <label>Foto de capa (opcional, máx. ~3 MB)</label>
      <div id="previa-wrap">${previa}</div>
      <input type="file" id="f-img" accept="image/jpeg,image/png,image/webp,image/gif" onchange="selFoto(this)">
      <label>Texto da matéria</label>
      <textarea id="f-corpo" rows="16" placeholder="Escreva aqui o texto completo...">${esc(m.corpo || "")}</textarea>
      <p class="dica">Deixe uma linha em branco entre os parágrafos. Dá para usar
        <b>**negrito**</b> e <b>[texto do link](https://endereco)</b>.</p>
      ${m.status === "rejeitado" && m.nota ? `<div class="erro">Recusada pelo editor: ${esc(m.nota)}</div>` : ""}
      <div class="acoes">
        <button class="btn" onclick="salvar(false)">Salvar rascunho</button>
        <button class="btn azul" onclick="salvar(true)">Enviar para aprovação</button>
      </div>
    </div>`;
}
window.editor = editor;

function selFoto(input) {
  const f = input.files && input.files[0]; if (!f) return;
  if (f.size > 3 * 1024 * 1024) { toast("Foto maior que 3 MB. Use uma menor.", true); input.value = ""; return; }
  const r = new FileReader();
  r.onload = () => {
    const s = String(r.result);
    const base64 = s.slice(s.indexOf(",") + 1);
    let ext = (f.name.split(".").pop() || "").toLowerCase();
    if (!/^(jpe?g|png|webp|gif)$/.test(ext)) {
      const t = f.type || "";
      ext = t.includes("png") ? "png" : t.includes("webp") ? "webp" : t.includes("gif") ? "gif" : "jpg";
    }
    if (ext === "jpeg") ext = "jpg";
    FOTO = { base64, ext };
    $("#previa-wrap").innerHTML = `<img class="previa" src="${s}">`;
  };
  r.readAsDataURL(f);
}
window.selFoto = selFoto;

async function salvar(enviar) {
  const payload = {
    id: (EDIT && EDIT.id) || undefined,
    titulo: $("#f-tit").value, subtitulo: $("#f-sub").value,
    editoria: $("#f-ed").value, corpo: $("#f-corpo").value
  };
  if (FOTO) { payload.imagem_b64 = FOTO.base64; payload.imagem_ext = FOTO.ext; }
  if (!payload.titulo.trim()) { toast("Informe o título.", true); return; }
  if (enviar && !payload.corpo.trim()) { toast("Escreva o texto antes de enviar.", true); return; }
  try {
    toast(FOTO ? "Enviando foto..." : "Salvando...");
    const d = await JOR.salvar(payload);
    if (enviar) { await JOR.enviar(d.id); toast("Enviado para aprovação!"); }
    else toast("Rascunho salvo.");
    FOTO = null;
    listar();
  } catch (e) { toast(e.message, true); }
}
window.salvar = salvar;

/* -------------------------------- boot --------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  if (JOR.tem()) {
    try { await JOR.eu(); return abrirPainel(); } catch (e) { JOR.sair(); }
  }
  const codigo = getParam("codigo");
  if (codigo) telaCadastro(codigo); else telaLogin();
});
