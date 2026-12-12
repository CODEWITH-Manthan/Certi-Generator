import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const base = new URL(process.env.SMOKE_URL || "http://localhost:3185");
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) {
  throw new Error("Run the smoke test against a disposable local deployment.");
}
const cookies = new Map();
async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (cookies.size) headers.set("Cookie", [...cookies].map(([k, v]) => k + "=" + v).join("; "));
  const response = await fetch(new URL(path, base), {
    redirect: "manual", signal: AbortSignal.timeout(220_000), ...options, headers,
  });
  for (const value of response.headers.getSetCookie()) {
    const pair = value.split(";")[0];
    const split = pair.indexOf("=");
    cookies.set(pair.slice(0, split), pair.slice(split + 1));
  }
  return response;
}
async function jsonPost(path, payload, status = 200) {
  const response = await request(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  assert.equal(response.status, status, path + " returned " + response.status);
  return response.json();
}

await jsonPost("/api/assistant", {}, 401);
const email = "smoke-" + randomUUID() + "@example.invalid";
const password = randomBytes(32).toString("hex");
await jsonPost("/api/auth/register", { name: "Release smoke test", email, password }, 201);
const { csrfToken } = await (await request("/api/auth/csrf")).json();
const login = await request("/api/auth/callback/credentials", {
  method: "POST", headers: { "X-Auth-Return-Redirect": "1" },
  body: new URLSearchParams({ csrfToken, email, password, callbackUrl: new URL("/dashboard", base).href }),
});
assert.equal(login.status, 200);
assert.equal((await (await request("/api/auth/session")).json()).user?.email, email);
console.log("Passed account creation, sign-in and the anonymous assistant guard.");

const workbook = new FormData();
workbook.set("excel", new Blob([await readFile(new URL("../public/demo/demo-recipients.xlsx", import.meta.url))]), "demo.xlsx");
const parsed = await request("/api/parse-excel", { method: "POST", body: workbook });
assert.equal(parsed.status, 200);
const { columns, data } = await parsed.json();
assert.equal(data.length, 6);
const profiles = columns.map(header => ({ header, blanks: data.filter(row => !row[header]?.trim()).length }));
const mapping = { name: "", course: "", date: "", cert_id: "" };
const proposal = await jsonPost("/api/assistant", {
  instruction: "Map Recipient Name, Course Title, Issue Date and Certificate ID to their matching certificate fields.",
  rowCount: data.length, columns: profiles, previous: { mapping, checkColumns: [] },
});
assert.deepEqual(proposal.mapping, { name: "Recipient Name", course: "Course Title", date: "Issue Date", cert_id: "Certificate ID" });
const revision = await jsonPost("/api/assistant", {
  revision: true, instruction: "Use Display Name for recipient name. Keep the other fields.",
  rowCount: data.length, columns: [...profiles, { header: "Display Name", blanks: 0 }], previous: proposal,
});
assert.deepEqual(revision.mapping, { ...proposal.mapping, name: "Display Name" });
const usage = async () => (await (await request("/api/profile")).json()).certificatesGenerated;
assert.equal(await usage(), 0);
console.log("Passed real model planning and revision without consuming quota.");

const batch = new FormData();
batch.set("template", new Blob([await readFile(new URL("../public/demo/certificate-of-completion.png", import.meta.url))], { type: "image/png" }), "demo.png");
batch.set("excel_data", JSON.stringify(data));
batch.set("mapping", JSON.stringify(Object.fromEntries(Object.entries(proposal.mapping).map(([key, column]) => [key, { column }]))));
const archive = await request("/api/generate", { method: "POST", body: batch });
assert.equal(archive.status, 200);
assert.equal(archive.headers.get("content-type"), "application/zip");
assert.equal(Buffer.from(await archive.arrayBuffer()).readUInt32LE(0), 0x04034b50);
assert.equal(await usage(), data.length);
console.log("Passed workbook parsing, ZIP generation and usage accounting.");
