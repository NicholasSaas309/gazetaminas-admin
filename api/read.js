const { CFG, CAMINHOS_LER, exigirSessao, lerBody, gh } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  const path = b.path;
  if (!CAMINHOS_LER.has(path)) return res.status(400).json({ erro: "Caminho não permitido." });
  try {
    const d = await gh("GET", `/repos/${CFG.owner}/${CFG.repo}/contents/${path}?ref=${CFG.branch}`);
    const texto = Buffer.from(d.content || "", "base64").toString("utf8");
    res.json({ ok: true, texto });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
