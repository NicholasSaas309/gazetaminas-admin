const { CFG, exigirSessao, gh } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  try {
    await gh("POST",
      `/repos/${CFG.owner}/${CFG.repo}/actions/workflows/atualizar-noticias.yml/dispatches`,
      { ref: CFG.branch });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
