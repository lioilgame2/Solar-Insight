# Project Memo: Deye Solar Insight

> Memo นี้ไว้กันทำงานผิดโฟลเดอร์, ลืม push, หรือเข้าใจผิดว่า GitHub Pages deploy แล้ว ทั้งหมดนี้เป็น note สำหรับ maintainer ก่อนแก้/ปล่อยเวอร์ชันใหม่

## Repo ที่ถูกต้อง

ให้ทำงานจาก repo root ที่มีไฟล์เหล่านี้อยู่ระดับเดียวกัน:

- `.git/`
- `app.html`
- `index.html`
- `README.md`
- `README.ai.md`
- `docs/`

เช็คด้วยคำสั่ง:

```powershell
git rev-parse --show-toplevel
git status -sb
```

ถ้าอยู่ในโฟลเดอร์ซ้อนชื่อ `Solar-Insight/` ให้ระวัง เพราะในเครื่องนี้โฟลเดอร์นั้นเป็นไฟล์/ข้อมูลที่ Git มองเป็น untracked ไม่ใช่ source หลักของแอป

## ปล่อยเวอร์ชันใหม่ (v2.2.21 เป็นต้นไป) — ดับเบิลคลิก `release.cmd`

คำสั่งเดียวทำ 4 ขั้น และหยุดทันทีถ้าขั้นไหนไม่ผ่าน (ยังไม่มีอะไรถูกคัดลอก):

1. ฝัง `deye-sync.ps1` เข้า `app.html` (แก้สคริปต์ที่ไฟล์ `.ps1` ที่เดียว)
2. รัน `tools/check.js` — ไฟล์ตรงกันไหม (สคริปต์ที่ฝัง, เลขเวอร์ชัน 3 จุด, ตารางวันหยุด) + เทสต์สูตรค่าไฟ/การนำเข้า/backup
3. เทียบ "แอปที่ติดตั้งอยู่" กับ "แอปใหม่" บนข้อมูลจริง (backup ล่าสุด + โฟลเดอร์ `deye-data`) แล้วแสดงทุกตัวเลขที่เปลี่ยน — ต้องอธิบายได้ทุกจุดก่อนกด y
4. คัดลอกเข้าโฟลเดอร์ใช้งาน (แอปเดิมเก็บไว้ใน `_archive\app_v<เวอร์ชันเดิม>.html` สำหรับถอยกลับ)

- โฟลเดอร์ใช้งานอ่านจาก `release.local.json` ที่ repo root (ไม่ขึ้น Git): `{ "target": "…\\Solar-Insight", "appName": "app_v2.2.html" }`
- `release.cmd /check` = รันเฉพาะขั้น 1–2
- เปลี่ยนเลขเวอร์ชัน 3 จุดให้ตรงกัน: `const APP_VERSION` และ `console.log("New Version …")` ใน `app.html`, หัวไฟล์ `deye-sync.ps1` (เช็กให้อัตโนมัติ)
- หลังติดตั้ง: เปิดแอป กด Ctrl+F5 แล้วดูเลขเวอร์ชันมุมขวาบน · จะขึ้น GitHub ค่อย commit แล้วใช้ `push-to-github.cmd`
- ถอยกลับ: คัดลอก `_archive\app_v<เดิม>.html` ทับ `app_v2.2.html` (ข้อมูลใน browser ไม่ถูกแตะ)

## ก่อนบอกว่า "เรียบร้อยแล้ว"

ต้องเช็คอย่างน้อย:

```powershell
git status -sb
git log --oneline --decorate -5
```

ถ้าแก้ `app.html` หรือ `deye-sync.ps1` ให้รันชุดตรวจ (รวม syntax ของ script inline แล้ว):

```powershell
node tools/check.js
```

ต้องขึ้น `ALL CHECKS PASSED` · และเช็ค whitespace:

```powershell
git diff --check
```

หมายเหตุ: บน Windows อาจมี warning เรื่อง `LF will be replaced by CRLF` ได้ ถ้าไม่มี error จาก `git diff --check` ถือว่าไม่ใช่ blocker

## GitHub Pages

หลัง `git push` ให้แยกเช็ค 2 ชั้น:

