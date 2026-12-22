/* Valida a sessão do jornalista e devolve nome/usuário. */
const { exigirSessaoJor, kvGetJSON, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const u = exigirSessaoJor(req, res); if (!u) return;
  try {
    const c = await kvGetJSON("jor:u:" + u);
    res.json({ ok: true, usuario: u, nome: (c && c.nome) || u });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
