import { json, readBody, loadState, saveState, normEmail, isAdmin, logEvent } from "./_lib.js";

// Webhook da Cakto. Configure na Cakto apontando para
// https://SEU-DOMINIO/api/cakto-webhook?secret=SEU_CAKTO_WEBHOOK_SECRET
// (ou header x-webhook-secret). Compra aprovada libera o e-mail;
// reembolso/chargeback/cancelamento bloqueia. Administrador nunca bloqueia.

function pickEmail(b) {
  return normEmail(
    b?.customer?.email || b?.buyer?.email || b?.data?.customer?.email ||
    b?.data?.buyer?.email || b?.email || b?.customer_email || ""
  );
}
function pickEvent(b) {
  return String(b?.event || b?.type || b?.status || b?.data?.status || "").toUpperCase();
}
function pickTx(b) {
  return b?.transaction?.id || b?.data?.id || b?.id || b?.transaction_id || null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok: false });
  const expected = process.env.CAKTO_WEBHOOK_SECRET || "";
  const given = req.headers["x-webhook-secret"] || new URL(req.url, "http://x").searchParams.get("secret") || "";
  if (!expected || given !== expected) return json(res, 401, { ok: false, message: "segredo inválido" });

  const body = await readBody(req);
  const email = pickEmail(body);
  const event = pickEvent(body);
  const tx = pickTx(body);
  if (!email.includes("@")) return json(res, 200, { ok: true, ignored: "sem e-mail" });

  const state = await loadState();
  const grant = /PAID|APPROVED|COMPLETED|PURCHASE|APROVAD|PAGO/.test(event);
  const revoke = /REFUND|CHARGEBACK|CANCEL|REEMBOLS|ESTORNO/.test(event);

  if (grant && !revoke) {
    const m = state.members[email] || {};
    state.members[email] = {
      ...m, email, role: isAdmin(email) ? "admin" : "member",
      status: "active", source: "cakto", transactionId: tx,
      createdAt: m.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    logEvent(state, email, event || "TRANSACTION_PAID", "acesso liberado via Cakto", tx);
  } else if (revoke) {
    if (!isAdmin(email)) {
      const m = state.members[email] || { email, role: "member", source: "cakto", createdAt: new Date().toISOString() };
      m.status = "revoked";
      m.updatedAt = new Date().toISOString();
      state.members[email] = m;
      delete state.codes[email];
    }
    logEvent(state, email, event, isAdmin(email) ? "administrador nunca é bloqueado" : "acesso bloqueado via Cakto", tx);
  } else {
    logEvent(state, email, event || "DESCONHECIDO", "evento registrado sem mudança de acesso", tx);
  }
  await saveState(state);
  return json(res, 200, { ok: true });
}
