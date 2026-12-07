const { exigirSessao } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  res.json({ ok: true });
};
