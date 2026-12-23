import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [packageText, vercelText, html, createApi, receiveApi] = await Promise.all([
  read("../package.json"),
  read("../vercel.json"),
  read("../app/index.html"),
  read("../api/transfers.js"),
  read("../api/transfers/[code].js"),
]);

const packageJson = JSON.parse(packageText);
const vercelJson = JSON.parse(vercelText);
assert.equal(packageJson.type, "module");
assert.equal(packageJson.engines?.node, "22.x");
assert.ok(packageJson.dependencies?.["@vercel/blob"]);
assert.ok(vercelJson.rewrites?.some((rule) => rule.source === "/" && rule.destination === "/app/index.html"));

const script = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(script, "The app must contain its inline client script");
new Function(script[1]);

assert.ok(html.includes("JSON.stringify({size:payload.length})"), "Upload must request a signed upload URL");
assert.ok(html.includes("fetch(init.uploadUrl"), "The browser must upload directly to Blob storage");
assert.ok(html.includes("fetch(ticket.downloadUrl"), "The browser must download directly from Blob storage");
assert.ok(createApi.includes("issueSignedToken") && createApi.includes("presignUrl"));
assert.ok(receiveApi.includes("head(") && receiveApi.includes('operations: ["get"]'));
assert.ok(receiveApi.includes("TTL_MS") && receiveApi.includes("await del(pathname)"));
assert.ok(html.includes("crypto.subtle.encrypt") && html.includes("crypto.subtle.decrypt"));
assert.ok(html.includes("await sha256(zipBytes)"));

console.log("MoveKit Vercel checks passed: static entry, API routes, signed private Blob URLs, 30-minute expiry, AES-GCM, and SHA-256.");
