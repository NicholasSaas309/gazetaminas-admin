/* Área de Jornalistas — UM único endpoint (roteia por body.acao) para caber no
   limite de funções serverless do plano grátis do Vercel.
   Ações do jornalista: registrar, login, eu, meus, salvar, enviar
   Ações do admin:      link, fila, ver, aprovar, rejeitar */
const L = require("./_lib");

const ADMIN = new Set(["link", "fila", "ver", "aprovar", "rejeitar"]);
const PUBLICAS = new Set(["registrar", "login"]);

function novoId() { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function escapar(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function corpoParaHtml(txt) {
  const blocos = String(txt || "").replace(/\r\n/g, "\n").split(/\n\s*\n/);
  return blocos.map(bl => {
    let h = escapar(bl.trim());
    if (!h) return "";
    h = h.replace(/\n/g, "<br>");
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return "<p>" + h + "</p>";
  }).filter(Boolean).join("\n");
}
async function shaDe(caminho) {
  try {
    const a = await L.gh("GET", `/repos/${L.CFG.owner}/${L.CFG.repo}/contents/${caminho}?ref=${L.CFG.branch}`);
    return a.sha;
  } catch (e) { return undefined; }
}

module.exports = async (req, res) => {
  L.cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const b = await L.lerBody(req);
  const acao = String(b.acao || "");

  if (acao !== "link" && !L.kvPronto())
    return res.status(503).json({ erro: "Área de jornalistas indisponível: banco (Upstash) não configurado." });

  // Autenticação conforme a ação
  let u = null;
  if (ADMIN.has(acao)) { if (!L.exigirSessao(req, res)) return; }
  else if (!PUBLICAS.has(acao)) { u = L.exigirSessaoJor(req, res); if (!u) return; }

  try {
    switch (acao) {
      case "registrar": return await registrar(b, res);
      case "login":     return await login(b, res);
      case "eu":        return await eu(u, res);
      case "meus":      return await meus(u, b, res);
      case "salvar":    return await salvar(u, b, res);
      case "enviar":    return await enviar(u, b, res);
      case "link":      return await link(req, res);
      case "fila":      return await fila(res);
      case "ver":       return await ver(b, res);
      case "aprovar":   return await aprovar(b, res);
      case "rejeitar":  return await rejeitar(b, res);
      default:          return res.status(400).json({ erro: "Ação inválida." });
    }
  } catch (e) { res.status(500).json({ erro: e.message }); }
};

/* ------------------------------- jornalista ------------------------------ */
async function registrar(b, res) {
  const codigo = String(b.codigo || "").trim();
  const usuario = L.normUsuario(b.usuario);
  const senha = String(b.senha || "");
  const nome = String(b.nome || "").trim();
  if (codigo !== L.codigoJornalistas()) return res.status(403).json({ erro: "Código de cadastro inválido. Peça o link ao administrador." });
  if (usuario.length < 3) return res.status(400).json({ erro: "Usuário deve ter ao menos 3 caracteres (letras/números)." });
  if (senha.length < 6) return res.status(400).json({ erro: "Senha deve ter ao menos 6 caracteres." });
  if (!nome) return res.status(400).json({ erro: "Informe seu nome (aparece como autor)." });
  if (await L.kvGetJSON("jor:u:" + usuario)) return res.status(409).json({ erro: "Esse usuário já existe. Escolha outro ou faça login." });
  const { hash, salt } = L.hashSenha(senha);
  await L.kvSetJSON("jor:u:" + usuario, { usuario, nome, hash, salt, criado: new Date().toISOString() });
  return res.json({ ok: true, sess: L.emitirSessaoJor(usuario), nome });
}
async function login(b, res) {
  const usuario = L.normUsuario(b.usuario), senha = String(b.senha || "");
  const c = await L.kvGetJSON("jor:u:" + usuario);
  if (!c || !L.verificaSenha(senha, c.hash, c.salt)) return res.status(401).json({ erro: "Usuário ou senha incorretos." });
  return res.json({ ok: true, sess: L.emitirSessaoJor(usuario), nome: c.nome });
}
async function eu(u, res) {
  const c = await L.kvGetJSON("jor:u:" + u);
  return res.json({ ok: true, usuario: u, nome: (c && c.nome) || u });
}
async function meus(u, b, res) {
  if (b.id) {
    const m = await L.kvGetJSON("jor:m:" + b.id);
    if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
    if (m.tem_imagem) m.imagem_b64 = await L.kvGet("jor:img:" + m.id);
    return res.json({ ok: true, materia: m });
  }
  const ids = await L.kvSMembers("jor:arts:" + u);
  const arr = [];
  for (const id of ids) {
    const m = await L.kvGetJSON("jor:m:" + id);
    if (m) arr.push({ id: m.id, titulo: m.titulo, editoria: m.editoria, status: m.status, nota: m.nota || "", atualizado: m.atualizado });
  }
  arr.sort((a, c) => (c.atualizado || "").localeCompare(a.atualizado || ""));
  return res.json({ ok: true, materias: arr });
}
async function salvar(u, b, res) {
  const titulo = String(b.titulo || "").trim();
  if (!titulo) return res.status(400).json({ erro: "Informe o título." });
  const temNova = typeof b.imagem_b64 === "string" && b.imagem_b64.length > 10;
  if (temNova && b.imagem_b64.length > 4000000) return res.status(413).json({ erro: "Foto muito grande (máx. ~3 MB)." });
  const conta = await L.kvGetJSON("jor:u:" + u);
  const agora = new Date().toISOString();
  let m;
  if (b.id) {
    m = await L.kvGetJSON("jor:m:" + b.id);
    if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
    if (m.status === "aprovado") return res.status(400).json({ erro: "Matéria já aprovada não pode ser editada." });
  } else {
    m = { id: novoId(), usuario: u, criado: agora, status: "rascunho", tem_imagem: false };
  }
  m.autor = (conta && conta.nome) || u;
  m.titulo = titulo;
  m.subtitulo = String(b.subtitulo || "").trim();
  m.editoria = String(b.editoria || "").trim();
  m.corpo = String(b.corpo || "");
  if (temNova) {
    await L.kvSet("jor:img:" + m.id, b.imagem_b64.replace(/\s/g, ""));
    m.tem_imagem = true;
    m.imagem_ext = /^(jpe?g|png|webp|gif)$/i.test(b.imagem_ext || "") ? String(b.imagem_ext).toLowerCase() : "jpg";
  } else if (b.remover_imagem) {
    await L.kvDel("jor:img:" + m.id); m.tem_imagem = false; m.imagem_ext = "";
  }
  if (m.status === "rejeitado") { m.status = "rascunho"; m.nota = ""; }
  m.atualizado = agora;
  await L.kvSetJSON("jor:m:" + m.id, m);
  await L.kvSAdd("jor:arts:" + u, m.id);
  return res.json({ ok: true, id: m.id });
}
async function enviar(u, b, res) {
  const m = await L.kvGetJSON("jor:m:" + b.id);
  if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
  if (m.status === "aprovado") return res.status(400).json({ erro: "Matéria já aprovada." });
  if (!m.titulo || !m.corpo) return res.status(400).json({ erro: "Preencha título e texto antes de enviar." });
  const agora = new Date().toISOString();
  m.status = "enviado"; m.nota = ""; m.enviado_em = agora; m.atualizado = agora;
  await L.kvSetJSON("jor:m:" + m.id, m);
  await L.kvSAdd("jor:fila", m.id);
  return res.json({ ok: true });
}

/* --------------------------------- admin --------------------------------- */
async function link(req, res) {
  const codigo = L.codigoJornalistas();
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0];
  const base = host ? `${proto}://${host}` : "";
  return res.json({ ok: true, codigo, url: `${base}/jornalistas/?codigo=${codigo}` });
}
async function fila(res) {
  const ids = await L.kvSMembers("jor:fila");
  const arr = [];
  for (const id of ids) {
    const m = await L.kvGetJSON("jor:m:" + id);
    if (m && m.status === "enviado") arr.push({ id: m.id, titulo: m.titulo, autor: m.autor, editoria: m.editoria, enviado_em: m.enviado_em || m.atualizado });
  }
  arr.sort((a, c) => (a.enviado_em || "").localeCompare(c.enviado_em || ""));
  return res.json({ ok: true, fila: arr });
}
async function ver(b, res) {
  const m = await L.kvGetJSON("jor:m:" + b.id);
  if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });
  if (m.tem_imagem) m.imagem_b64 = await L.kvGet("jor:img:" + m.id);
  return res.json({ ok: true, materia: m });
}
async function rejeitar(b, res) {
  const m = await L.kvGetJSON("jor:m:" + b.id);
  if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });
  m.status = "rejeitado"; m.nota = String(b.nota || "").trim(); m.atualizado = new Date().toISOString();
  await L.kvSetJSON("jor:m:" + m.id, m);
  await L.kvSRem("jor:fila", m.id);
  return res.json({ ok: true });
}
async function aprovar(b, res) {
  const m = await L.kvGetJSON("jor:m:" + b.id);
  if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });

  let imagemPath = "";
  if (m.tem_imagem) {
    const base64 = await L.kvGet("jor:img:" + m.id);
    if (base64) {
      let ext = /^(jpe?g|png|webp|gif)$/i.test(m.imagem_ext || "") ? String(m.imagem_ext).toLowerCase() : "jpg";
      if (ext === "jpeg") ext = "jpg";
      const caminhoRepo = "jornal/dados/materias/" + m.id + "." + ext;
      if (!L.caminhoMateriaOk(caminhoRepo)) return res.status(400).json({ erro: "Caminho de imagem inválido." });
      const corpoImg = { message: "Painel: imagem da materia " + m.id, content: String(base64).replace(/\s/g, ""), branch: L.CFG.branch };
      const sImg = await shaDe(caminhoRepo); if (sImg) corpoImg.sha = sImg;
      await L.gh("PUT", `/repos/${L.CFG.owner}/${L.CFG.repo}/contents/${caminhoRepo}`, corpoImg);
      imagemPath = "dados/materias/" + m.id + "." + ext + "?v=" + Date.now();
    }
  }

  const plano = String(m.corpo || "").replace(/\s+/g, " ").trim();
  const pub = {
    id: "j-" + m.id, titulo: m.titulo,
    resumo: (m.subtitulo || "").trim() || plano.slice(0, 180),
    corpo_html: corpoParaHtml(m.corpo),
    editoria: m.editoria || "Geral", autor: m.autor || m.usuario,
    data_iso: m.enviado_em || m.criado || new Date().toISOString(),
    imagem: imagemPath, fonte: "Gazeta Minas", fonte_url: "", tags: []
  };

  let pubs = (await L.kvGetJSON("jor:publicadas")) || [];
  if (!Array.isArray(pubs)) pubs = [];
  pubs = pubs.filter(x => x && x.id !== pub.id);
  pubs.unshift(pub);
  await L.kvSetJSON("jor:publicadas", pubs);

  const texto = "// Matérias dos jornalistas (aprovadas pelo admin). Gerado pelo painel.\n" +
    "window.GM_MATERIAS = " + JSON.stringify(pubs, null, 2) + ";\n";
  const corpoMat = { message: "Painel: publica materia " + m.id, content: Buffer.from(texto, "utf8").toString("base64"), branch: L.CFG.branch };
  const sMat = await shaDe("jornal/dados/materias.js"); if (sMat) corpoMat.sha = sMat;
  await L.gh("PUT", `/repos/${L.CFG.owner}/${L.CFG.repo}/contents/jornal/dados/materias.js`, corpoMat);

  const agora = new Date().toISOString();
  m.status = "aprovado"; m.aprovado_em = agora; m.atualizado = agora; m.pub_id = pub.id;
  await L.kvSetJSON("jor:m:" + m.id, m);
  await L.kvSRem("jor:fila", m.id);
  return res.json({ ok: true });
}
