/* Cria/atualiza um RASCUNHO do próprio jornalista. Foto guardada separada (jor:img:<id>). */
const { exigirSessaoJor, kvGetJSON, kvSetJSON, kvSAdd, kvSet, kvDel, lerBody, cors } = require("./_lib");

function novoId() { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const u = exigirSessaoJor(req, res); if (!u) return;
  const b = await lerBody(req);
  const titulo = String(b.titulo || "").trim();
  const subtitulo = String(b.subtitulo || "").trim();
  const editoria = String(b.editoria || "").trim();
  const corpo = String(b.corpo || "");
  if (!titulo) return res.status(400).json({ erro: "Informe o título." });
  const temNova = typeof b.imagem_b64 === "string" && b.imagem_b64.length > 10;
  if (temNova && b.imagem_b64.length > 4000000) return res.status(413).json({ erro: "Foto muito grande (máx. ~3 MB)." });
  try {
    const conta = await kvGetJSON("jor:u:" + u);
    const agora = new Date().toISOString();
    let m;
    if (b.id) {
      m = await kvGetJSON("jor:m:" + b.id);
      if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
      if (m.status === "aprovado") return res.status(400).json({ erro: "Matéria já aprovada não pode ser editada." });
    } else {
      m = { id: novoId(), usuario: u, criado: agora, status: "rascunho", tem_imagem: false };
    }
    m.autor = (conta && conta.nome) || u;
    m.titulo = titulo; m.subtitulo = subtitulo; m.editoria = editoria; m.corpo = corpo;
    if (temNova) {
      await kvSet("jor:img:" + m.id, b.imagem_b64.replace(/\s/g, ""));
      m.tem_imagem = true;
      m.imagem_ext = /^(jpe?g|png|webp|gif)$/i.test(b.imagem_ext || "") ? String(b.imagem_ext).toLowerCase() : "jpg";
    } else if (b.remover_imagem) {
      await kvDel("jor:img:" + m.id); m.tem_imagem = false; m.imagem_ext = "";
    }
    if (m.status === "rejeitado") { m.status = "rascunho"; m.nota = ""; }
    m.atualizado = agora;
    await kvSetJSON("jor:m:" + m.id, m);
    await kvSAdd("jor:arts:" + u, m.id);
    res.json({ ok: true, id: m.id });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
