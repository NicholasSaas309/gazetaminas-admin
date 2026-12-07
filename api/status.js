const { CFG, exigirSessao, gh } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  try {
    const d = await gh("GET",
      `/repos/${CFG.owner}/${CFG.repo}/actions/workflows/atualizar-noticias.yml/runs?per_page=1`);
    res.json({ ok: true, run: (d.workflow_runs && d.workflow_runs[0]) || null });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
