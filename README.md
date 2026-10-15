> This README starts with a Thai user guide. The English section is below.
> เอกสารนี้เปิดด้วยภาษาไทย ส่วนภาษาอังกฤษอยู่ด้านล่าง

# คู่มือใช้งาน Deye Solar Insight (Public Beta) · v2.2

[เปิดใช้งานผ่าน GitHub Pages](https://lioilgame2.github.io/Solar-Insight/) · [อ่านรายละเอียดเทคนิคสำหรับ AI/Developer](README.ai.md)

Deye Solar Insight เป็น dashboard สำหรับวิเคราะห์ข้อมูลจาก inverter Deye — พลังงาน Solar, Battery, Grid, ค่าไฟ, รอบบิล และ ROI — จาก browser โดยไม่ต้องมี server ของตัวเอง

> 💡 ในแอปมีแท็บ **📘 วิธีใช้** ที่อธิบายทุกขั้นตอนเป็นข้อ 1, 2, 3 (หัวข้อที่ต้องทำเรียงลำดับจะมีป้าย 🔢 ทำตามลำดับ)

## มีอะไรใหม่ใน v2.2

- **☁️ ดึงข้อมูล inverter อัตโนมัติ** จาก Deye Cloud ด้วยสคริปต์ `deye-sync` (Windows) ตั้งให้รันเองทุกเช้า 07:00 ได้ — แอปอ่านไฟล์จากโฟลเดอร์ `deye-data` ให้เอง
- **📄 Import บิลค่าไฟจาก PDF / รูปถ่าย** — แอปอ่านเดือน หน่วย Ft และยอดเงิน ให้ตรวจก่อนบันทึก และเก็บไฟล์บิลต้นฉบับไว้ (กด 📎 เปิดดูได้)
- **💾 Backup ทั้งหมด** รวมข้อมูล inverter ทุกวัน (ไฟล์ `.ndjson.gz`) — เดิม backup ได้แค่การตั้งค่าและบิล
- Import ไฟล์ของวันเดียวกันซ้ำจะ **รวมข้อมูล** ไม่ทับของเดิม และไฟล์เสียไฟล์เดียวไม่หยุดไฟล์อื่น
- ROI แม่นขึ้น: ค่าไฟก่อนติด Solar คิด **อัตราก้าวหน้า**, เงินภาษีคืน = ค่าลดหย่อน × อัตราภาษีจริง, แยกอัตราคิดลด / ค่าไฟขึ้น / แผงเสื่อม
- แก้ logic หลายจุด เช่น heatmap รายปี, กรอกค่า 0 ได้, ปรับบิลตามสัดส่วนวันที่มีข้อมูล (coverage), วันฟ้าครึ้มที่แบตไม่ได้ชาร์จ, pie ค่าบริการนับซ้ำ, simulation ใช้ข้อมูลผิดคอลัมน์

## สิ่งที่ควรรู้ก่อนเริ่ม

- ข้อมูลเข้าแอปได้ 3 ทาง: **สคริปต์ deye-sync** (อัตโนมัติ), **ไฟล์ XLSX** ที่ export จากเว็บ Deye Cloud, หรือ **ไฟล์ Backup ทั้งหมด**
- ทดสอบกับ inverter `Deye` เป็นหลัก ยี่ห้ออื่นอาจใช้ได้ถ้าโครงสร้างคอลัมน์ใกล้เคียง แต่ยังไม่รับประกัน
- **Deye Cloud ให้ดึงข้อมูลละเอียดย้อนหลังได้แค่ประมาณ 90 วัน** — เก่ากว่านั้นต้องใช้ไฟล์ XLSX และอย่าลบโฟลเดอร์ `deye-data`
- เหมาะกับมิเตอร์แบบ `TOU` มากที่สุด ช่วงก่อนเริ่ม TOU ระบบคิดค่าไฟแบบ `Flat rate` ทั้งวัน
- วัน Off-peak ทั้งวัน = เสาร์–อาทิตย์ + วันหยุดราชการตามประกาศ กกพ./MEA โดย **วันหยุดชดเชย วันพืชมงคล และวันหยุดพิเศษของ ครม. ไม่นับเป็น off-peak** — ปีที่แอปยืนยันแล้วคือ `2569` ปีอื่นแอปจะขึ้นแถบเตือน และกรอกวันหยุดเพิ่มเองได้ในปุ่ม `ระบบ`
- ข้อมูลทั้งหมดเก็บใน browser ของเครื่องที่ใช้งาน ไม่ได้ส่งไปเก็บบน server ของโปรเจกต์
- เหมาะกับ desktop/laptop (Edge/Chrome) มากกว่ามือถือ · กราฟเปรียบเทียบ PV string รองรับสูงสุด `2 strings`

## เริ่มใช้งานแบบสั้นที่สุด (ทำตามลำดับ)

1. เปิด [GitHub Pages](https://lioilgame2.github.io/Solar-Insight/) หรือเปิด `app.html` ด้วย Edge/Chrome
2. กด `ระบบ` → กรอกวันเริ่มใช้ Solar, วันเริ่ม TOU, วันจดหน่วย (Bill day), ขนาดระบบ, แบตเตอรี่, อัตราค่าไฟ, ต้นทุน และอัตราภาษีขั้นสูงสุด → `บันทึกข้อมูลระบบ`
3. นำเข้าข้อมูล: กด `📂 inverter data` แล้วเลือกไฟล์ XLSX — หรือตั้งค่าดึงอัตโนมัติ (หัวข้อถัดไป)
4. ถ้ามีบิลจริง ไปที่ `ประวัติบิล` → `📄 Import บิล (PDF/รูป)` หรือ `+ เพิ่มบิล` → `บันทึก & คำนวณใหม่`
5. ดูผลที่ tab `รายวัน`, `รายเดือน` และ `วิเคราะห์`
6. กด `Backup ทั้งหมด` ในปุ่ม `ระบบ` เดือนละครั้ง

## ดึงข้อมูลอัตโนมัติจาก Deye Cloud (ทำครั้งเดียว · ทำตามลำดับ)

> ทำไมต้องใช้สคริปต์: browser ไม่อนุญาตให้ไฟล์ HTML เรียก Deye Cloud โดยตรง (CORS) จึงให้สคริปต์บน Windows ดาวน์โหลดข้อมูลมาเก็บในโฟลเดอร์ แล้วแอปอ่านจากโฟลเดอร์นั้น

**ขั้น A — สร้าง AppId / AppSecret**

1. เข้า [developer.deyecloud.com](https://developer.deyecloud.com) ล็อกอินด้วยบัญชีเดียวกับแอป Deye Cloud ในมือถือ
2. เมนู `Application` → สร้าง `New Application`
3. Access Control: ติ๊ก `Station Monitoring` และ `Device Monitoring` (ไม่ต้องติ๊ก Comission Control)
4. Email: กด `Send Code` แล้วใส่รหัส 6 หลัก → ติ๊กยอมรับ 3 ข้อ → `Create Application`
5. Copy `App ID` และ `App Secret` เก็บไว้ (**ห้ามกด Update Secret**)

**ขั้น B — ตั้งค่าในแอป**

6. กดปุ่ม `⚙` ข้างปุ่ม `☁️ ดึงข้อมูล` → Data center = `EU` → ใส่ AppId, AppSecret, Email, Password
7. วิธีดึง = `อ่านจากโฟลเดอร์ (วิธีสำรอง)` และติ๊ก `ดึงอัตโนมัติเมื่อเปิดแอป` → `บันทึก & ทดสอบ`
8. กด `⬇️ ไฟล์ตั้งค่าสคริปต์` แล้ววาง `deye-sync.config.json` ไว้โฟลเดอร์เดียวกับ `deye-sync.ps1`, `deye-sync.cmd`, `deye-sync-schedule.cmd` (ไม่มีสคริปต์? กด `⬇️ สคริปต์ deye-sync`)

**ขั้น C — ดึงครั้งแรกและตั้งเวลา**

9. ดับเบิลคลิก `deye-sync.cmd` (ถ้าถาม Email/Password ให้พิมพ์ · ถ้า Windows เตือนให้กด More info → Run anyway) รอจนขึ้น `Done`
10. ดับเบิลคลิก `deye-sync-schedule.cmd` 1 ครั้ง → รันเองทุกวัน 07:00 (ถ้าปิดเครื่องอยู่ จะรันหลังเปิดเครื่อง)
11. ในแอป `⚙` → `📁 เลือกโฟลเดอร์` → เลือก `deye-data` → `📁 Sync โฟลเดอร์ตอนนี้`

**ใช้ประจำวัน:** เปิดแอป ข้อมูลเข้าเอง · ถ้าแอปขอสิทธิ์อ่านโฟลเดอร์ ให้กด `☁️ ดึงข้อมูล` แล้วอนุญาต

| ไฟล์ | หน้าที่ |
|---|---|
| `deye-sync.ps1` | สคริปต์ดึงข้อมูล (ต้องมี) |
| `deye-sync.cmd` | ดับเบิลคลิกเพื่อดึงเอง / แก้รหัสผ่าน |
| `deye-sync-schedule.cmd` | ตั้งเวลารันทุกเช้า (รันใหม่เมื่อย้ายโฟลเดอร์ · `/remove` เพื่อยกเลิก) |
| `deye-sync.config.json` | ข้อมูลล็อกอิน (มี AppSecret — **ห้ามแชร์ / ห้าม commit**) |
| `deye-data/` | คลังข้อมูลรายวัน + `_sync.log` + `_nodata.txt` (**ห้ามลบ**) |

## ข้อมูลที่ควรเตรียม

| ข้อมูล | ใช้ทำอะไร |
|---|---|
| ไฟล์ XLSX หรือบัญชี Deye Cloud | แหล่งข้อมูลหลักสำหรับกราฟและสรุปรายวัน |
| วันเริ่มใช้ Solar / วันเริ่ม TOU / วันจดหน่วย | แยกช่วงก่อน-หลังติดตั้ง, เปลี่ยนสูตร Flat → TOU, แบ่งรอบบิล |
| ค่าไฟ On-peak / Off-peak / Flat / Tier 1–150 / Tier 151–400 / Ft / ค่าบริการ | ค่าไฟรายวัน และค่าไฟถ้าไม่มีโซลาร์ (อัตราก้าวหน้า) |
| Battery empty %, recharge %, design cycles | เวลาแบตหมด และ battery cycle |
| ต้นทุน, ค่าลดหย่อนภาษี, อัตราภาษีขั้นสูงสุด | ต้นทุนสุทธิสำหรับ ROI |
| อัตราคิดลด, ค่าไฟขึ้น, แผงเสื่อม (%/ปี) | ROI แบบคิดมูลค่าเงินในอนาคต |
| บิลจริงจาก MEA/PEA (PDF/รูป/กรอกเอง) | ปรับค่าไฟให้ตรงบิลจริง |

## ปุ่ม `ระบบ` ใช้ตั้งค่าอะไร

| หมวด | ตัวอย่าง | ใช้คำนวณหรือแสดงผล |
|---|---|---|
| ชื่อระบบ / inverter / PV model | Deye Solar Insight, DEYE model, LONGi model | แสดงผล |
| ขนาดระบบ / panels / W per panel / peak sun | 5 kW, 10 panels, 645 W, 4.5 h | คำนวณ |
| Battery kWh / charge A / empty % / recharge % / design cycles | 10.24 kWh, 48 A, 21%, 25%, 6000 cycles | คำนวณ |
| ค่าไฟ / Tier / Ft / ค่าบริการ / ขายคืน | On-peak, Off-peak, Flat, 3.2484, 4.2218, Ft | คำนวณ (แอปจำค่าที่แก้ไว้) |
| Solar cost / TOU cost / Tax deduction / อัตราภาษีขั้นสูงสุด | 209,000 / 3,350 / 60,000 / 20% | คำนวณ ROI |
| อัตราคิดลด / ค่าไฟขึ้น / แผงเสื่อม | 2.89% / 0% / 0.4% ต่อปี | คำนวณ ROI |
| เป้าค่าไฟ (฿/เดือน) | 600 | สี heatmap ค่าไฟรายวัน |
| วันหยุด Off-Peak เพิ่มเติม | 2027-01-01,... | คำนวณ |
| Simulation | เปิด/ปิดกล่องจำลองใน tab วิเคราะห์ | แสดงผล |

จุดสีแดง = ใช้คำนวณ · จุดสีฟ้า = ใช้แสดงผล · กรอกค่า `0` ได้ทุกช่อง

## ประวัติบิล, การปรับตามบิลจริง และ K-Factor

**Import บิล (ทำตามลำดับ):** `ประวัติบิล` → `📄 Import บิล (PDF/รูป)` → ตรวจค่าในหน้าตรวจ (เดือนที่รับบิล = เดือนที่สิ้นรอบ · Off-Peak รวม Holiday) → `บันทึกบิลนี้` → **`บันทึก & คำนวณใหม่`** (ถ้ากดยกเลิก บิลที่เพิ่มจะไม่ถูกบันทึก)

หลักการคำนวณ:

```text
Coverage       = วันที่มีข้อมูล inverter ÷ จำนวนวันในรอบบิล
รอบที่มีบิลจริง : BillRatio = ยอดบิล × Coverage ÷ ค่าไฟที่แอปคำนวณ (เฉพาะวันที่มีข้อมูล)
                 ค่าไฟรายวันที่ปรับแล้ว = ค่าไฟรายวัน × BillRatio
รอบที่ยังไม่มีบิล: K_on = kWh On-peak ในบิล × Coverage ÷ kWh On-peak จาก inverter (K_off, K_normal เช่นกัน)
                 ใช้ K ล่าสุด หรือค่าเฉลี่ย 3 บิลล่าสุดที่แกว่งไม่เกิน 0.10 — เฉพาะรอบที่ Coverage ≥ 90%
```

- ค่าเงินที่มี `*` คือค่าที่ปรับแล้ว · ค่า kWh ดิบไม่ถูกแก้
- ป้ายรอบบิล: `หลังติด ⚡` / `คาบเกี่ยว ◐` / `ก่อนติด 📋` (รอบคาบเกี่ยวไม่นับเป็น "หลังติด" ในกราฟเทียบก่อน-หลัง)

## ROI (ย่อ)

```text
ค่าไฟถ้าไม่มีโซลาร์/วัน = (Load × (ค่าพลังงานอัตราก้าวหน้าของทั้งรอบ ÷ หน่วยทั้งรอบ + Ft) + ค่าบริการ ÷ วันในรอบ) × 1.07
ประหยัด/วัน          = ค่าเฉลี่ย (ค่าไฟถ้าไม่มีโซลาร์ − ค่าไฟจริง) จากวันเต็ม ไม่เกิน 365 วันล่าสุด
ต้นทุนสุทธิ           = Solar + TOU − (ค่าลดหย่อน × อัตราภาษีขั้นสูงสุด)
คืนทุนแบบคิดลด        = เดือนแรกที่ Σ ประหยัด/เดือน × (1+ค่าไฟขึ้น)^m × (1−แผงเสื่อม)^m ÷ (1+อัตราคิดลด)^m ≥ ต้นทุนสุทธิ
```

ยังไม่รวมค่าเปลี่ยน inverter/แบตในอนาคต · สูตรทั้งหมดดูได้ในกล่อง `📖 หลักการคำนวณ` (tab วิเคราะห์)

## Backup / ย้ายเครื่อง

| ปุ่ม (ในหน้า `ระบบ`) | รวมอะไร |
|---|---|
| `Backup ทั้งหมด` (แนะนำเดือนละครั้ง) | ข้อมูล inverter ทุกวัน + ข้อมูลระบบ + อัตราค่าไฟ + บิล + ไฟล์บิล → ไฟล์ `.ndjson.gz` |
| `Export backup` | ข้อมูลระบบ + อัตราค่าไฟ + บิล + ไฟล์บิล (ไฟล์เล็ก ไม่มีข้อมูล inverter) |
| `Import backup` | นำเข้าได้ทั้งสองแบบ (รวมกับข้อมูลเดิม) |

การเชื่อมต่อ Deye (AppSecret / รหัสผ่าน) **ไม่** อยู่ใน backup — หลังย้ายเครื่องให้ตั้งในหน้า `⚙` ใหม่ และรัน `deye-sync-schedule.cmd` บนเครื่องใหม่

## Tab หลักในแอป

| Tab | ใช้ดูอะไร |
|---|---|
| รายวัน | พลังงานรายชั่วโมง, SOC, อุณหภูมิ, ค่าไฟวันนั้น |
| รายสัปดาห์ | pattern ระยะสั้นและการเปรียบเทียบรายสัปดาห์ |
| รายเดือน | รอบบิล, heatmap รายวัน, ค่าไฟ, self-sufficiency |
| รายปี | trend ระยะยาวและภาพรวมรายเดือน (เดือนปฏิทิน) |
| ทั้งหมด | สรุปภาพรวมทุกข้อมูลที่ import |
| วิเคราะห์ | ROI, battery cycle/health, simulation, before/after bill, หลักการคำนวณ |
| 📘 วิธีใช้ | วิธีใช้ทีละขั้น (ข้อ 1, 2, 3) + ข้อมูลทั่วไป + คำศัพท์ |

## ข้อจำกัดสำคัญ

- Public Beta ยังอาจมี edge case จากไฟล์ inverter บางรูปแบบ
- ข้อมูลทั้งหมดอยู่ใน browser ของเครื่องที่ใช้งาน ถ้าล้าง browser storage ข้อมูลอาจหาย → ใช้ `Backup ทั้งหมด`
- สคริปต์ดึงข้อมูลอัตโนมัติใช้ได้บน **Windows** · การเลือกโฟลเดอร์ใช้ได้บน **Edge/Chrome**
- Deye Cloud ให้ข้อมูลละเอียดย้อนหลังประมาณ **90 วัน**
- อ่านบิลจาก PDF/รูปต้องต่ออินเทอร์เน็ต และต้องตรวจค่าก่อนบันทึกทุกครั้ง
- Simulation เป็นการประมาณเชิงทิศทาง ไม่ใช่ผลการันตี
- ไม่ควรใช้บนเครื่องคนอื่นหรือเครื่องสาธารณะ ถ้าจำเป็นควรล้างข้อมูลหลังใช้งาน

## โครงสร้างไฟล์

```text
Solar-Insight/
├── app.html                 # แอปหลักแบบ static HTML (ไฟล์เดียว)
├── index.html               # redirect/entry สำหรับ GitHub Pages
├── deye-sync.ps1            # สคริปต์ดึงข้อมูลจาก Deye Cloud (Windows PowerShell)
├── deye-sync.cmd            # ตัวรันสคริปต์ (ดับเบิลคลิก)
├── deye-sync-schedule.cmd   # ตั้ง/ยกเลิกการรันอัตโนมัติทุกเช้า
├── README.md                # คู่มือผู้ใช้และภาพรวม public
├── README.ai.md             # technical reference สำหรับ developer/AI
└── docs/PROJECT_MEMO.md     # note สำหรับ maintainer
```

ไฟล์ที่สร้างขึ้นในเครื่องผู้ใช้ และ **ห้าม commit**: `deye-sync.config.json`, `deye-data/`, ไฟล์ backup `*.ndjson.gz` (อยู่ใน `.gitignore` แล้ว)

## สำหรับคนที่อยากช่วยทดสอบ

- import ไฟล์ XLSX / ดึงจาก Deye Cloud ได้ครบหรือไม่
- อ่านบิล PDF/รูปของ MEA/PEA ได้ถูกช่องหรือไม่
- ค่าไฟใกล้บิลจริงหรือไม่ · เวลาแบตหมดสมเหตุสมผลหรือไม่
- มี field ของ inverter รุ่นอื่นที่ควรรองรับเพิ่มหรือไม่

---

# Deye Solar Insight (Public Beta) · v2.2

> Offline-first solar analytics for Deye hybrid inverter owners.
> One HTML file. No server. No login. Your inverter data stays in your browser.

[Open the live app](https://lioilgame2.github.io/Solar-Insight/) · [Technical reference for AI/developers](README.ai.md)

## What It Is

Deye Solar Insight is a browser-based dashboard for understanding home solar behavior beyond the default inverter app. It turns inverter data and real electricity bills into practical answers:

- Is the solar system reducing the bill, and what is the payback period?
- When does the battery run out? Is it degrading?
- Which PV string is underperforming? Is the inverter getting hot?
- How much should this month's bill be after real-bill calibration?

The app is built and tested primarily around Deye hybrid inverters. Other brands may work if their exported columns are similar, but compatibility is not guaranteed. The UI is in Thai; an in-app **📘 วิธีใช้ (How-to)** tab gives numbered step-by-step instructions.

## What's New in v2.2

- **Automatic data sync** from DeyeCloud OpenAPI via the `deye-sync` PowerShell helper (Windows), optionally scheduled daily at 07:00. The app imports the downloaded files from the `deye-data` folder (File System Access API, Edge/Chrome).
- **Bill import from PDF/photo** (pdf.js + Tesseract OCR) with a review step; original bill files are kept and included in backups.
- **Full backup** including all inverter rows (streamed NDJSON + gzip).
- Same-day imports now **merge** instead of overwrite; one bad file no longer stops a batch.
- Better ROI: tiered no-solar baseline, real tax refund (deduction × marginal rate), separate discount / tariff-escalation / panel-degradation rates, last ≤365 full days.
- Logic fixes: yearly heatmap, zero-value inputs, coverage-aware bill calibration, no-recharge (cloudy) battery days, double-counted service fee, simulation column misuse.

## Key Scope

| Area | Current support |
|---|---|
| App type | Static single-file browser app (`app.html`) |
| Hosting | GitHub Pages or local file |
| Storage | Browser IndexedDB (localStorage fallback for settings) |
| Data input | Deye XLSX export · DeyeCloud OpenAPI via `deye-sync` · full backup file |
| DeyeCloud history | ≈ 90 days of detailed (granularity 1) data — keep `deye-data/` |
| Meter mode | Best for TOU; pre-TOU flat-rate period is supported |
| Off-peak holidays | Per ERC/MEA annual announcement (verified list ships for 2026; warning + custom dates for newer years) |
| PV string comparison | Up to 2 strings |
| Best device | Desktop/laptop, Edge or Chrome |

## Quick Start

1. Open the [live app](https://lioilgame2.github.io/Solar-Insight/) or `app.html` in Edge/Chrome.
2. Click `ระบบ` (System) and configure dates, system size, battery, tariffs, costs and marginal tax rate.
3. Import data with `📂 inverter data` (XLSX), or set up automatic sync (below).
4. Add real bills in `ประวัติบิล` (Bill history) — `📄 Import บิล` reads PDF/photos — then click `บันทึก & คำนวณใหม่`.
5. Review the daily, monthly and analysis tabs. Make a `Backup ทั้งหมด` (full backup) monthly.

## Automatic Sync (Windows)

Browsers block direct calls from the HTML file to DeyeCloud (CORS), so a small PowerShell helper downloads the data and the app reads it from a folder.

1. Create an application at [developer.deyecloud.com](https://developer.deyecloud.com) (Access Control: Station Monitoring + Device Monitoring) and copy the App ID / App Secret.
2. In the app, click `⚙` next to `☁️ ดึงข้อมูล`, enter data center (EU for Asia-Pacific), AppId, AppSecret, email and password; set mode to folder; save.
3. Download the script config (`deye-sync.config.json`) and put it next to `deye-sync.ps1` / `deye-sync.cmd` / `deye-sync-schedule.cmd`.
4. Run `deye-sync.cmd` once, then `deye-sync-schedule.cmd` once to schedule a daily run.
5. In the app, pick the `deye-data` folder and click `📁 Sync`.

`deye-sync.config.json` contains your AppSecret and must never be shared or committed. The password is stored only as a SHA-256 hash (as required by the DeyeCloud API).

## Data and Privacy

- Inverter data, bills and settings are stored in the current browser only; the project has no server.
- Data does not move to another browser or machine automatically — use `Backup ทั้งหมด` / `Import backup`.
- DeyeCloud credentials are never included in backups.

## Calibration

```text
Coverage   = days with inverter data / days in bill cycle
BillRatio  = bill amount × Coverage / app-estimated cost (days with data)
K_on/off   = bill kWh × Coverage / inverter kWh (same day type) — used to project unbilled cycles; only cycles with Coverage ≥ 90%
```

Adjusted currency values are marked with `*`. Raw kWh values are never changed.

## Documentation

- `README.md`: public user guide and project overview
- `README.ai.md`: technical reference, formulas, implementation notes and AI handoff context
- In-app `📘 วิธีใช้` tab: numbered how-to for every task

## Status

Public Beta. Useful for Deye users today; other inverter brands and edge cases may still need work.
