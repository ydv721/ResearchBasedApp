import { randomBytes } from "node:crypto";
import { issueSignedToken, presignUrl } from "@vercel/blob";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 12;
const UPLOAD_TTL_MS = 10 * 60 * 1000;
const MAX_BYTES = 21 * 1024 * 1024;
const MIN_BYTES = 52;
const CONTENT_TYPE = "application/octet-stream";

function randomCode() {
  let code = "";
  while (code.length < CODE_LENGTH) {
    const bytes = randomBytes(32);
    for (const byte of bytes) {
      // 248 is the largest multiple of the 31-character alphabet below 256.
      if (byte >= 248) continue;
      code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
      if (code.length === CODE_LENGTH) break;
    }
  }
  return code;
}

function respond(res, status, body) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return respond(res, 405, { error: "method-not-allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const size = Number(body?.size);

    if (!Number.isSafeInteger(size) || size < MIN_BYTES) {
      return respond(res, 400, { error: "invalid-size" });
    }
    if (size > MAX_BYTES) {
      return respond(res, 413, { error: "too-large" });
    }

    const code = randomCode();
    const pathname = "temporary/" + code;
    const validUntil = Date.now() + UPLOAD_TTL_MS;

    const token = await issueSignedToken({
      pathname,
      operations: ["put"],
      validUntil,
      allowedContentTypes: [CONTENT_TYPE],
      maximumSizeInBytes: MAX_BYTES,
    });

    const { presignedUrl: uploadUrl } = await presignUrl(token, {
      operation: "put",
      pathname,
      access: "private",
      validUntil,
      allowedContentTypes: [CONTENT_TYPE],
      maximumSizeInBytes: MAX_BYTES,
      addRandomSuffix: false,
      allowOverwrite: false,
      ttlDays: 1,
    });

    return respond(res, 201, { code, uploadUrl });
  } catch (error) {
    console.error("transfer-init-failed", error?.name ?? "UnknownError");
    return respond(res, 503, { error: "storage-unavailable" });
  }
}
