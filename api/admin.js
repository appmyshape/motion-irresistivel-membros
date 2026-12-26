import { json, readBody, loadState, saveState, normEmail, isAdmin, readToken, logEvent } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok: false });
  const body = await readBody(req);
  const email = readToken(body.token);
  if (!email || !isAdmin(email)) return json(res, 403, { ok: false, message: "Só o administrador." });
  const state = await loadState();
  const action = body.action;

  if (action === "overview") {
    const members = Object.values(state.members).sort((a, b) => (b.lastLoginAt || b.createdAt || "").localeCompare(a.lastLoginAt || a.createdAt || ""));
    const pendingCodes = Object.entries(state.codes)
      .filter(([, c]) => c.expiresAt > Date.now())
      .map(([e, c]) => ({ email: e, code: c.codePlain, expiresAt: new Date(c.expiresAt).toISOString() }));
    return json(res, 200, {
      ok: true,
      counts: {
        total: members.length,
        active: members.filter((m) => m.status === "active").length,
        revoked: members.filter((m) => m.status === "revoked").length,
      },
      members, pendingCodes,
      events: state.events.slice(0, 50),
      customMotions: state.customMotions || [],
    });
  }

  if (action === "setAccess") {
    const target = normEmail(body.email);
    const status = body.status === "revoked" ? "revoked" : "active";
    if (!target.includes("@")) return json(res, 400, { ok: false, message: "E-mail inválido." });
    if (isAdmin(target)) return json(res, 200, { ok: true, result: "Seu e-mail de administrador sempre abre e nunca é bloqueado." });
    const m = state.members[target] || { email: target, role: "member", source: "manual", createdAt: new Date().toISOString() };
    m.status = status;
    m.updatedAt = new Date().toISOString();
    state.members[target] = m;
    if (status === "revoked") delete state.codes[target];
    logEvent(state, target, status === "revoked" ? "MANUAL_REVOKE" : "MANUAL_GRANT",
      status === "revoked" ? "bloqueado manualmente" : "desbloqueado manualmente");
    await saveState(state);
    return json(res, 200, { ok: true, result: status === "revoked" ? `${target} bloqueado. O acesso cai agora.` : `${target} desbloqueado.` });
  }

  if (action === "addMotion") {
    const title = String(body.title || "").trim();
    const prompt = String(body.prompt || "").trim();
    if (!title || !prompt) return json(res, 400, { ok: false, message: "Título e prompt são obrigatórios." });
    const item = {
      id: Date.now(), code: "CUSTOM-" + Date.now(),
      title, niche: String(body.niche || "Personalizado").trim(),
      format: body.format === "h" ? "h" : "v",
      durationSec: Number(body.durationSec) || null,
      description: String(body.description || "").trim() || null,
      prompt,
      videoUrl: String(body.videoUrl || "").trim() || null,
      coverUrl: String(body.coverUrl || "").trim() || null,
      status: body.status === "draft" ? "draft" : "published",
      updatedAt: new Date().toISOString(),
    };
    state.customMotions = [item, ...(state.customMotions || [])];
    await saveState(state);
    return json(res, 200, { ok: true, result: "Motion adicionado à biblioteca." });
  }

  if (action === "deleteMotion") {
    state.customMotions = (state.customMotions || []).filter((c) => c.id !== body.id);
    await saveState(state);
    return json(res, 200, { ok: true, result: "Motion removido." });
  }

  return json(res, 400, { ok: false, message: "Ação desconhecida." });
}
