// drive-helper.js — AP-ComPlus PhotoBooth Drive Helper
// รันในเครื่อง ผู้ใช้ รับภาพจากเว็บผ่าน http://127.0.0.1:17800 แล้วเซฟลงโฟลเดอร์ที่กำหนด
const http = require("http");
const fs   = require("fs");
const path = require("path");

const PORT     = 17800;
const SAVE_DIR = "G:\\My Drive\\APComPlusPhotoBooth";

if (!fs.existsSync(SAVE_DIR)) {
  try {
    fs.mkdirSync(SAVE_DIR, { recursive: true });
    console.log("[INIT] สร้างโฟลเดอร์สำเร็จ:", SAVE_DIR);
  } catch (e) {
    console.error("[INIT] สร้างโฟลเดอร์ไม่สำเร็จ:", e.message);
    process.exit(1);
  }
}

function uniquePath(name) {
  let candidate = path.join(SAVE_DIR, name);
  if (!fs.existsSync(candidate)) return candidate;
  const ext  = path.extname(name);
  const stem = path.basename(name, ext);
  let i = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(SAVE_DIR, `${stem}_${i}${ext}`);
    i++;
  }
  return candidate;
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  // Health check
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, dir: SAVE_DIR, port: PORT }));
  }

  // Save image
  if (req.method === "POST" && req.url === "/save") {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 50 * 1024 * 1024) { // 50 MB safety cap
        req.destroy();
        try { res.writeHead(413); res.end("payload too large"); } catch (_) {}
      }
    });
    req.on("end", () => {
      try {
        const { filename, dataUrl } = JSON.parse(body);
        if (!filename || !dataUrl) throw new Error("missing filename/dataUrl");
        const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(dataUrl);
        if (!m) throw new Error("invalid dataUrl format");
        const rawExt = m[1].toLowerCase();
        const ext = rawExt === "jpeg" ? "jpg" : rawExt;
        const buf = Buffer.from(m[2], "base64");
        const safeName = filename.replace(/[^\w\-. ]/g, "_");
        const finalName = safeName.toLowerCase().endsWith("." + ext)
          ? safeName : safeName + "." + ext;
        const filePath = uniquePath(finalName);
        fs.writeFileSync(filePath, buf);
        console.log("[SAVED]", filePath, `(${buf.length} bytes)`);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, path: filePath, size: buf.length }));
      } catch (e) {
        console.error("[ERROR]", e.message);
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false, error: "not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("========================================");
  console.log(`✅ Drive Helper กำลังทำงาน`);
  console.log(`   URL : http://127.0.0.1:${PORT}`);
  console.log(`   DIR : ${SAVE_DIR}`);
  console.log("========================================");
  console.log("ปิดหน้าต่างนี้ = หยุดรับภาพ (ระบบเว็บยังทำงานปกติ)");
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error(`[ERROR] พอร์ต ${PORT} ถูกใช้งานอยู่แล้ว — ปิดโปรแกรมเดิมก่อน`);
  } else {
    console.error("[ERROR]", e.message);
  }
  process.exit(1);
});