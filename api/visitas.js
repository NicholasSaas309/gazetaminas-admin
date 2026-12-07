/* Devolve as visitas: hoje, mês, total, últimos 14 dias e últimos 6 meses.
   Protegido por sessão (só o painel logado lê). */
const { exigirSessao, kvPronto, kvPipeline, diaSP, mesSP } = require("./_lib");

module.exports = async (req, res) => {
  if (!exigirSessao(req, res)) return;
  if (!kvPronto()) { res.json({ ok: true, configurado: false }); return; }
  try {
    const now = new Date();
    const dias = [];
    for (let i = 13; i >= 0; i--) dias.push(diaSP(new Date(now.getTime() - i * 86400000)));
    const meses = [];
    for (let i = 5; i >= 0; i--) meses.push(mesSP(new Date(now.getFullYear(), now.getMonth() - i, 1, 12)));

    const cmds = [["GET", "v:total"]]
      .concat(dias.map(x => ["GET", "v:d:" + x]))
      .concat(meses.map(x => ["GET", "v:m:" + x]));
    const r = await kvPipeline(cmds);
    const num = v => parseInt(v, 10) || 0;

    const total = num(r[0]);
    const diasOut = dias.map((d, i) => ({ d, n: num(r[1 + i]) }));
    const mesesOut = meses.map((m, i) => ({ m, n: num(r[1 + dias.length + i]) }));

    res.json({
      ok: true, configurado: true,
      hoje: diasOut[diasOut.length - 1].n,
      mes: mesesOut[mesesOut.length - 1].n,
      total,
      dias: diasOut, meses: mesesOut
    });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