1. Raw GitHub: ยืนยันว่า commit อยู่บน GitHub แล้ว
2. GitHub Pages: ยืนยันว่าเว็บ live deploy แล้ว

GitHub Pages อาจช้ากว่า raw GitHub ประมาณ 20-60 วินาที ถ้า raw มีของใหม่แต่ Pages ยังไม่มี ให้รอแล้วเช็คซ้ำก่อนสรุป

ถ้าผู้ใช้เปิดเว็บแล้วยังเห็นของเก่า ให้ลอง hard refresh หรือเปิด private window เพราะ browser อาจ cache ไฟล์เก่า

## Untracked files ที่ตั้งใจไม่แตะ

ถ้าเห็นสถานะแบบนี้:

```text
?? Solar-Insight/
?? prompt.xlsx
```

อย่าเพิ่งลบหรือ add อัตโนมัติ

- `Solar-Insight/` อาจมีไฟล์ inverter, note เก่า, `node_modules`, หรือ `V1a`
- `prompt.xlsx` เป็นไฟล์นอก source หลัก

ให้แตะเฉพาะเมื่อผู้ใช้สั่งชัดเจน

## Data และ Privacy

แอปนี้เป็น static web app ไม่มี backend ของเรา

- ไฟล์ inverter ที่ import ไม่ถูกส่งขึ้น GitHub
- ข้อมูลที่ผู้ใช้ import/save อยู่ใน browser storage เช่น IndexedDB/localStorage
- ถ้าใช้เครื่องอื่น browser อื่น หรือ browser ที่ล้าง storage แล้ว ข้อมูลเดิมจะไม่ตามไปด้วย
- ก่อนล้าง browser storage ควร export/backup ข้อมูลก่อน

## Lessons Learned

### 1. Repo root ต้องชัดก่อนทำงาน

ความผิดพลาดที่เจอคือมีโฟลเดอร์ `Solar-Insight/` ซ้อนอยู่ ทำให้เข้าใจผิดได้ง่ายว่าเป็น repo จริง ทั้งที่ source หลักอยู่ที่ repo root

วิธีป้องกัน:

- เริ่มงานด้วย `git rev-parse --show-toplevel`
- ดูว่า `app.html` อยู่ระดับเดียวกับ `.git/`
- อย่าใช้ชื่อโฟลเดอร์เป็นหลัก ให้ใช้ Git root เป็นหลัก

### 2. GitHub push แล้ว ไม่ได้แปลว่า Pages deploy แล้วทันที

Raw GitHub อาจอัปเดตก่อน แต่ Pages ยังเป็น cache เก่า

วิธีป้องกัน:

- เช็ค raw ก่อน
- เช็ค Pages หลังรอสั้น ๆ
- ถ้า Pages ยังเก่า ให้บอกว่า deploy/cache ยังตามไม่ทัน ไม่ใช่สรุปว่า push fail

### 3. Warning ต้องดูพฤติกรรมทั้งช่วง ไม่ใช่จุดแรกกับจุดสุดท้าย

เคส `แบตไม่ชาร์จช่วง Solar` เคยเตือนผิด เพราะดู SOC ตอนต้นช่วง 09:00-15:00 เทียบกับท้ายช่วงอย่างเดียว ทั้งที่ระหว่างวันแบตเคยชาร์จขึ้นไปแล้ว

แนวทางที่ดีกว่า:

- ใช้ `max SOC` ระหว่างช่วงช่วยตัดสิน
- ถ้า SOC เคยเพิ่มชัดเจน หรือแตะระดับสูงแล้ว ไม่ควรเตือนว่าแบตไม่ชาร์จ

### 4. Glossary ต้องเก็บทั้งสูตรและหลักคิด

สูตรอย่างเดียวช่วย verify code ได้ แต่ผู้ใช้ต้องการเข้าใจหลักคิดด้วย เช่น P90, clipping, K-Factor, ROI, pre-TOU flat billing

แนวทางที่ดีกว่า:

- ทุกสูตรสำคัญควรมีหลักคิด
- มีสมการ
- มีตัวอย่างแทนค่า
- ระบุข้อจำกัดของสูตร

### 5. Calibration ต้องแยก kWh กับเงินบาท

หลักที่ตกลงไว้:

