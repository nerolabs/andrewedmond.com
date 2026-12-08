// Byte-range responses for self-hosted video (/notes/assets/*.mp4). The static-asset server answers a Range request
// with 200 and the whole file, and Safari on iPhone won't play an mp4 without 206 Partial Content. This slices the
// asset's body as a stream, so a 20 MB file is never held in memory.

// "bytes=0-1", "bytes=100-", "bytes=-500" → [start, end] (inclusive), null to ignore, or "unsatisfiable".
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header || "").trim());
  if (!m || (m[1] === "" && m[2] === "")) return null; // missing, malformed or multi-range: send the whole file
  let start, end;
  if (m[1] === "") { // the last N bytes
    const n = Number(m[2]);
    if (n === 0) return "unsatisfiable";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return "unsatisfiable";
  return [start, end];
}

// The bytes start..end (inclusive) of a stream.
export function sliceStream(body, start, end) {
  const reader = body.getReader();
  let pos = 0;
  return new ReadableStream({
    async pull(ctl) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return ctl.close();
        const from = pos;
        pos += value.length;
        if (pos <= start) continue;
        const a = Math.max(0, start - from);
        const b = Math.min(value.length, end + 1 - from);
        if (b > a) ctl.enqueue(value.subarray(a, b));
        if (pos > end) {
          ctl.close();
          return reader.cancel();
        }
        return;
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

// Turn a 200 asset response into a 206 (or 416) when the request asked for a range. The asset server doesn't send
// Content-Length, so the size comes from the build (_media/sizes.json, read by the Worker).
export function withRange(request, res, size) {
  if (res.status !== 200 || !["GET", "HEAD"].includes(request.method)) return res;
  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  const range = Number.isSafeInteger(size) && size > 0 ? parseRange(request.headers.get("Range"), size) : null;
  if (range === null) return new Response(res.body, { status: 200, headers });
  if (range === "unsatisfiable") {
    res.body?.cancel();
    headers.set("Content-Range", `bytes */${size}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, headers });
  }
  const [start, end] = range;
  const length = end - start + 1;
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(length));
  if (request.method === "HEAD" || !res.body) return new Response(null, { status: 206, headers });
  let body = sliceStream(res.body, start, end);
  // In Workers, a FixedLengthStream sends a real Content-Length instead of chunked encoding.
  if (typeof FixedLengthStream === "function") {
    const fixed = new FixedLengthStream(length);
    body.pipeTo(fixed.writable).catch(() => {});
    body = fixed.readable;
  }
  return new Response(body, { status: 206, headers });
}
