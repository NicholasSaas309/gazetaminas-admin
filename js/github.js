/* ==========================================================================
   Cliente do Painel GAZETA MINAS — fala com o backend (/api/*).
   O login é por usuário e senha; a sessão fica no localStorage.
   Os segredos (senha e token do GitHub) ficam no servidor (Vercel).
   ========================================================================== */
const GH = {
  base: "/api",

  sess() { return localStorage.getItem("gm_sess") || ""; },
  temSessao() { return !!this.sess(); },
  sair() { localStorage.removeItem("gm_sess"); },

  async req(caminho, corpo) {
    const r = await fetch(this.base + caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + this.sess() },
      body: JSON.stringify(corpo || {})
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { this.sair(); throw new Error(d.erro || "Sessão expirada. Entre de novo."); }
    if (!r.ok) throw new Error(d.erro || ("Erro HTTP " + r.status));
    return d;
  },

  async login(usuario, senha) {
    const r = await fetch(this.base + "/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuario, senha })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || "Falha no login.");
    localStorage.setItem("gm_sess", d.sess);
    return true;
  },

  async validarSessao() { await this.req("/me"); return true; },

  async lerArquivo(caminho) { const d = await this.req("/read", { path: caminho }); return { texto: d.texto }; },
  async gravarArquivo(caminho, texto, mensagem) {
    return this.req("/save", { path: caminho, content: texto, message: mensagem });
  },
  async enviarImagem(caminho, base64, mensagem) {
    return this.req("/upload", { path: caminho, base64, message: mensagem });
  },
  async atualizarAgora() { return this.req("/dispatch"); },
  async ultimaExecucao() { const d = await this.req("/status"); return d.run; },
  async visitas() { return this.req("/visitas"); },
  // Jornalistas (um único endpoint /jor, roteado por "acao")
  async jorLink() { return this.req("/jor", { acao: "link" }); },
  async jorFila() { return (await this.req("/jor", { acao: "fila" })).fila || []; },
  async jorVer(id) { return (await this.req("/jor", { acao: "ver", id })).materia; },
  async jorAprovar(id) { return this.req("/jor", { acao: "aprovar", id }); },
  async jorRejeitar(id, nota) { return this.req("/jor", { acao: "rejeitar", id, nota }); }
};
window.GH = GH;
