# AP-ComPlus PhotoBooth

ระบบตู้ถ่ายภาพ (Photo Booth 4 ช่อง) + เข็มกลัด (Badge 1 ช่อง)
พร้อมบันทึกภาพลง Google Drive และพิมพ์อัตโนมัติ 6×21 ซม.

---

## 📁 โครงสร้างไฟล์
AP-ComPlusPhotoBooth/

├── index.html # เว็บแอปหลัก

├── drive-helper.js # Helper (บันทึก Drive + สั่งพิมพ์)

├── start-drive-helper.bat # ดับเบิลคลิกเพื่อเปิด Helper

├── README.md # ไฟล์นี้

└── img/logo.jpg # โลโก้ (ถ้ามี)




## 💻 สิ่งที่ต้องมี

| รายการ | รายละเอียด |
|---|---|
| **Windows** | 10 / 11 (64-bit) |
| **Node.js** | 18 LTS ขึ้นไป — https://nodejs.org |
| **Chrome / Edge** | เวอร์ชันล่าสุด |
| **Google Drive for Desktop** | ติดตั้ง + ซิงก์ `G:\My Drive\` |
| **Brother DCP-T530DW** | ติดตั้งไดรเวอร์แล้ว |
| **กล้อง USB** | 1080p แนะนำ |

---

## 🚀 ติดตั้งครั้งแรก (5 นาที)

1. **ติดตั้ง Node.js** → ตรวจสอบ: `node --version` (ต้องได้ v18+)
2. **ติดตั้ง Google Drive for Desktop** → ตรวจสอบว่ามี `G:\My Drive\`
3. **ติดตั้งไดรเวอร์ Brother** → ตรวจสอบใน Settings → Printers
4. **วางไฟล์ 3 ไฟล์** ในโฟลเดอร์เดียวกัน (`index.html`, `drive-helper.js`, `start-drive-helper.bat`)
5. **เปิด Helper** → ดับเบิลคลิก `start-drive-helper.bat`  
   เห็นข้อความ: `✅ AP-ComPlus Helper กำลังทำงาน`
6. **ทดสอบ** → เปิด `http://127.0.0.1:17800/health`  
   ต้องได้: `{"ok":true,"dir":"G:\\My Drive\\APComPlusPhotoBooth",...}`

**เปิด Helper อัตโนมัติทุกครั้ง:**
- `Win + R` → พิมพ์ `shell:startup` → Enter
- ลาก shortcut ของ `start-drive-helper.bat` ใส่โฟลเดอร์นั้น

---

## ✅ ก่อนใช้งานทุกวัน (Checklist)

- [ ] Helper เปิดอยู่ → `http://127.0.0.1:17800/health` ตอบ `ok:true`
- [ ] Google Drive ไอคอนเขียวที่ System Tray
- [ ] เครื่องพิมพ์มีกระดาษ A4 + หมึกพร้อม
- [ ] ไม่มีโปรแกรมอื่นใช้กล้อง (Zoom, Teams, OBS)
- [ ] ทดสอบถ่ายภาพ 1 รอบ

---

## 📖 การใช้งาน

### Photo Booth (4 ช่อง)
1. หน้าแรก → **📸 โฟโต้บูธ**
2. เลือกกรอบ → คลิกการ์ด
3. เลือก Countdown (3/5/7/10 วิ)
4. กด **📸 เริ่มถ่ายภาพ** → ถ่าย 4 ภาพอัตโนมัติ
5. หน้าตรวจสอบ → ถ่ายใหม่ได้ถ้าไม่พอใจ
6. กด **✅ ยืนยันและสร้างภาพ**
7. หน้าผลลัพธ์:
   - ภาพถูกบันทึก Drive **อัตโนมัติ**
   - กด **🖨️ สั่งพิมพ์ภาพ** → พิมพ์เอง **อัตโนมัติ**
8. กด **🏠 เริ่มรอบใหม่**

### Badge (1 ช่อง)
เหมือนกัน แต่เลือก **📌 เข็มกลัด** และถ่ายแค่ 1 ภาพ

### ผลลัพธ์ที่จะได้
- **ใน Drive:** `G:\My Drive\APComPlusPhotoBooth\AP-ComPlus_{mode}_{timestamp}_{random}.png`
- **พิมพ์:** ภาพขนาด **6 × 21 ซม.** กึ่งกลางกระดาษ **A4 แนวนอน**

---

## ⚙️ ตั้งค่า Admin

กด **⚙️ ตั้งค่า** ที่ Topbar

| ส่วน | ใช้ทำอะไร |
|---|---|
| **Countdown เริ่มต้น** | ตั้งเวลาเริ่มต้น (1–15 วินาที) |
| **พื้นหลังระบบ** | อัปโหลดภาพพื้นหลัง (เบลออัตโนมัติ) |
| **เพิ่มกรอบภาพ** | อัปโหลด PNG + JSON พิกัดช่อง |
| **ลบกรอบภาพ** | ลบออกจาก Firebase |

### รูปแบบ JSON ช่องภาพ

