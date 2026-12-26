import crypto from "node:crypto";
import { get, put } from "@vercel/blob";

export const ADMIN_EMAIL = "ramonsbomfim@gmail.com";
const STATE_PATH = "motion-irresistivel/state.json";

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

export async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return { _raw: raw }; }
}

const emptyState = () => ({ members: {}, codes: {}, events: [], customMotions: [] });

export async function loadState() {
  try {
    const r = await get(STATE_PATH, { access: "private", useCache: false });
    if (!r || !r.stream) return emptyState();
    const text = await new Response(r.stream).text();
    return { ...emptyState(), ...JSON.parse(text) };
  } catch {
    return emptyState();
  }
}

export async function saveState(state) {
  await put(STATE_PATH, JSON.stringify(state), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
}

export const normEmail = (e) => String(e || "").trim().toLowerCase();
export const isAdmin = (e) => normEmail(e) === ADMIN_EMAIL;

function secret() {
  return process.env.SESSION_SECRET || "troque-SESSION_SECRET-na-vercel";
}
const hmac = (data) => crypto.createHmac("sha256", secret()).update(data).digest("hex");

export function makeToken(email) {
  const exp = Date.now() + 30 * 24 * 3600 * 1000;
  const payload = Buffer.from(JSON.stringify({ email: normEmail(email), exp })).toString("base64url");
  return payload + "." + hmac(payload);
}

export function readToken(token) {
  if (!token || typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = hmac(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.email || data.exp < Date.now()) return null;
    return data.email;
  } catch { return null; }
}

export function hasAccess(state, email) {
  if (isAdmin(email)) return true;
  const m = state.members[normEmail(email)];
  return !!m && m.status === "active";
}

export function logEvent(state, email, event, result, transactionId) {
  state.events.unshift({
    email: normEmail(email), event, result,
    transactionId: transactionId || null,
    createdAt: new Date().toISOString(),
  });
  state.events = state.events.slice(0, 200);
}

export async function sendCodeEmail(email, code) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({
      from, to: [email],
      subject: "Seu código de acesso — Motion Irresistível",
      text: `Seu código de acesso à área de membros do Motion Irresistível é ${code}. Ele vale por 15 minutos.`,
    }),
  });
  return r.ok;
}
