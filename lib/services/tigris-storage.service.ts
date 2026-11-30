import { createHash, createHmac, randomUUID } from "node:crypto";

const endpoint = (process.env.TIGRIS_ENDPOINT || "https://t3.storage.dev").replace(/\/$/, "");
const region = process.env.TIGRIS_REGION || "auto";

function config() {
  const bucket = process.env.TIGRIS_BUCKET;
  const accessKeyId = process.env.TIGRIS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.TIGRIS_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) throw new Error("Tigris storage is not configured. Set TIGRIS_BUCKET, TIGRIS_ACCESS_KEY_ID, and TIGRIS_SECRET_ACCESS_KEY.");
  return { bucket, accessKeyId, secretAccessKey };
}

function hmac(key: Buffer | string, value: string) { return createHmac("sha256", key).update(value).digest(); }
function awsEncode(value: string) { return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`); }
function encodedPath(bucket: string, key: string) {
  return `/${awsEncode(bucket)}/${key.split("/").map(awsEncode).join("/")}`;
}
function signingKey(secret: string, date: string) {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, date), region), "s3"), "aws4_request");
}

export function createStorageKey(area: "issues" | "service-requests", fileName: string) {
  const safeName = fileName.normalize("NFKC").replace(/[^\w.()-]+/g, "_").slice(-120) || "file";
  return `${area}/${randomUUID()}/${safeName}`;
}

export async function uploadToTigris(key: string, file: File) {
  const { bucket, accessKeyId, secretAccessKey } = config();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const path = encodedPath(bucket, key);
  const url = new URL(path, endpoint);
  const body = Buffer.from(await file.arrayBuffer());
  const payloadHash = createHash("sha256").update(body).digest("hex");
  const contentType = file.type || "application/octet-stream";
  const canonicalHeaders = `content-type:${contentType}\nhost:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = `PUT\n${path}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${date}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${createHash("sha256").update(canonicalRequest).digest("hex")}`;
  const signature = createHmac("sha256", signingKey(secretAccessKey, date)).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate, Authorization: authorization },
    body,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Tigris upload failed (${response.status})`);
}

export function getTigrisDownloadUrl(key: string, fileName: string) {
  const { bucket, accessKeyId, secretAccessKey } = config();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${region}/s3/aws4_request`;
  const signedHeaders = "host";
  const path = encodedPath(bucket, key);
  const url = new URL(path, endpoint);
  const params = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate, "X-Amz-Expires": "300", "X-Amz-SignedHeaders": signedHeaders,
    "response-content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  });
  const canonicalQuery = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`).join("&");
  const canonicalRequest = `GET\n${path}\n${canonicalQuery}\nhost:${url.host}\n\n${signedHeaders}\nUNSIGNED-PAYLOAD`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${createHash("sha256").update(canonicalRequest).digest("hex")}`;
  params.set("X-Amz-Signature", createHmac("sha256", signingKey(secretAccessKey, date)).update(stringToSign).digest("hex"));
  url.search = params.toString();
  return url.toString();
}
