import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const store = () => getStore("technova-data");
const cookieName = "tn_admin";
const secret = () => process.env.SESSION_SECRET || "";
const password = () => process.env.ADMIN_PASSWORD || "";
const json = (status, data, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra }
});
function sign(value) { return crypto.createHmac("sha256", secret()).update(value).digest("base64url"); }
function makeCookie() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 28800000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
function isAdmin(request) {
  if (!secret() || !password()) return false;
  const raw = request.headers.get("cookie") || "";
  const token = raw.split(";").map(x => x.trim()).find(x => x.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload), a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); } catch { return false; }
}
async function getProducts() { return (await store().get("products", { type: "json" })) || []; }
async function saveProducts(items) { await store().setJSON("products", items); }
function cleanProduct(p) {
  const name = String(p.name || "").trim().slice(0, 100);
  if (!name) throw new Error("Enter a product name.");
  const price = Number(p.price);
  if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid price.");
  const image = String(p.image || "");
  if (image && !/^https:\/\/|^data:image\/(png|jpeg|webp|gif);base64,/i.test(image)) throw new Error("Use an image URL or upload an image.");
  if (image.length > 1800000) throw new Error("Image is too large. Choose an image under about 1.3 MB.");
  return { id: String(p.id || crypto.randomUUID()), name, description: String(p.description || "").trim().slice(0, 1000), category: String(p.category || "Accessories").trim().slice(0, 50), price: Math.round(price), image, published: Boolean(p.published), createdAt: p.createdAt || new Date().toISOString() };
}
export default async (request) => {
  const method = request.method, path = new URL(request.url).pathname;
  if (method === "GET" && path.endsWith("/health")) return json(200, { ok: true, configured: Boolean(password() && secret()) });
  if (method === "POST" && path.endsWith("/login")) {
    if (!password() || !secret()) return json(503, { error: "Admin login is not configured. Add ADMIN_PASSWORD and SESSION_SECRET in Netlify environment variables." });
    const body = await request.json().catch(() => ({})), submitted = String(body.password || "");
    const a = Buffer.from(submitted), b = Buffer.from(password());
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json(401, { error: "Incorrect password." });
    return json(200, { ok: true }, { "Set-Cookie": `${cookieName}=${makeCookie()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800` });
  }
  if (method === "POST" && path.endsWith("/logout")) return json(200, { ok: true }, { "Set-Cookie": `${cookieName}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0` });
  if (method === "GET" && path.endsWith("/products")) {
    try { const all = await getProducts(); return json(200, all.filter(p => p.published).map(({id,name,description,category,price,image}) => ({id,name,description,category,price,image}))); }
    catch { return json(500, { error: "Could not load products. Check the Netlify deployment and Blobs storage." }); }
  }
  if (!isAdmin(request)) return json(401, { error: "Please log in as the store administrator." });
  if (method === "GET" && path.endsWith("/admin/products")) {
    try { return json(200, await getProducts()); } catch { return json(500, { error: "Could not read product storage." }); }
  }
  if (method === "POST" && path.endsWith("/admin/products")) {
    try { const item = cleanProduct(await request.json()); const all = await getProducts(); all.unshift(item); await saveProducts(all); return json(201, item); }
    catch (e) { return json(400, { error: e.message || "Could not save product." }); }
  }
  if (method === "PUT" && path.includes("/admin/products/")) {
    try { const id = decodeURIComponent(path.split("/").pop()), body = await request.json(), all = await getProducts(), i = all.findIndex(p => p.id === id); if (i < 0) return json(404, {error:"Product not found."}); all[i] = cleanProduct({...all[i],...body,id}); await saveProducts(all); return json(200,all[i]); }
    catch (e) { return json(400, {error:e.message || "Could not update product."}); }
  }
  if (method === "DELETE" && path.includes("/admin/products/")) {
    try { const id = decodeURIComponent(path.split("/").pop()), all = await getProducts(); await saveProducts(all.filter(p => p.id !== id)); return json(200,{ok:true}); }
    catch { return json(500,{error:"Could not delete product."}); }
  }
  return json(404,{error:"Route not found."});
};