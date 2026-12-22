/* Cadastro de jornalista (público, exige o código secreto do link). */
const { kvPronto, kvGetJSON, kvSetJSON, hashSenha, emitirSessaoJor,
        codigoJornalistas, normUsuario, lerBody, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!kvPronto()) return res.status(503).json({ erro: "Área de jornalistas indisponível: banco não configurado." });
  const b = await lerBody(req);
  const codigo = String(b.codigo || "").trim();
  const usuario = normUsuario(b.usuario);
  const senha = String(b.senha || "");
  const nome = String(b.nome || "").trim();
  if (codigo !== codigoJornalistas()) return res.status(403).json({ erro: "Código de cadastro inválido. Peça o link ao administrador." });
  if (usuario.length < 3) return res.status(400).json({ erro: "Usuário deve ter ao menos 3 caracteres (letras/números)." });
  if (senha.length < 6) return res.status(400).json({ erro: "Senha deve ter ao menos 6 caracteres." });
  if (!nome) return res.status(400).json({ erro: "Informe seu nome (aparece como autor)." });
  try {
    if (await kvGetJSON("jor:u:" + usuario)) return res.status(409).json({ erro: "Esse usuário já existe. Escolha outro ou faça login." });
    const { hash, salt } = hashSenha(senha);
    await kvSetJSON("jor:u:" + usuario, { usuario, nome, hash, salt, criado: new Date().toISOString() });
    res.json({ ok: true, sess: emitirSessaoJor(usuario), nome });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
