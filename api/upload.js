const { CFG, caminhoImagemOk, exigirSessao, lerBody, gh } = require("./_lib");

// Recebe { path, base64, message } e grava a imagem (bytes em base64) no repo do site.
module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  const { path, base64, message } = b;
  if (!caminhoImagemOk(path)) return res.status(400).json({ erro: "Caminho de imagem não permitido." });
  if (typeof base64 !== "string" || base64.length < 10) return res.status(400).json({ erro: "Imagem inválida." });
  // ~8 MB de base64 ≈ 6 MB de imagem: barra arquivos grandes demais
  if (base64.length > 8_000_000) return res.status(413).json({ erro: "Imagem muito grande (máx. ~6 MB)." });
  try {
    let sha;
    try {
      const atual = await gh("GET", `/repos/${CFG.owner}/${CFG.repo}/contents/${path}?ref=${CFG.branch}`);
      sha = atual.sha;
    } catch (e) { sha = undefined; }
    const corpo = {
      message: message || ("Painel: envia publicidade " + path),
      content: base64.replace(/\s/g, ""),
      branch: CFG.branch
    };
    if (sha) corpo.sha = sha;
    const r = await gh("PUT", `/repos/${CFG.owner}/${CFG.repo}/contents/${path}`, corpo);
    res.json({ ok: true, commit: (r.commit && r.commit.sha) || null });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
