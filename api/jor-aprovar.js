/* Aprova a matéria e PUBLICA no site:
   - envia a foto (se houver) para jornal/dados/materias/<id>.<ext> no repo do site
   - regenera jornal/dados/materias.js (window.GM_MATERIAS) a partir do Redis
   (admin) */
const { exigirSessao, CFG, gh, kvGetJSON, kvSetJSON, kvGet, kvSRem,
        caminhoMateriaOk, lerBody, cors } = require("./_lib");

function escapar(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
// Converte o texto do jornalista em HTML seguro: parágrafos + **negrito** + [texto](url).
function corpoParaHtml(txt) {
  const blocos = String(txt || "").replace(/\r\n/g, "\n").split(/\n\s*\n/);
  return blocos.map(bl => {
    let h = escapar(bl.trim());
    if (!h) return "";
    h = h.replace(/\n/g, "<br>");
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return "<p>" + h + "</p>";
  }).filter(Boolean).join("\n");
}
async function shaDe(caminho) {
  try {
    const a = await gh("GET", `/repos/${CFG.owner}/${CFG.repo}/contents/${caminho}?ref=${CFG.branch}`);
    return a.sha;
  } catch (e) { return undefined; }
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!exigirSessao(req, res)) return;
  const b = await lerBody(req);
  try {
    const m = await kvGetJSON("jor:m:" + b.id);
    if (!m) return res.status(404).json({ erro: "Matéria não encontrada." });

    // 1) foto (se houver) → repo do site
    let imagemPath = "";
    if (m.tem_imagem) {
      const base64 = await kvGet("jor:img:" + m.id);
      if (base64) {
        let ext = /^(jpe?g|png|webp|gif)$/i.test(m.imagem_ext || "") ? String(m.imagem_ext).toLowerCase() : "jpg";
        if (ext === "jpeg") ext = "jpg";
        const caminhoRepo = "jornal/dados/materias/" + m.id + "." + ext;
        if (!caminhoMateriaOk(caminhoRepo)) return res.status(400).json({ erro: "Caminho de imagem inválido." });
        const corpoImg = { message: "Painel: imagem da materia " + m.id, content: String(base64).replace(/\s/g, ""), branch: CFG.branch };
        const sImg = await shaDe(caminhoRepo); if (sImg) corpoImg.sha = sImg;
        await gh("PUT", `/repos/${CFG.owner}/${CFG.repo}/contents/${caminhoRepo}`, corpoImg);
        imagemPath = "dados/materias/" + m.id + "." + ext + "?v=" + Date.now();
      }
    }

    // 2) objeto no formato do site
    const plano = String(m.corpo || "").replace(/\s+/g, " ").trim();
    const pub = {
      id: "j-" + m.id,
      titulo: m.titulo,
      resumo: (m.subtitulo || "").trim() || plano.slice(0, 180),
      corpo_html: corpoParaHtml(m.corpo),
      editoria: m.editoria || "Geral",
      autor: m.autor || m.usuario,
      data_iso: m.enviado_em || m.criado || new Date().toISOString(),
      imagem: imagemPath,
      fonte: "Gazeta Minas",
      fonte_url: "",
      tags: []
    };

    // 3) atualiza a lista publicada (fonte da verdade) e regenera materias.js
    let pubs = (await kvGetJSON("jor:publicadas")) || [];
    if (!Array.isArray(pubs)) pubs = [];
    pubs = pubs.filter(x => x && x.id !== pub.id);
    pubs.unshift(pub);
    await kvSetJSON("jor:publicadas", pubs);

    const texto = "// Matérias dos jornalistas (aprovadas pelo admin). Gerado pelo painel.\n" +
      "window.GM_MATERIAS = " + JSON.stringify(pubs, null, 2) + ";\n";
    const corpoMat = {
      message: "Painel: publica materia " + m.id,
      content: Buffer.from(texto, "utf8").toString("base64"),
      branch: CFG.branch
    };
    const sMat = await shaDe("jornal/dados/materias.js"); if (sMat) corpoMat.sha = sMat;
    await gh("PUT", `/repos/${CFG.owner}/${CFG.repo}/contents/jornal/dados/materias.js`, corpoMat);

    // 4) marca aprovado e tira da fila
    const agora = new Date().toISOString();
    m.status = "aprovado"; m.aprovado_em = agora; m.atualizado = agora; m.pub_id = pub.id;
    await kvSetJSON("jor:m:" + m.id, m);
    await kvSRem("jor:fila", m.id);

    res.json({ ok: true });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
