// drive-helper.js — AP-ComPlus PhotoBooth Drive + Print Helper
// Endpoints: /health  /printers  /save  /print
const http = require("http");
const fs   = require("fs");
const path = require("path");
const os   = require("os");
const { exec } = require("child_process");

const PORT     = 17800;
const SAVE_DIR = "G:\\My Drive\\APComPlusPhotoBooth";

// ─────────────────────────────────────────────────────────────
// Print config — เว้นว่าง = ใช้เครื่องพิมพ์ Default ของ Windows
// ตั้งชื่อได้ เช่น "Brother DCP-T530DW Printer"
// หรือใช้ env var: set APCOMPLUS_PRINTER=Brother DCP-T530DW Printer
// ─────────────────────────────────────────────────────────────
const PRINT_PRINTER_NAME = process.env.APCOMPLUS_PRINTER || "";

// ─────────────────────────────────────────────────────────────
// Ensure save folder
// ─────────────────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────────────────
// PowerShell print script builder
// 6 x 21 cm, centered, contain (preserve aspect ratio), A4 landscape
// ─────────────────────────────────────────────────────────────
function buildPrintScript(imagePath) {
  const safeImagePath = imagePath.replace(/'/g, "''");
  const printerLine = PRINT_PRINTER_NAME
    ? `$doc.PrinterSettings.PrinterName = '${PRINT_PRINTER_NAME.replace(/'/g, "''")}'`
    : "";

  return `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$imgPath = '${safeImagePath}'
$img = [System.Drawing.Image]::FromFile($imgPath)

$doc = New-Object System.Drawing.Printing.PrintDocument
${printerLine}
$doc.DefaultPageSettings.Landscape = $true
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0,0,0,0)

# Force A4 if driver exposes it
$paperA4 = $doc.PrinterSettings.PaperSizes | Where-Object { $_.Kind -eq [System.Drawing.Printing.PaperKind]::A4 } | Select-Object -First 1
if ($paperA4) { $doc.DefaultPageSettings.PaperSize = $paperA4 }

Write-Output ("Using printer: " + $doc.PrinterSettings.PrinterName)

$doc.add_PrintPage({
    param($sender, $e)

    $pageW = $e.PageBounds.Width
    $pageH = $e.PageBounds.Height

    # 6 cm x 21 cm in 1/100 inch
    $slotW = [int](6.0  / 2.54 * 100)
    $slotH = [int](21.0 / 2.54 * 100)

    # Center 6x21cm slot on the page
    $slotX = [int](($pageW - $slotW) / 2)
    $slotY = [int](($pageH - $slotH) / 2)

    # Preserve aspect ratio — contain (no stretch, no crop)
    $imgAspect  = $img.Width / $img.Height
    $slotAspect = $slotW / $slotH

    if ($imgAspect -gt $slotAspect) {
        $drawW = $slotW
        $drawH = [int]($slotW / $imgAspect)
        $drawX = $slotX
        $drawY = $slotY + [int](($slotH - $drawH) / 2)
    } else {
        $drawH = $slotH
        $drawW = [int]($slotH * $imgAspect)
        $drawX = $slotX + [int](($slotW - $drawW) / 2)
        $drawY = $slotY
    }

    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.DrawImage($img, $drawX, $drawY, $drawW, $drawH)
    $e.HasMorePages = $false
})

try {
    $doc.Print()
    Write-Output "PRINT_OK"
} catch {
    Write-Error ("PRINT_FAILED: " + $_.Exception.Message)
    exit 1
} finally {
    $img.Dispose()
    $doc.Dispose()
}
`;
}

// ─────────────────────────────────────────────────────────────
// HTTP server
// ─────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  // ── GET /health ──
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({
      ok: true,
      dir: SAVE_DIR,
      port: PORT,
      printer: PRINT_PRINTER_NAME || "(default)",
    }));
  }

  // ── GET /printers ──
  if (req.method === "GET" && req.url === "/printers") {
    exec(
      `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Printer | Select-Object -ExpandProperty Name"`,
      (err, stdout) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: false, error: err.message }));
        }
        const list = stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, printers: list }));
      }
    );
    return;
  }

  // ── POST /save ──
  if (req.method === "POST" && req.url === "/save") {
    let body = "";
    req.on("data", (c) => { body += c; });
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
        console.error("[SAVE ERROR]", e.message);
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  // ── POST /print ──
  if (req.method === "POST" && req.url === "/print") {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      let tmpImgPath = null, psPath = null;
      try {
        const { dataUrl } = JSON.parse(body);
        if (!dataUrl) throw new Error("missing dataUrl");
        const m = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(dataUrl);
        if (!m) throw new Error("invalid dataUrl");

        const ts = Date.now();
        tmpImgPath = path.join(os.tmpdir(), `apcomplus_print_${ts}.png`);
        psPath     = path.join(os.tmpdir(), `apcomplus_print_${ts}.ps1`);
        fs.writeFileSync(tmpImgPath, Buffer.from(m[2], "base64"));

        const psScript = buildPrintScript(tmpImgPath);
        fs.writeFileSync(psPath, "\uFEFF" + psScript, "utf8");

        exec(
          `powershell -NoProfile -ExecutionPolicy Bypass -File "${psPath}"`,
          { timeout: 60000 },
          (err, stdout, stderr) => {
            try { fs.unlinkSync(tmpImgPath); } catch (_) {}
            try { fs.unlinkSync(psPath); }     catch (_) {}

            const out    = (stdout || "").trim();
            const errOut = (stderr || "").trim();
            console.log("[PRINT stdout]", out);
            if (errOut) console.log("[PRINT stderr]", errOut);

            if (err || !out.includes("PRINT_OK")) {
              const msg = errOut || (err && err.message) || "print failed";
              console.error("[PRINT ERROR]", msg);
              res.writeHead(500, { "Content-Type": "application/json" });
              return res.end(JSON.stringify({ ok: false, error: msg }));
            }
            console.log("[PRINT OK]");
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true }));
          }
        );
      } catch (e) {
        try { tmpImgPath && fs.unlinkSync(tmpImgPath); } catch (_) {}
        try { psPath && fs.unlinkSync(psPath); }         catch (_) {}
        console.error("[PRINT ERROR]", e.message);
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
  console.log("✅ AP-ComPlus Helper กำลังทำงาน");
  console.log(`   URL      : http://127.0.0.1:${PORT}`);
  console.log(`   DIR      : ${SAVE_DIR}`);
  console.log(`   Printer  : ${PRINT_PRINTER_NAME || "(Windows default)"}`);
  console.log("   Endpoints: /health  /printers  /save  /print");
  console.log("========================================");
  console.log("ปิดหน้าต่างนี้ = หยุด Helper (ระบบเว็บยังทำงานปกติ)");
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error(`[ERROR] พอร์ต ${PORT} ถูกใช้งานอยู่แล้ว — ปิดโปรแกรมเดิมก่อน`);
  } else {
    console.error("[ERROR]", e.message);
  }
  process.exit(1);
});