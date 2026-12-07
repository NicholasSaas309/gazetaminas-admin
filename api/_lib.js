/* ==========================================================================
   Biblioteca compartilhada das funções do Painel GAZETA MINAS (Vercel).
   Este backend roda no projeto do PAINEL, mas edita o repositório do SITE
   (GITHUB_OWNER/GITHUB_REPO) via API do GitHub. Segredos vêm de variáveis de
   ambiente — nunca ficam no código público.
   Variáveis no Vercel (projeto do painel):
     ADMIN_USER      (opcional, padrão "admin")
     ADMIN_PASSWORD  (OBRIGATÓRIA) — senha do painel
     SESSION_SECRET  (opcional) — chave p/ assinar a sessão
     GITHUB_TOKEN    (OBRIGATÓRIA) — PAT com Contents RW + Actions RW no repo do site
     GITHUB_OWNER / GITHUB_REPO / GITHUB_BRANCH (opcionais) — repo do SITE
   ========================================================================== */
const crypto = require("crypto");

const CFG = {
  user: process.env.ADMIN_USER || "admin",
  senha: process.env.ADMIN_PASSWORD || "",
  segredo: process.env.SESSION_SECRET || ((process.env.ADMIN_PASSWORD || "gm") + "::sessao"),
  ghToken: process.env.GITHUB_TOKEN || "",
  owner: process.env.GITHUB_OWNER || "NicholasSaas309",
  repo: process.env.GITHUB_REPO || "gazetaminas-backup",
  branch: process.env.GITHUB_BRANCH || "main"
};

// arquivos do repo do site que o painel pode LER
const CAMINHOS_LER = new Set([
  "feeds.json",
  "jornal/dados/config.js",
  "jornal/dados/overrides.js",
  "jornal/dados/anuncios.js",
  "jornal/dados/noticias.js"
]);
// arquivos (texto) que o painel pode GRAVAR (nunca grava noticias.js, que é automático)
const CAMINHOS_GRAVAR = new Set([
  "feeds.json",
  "jornal/dados/config.js",
  "jornal/dados/overrides.js",
  "jornal/dados/anuncios.js"
]);
// mídias de publicidade que podem ser enviadas (upload): imagem OU vídeo
const RE_IMAGEM_OK = /^jornal\/dados\/anuncios\/[a-z0-9_-]+\.(jpe?g|png|webp|gif)$/i;
const RE_MIDIA_OK = /^jornal\/dados\/anuncios\/[a-z0-9_-]+\.(jpe?g|png|webp|gif|mp4|webm|ogg)$/i;
function caminhoImagemOk(p) {
  return typeof p === "string" && !p.includes("..") && RE_IMAGEM_OK.test(p);
}
function caminhoMidiaOk(p) {
  return typeof p === "string" && !p.includes("..") && RE_MIDIA_OK.test(p);
}

const VALIDADE_MS = 12 * 60 * 60 * 1000; // sessão válida por 12h

function b64url(buf) {
  return Buffer.from(buf).toString("base64")
    .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function assinar(dado) {
  return b64url(crypto.createHmac("sha256", CFG.segredo).update(dado).digest());
}
function igual(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}
function credenciaisOk(usuario, senha) {
  return CFG.senha && igual(usuario || "", CFG.user) && igual(senha || "", CFG.senha);
}
function emitirSessao() {
  const payload = b64url(JSON.stringify({ exp: Date.now() + VALIDADE_MS }));
  return payload + "." + assinar(payload);
}
function sessaoValida(token) {
  if (!token || token.indexOf(".") < 0) return false;
  const [payload, sig] = token.split(".");
  if (assinar(payload) !== sig) return false;
  try {
    const p = JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
    return p.exp > Date.now();
  } catch (e) { return false; }
}
function pegarToken(req) {
  const h = req.headers["authorization"] || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
function exigirSessao(req, res) {
  if (!sessaoValida(pegarToken(req))) {
    res.status(401).json({ erro: "Sessão inválida ou expirada." });
    return false;
  }
  return true;
}
async function lerBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve) => {
    let d = ""; req.on("data", c => (d += c));
    req.on("end", () => { try { resolve(JSON.parse(d || "{}")); } catch (e) { resolve({}); } });
  });
}
/* -------------------- Contador de visitas (Upstash Redis REST) ----------- */
// Variáveis no Vercel (criadas pela integração Upstash): KV_REST_API_URL / KV_REST_API_TOKEN
// (também aceita UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
const KV = {
  url: (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, ""),
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ""
};
function kvPronto() { return !!(KV.url && KV.token); }
async function kvPipeline(cmds) {
  if (!kvPronto()) throw new Error("Contador não configurado (banco Redis ausente).");
  const r = await fetch(KV.url + "/pipeline", {
    method: "POST",
    headers: { "Authorization": "Bearer " + KV.token, "Content-Type": "application/json" },
    body: JSON.stringify(cmds)
  });
  const txt = await r.text();
  let j = []; try { j = JSON.parse(txt); } catch (e) {}
  if (!r.ok) throw new Error((j && j.error) || ("Redis HTTP " + r.status));
  return (Array.isArray(j) ? j : []).map(x =>
    (x && typeof x === "object" && "result" in x) ? x.result : x);
}
// datas no fuso de Brasília (America/Sao_Paulo), p/ "dia"/"mês" baterem com o Brasil
function partesSP(d) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
  });
  const p = {}; for (const x of f.formatToParts(d)) p[x.type] = x.value; return p;
}
function diaSP(d) { const p = partesSP(d); return `${p.year}-${p.month}-${p.day}`; }
function mesSP(d) { const p = partesSP(d); return `${p.year}-${p.month}`; }
function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function gh(metodo, caminho, corpo) {
  if (!CFG.ghToken) throw new Error("GITHUB_TOKEN não configurado no servidor.");
  const r = await fetch("https://api.github.com" + caminho, {
    method: metodo,
    headers: {
      "Authorization": "Bearer " + CFG.ghToken,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "gazeta-minas-painel"
    },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  if (r.status === 204) return {};
  const txt = await r.text();
  let j = {}; try { j = JSON.parse(txt); } catch (e) {}
  if (!r.ok) throw new Error((j && j.message) || ("GitHub HTTP " + r.status));
  return j;
}

module.exports = {
  CFG, CAMINHOS_LER, CAMINHOS_GRAVAR, caminhoImagemOk, caminhoMidiaOk, credenciaisOk, emitirSessao,
  sessaoValida, exigirSessao, pegarToken, lerBody, gh,
  kvPronto, kvPipeline, diaSP, mesSP, cors
};