- kWh จาก inverter ไม่ควรถูกเปลี่ยน
- ค่าเงินบาทที่มี `*` คือค่าที่ใช้ bill override หรือ K-Factor
- ต้องเขียนให้ชัดใน UI/Glossary เพราะผู้ใช้จะใช้เทียบกับบิลจริง

### 6. Pre-TOU สำคัญสำหรับผู้ใช้ใหม่

หลายบ้านติด solar ก่อนติดมิเตอร์ TOU 1-4 เดือน จึงต้องรองรับช่วงก่อน TOU

หลักปัจจุบัน:

- เก็บข้อมูล import ได้ตามที่มี
- ก่อนวันเริ่ม TOU ให้คิดค่าไฟแบบ flat
- หลังวันเริ่ม TOU จึงแยก on-peak/off-peak

### 7. Public beta ต้องเตือนเรื่องขอบเขตให้ชัด

แอปนี้เหมาะกับ:

- inverter data format แบบ Deye ที่ทดสอบแล้ว
- TOU meter
- PV string ไม่เกิน 2 string
- ใช้งานบน desktop browser เป็นหลัก

สิ่งที่ยังไม่ควร claim:

- รองรับ inverter ทุกยี่ห้อ
- ใช้แทนบิลการไฟฟ้าได้ 100%
- simulation แม่นเท่าการจำลองระบบไฟฟ้าจริงรายชั่วโมงทุกกรณี

## Quick Release Checklist

```text
[ ] อยู่ repo root ถูกต้อง
[ ] git status ไม่มี tracked change ที่หลงเหลือ
[ ] release.cmd ผ่านครบ 4 ขั้น (หรืออย่างน้อย node tools/check.js = ALL CHECKS PASSED)
[ ] ตัวเลขที่เปลี่ยนบนข้อมูลจริง (ขั้น 3) อธิบายได้ทุกจุด
[ ] เปิดแอปจริงใน Edge/Chrome: เลขเวอร์ชันมุมขวาบนถูก ไม่มี error ใน console
[ ] git diff --check ผ่าน
[ ] commit message ชัด
[ ] push แล้ว
[ ] raw GitHub มีของใหม่
[ ] GitHub Pages มีของใหม่
[ ] แจ้ง untracked files ถ้ายังมี แต่ไม่แตะเอง
```

### 8. DeyeCloud OpenAPI — พฤติกรรมจริงที่เจอ (v2.2)

- เรียกจาก browser ที่เปิดไฟล์ `app.html` ตรง ๆ ถูก CORS บล็อก → ใช้สคริปต์ `deye-sync.ps1` ดาวน์โหลดลงโฟลเดอร์ `deye-data/` แล้วให้แอปอ่านโฟลเดอร์ (File System Access API, Edge/Chrome)
- `/v1.0/device/history` แบบ `granularity: 1` **ต้องส่ง `endAt`** แม้คู่มือบอกว่าว่างได้
- ส่ง `measurePoints` หลายตัวเกินจะได้ `list too long` → ขอทีละกลุ่ม (เจอจริงประมาณ 5 ตัวต่อครั้ง) แล้วรวมตาม `collectionTime`
- ข้อมูลละเอียดย้อนหลังได้ประมาณ **90 วัน** วันที่เก่ากว่านั้นได้ `dataList` ว่าง → ต้องเก็บ `deye-data/` และใช้ XLSX กับข้อมูลเก่า
- login ผิดได้ HTTP 200 + `success:false` และ `msg` เป็น JSON string (เช่น `Incorrect password`) → ต้องแสดงข้อความเต็ม
- Windows ภาษาไทยใช้ปฏิทินพุทธ → สคริปต์ต้องใช้ `InvariantCulture` กับวันที่

### 9. ห้าม commit ข้อมูลส่วนตัว

- `deye-sync.config.json` มี AppSecret และ hash รหัสผ่าน · `deye-data/` และไฟล์ backup เป็นข้อมูลบ้านผู้ใช้
- ทั้งหมดอยู่ใน `.gitignore` แล้ว แต่ให้ `git add` แบบระบุชื่อไฟล์เสมอ ไม่ใช้ `git add .`

### 10. Backup ใหญ่ต้องเขียนแบบ stream

