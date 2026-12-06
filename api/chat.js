"use strict";
/* ============================================================
   Cinehook — 24h chat history storage (Vercel serverless).

   The client encrypts every message with an AES-GCM key derived
   from the room hash BEFORE posting, so this function only ever
   stores and returns opaque base64 ciphertext. It cannot read
   message contents, and it never logs them.

   Backing store: Upstash Redis over its REST API, using the
   KV_REST_API_URL / KV_REST_API_TOKEN env vars (no secrets here).

   POST /api/chat  {room, id, name, text, ts}
     room: 64-char lowercase hex (the room's SHA-256 hash)
     -> RPUSH cinehook:chat:<room> <json>, LTRIM to last 200,
        EXPIRE 86400 (24h) refreshed on every write.
   GET  /api/chat?room=<64hex>
     -> {messages:[{id,name,text,ts}, ...]} chronological,
        entries older than 24h (by ts) dropped.
   ============================================================ */

const ROOM_RE = /^[0-9a-f]{64}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_MSGS = 200;

function kvBase() { return (process.env.KV_REST_API_URL || "").replace(/\/+$/, ""); }
function kvToken() { return process.env.KV_REST_API_TOKEN || ""; }

async function kvPipeline(commands) {
  const res = await fetch(kvBase() + "/pipeline", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + kvToken(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error("kv http " + res.status);
  return res.json();
}

/* Vercel pre-parses JSON bodies, but accept a raw string / stream too. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === "string") {
        try { resolve(JSON.parse(req.body)); } catch (e) { resolve(null); }
      } else {
        resolve(req.body);
      }
      return;
    }
    let data = "";
    req.on("data", chunk => {
      data += chunk;
      if (data.length > 100000) { req.destroy(); resolve(null); }   // settle the promise — a destroyed stream never fires "end"
    });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : null); } catch (e) { resolve(null); }
    });
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  try {
    if (!kvBase() || !kvToken()) {
      res.status(500).json({ error: "storage not configured" });
      return;
    }

    if (req.method === "POST") {
      const b = await readBody(req);
      if (!b || typeof b !== "object") {
        res.status(400).json({ error: "bad body" });
        return;
      }
      const room = b.room, id = b.id, name = b.name, text = b.text, ts = b.ts;
      if (typeof room !== "string" || !ROOM_RE.test(room)) {
        res.status(400).json({ error: "bad room" });
        return;
      }
      if (typeof id !== "string" || id.length === 0 || id.length > 40) {
        res.status(400).json({ error: "bad id" });
        return;
      }
      if (typeof name !== "string" || name.length > 60) {
        res.status(400).json({ error: "bad name" });
        return;
      }
      if (typeof text !== "string" || text.length === 0 || text.length > 4096) {
        // 4096: a max-length (500-char) message, worst-case UTF-8,
        // plus its reply quote, AES-GCM wrapped and base64'd.
        res.status(400).json({ error: "bad text" });
        return;
      }
      if (typeof ts !== "number" || !isFinite(ts)) {
        res.status(400).json({ error: "bad ts" });
        return;
      }
      const key = "cinehook:chat:" + room;
      const entry = JSON.stringify({ id: id, name: name, text: text, ts: ts });
      await kvPipeline([
        ["RPUSH", key, entry],
        ["LTRIM", key, -MAX_MSGS, -1],
        ["EXPIRE", key, 86400],
      ]);
      res.status(200).json({ ok: true });
      return;
    }

    if (req.method === "GET") {
      let room = req.query && req.query.room;
      if (typeof room !== "string") {
        try {
          room = new URL(req.url, "http://localhost").searchParams.get("room");
        } catch (e) { room = null; }
      }
      if (typeof room !== "string" || !ROOM_RE.test(room)) {
        res.status(400).json({ error: "bad room" });
        return;
      }
      const key = "cinehook:chat:" + room;
      const out = await kvPipeline([["LRANGE", key, 0, -1]]);
      const raw = (out && out[0] && Array.isArray(out[0].result)) ? out[0].result : [];
      const cutoff = Date.now() - DAY_MS;
      const messages = [];
      for (const s of raw) {
        try {
          const m = JSON.parse(s);
          if (m && typeof m.id === "string" && typeof m.text === "string" &&
              typeof m.ts === "number" && m.ts >= cutoff) {
            messages.push({
              id: m.id,
              name: typeof m.name === "string" ? m.name : "",
              text: m.text,
              ts: m.ts,
            });
          }
        } catch (e) { /* skip a corrupt entry */ }
      }
      messages.sort((a, b) => a.ts - b.ts);
      res.status(200).json({ messages: messages });
      return;
    }

    res.status(405).json({ error: "method not allowed" });
  } catch (e) {
    res.status(500).json({ error: "storage error" });
  }
};
