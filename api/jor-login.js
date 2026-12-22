/* Login de jornalista (público). */
const { kvPronto, kvGetJSON, verificaSenha, emitirSessaoJor, normUsuario, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!kvPronto()) return res.status(503).json({ erro: "Área de jornalistas indisponível: banco não configurado." });
  const b = await lerBody(req);
  const usuario = normUsuario(b.usuario);
  const senha = String(b.senha || "");
  try {
    const c = await kvGetJSON("jor:u:" + usuario);
    if (!c || !verificaSenha(senha, c.hash, c.salt)) return res.status(401).json({ erro: "Usuário ou senha incorretos." });
    res.json({ ok: true, sess: emitirSessaoJor(usuario), nome: c.nome });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
