// drive-helper.js — AP-ComPlus PhotoBooth Drive + Print Helper
// Endpoints: /health  /printers  /save  /print
const http = require("http");
const fs   = require("fs");
const path = require("path");
const os   = require("os");
const { exec } = require("child_process");

const PORT     = 17800;
const SAVE_DIR = "G:\\My Drive\\APComPlusPhotoBooth";

// Print config — empty = use Windows default printer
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
//
// ★★★ FIXES vs. original version ★★★
//  1. PrintController = StandardPrintController → Print() blocks
//     (fixes the root cause of blank paper: PowerShell scriptblock
//      cannot run on the PrintControllerWithStatusDialog background
//      thread; also fixes $img.Dispose() being called too early)
//  2. offsetX / offsetY from client calibration are now APPLIED
//  3. paper/image geometry comes from client (not hard-coded)
//  4. Verifies PrintPage callback actually fired before "PRINT_OK"
//  5. Never force A4 — match printer's actual paper by dimension
//  6. Never set Landscape blindly — respects client orientation
// ─────────────────────────────────────────────────────────────
function buildPrintScript(imagePath, opts = {}) {
  const {
    paperWidth  = 89,   // mm — virtual page (driver minimum width)
    paperHeight = 210,  // mm
    imageWidth  = 60,   // mm — actual image area
    imageHeight = 210,  // mm
    offsetX     = 0,    // mm  (+ = move right)
    offsetY     = 0,    // mm  (+ = move down)
    orientation = "portrait",
  } = opts;

  const landscape = orientation === "landscape";
  const MM = 25.4;

  const safeImagePath = imagePath.replace(/'/g, "''");
  const printerLine = PRINT_PRINTER_NAME
    ? `$doc.PrinterSettings.PrinterName = '${PRINT_PRINTER_NAME.replace(/'/g, "''")}'`
    : "";

  // mm → 1/100 inch (Graphics unit)
  const slotW = Math.round(imageWidth  / MM * 100);
  const slotH = Math.round(imageHeight / MM * 100);
  const offX  = Math.round(offsetX / MM * 100);
  const offY  = Math.round(offsetY / MM * 100);

  return `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$imgPath = '${safeImagePath}'
$img = [System.Drawing.Image]::FromFile($imgPath)

$doc = New-Object System.Drawing.Printing.PrintDocument
${printerLine}
$doc.DefaultPageSettings.Landscape = ${landscape ? "$true" : "$false"}
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0,0,0,0)

# ★ FIX #1: synchronous Print() — callback runs on this thread
$doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController

# ★ FIX #5: match paper size by dimension (don't blindly force A4)
$needWmm = ${paperWidth}
$needHmm = ${paperHeight}
if (${landscape ? "$true" : "$false"}) { $tmp = $needWmm; $needWmm = $needHmm; $needHmm = $tmp }

$cur = $doc.DefaultPageSettings.PaperSize
$curWmm = ($cur.Width  / 100.0) * 25.4
$curHmm = ($cur.Height / 100.0) * 25.4
$alreadyMatches = ([math]::Abs($curWmm - $needWmm) -lt 3) -and ([math]::Abs($curHmm - $needHmm) -lt 3)

if (-not $alreadyMatches) {
  $candidate = $doc.PrinterSettings.PaperSizes | Where-Object {
    ([math]::Abs((($_.Width  / 100.0) * 25.4) - $needWmm) -lt 3) -and
    ([math]::Abs((($_.Height / 100.0) * 25.4) - $needHmm) -lt 3)
  } | Select-Object -First 1

  if ($candidate) {
    $doc.DefaultPageSettings.PaperSize = $candidate
    Write-Output ("Paper matched: " + $candidate.PaperName)
  } else {
    Write-Output ("Paper: using driver default (wanted " + $needWmm + "x" + $needHmm + "mm)")
  }
} else {
  Write-Output ("Paper: already matches (" + [math]::Round($curWmm,1) + "x" + [math]::Round($curHmm,1) + "mm)")
}

Write-Output ("Printer: " + $doc.PrinterSettings.PrinterName)

$global:__printCalled = $false

$doc.add_PrintPage({
    param($sender, $e)
    $global:__printCalled = $true

    $pageW = $e.PageBounds.Width
    $pageH = $e.PageBounds.Height

    $slotW = ${slotW}
    $slotH = ${slotH}

    # ★ FIX #2: centered + calibration offset
    $slotX = [int](($pageW - $slotW) / 2) + ${offX}
    $slotY = [int](($pageH - $slotH) / 2) + ${offY}

    Write-Output ("Page: " + $pageW + "x" + $pageH + " | Slot: " + $slotW + "x" + $slotH + " @ (" + $slotX + "," + $slotY + ")")

    # contain (preserve aspect ratio)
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

    # ★ FIX #4: verify PrintPage callback actually fired
    if (-not $global:__printCalled) {
        Write-Error "PRINT_FAILED: PrintPage callback never fired (image not drawn)"
        exit 1
    }

    Write-Output "PRINT_OK"
} catch {
    Write-Error ("PRINT_FAILED: " + $_.Exception.Message)
    exit 1
} finally {
    # ★ FIX #1 (cont.): now safe to dispose — Print() has returned
    try { $img.Dispose() } catch {}
    try { $doc.Dispose() } catch {}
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
      version: "2.1-fix-blank",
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
        const payload = JSON.parse(body);
        const {
          dataUrl,
          paperWidth  = 89,
          paperHeight = 210,
          imageWidth  = 60,
          imageHeight = 210,
          offsetX     = 0,
          offsetY     = 0,
          orientation = "portrait",
        } = payload;

        if (!dataUrl) throw new Error("missing dataUrl");
        const m = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(dataUrl);
        if (!m) throw new Error("invalid dataUrl");

        const ts = Date.now();
        tmpImgPath = path.join(os.tmpdir(), `apcomplus_print_${ts}.png`);
        psPath     = path.join(os.tmpdir(), `apcomplus_print_${ts}.ps1`);
        fs.writeFileSync(tmpImgPath, Buffer.from(m[2], "base64"));

        const psScript = buildPrintScript(tmpImgPath, {
          paperWidth, paperHeight, imageWidth, imageHeight,
          offsetX, offsetY, orientation,
        });
        fs.writeFileSync(psPath, "\uFEFF" + psScript, "utf8");

        console.log(`[PRINT REQ] image=${imageWidth}x${imageHeight}mm on paper=${paperWidth}x${paperHeight}mm offset=(${offsetX},${offsetY})mm orient=${orientation}`);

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
  console.log("✅ AP-ComPlus Helper v2.1-fix-blank กำลังทำงาน");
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