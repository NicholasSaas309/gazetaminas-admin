/* Lista as matérias do próprio jornalista, ou devolve uma matéria completa (com {id}). */
const { exigirSessaoJor, kvSMembers, kvGetJSON, kvGet, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const u = exigirSessaoJor(req, res); if (!u) return;
  const b = await lerBody(req);
  try {
    if (b.id) {
      const m = await kvGetJSON("jor:m:" + b.id);
      if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
      if (m.tem_imagem) m.imagem_b64 = await kvGet("jor:img:" + m.id);
      return res.json({ ok: true, materia: m });
    }
    const ids = await kvSMembers("jor:arts:" + u);
    const arr = [];
    for (const id of ids) {
      const m = await kvGetJSON("jor:m:" + id);
      if (m) arr.push({ id: m.id, titulo: m.titulo, editoria: m.editoria, status: m.status, nota: m.nota || "", atualizado: m.atualizado });
    }
    arr.sort((a, c) => (c.atualizado || "").localeCompare(a.atualizado || ""));
    res.json({ ok: true, materias: arr });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
