/* Envia a matéria do jornalista para a fila de aprovação do admin. */
const { exigirSessaoJor, kvGetJSON, kvSetJSON, kvSAdd, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const u = exigirSessaoJor(req, res); if (!u) return;
  const b = await lerBody(req);
  try {
    const m = await kvGetJSON("jor:m:" + b.id);
    if (!m || m.usuario !== u) return res.status(404).json({ erro: "Matéria não encontrada." });
    if (m.status === "aprovado") return res.status(400).json({ erro: "Matéria já aprovada." });
    if (!m.titulo || !m.corpo) return res.status(400).json({ erro: "Preencha título e texto antes de enviar." });
    const agora = new Date().toISOString();
    m.status = "enviado"; m.nota = ""; m.enviado_em = agora; m.atualizado = agora;
    await kvSetJSON("jor:m:" + m.id, m);
    await kvSAdd("jor:fila", m.id);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
