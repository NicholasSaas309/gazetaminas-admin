/* Devolve a matéria completa para o admin ler (com a foto, se houver). */
const { exigirSessao, kvGetJSON, kvGet, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  try {
    const m = await kvGetJSON("jor:m:" + b.id);
    if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });
    if (m.tem_imagem) m.imagem_b64 = await kvGet("jor:img:" + m.id);
    res.json({ ok: true, materia: m });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