**Photo Booth (4 ช่อง):**
```json
[
  {"x":72,"y":350,"w":580,"h":328},
  {"x":72,"y":726,"w":580,"h":328},
  {"x":72,"y":1054,"w":580,"h":328},
  {"x":72,"y":1430,"w":580,"h":328}
]
Badge (1 ช่อง):

json
[{"x":100,"y":100,"w":300,"h":300}]
x,y = ตำแหน่งมุมซ้ายบนของช่อง, w,h = ความกว้าง/สูง (หน่วยพิกเซล ตรงกับขนาด PNG)

🔧 ตั้งค่าเครื่องพิมพ์
ดูรายชื่อเครื่องพิมพ์
text
http://127.0.0.1:17800/printers
บังคับใช้เครื่อง Brother
เปิด drive-helper.js แก้บรรทัด:

js
const PRINT_PRINTER_NAME = "Brother DCP-T530DW Printer";
ชื่อต้องตรงกับที่แสดงใน /printers ทุกตัวอักษร

หรือ ปล่อยว่าง = ใช้เครื่องพิมพ์ Default ของ Windows

ตั้งค่ากระดาษ
Settings → Printers → Brother DCP-T530DW → Printing preferences:

Paper Size: A4

Orientation: Landscape

🔌 Helper API (สรุป)
Method	Path	หน้าที่
GET	/health	ตรวจสอบสถานะ
GET	/printers	ดูรายชื่อเครื่องพิมพ์
POST	/save	บันทึกภาพลง Drive
POST	/print	สั่งพิมพ์ 6×21 ซม.
ความปลอดภัย: Helper ผูกกับ 127.0.0.1 เท่านั้น — เครื่องอื่นเข้าถึงไม่ได้

🆘 แก้ปัญหาที่พบบ่อย
อาการ	สาเหตุ	วิธีแก้
Helper เปิดไม่ขึ้น	ไม่มี Node.js	ติดตั้งจาก nodejs.org
EADDRINUSE	Helper เก่ายังไม่ปิด	Task Manager → End Node.js → เปิดใหม่
ภาพไม่เข้า Drive	Helper ปิด / G:\ ไม่พร้อม	เปิด Helper + ตรวจ G:\My Drive\
กดพิมพ์ไม่ทำงาน	Helper ปิด / ชื่อเครื่องพิมพ์ผิด	ตรวจ /printers + แก้ไข drive-helper.js
เปิดกล้องไม่ได้	โปรแกรมอื่นใช้กล้อง	ปิด Zoom/Teams/OBS + อนุญาต Camera ที่ URL bar
ภาพพิมพ์ผิดขนาด	ไดรเวอร์ scale	Printing preferences → Scale = 100%, Paper = A4
ภาพพิมพ์ถูกตัดขอบ	Brother มี margin ~6 มม.	ออกแบบ Template ให้มี margin 6–10 มม.
Firebase โหลดไม่ได้	เน็ตหลุด / config ผิด	ตรวจเน็ต + F12 Console
เว็บค้างหลังสร้างภาพ	ภาพใหญ่ / RAM ไม่พอ	รีเฟรช F5 + ลดขนาด PNG Template
💡 หลักการทำงาน
text
เบราว์เซอร์ (index.html)
    │
    │ HTTP → 127.0.0.1:17800
    ▼
Helper (drive-helper.js)
    │
    ├─→ G:\My Drive\APComPlusPhotoBooth\  (บันทึกภาพ)
    │       ↓ (Google Drive for Desktop)
    │   Google Drive Cloud
    │
    └─→ Windows Printer (Brother DCP-T530DW)
            (พิมพ์ 6×21 ซม.)
ทำไมต้องมี Helper?
เบราว์เซอร์ไม่ให้ JS เขียนไฟล์ G:\ หรือสั่งพิมพ์ตรง ๆ (ความปลอดภัย) → Helper จึงทำงานแทนผ่าน localhost

Fallback: ถ้า Helper ปิด → ระบบยังถ่ายภาพได้ปกติ, พิมพ์ผ่าน dialog เบราว์เซอร์ปกติ

📋 Version
เวอร์ชัน	เพิ่มอะไร
v1.0.0	ระบบถ่ายภาพ + Template + พิมพ์ผ่าน dialog
v1.1.0	Auto-save ลง Google Drive
v1.2.0	Auto-print 6×21 ซม.
ติดต่อ: ทีม AP-ComPlus
Firebase Project: ap-photo-4slot
Internal use only — © 2025 AP-ComPlus



## 📌 สรุปสั้น

| ถ้าต้องการ... | ดูหัวข้อ |
|---|---|
| ติดตั้งครั้งแรก | **🚀 ติดตั้งครั้งแรก** |
| ใช้งานประจำวัน | **✅ ก่อนใช้งานทุกวัน** |
| ใช้งานตู้ | **📖 การใช้งาน** |
| เพิ่มกรอบใหม่ | **⚙️ ตั้งค่า Admin** |
| ตั้งค่าพิมพ์ | **🔧 ตั้งค่าเครื่องพิมพ์** |
| เจอปัญหา | **🆘 แก้ปัญหาที่พบบ่อย** |

ไฟล์พร้อมใช้งานทันที — คัดลอกวางใน `README.md` ที่ root โปรเจกต์ได้เลยครับ

