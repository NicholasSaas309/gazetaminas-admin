/* Conta uma visita do site. Público (CORS liberado) e à prova de falha:
   nunca atrapalha o carregamento da página do visitante. */
const { kvPronto, kvPipeline, diaSP, mesSP, cors } = require("./_lib");

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  try {
    if (kvPronto()) {
      const now = new Date();
      const dia = diaSP(now), mes = mesSP(now);
      const TTL_DIA = String(60 * 60 * 24 * 450);  // guarda os dias por ~15 meses
      await kvPipeline([
        ["INCR", "v:total"],
        ["INCR", "v:d:" + dia],
        ["EXPIRE", "v:d:" + dia, TTL_DIA],
        ["INCR", "v:m:" + mes]
      ]);
    }
  } catch (e) { /* silencioso de propósito */ }
  res.status(204).end();
};
