/* Rejeita a matéria com uma nota (admin). */
const { exigirSessao, kvGetJSON, kvSetJSON, kvSRem, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  try {
    const m = await kvGetJSON("jor:m:" + b.id);
    if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });
    m.status = "rejeitado";
    m.nota = String(b.nota || "").trim();
    m.atualizado = new Date().toISOString();
    await kvSetJSON("jor:m:" + m.id, m);
    await kvSRem("jor:fila", m.id);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
