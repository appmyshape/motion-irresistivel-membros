import { json, readBody, loadState, saveState, normEmail, isAdmin, hasAccess, makeToken, readToken, logEvent } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok: false, message: "Método não permitido." });
  const body = await readBody(req);
  const action = body.action;
  const state = await loadState();

  // Comprador: entra só com o e-mail da compra, sem código.
  // Administrador: o e-mail dele é público, então o painel continua
  // protegido pelo código de administrador (ADMIN_ACCESS_CODE).
  if (action === "login") {
    const email = normEmail(body.email);
    if (!email.includes("@")) return json(res, 400, { ok: false, message: "Digite o e-mail que você usou na compra." });
    if (isAdmin(email)) {
      return json(res, 200, { ok: false, status: "admin_code", message: "Administrador: digite seu código para abrir o painel." });
    }
    if (!hasAccess(state, email)) {
      return json(res, 200, { ok: false, status: "no_access", message: "Não achei compra liberada com esse e-mail. Confira se é o mesmo e-mail da compra." });
    }
    const m = state.members[email];
    m.lastLoginAt = new Date().toISOString();
    logEvent(state, email, "LOGIN", "entrou na biblioteca (só e-mail)");
    await saveState(state);
    return json(res, 200, { ok: true, token: makeToken(email), role: "member" });
  }

  if (action === "verifyCode") {
    const email = normEmail(body.email);
    const code = String(body.code || "").trim();
    if (!isAdmin(email)) {
      return json(res, 200, { ok: false, message: "Comprador entra só com o e-mail da compra, sem código." });
    }
    const adminCode = process.env.ADMIN_ACCESS_CODE || "";
    if (!adminCode || code !== adminCode) {
      return json(res, 200, { ok: false, message: "Código de administrador incorreto." });
    }
    const m = state.members[email] || (state.members[email] = {
      email, role: "admin", status: "active", source: "admin",
      createdAt: new Date().toISOString(),
    });
    m.lastLoginAt = new Date().toISOString();
    logEvent(state, email, "LOGIN", "administrador entrou");
    await saveState(state);
    return json(res, 200, { ok: true, token: makeToken(email), role: "admin" });
  }

  if (action === "check") {
    const email = readToken(body.token);
    if (!email || !hasAccess(state, email)) return json(res, 200, { ok: false, locked: true });
    return json(res, 200, {
      ok: true, email,
      role: isAdmin(email) ? "admin" : "member",
      customMotions: (state.customMotions || []).filter((c) => c.status === "published" || isAdmin(email)),
    });
  }

  return json(res, 400, { ok: false, message: "Ação desconhecida." });
}
