/* ============================================================
   Vercel Serverless Function — Telegram Proxy
   ------------------------------------------------------------
   • টোকেন Vercel Environment Variable (BOT_TOKEN) থেকে আসে
   • ফ্রন্টএন্ডে কোনো টোকেন নেই
   • POST /api/send
     { type: "message", chat_ids: [...], text: "..." }
     { type: "photo",   chat_ids: [...], caption: "...", photo: "data:image/jpeg;base64,..." }
   ============================================================ */

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const BOT_TOKEN = process.env.BOT_TOKEN;
  if (!BOT_TOKEN) {
    return res.status(500).json({ ok: false, error: "BOT_TOKEN not set in Vercel env" });
  }

  try {
    const { type, chat_ids, text, caption, photo } = req.body || {};

    if (!Array.isArray(chat_ids) || chat_ids.length === 0) {
      return res.status(400).json({ ok: false, error: "chat_ids required" });
    }

    const uniqueIds = [...new Set(chat_ids.map(String).filter(Boolean))];
    const results = [];

    for (const chatId of uniqueIds) {
      if (type === "message") {
        const body = new URLSearchParams({
          chat_id: chatId,
          text: text || "",
          parse_mode: "HTML",
          disable_web_page_preview: "true"
        });
        const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString()
        });
        const d = await r.json().catch(() => ({ ok: false }));
        results.push({ chat_id: chatId, ok: !!d.ok });
      } else if (type === "photo") {
        if (!photo) {
          results.push({ chat_id: chatId, ok: false, error: "photo missing" });
          continue;
        }
        const base64Data = String(photo).replace(/^data:image\/\w+;base64,/, "");
        const buf = Buffer.from(base64Data, "base64");

        const fd = new FormData();
        fd.append("chat_id", chatId);
        fd.append("photo", new Blob([buf], { type: "image/jpeg" }), `capture_${Date.now()}.jpg`);
        fd.append("caption", caption || "");
        fd.append("parse_mode", "HTML");

        const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
          method: "POST",
          body: fd
        });
        const d = await r.json().catch(() => ({ ok: false }));
        results.push({ chat_id: chatId, ok: !!d.ok });
      }
    }

    return res.status(200).json({ ok: true, results });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err) });
  }
};
