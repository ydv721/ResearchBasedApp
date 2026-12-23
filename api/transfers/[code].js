import { del, head, issueSignedToken, presignUrl } from "@vercel/blob";

const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/;
const TTL_MS = 30 * 60 * 1000;
const MAX_BYTES = 21 * 1024 * 1024;
const MIN_BYTES = 52;
const CONTENT_TYPE = "application/octet-stream";

function respond(res, status, body) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(status).json(body);
}

function isNotFound(error) {
  return error?.name === "BlobNotFoundError" || error?.statusCode === 404;
}

async function findTransfer(pathname) {
  try {
    return await head(pathname);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

function getExpiry(blob) {
  const uploadedAt = new Date(blob.uploadedAt).getTime();
  return Number.isFinite(uploadedAt) ? uploadedAt + TTL_MS : NaN;
}

async function removeExpired(pathname) {
  try {
    await del(pathname);
  } catch (error) {
    console.error("expired-transfer-cleanup-failed", error?.name ?? "UnknownError");
  }
}

export default async function handler(req, res) {
  const rawCode = req.query?.code;
  const code = Array.isArray(rawCode) ? rawCode[0] : rawCode;

  if (typeof code !== "string" || !CODE_PATTERN.test(code)) {
    return respond(res, 404, { error: "not-found" });
  }

  const pathname = "temporary/" + code;

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return respond(res, 405, { error: "method-not-allowed" });
  }

  try {
    const blob = await findTransfer(pathname);
    if (!blob) return respond(res, 404, { error: "not-found" });

    const expiresAt = getExpiry(blob);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      await removeExpired(pathname);
      return respond(res, 410, { error: "expired" });
    }

    if (
      !Number.isSafeInteger(blob.size) ||
      blob.size < MIN_BYTES ||
      blob.size > MAX_BYTES ||
      blob.contentType !== CONTENT_TYPE
    ) {
      await removeExpired(pathname);
      return respond(res, 400, { error: "invalid-format" });
    }

    if (req.method === "POST") {
      return respond(res, 200, {
        code,
        expiresAt: new Date(expiresAt).toISOString(),
      });
    }

    const downloadValidUntil = Math.min(expiresAt, Date.now() + 5 * 60 * 1000);
    const token = await issueSignedToken({
      pathname,
      operations: ["get"],
      validUntil: downloadValidUntil,
    });
    const { presignedUrl: downloadUrl } = await presignUrl(token, {
      operation: "get",
      pathname,
      access: "private",
      validUntil: downloadValidUntil,
      useCache: false,
    });

    return respond(res, 200, { downloadUrl });
  } catch (error) {
    console.error("transfer-read-failed", error?.name ?? "UnknownError");
    return respond(res, 503, { error: "storage-read-failed" });
  }
}