- รวมเป็น JSON string ก้อนเดียว → `Invalid string length` เมื่อมีข้อมูลหลายเดือน
- ใช้ NDJSON (บรรทัดละวัน) + `CompressionStream('gzip')` และอ่านกลับทีละบรรทัด

### 11. สคริปต์ที่ฝังในแอปต้องตรงกับไฟล์ใน repo

- `deye-sync.ps1` ใน repo = template ใน `app.html` (`<script type="text/plain" id="deyeSyncPs1">`) ทุกตัวอักษร
- v2.2.21: แก้ที่ `deye-sync.ps1` ที่เดียว แล้วรัน `node tools/embed-ps1.js` (หรือ `release.cmd`) — `tools/check.js` จะ fail ถ้าสองที่ไม่ตรงกัน

### 12. บิล MEA จาก Gmail (v2.2.9)

- PDF บิล MEA (ผลิตโดย Signaio) มี text layer อ่านด้วย pdf.js ได้ ไม่ต้อง OCR แต่สระอำแตกเป็น `ำา` และวรรณยุกต์ซ้ำ → ต้อง normalize ก่อน regex (`normBillText`)
- เลขหน่วยอยู่ในแถว `<เลขที่ใบแจ้ง> <วันที่จด> <เลขอ่านหลัง> <เลขอ่านก่อน> <หน่วย> <ประเภท> <Ft>` — ห้ามเอาเลขท้ายบรรทัดหัวตาราง (เคยได้ "2" จาก `Ref No.2`)
- บิล TOU ของ MEA ตรวจกับบิลจริงแล้ว (03/2568–08/2569 ดู README.ai.md §12) — ถ้าเจอ layout ใหม่ ให้เก็บข้อความบิลเป็นตัวอย่างทดสอบก่อนแก้ `parseBillText`
- สคริปต์ใช้ Gmail App Password ผ่าน IMAP เก็บแบบ DPAPI (`ConvertFrom-SecureString`) — ย้ายเครื่อง/เปลี่ยน user ต้องใส่ใหม่ (`deye-sync-gmail.cmd`)
- ส่วนดึงบิลต้องไม่ทำให้ส่วนดึงข้อมูล Deye ล้ม (try/catch แยกกัน)

### 13. รีวิว v2.2.20 — bug ที่เกิดซ้ำได้ และวิธีกัน

- **Logic รวมผลที่ copy ไว้หลายแท็บ** (Week/Month/Year/All-time) ทำให้เพิ่มช่องใหม่แล้วแก้ไม่ครบ — แท็บปีเคยแสดงซื้อไฟ 0 kWh เพราะ `agg` ไม่มี `imp/onPeakImp/offPeakImp` → เพิ่มช่องใน summary ต้อง grep ทุก `agg`/`tot(` ของทุกแท็บ
- **วันไม่เต็มวันในรอบที่มีบิล** ต้องได้ค่าไฟ (ค่าเฉลี่ยของรอบ) ไม่ใช่ 0 — ตรวจว่าผลรวมรายวันของรอบที่มีบิล = ยอดบิลทุกครั้งที่แก้ calibration
- **IndexedDB:** เขียนสำเร็จจริงเมื่อ `tx.oncomplete` ไม่ใช่ `request.onsuccess` (quota เต็มมาเป็น abort ทีหลัง)
- **`undefined` = ลบช่อง** อันตราย — ค่าที่ parser อ่านไม่เจอต้อง "ข้าม" ไม่ใช่ "ลบ"
- **Restore:** อ่าน + ตรวจทั้งไฟล์ก่อนเขียนทับ settings
- **ใช้ `isPartialDay(date)`** แทน `CFG.partialDays.includes` (รวมวันที่ข้อมูลไม่ถึงสิ้นวันจาก `INCOMPLETE_DAYS`)
- วิธีตรวจที่ใช้: serve สำเนา app เก่า/ใหม่จาก scratch folder, import backup จริงผ่าน `importSettingsBackup`, เทียบผลรวมรอบบิลกับ `actualBills` และการ์ดแท็บปี — ห้ามวางไฟล์ backup/ข้อมูลบ้านไว้ใน repo

