/* Devolve o link de cadastro (com código) para o admin enviar aos jornalistas. */
const { exigirSessao, codigoJornalistas, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!exigirSessao(req, res)) return;
  const codigo = codigoJornalistas();
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0];
  const base = host ? `${proto}://${host}` : "";
  res.json({ ok: true, codigo, url: `${base}/jornalistas/?codigo=${codigo}` });
};
