/* Cliente da Área dos Jornalistas — fala com /api/jor-* (mesma origem do backend). */
const JOR = {
  base: "/api",
  sess() { return localStorage.getItem("gm_jor_sess") || ""; },
  tem() { return !!this.sess(); },
  sair() { localStorage.removeItem("gm_jor_sess"); },

  async pub(caminho, corpo) {
    const r = await fetch(this.base + caminho, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo || {})
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || ("Erro HTTP " + r.status));
    return d;
  },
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

  async registrar(codigo, usuario, senha, nome) {
    const d = await this.pub("/jor", { acao: "registrar", codigo, usuario, senha, nome });
    localStorage.setItem("gm_jor_sess", d.sess); return d;
  },
  async login(usuario, senha) {
    const d = await this.pub("/jor", { acao: "login", usuario, senha });
    localStorage.setItem("gm_jor_sess", d.sess); return d;
  },
  async eu() { return this.req("/jor", { acao: "eu" }); },
  async meus() { return (await this.req("/jor", { acao: "meus" })).materias; },
  async ver(id) { return (await this.req("/jor", { acao: "meus", id })).materia; },
  async salvar(m) { return this.req("/jor", Object.assign({ acao: "salvar" }, m)); },
  async enviar(id) { return this.req("/jor", { acao: "enviar", id }); }
};
window.JOR = JOR;