### 14. รีวิว v2.2.21 — ทำให้ "ถูกต้อง" ตรวจได้ด้วยคำสั่งเดียว

- **ข้อความใน memo ไม่กัน bug ซ้ำ ต้องเป็นเทสต์:** ข้อ 11 (สคริปต์ที่ฝังต้องตรงกัน) และ checklist เดิมเป็นแค่ข้อความ → ตอนนี้ `tools/check.js` ตรวจให้ และ `release.cmd` ไม่ยอมติดตั้งถ้าไม่ผ่าน
- **แก้ bug = เขียนเทสต์ที่ล้มก่อน** (ข้อมูลจำลอง, ตัวเลขคาดหวังคิดแยกในเทสต์ ไม่เรียกสูตรของแอป) แล้วค่อยแก้ — เทสต์ 13 ตัวล้มบน v2.2.20 ตามที่รีวิวเจอ
- **ตัวแปรกลาง `C` (ชื่อคอลัมน์ของวันล่าสุดที่คำนวณ):** โค้ดที่ดูแถวของ "วันใดก็ได้" ต้องใช้ `colsOf(day)` — heatmap วันมีปัญหาเคยเปลี่ยนตามวันที่เปิดดูล่าสุด เพราะ XLSX ใช้ `BMS SOC(%)` แต่ API ใช้ `SOC(%)`
- **"จำว่าอ่านไฟล์แล้ว" (`syncFolderSeen`) ต้องเดินคู่กับฐานข้อมูลเสมอ:** บันทึกไม่สำเร็จ → ห้ามจำ · ลบวัน → ต้องลืม
- **รวมข้อมูลวันเดิมทีละช่อง ไม่ใช่ทีละแถว:** DeyeCloud ตอบไม่ครบกลุ่มได้ ไฟล์ที่ดึงซ้ำอาจมีคอลัมน์น้อยกว่าเดิม
- **สองฝั่งของ calibration ต้องใช้สูตรเดียวกันทุกตัวอักษร** (`computeCycleCalibrations` ↔ `applyCalibration`) — ต่างกันนิดเดียวผลรวมรอบ ≠ บิล (เจอที่วันก่อน TOU + ไฟแฝง)
- **ข้อมูลที่หมดอายุตามปฏิทิน** (ตารางวันหยุด) ต้องมีเทสต์ที่ fail ล่วงหน้า (ตั้งแต่ ต.ค. ถ้าปีหน้ายังไม่มีรายการ) · ปีที่ยังไม่มีประกาศ กฟน. ใส่ใน `TOU_HOLIDAYS_PROVISIONAL` + แถบเตือน ดีกว่าปล่อยให้วันหยุดทั้งปีเป็น On-Peak
- **Harness มองไม่เห็น:** หน้าจอจริง, กราฟ, pdf.js, หน้าต่างขอสิทธิ์ของ browser → ส่วนนี้ยังต้องเปิด Edge/Chrome ดูเอง
- วิธีตรวจที่ใช้: `tools/snapshot.js take` บนแอปก่อน/หลังแก้ ด้วย backup จริง + โฟลเดอร์ `deye-data` จริง แล้ว `diff` — v2.2.21 ได้ 0 จุดต่างจาก 239 วัน (การแก้กระทบเฉพาะกรณีที่ชุดข้อมูลนี้ยังไม่เจอ)
- **พิสูจน์สมมติฐานกับของจริงก่อนแก้ลำดับการเรียก API:** ตอนทำ v2.2.21 เคยเข้าใจว่าบรรทัด `TerminatingError` ใน log มาจากการลอง `endAt` วันเดียวกัน จึงสลับลำดับ — รันจริงแล้วพบว่ามาจากการลดขนาดกลุ่ม measure point (20 → 10 → 5) ทุกรอบ จึงคืนลำดับ `endAt` เดิมและแก้ที่ต้นเหตุ (เริ่มที่ 5) · เทสต์สคริปต์ใช้ DeyeCloud จำลอง (`apiBase`) ซึ่งจำลองได้เท่าที่เรารู้ — พฤติกรรมที่ไม่แน่ใจต้องเทสต์ทั้งสองแบบ และยืนยันด้วยการรันจริง 1 รอบหลังติดตั้ง
