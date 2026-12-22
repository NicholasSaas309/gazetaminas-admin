/* Lista as matérias aguardando aprovação (admin). */
const { exigirSessao, kvSMembers, kvGetJSON, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!exigirSessao(req, res)) return;
  try {
    const ids = await kvSMembers("jor:fila");
    const arr = [];
    for (const id of ids) {
      const m = await kvGetJSON("jor:m:" + id);
      if (m && m.status === "enviado") {
        arr.push({ id: m.id, titulo: m.titulo, autor: m.autor, editoria: m.editoria, enviado_em: m.enviado_em || m.atualizado });
      }
    }
    arr.sort((a, c) => (a.enviado_em || "").localeCompare(c.enviado_em || ""));
    res.json({ ok: true, fila: arr });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
