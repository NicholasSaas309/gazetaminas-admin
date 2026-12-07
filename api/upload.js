const { CFG, caminhoMidiaOk, exigirSessao, lerBody, gh } = require("./_lib");

// Recebe { path, base64, message } e grava a mídia (imagem OU vídeo, em base64) no repo do site.
module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  const { path, base64, message } = b;
  if (!caminhoMidiaOk(path)) return res.status(400).json({ erro: "Tipo de arquivo não permitido (use imagem ou vídeo mp4/webm)." });
  if (typeof base64 !== "string" || base64.length < 10) return res.status(400).json({ erro: "Arquivo inválido." });
  // ~4 MB de base64 ≈ 3 MB de arquivo: limite do corpo da requisição no Vercel (~4,5 MB)
  if (base64.length > 4_000_000) return res.status(413).json({ erro: "Arquivo muito grande (máx. ~3 MB). Para vídeo, use um clipe curto e leve." });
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
