const { CFG, CAMINHOS_GRAVAR, exigirSessao, lerBody, gh } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  const { path, content, message } = b;
  if (!CAMINHOS_GRAVAR.has(path)) return res.status(400).json({ erro: "Caminho não permitido." });
  if (typeof content !== "string") return res.status(400).json({ erro: "Conteúdo inválido." });
  try {
    let sha;
    try {
      const atual = await gh("GET", `/repos/${CFG.owner}/${CFG.repo}/contents/${path}?ref=${CFG.branch}`);
      sha = atual.sha;
    } catch (e) { sha = undefined; } // arquivo novo
    const corpo = {
      message: message || ("Painel: atualiza " + path),
      content: Buffer.from(content, "utf8").toString("base64"),
      branch: CFG.branch
    };
    if (sha) corpo.sha = sha;
    const r = await gh("PUT", `/repos/${CFG.owner}/${CFG.repo}/contents/${path}`, corpo);
    res.json({ ok: true, commit: (r.commit && r.commit.sha) || null });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
