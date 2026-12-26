import crypto from "node:crypto";
import { json, readBody, loadState, saveState, normEmail, isAdmin, hasAccess, makeToken, readToken, logEvent, sendCodeEmail } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok: false, message: "Método não permitido." });
  const body = await readBody(req);
  const action = body.action;
  const state = await loadState();

  if (action === "requestCode") {
    const email = normEmail(body.email);
    if (!email.includes("@")) return json(res, 400, { ok: false, message: "Digite seu e-mail para receber o código de acesso." });
    if (!hasAccess(state, email)) {
      return json(res, 200, { ok: false, status: "no_access", message: "Não achei compra liberada com esse e-mail. Confira se é o mesmo e-mail da compra." });
    }
    if (isAdmin(email)) {
      return json(res, 200, { ok: true, status: "sent", message: "Administrador: digite seu código de administrador para entrar." });
    }
    const code = String(crypto.randomInt(100000, 1000000));
    state.codes[email] = {
      codeHash: crypto.createHash("sha256").update(code).digest("hex"),
      codePlain: code,
      attempts: 0,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };
    await saveState(state);
    const sent = await sendCodeEmail(email, code);
    return json(res, 200, {
      ok: true, status: "sent",
      message: sent
        ? "Código enviado para seu e-mail. Confira também o spam."
        : "Código gerado. Se o e-mail não chegar, peça o código ao administrador (ele aparece no painel dele).",
    });
  }

  if (action === "verifyCode") {
    const email = normEmail(body.email);
    const code = String(body.code || "").trim();
    if (!hasAccess(state, email)) {
      return json(res, 200, { ok: false, message: "Esse e-mail não tem acesso liberado no momento." });
    }
    if (isAdmin(email)) {
      const adminCode = process.env.ADMIN_ACCESS_CODE || "";
      if (!adminCode || code !== adminCode) {
        return json(res, 200, { ok: false, message: "Código de administrador incorreto." });
      }
    } else {
      const rec = state.codes[email];
      if (!rec || rec.expiresAt < Date.now()) {
        return json(res, 200, { ok: false, message: "Código expirado. Peça um novo código." });
      }
      rec.attempts += 1;
      const hash = crypto.createHash("sha256").update(code).digest("hex");
      if (hash !== rec.codeHash || rec.attempts > 5) {
        await saveState(state);
        return json(res, 200, { ok: false, message: "Código incorreto. Confira o e-mail e tente de novo." });
      }
      delete state.codes[email];
    }
    const m = state.members[email] || (state.members[email] = {
      email, role: isAdmin(email) ? "admin" : "member",
      status: "active", source: isAdmin(email) ? "admin" : "cakto",
      createdAt: new Date().toISOString(),
    });
    m.lastLoginAt = new Date().toISOString();
    logEvent(state, email, "LOGIN", "entrou na biblioteca");
    await saveState(state);
    return json(res, 200, { ok: true, token: makeToken(email), role: isAdmin(email) ? "admin" : "member" });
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
