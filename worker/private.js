// Private files (Andrew, 20 Dec 2026): unlisted files in the andrewedmond-private R2 bucket, shared by secret link.
// Each object's key starts with a random 32-character token, and the URL is /p/<key>. Nothing in this public repo
// names a key: the Worker only looks up the exact key it's given. Unknown keys get the site's ordinary 404.
// Anyone with a link can open that file. To revoke one, delete its object in the bucket.
export const PRIVATE = /^\/p\/([A-Za-z0-9_-]{32}\/[A-Za-z0-9._-]{1,100})$/;

const TYPES = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", mp4: "video/mp4", zip: "application/zip" };

export async function privateFile(request, env, key) {
  if (!["GET", "HEAD"].includes(request.method)) return null;
  // R2 reads Range and If-* from the request headers itself, so large PDFs and videos load in pieces.
  let obj;
  try {
    obj = await env.PRIVATE.get(key, { range: request.headers, onlyIf: request.headers });
  } catch {
    const head = await env.PRIVATE.head(key); // a range R2 can't serve
    return head ? new Response(null, { status: 416, headers: { "Content-Range": `bytes */${head.size}` } }) : null;
  }
  if (!obj) return null;
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("ETag", obj.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  if (!headers.get("Content-Type")) headers.set("Content-Type", TYPES[key.split(".").pop().toLowerCase()] || "application/octet-stream");
  headers.set("Content-Disposition", "inline");
  headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  headers.set("Cache-Control", "private, max-age=3600");
  if (!("body" in obj)) return new Response(null, { status: 304, headers }); // onlyIf matched: not modified
  const r = obj.range;
  if (r && request.headers.has("Range")) {
    const start = r.suffix !== undefined ? Math.max(0, obj.size - r.suffix) : (r.offset ?? 0);
    const length = Math.min(r.suffix ?? r.length ?? obj.size - start, obj.size - start);
    if (start >= obj.size || length <= 0) {
      obj.body.cancel();
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${obj.size}` } });
    }
    headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${obj.size}`);
    headers.set("Content-Length", String(length));
    return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(obj.size));
  return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
}
