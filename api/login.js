const { CFG, credenciaisOk, emitirSessao, lerBody } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ erro: "Método não permitido." });
  if (!CFG.senha) return res.status(500).json({ erro: "ADMIN_PASSWORD não configurado no servidor." });
  const b = await lerBody(req);
  if (credenciaisOk(b.usuario, b.senha)) return res.json({ ok: true, sess: emitirSessao() });
  return res.status(401).json({ erro: "Usuário ou senha incorretos." });
};
