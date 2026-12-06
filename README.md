> This README starts with a Thai user guide. The English section is below.
> เอกสารนี้เปิดด้วยภาษาไทย ส่วนภาษาอังกฤษอยู่ด้านล่าง

# คู่มือใช้งาน Deye Solar Insight (Public Beta) · v2.2

[เปิดใช้งานผ่าน GitHub Pages](https://lioilgame2.github.io/Solar-Insight/) · [อ่านรายละเอียดเทคนิคสำหรับ AI/Developer](README.ai.md)

Deye Solar Insight เป็น dashboard สำหรับวิเคราะห์ข้อมูลจาก inverter Deye — พลังงาน Solar, Battery, Grid, ค่าไฟ, รอบบิล และ ROI — จาก browser โดยไม่ต้องมี server ของตัวเอง

> 💡 ในแอปมีแท็บ **📘 วิธีใช้** ที่อธิบายทุกขั้นตอนเป็นข้อ 1, 2, 3 (หัวข้อที่ต้องทำเรียงลำดับจะมีป้าย 🔢 ทำตามลำดับ)

## มีอะไรใหม่ใน v2.2

- **🌡️ v2.2.37 — อีเมลสรุปรายเดือนมีกราฟอุณหภูมิสูงสุดรายวัน** (แบตเตอรี่ / Inverter DC / Inverter AC พร้อมเส้นประระดับเฝ้าระวัง; วันที่ข้อมูลไม่เต็มวันไม่แสดง)
- **☀️ v2.2.36 — PR อยู่ในแท็บวิเคราะห์ + กฎ "ชั่วโมงที่ถูกตัดไฟ" ตรงกับระบบที่ขายไฟ + Glossary แก้**
  - ชั่วโมงที่แบตเต็มและ**ไม่ได้ขายไฟ** ถูกข้ามจาก PR (inverter ลดไฟแผงให้เท่าโหลด) · แบตเต็มแต่**กำลังขายไฟ**นับเข้า PR · ไฟแผงชนเพดาน inverter (≥ 90% ของ kW พิกัด) ข้ามเสมอ
  - แท็บวิเคราะห์ → รายวัน: กราฟ PR รายชั่วโมงของวันเต็มล่าสุด (แยก String 1/2) · สัปดาห์/เดือน: กล่อง PR เฉลี่ย · ปี: PR รายเดือน
  - รายวัน: "คำแนะนำ" เปลี่ยนเป็น "ข้อสังเกต" (เหลือเฉพาะที่ผิดปกติ) · แถว "ระบบ kWp" ไม่เขียนตายในหน้าแล้ว · Glossary: เพิ่มหัวข้อ PR, แก้ตัวอย่าง Off-peak (฿59.38) และสูตรประหยัด/วัน (รวมเงินขายไฟ)
  - ตัวเลข PR ในแท็บวิเคราะห์จะเปลี่ยน ส่วนค่าไฟและ ROI ไม่เปลี่ยน
- **✉️ v2.2.33 — อีเมลสรุปรายเดือน: ROI + ความปกติของระบบ + อุณหภูมิ**
  - การ์ดความคุ้มทุนบอกว่าคาดว่าจะคุ้มทุนกี่ปี นับจากวันเริ่มใช้ Solar (ไม่หักเงินเฟ้อ และแบบคิดลด) ตัวเลขชุดเดียวกับการ์ด ROI ในแท็บวิเคราะห์
  - ข้อสังเกตเพิ่ม: ระบบทำงานปกติหรือพบความผิดปกติกี่วัน (ใช้ตัวตรวจเดียวกับแท็บรายวัน) และอุณหภูมิสูงสุดของแบต/Inverter ในรอบบิล
  - ตัดคำแนะนำออก (ย้ายโหลด, ตั้ง inverter, ตรวจฝุ่น) เหลือแต่ข้อเท็จจริง · ส่งใหม่ได้ด้วยปุ่ม ✉️ ที่แถวบิล · ไม่มีการคำนวณเปลี่ยน
- **📛 v2.2.32 — เปลี่ยนชื่อไฟล์ที่ติดตั้งเป็น `solar-insight.html`** (เดิม `app_v2.2.html` ที่ชื่อมีเลขรุ่นเก่า) · ไม่มีการคำนวณเปลี่ยน · เบราว์เซอร์เก็บข้อมูลแยกตามที่อยู่ไฟล์ จึงต้องกู้จาก Backup ทั้งหมดครั้งเดียวในไฟล์ใหม่ (ขั้นตอนอยู่ใน `docs/PROJECT_MEMO.md` ข้อ 22)
- **📘 v2.2.31 — คู่มือในแอปที่พาไปกดปุ่มจริง**
  - แท็บ 📘 วิธีใช้ จัดใหม่เป็น 4 ส่วน: ระบบเป็นยังไง (แผนผัง inverter → DeyeCloud → สคริปต์ → deye-data → แอป) + ข้อจำกัด · ใช้ยังไง (ครั้งแรก/ประจำวัน) · แต่ละปุ่มและตัวเลขหมายถึงอะไร · เมื่อมีปัญหา
  - ปุ่ม **👉 พาไปดู** ข้างขั้นตอน: แอปสลับแท็บ/เปิดหน้าต่างให้ แล้วกรอบเหลืองกะพริบรอบปุ่มจริงราว 4 วินาที พร้อมป้าย 👆 กดตรงนี้ และปุ่ม ↩ กลับไปคู่มือ (แอปไม่กดให้ — ผู้ใช้กดเอง)
  - ช่องค้นหาบนสุด: พิมพ์แล้วกรองหัวข้อ · รู้จักชื่อที่คนเรียกกัน เช่น "sync โฟลเดอร์" → ปุ่ม ☁️ ดึงข้อมูล / 📁 เลือกโฟลเดอร์ deye-data
  - หัวข้อใหม่: ตารางปุ่มทุกตัวบนแถบบนและทุกแท็บ · อ่านตัวเลขอย่างไร (เครื่องหมาย * สีแดง, การ์ดขายไฟ 3 แบบ, ป้ายที่มา 4 สี, ตารางประหยัดได้เท่าไร, ช่องวันเปลี่ยนมิเตอร์) · เผลอลบไฟล์ 7 กรณี (เสียอะไร/กู้ได้ไหม/ทำอย่างไร) · คำถามที่พบบ่อย 14 ข้อ
  - `tools/check.js` ตรวจว่าเป้าหมาย "พาไปดู" ชี้ id ที่มีจริงและตรงแท็บ/หน้าต่าง · ชื่อปุ่มในคู่มือสะกดตรงกับป้ายบนจอ · ค้นหาแล้วเจอหัวข้อที่ถูก
  - ไม่แตะการคำนวณ — ตัวเลขทุกตัวเท่าเดิมกับ v2.2.30
- **🗂️ v2.2.30 — แท็บวิเคราะห์เรียงใหม่ตามคำถาม**
  - 3 กลุ่ม: 💰 ประหยัดได้เท่าไร (ตารางบาท/หน่วย + กราฟก่อน/หลัง เต็มแถว) → 📈 คุ้มทุนเมื่อไร · จุดที่ยังเสียเงิน (ROI, On-Peak หลังแบตหมด, Inverter vs มิเตอร์) → ☀️ ระบบทำงานเป็นอย่างไร (การผลิต, แบต, แนวโน้ม, PR)
  - Simulation เพิ่มแบตย้ายไปอยู่ท้ายการ์ด ROI (เดิมเป็นการ์ดสูงที่มีบรรทัดเดียว)
  - แก้: การ์ดขายไฟ(if) ของแท็บสัปดาห์/รอบบิล ไม่นับ clipping ของวันที่สองในคู่วันที่ไฟดับ (แท็บปีนับ) — ตอนนี้ตรงกันทุกแท็บ
- **🩹 v2.2.29 — ตารางประหยัดไม่ล้นการ์ด:** การ์ดกว้างเต็มแถว ตารางเลื่อนซ้ายขวาได้บนจอแคบ ตัวเลขมีจุลภาคคั่นหลักพัน
- **🧮 v2.2.28 — แท็บวิเคราะห์: ประหยัดได้เท่าไรเมื่อใช้ไฟไม่เท่ากัน**
  - ตารางใหม่รายรอบบิล: หน่วยที่บ้านใช้ · จ่ายสุทธิ (บิล − เงินขายไฟ) · ถ้าไม่มี Solar · ประหยัด ฿ และ % · **บาทต่อหน่วยที่ใช้** — เทียบกันได้แม้แต่ละเดือนใช้ไฟไม่เท่ากัน และเทียบกับบาท/หน่วยของบิลก่อนติด Solar
  - ทุกการ์ดมีป้ายบอกที่มา: วัดจริง / ตามบิล / ประมาณ / สมมติ
  - ตัดออก: Simulation ติด Optimizer (ใช้ค่าคงที่ 50% ที่ไม่มีข้อมูลวัดรองรับ), Simulation "ถ้าขายไฟได้" (ใช้ค่าจริงจากบิลแทน), ตัวเลขประสิทธิภาพเทียบค่าทฤษฎีคงที่ (ใช้การ์ด PR ที่เทียบแดดจริงแทน), บรรทัด K-Factor อ้างอิง
- **⚖️ v2.2.27 — การ์ดซื้อไฟ On/Off-peak ตามบิล + ชดเชยส่วนต่างมิเตอร์ไปเดือนถัดไป**
  - รอบที่มีบิล: การ์ด On-peak / Off-peak / รวมซื้อ แสดง **หน่วยตามบิล** (เดิมเป็นค่าที่ inverter วัด ซึ่งน้อยกว่ามิเตอร์) และเงิน On/Off คิดจากหน่วยในบิล × อัตรา · รายวัน/สัปดาห์ = ส่วนแบ่งของบิล รวมทั้งรอบเท่าบิลพอดี
  - รอบที่ยังไม่มีบิล: หน่วย = inverter + ส่วนต่างมิเตอร์ที่เรียนรู้จากบิลล่าสุด (เดิมชดเชยเฉพาะเงิน) · การ์ดขายไฟหลังเริ่มขาย = export ของ inverter × สัดส่วนจากบิลขายไฟล่าสุด ป้าย **ขายไฟ (ประมาณ)**
  - ตัวเลขที่ไม่ใช่ค่า inverter ตรง ๆ มีเครื่องหมาย `*` สีแดง ชี้เพื่อดูค่าที่ inverter วัดได้ · กราฟพลังงานและ % พึ่งตัวเองยังใช้ค่า inverter
  - ช่องใหม่ **วันเปลี่ยนมิเตอร์** (⚙ ระบบ): ส่วนต่างเรียนรู้แยกตามมิเตอร์ — มิเตอร์ใหม่ยังไม่มีบิลจะใช้ค่าของมิเตอร์เดิมไปก่อน พอมีบิลใบแรกจะใช้เฉพาะบิลของมิเตอร์ใหม่
- **💰 v2.2.26 — การ์ด "ขายไฟ" ใช้ค่าจริงจากบิล**
  - รอบบิลที่มีบิลแบบซื้อ/ขายไฟฟ้าและขายได้จริงแล้ว การ์ดเปลี่ยนจาก **ขายไฟ(if)** (ค่าประมาณ = export + clipping) เป็น **ขายไฟ (บิลจริง)** = หน่วยที่ขายและเงินที่ได้รับตามบิล (หลังหักภาษี ณ ที่จ่าย)
  - แท็บรายวัน/สัปดาห์: แบ่งยอดของบิลให้แต่ละวันตามสัดส่วนไฟที่ inverter ส่งออกวันนั้น (รวมทั้งรอบ = ยอดในบิลพอดี) · ตัวอย่าง: บิลขาย 60 หน่วย ทั้งรอบ export 120 kWh วันนี้ export 6 kWh → 3 หน่วย
  - ช่วงที่มีทั้งวันที่มีบิลและยังไม่มีบิล (เช่น สัปดาห์คร่อมรอบบิล, แท็บปี) ป้ายจะเป็น **ขายไฟ (บิลจริง + if)** · ชี้ที่ป้ายเพื่อดูว่าใช้บิลใบไหน
  - รอบที่ยังไม่มีบิลขายไฟ ตัวเลขเหมือนเดิมทุกตัว
- **🧹 v2.2.25 — จัดโค้ดภายใน ตัวเลขบนหน้าจอเหมือนเดิมทุกตัว**
  - ยอดรวมของสัปดาห์ / รอบบิล / ปี / ทั้งหมด / หน้าวิเคราะห์ / อีเมลสรุป คิดจากที่เดียวกันแล้ว (เดิมเขียนซ้ำ 7 ที่ ทำให้แก้ไม่ครบได้ เช่นแท็บปีเคยแสดงซื้อไฟ 0 kWh)
  - VAT 7%, 30.4 วัน/เดือน และช่วง On-Peak 09:00–22:00 เขียนไว้ที่เดียว
  - ตรวจแล้วบนข้อมูลจริง 239 วัน: การ์ด กราฟ ตารางวิเคราะห์ และอีเมล ของทุกสัปดาห์ ทุกรอบบิล ทุกปี ไม่มีตัวเลขไหนเปลี่ยน
- **⚡ v2.2.24 — รายได้ขายไฟจริงเข้าไปอยู่ในตัวเลขประหยัดและ ROI**
  - เงินที่ได้รับจริงจากการขายไฟ = ค่าขายไฟในบิล − ภาษีหัก ณ ที่จ่าย (เช่น 74 หน่วย × 2.20 = 162.80 − 1.63 = **161.17 บาท**)
  - **ROI:** ประหยัด/วัน = ค่าไฟถ้าไม่มี Solar − ค่าไฟจริง **+ รายได้ขายไฟ/วัน** · รายได้/วัน = เงินขายไฟรวม ÷ จำนวนวัน นับตั้งแต่รอบบิลแรกที่ขายได้จริง
  - **อีเมลสรุปรายเดือน:** "ประหยัดได้" รวมเงินขายไฟของรอบนั้น และมีบรรทัดบอกหน่วย/เงินที่ขายได้
  - บรรทัด "ถ้าขายไฟ…" ในการ์ด ROI เปลี่ยนเป็น "ขายจริงแล้ว" เมื่อมีบิลที่ขายได้ · ยังไม่มีบิลแบบนี้ ตัวเลขเหมือนเดิมทุกค่า
  - ข้อจำกัด: รอบแรกมักเริ่มขายกลางรอบ รายได้/วันช่วงแรกจึงต่ำกว่าจริง และแม่นขึ้นเมื่อมีบิลมากขึ้น · การ์ด "ขายไฟ(if)" รายวัน/สัปดาห์/เดือน ยังเป็นค่าประมาณจาก inverter
- **🧾 v2.2.23 — อ่านบิล MEA แบบ "ซื้อ/ขายไฟฟ้า" ได้** (บิลของผู้ที่ลงทะเบียนขายไฟจาก Solar)
  - เดิมบิลแบบนี้ถูกมองเป็นใบเสร็จแล้วข้ามทั้งใบ → ตอนนี้อ่านเดือน, หน่วย On/Off, Ft และยอดเงินได้จาก PDF โดยตรง
  - ยอดบิลในแอป = **ค่าซื้อไฟของเดือนนั้น** ("รวมค่าไฟฟ้าเดือนปัจจุบัน") ไม่รวมยอดค้างชำระเดือนก่อน และยังไม่หักค่าขายไฟ · หน่วย/เงินที่ขายได้และภาษีหัก ณ ที่จ่าย ถูกเก็บไว้กับบิล (แสดงเป็น "· ขาย N" ในรายการบิล)
  - หนังสือรับรองการหักภาษี ณ ที่จ่าย ไม่ถูกนับเป็นบิล · แอปอ่านโฟลเดอร์บิลใหม่ให้ 1 ครั้งหลังอัปเดต
- **⚙ v2.2.22 — หน้าตั้งค่าดึงข้อมูลแบบใหม่ (ง่ายขึ้น)**
  - บนสุดบอกตรง ๆ ว่า **✅ พร้อมใช้งาน — ไม่ต้องตั้งค่าอะไรเพิ่ม** หรือ **⚠️ เหลือทำ 1 อย่าง** พร้อมปุ่มของสิ่งนั้น
  - ทุกช่อง**บันทึกเองทันที**ที่กรอกเสร็จ (เดิมต้องกดปุ่มบันทึก ปิดหน้าต่างแล้วค่าหาย) · ใต้แต่ละช่องบอกว่าเอาค่ามาจากไหน
  - ปุ่ม **📂 เติมจากไฟล์ deye-sync.config.json** — เคยตั้งค่าแล้วไม่ต้องกรอกใหม่ · ปุ่มเดียวดาวน์โหลดชุดสคริปต์ครบ 5 ไฟล์
  - เลือกโฟลเดอร์แล้วแอปนำเข้าข้อมูลต่อทันที · เลือกโฟลเดอร์ของแอปแทน `deye-data` ก็ได้ แอปหาให้เอง
- **🛟 v2.2.21 — กันข้อมูลหาย + ดูแลง่ายขึ้น** (ตัวเลขเดิมไม่เปลี่ยน: ตรวจเทียบกับข้อมูลจริง 239 วันแล้วเท่าเดิมทุกค่า)
  - **Backup อัตโนมัติ** ทุก 7 วันลง `deye-data/_backup` ตอนกด ☁️ ดึงข้อมูล (เก็บ 3 ไฟล์ล่าสุด) · มุมขวาบนแสดงเลขเวอร์ชันและอายุของ backup ล่าสุด
  - Import backup ไม่ลบบิลที่กรอกหลังวันที่ทำ backup · backup เก็บค่า Ft อัตโนมัติและตำแหน่ง/มุมแผงด้วย
  - ดึงไฟล์วันเดิมซ้ำแล้วข้อมูลขาดบางกลุ่ม → ไม่ทำให้คอลัมน์ของทั้งวันหาย · บันทึกลงเครื่องไม่สำเร็จ → ลองใหม่รอบหน้า (เดิมหายเงียบ) · ลบวันแล้วกด ☁️ นำเข้าใหม่ได้
  - Heatmap "วันมีปัญหา" ไม่เปลี่ยนตามวันที่เปิดดูล่าสุดอีก · คาดการณ์ค่าไฟสิ้นรอบไม่นับวันนี้ที่ข้อมูลยังไม่ครบ · อีเมลสรุปรายเดือนส่งครั้งเดียวต่อเดือนบิล และยอด On-Peak ตรงกับในแอป
  - รอบบิลก่อนติด TOU ที่มิเตอร์นับมากกว่า inverter: ผลรวมรายวัน = ยอดบิล (เดิมคลาด 1–3%)
  - **วันหยุด Off-Peak ปี 2570** ใส่เป็นรายการชั่วคราว (จากกติกา TOU + ปฏิทินวันหยุด) มีแถบเตือนจนกว่า กฟน. จะประกาศ · ช่องวันหยุดเพิ่มเติมรับปี พ.ศ. ได้
  - สคริปต์ `deye-sync`: วันที่ได้ข้อมูลครึ่งวันจะถูกดึงซ้ำจนครบ · รอบเช้าล้มเหลว 2 วันติด → อีเมลเตือน · `deye-sync.cmd -Plan` ดูว่ารอบหน้าจะดึงวันไหน · log ไม่มีบรรทัด error หลอกแล้ว
  - แอปเตือนเมื่อสคริปต์ไม่ได้รันเกิน 3 วัน และเมื่อเดือนไหนมีแต่ใบเสร็จ (ไม่มีใบแจ้งค่าไฟ)
- **🛠️ v2.2.20 — แก้ความถูกต้องของตัวเลข + ความปลอดภัยข้อมูล**
  - แท็บรายปี: การ์ดซื้อไฟ On-peak / Off-peak / รวม แสดงเป็น 0 kWh → แก้แล้ว · pie Off-peak รายปีไม่นับ On-peak ซ้ำ
  - รอบบิลที่มีวันไม่เต็มวัน: เดิมผลรวมรายวันต่ำกว่าบิลจริง (เช่น ฿685 จากบิล ฿733) → วันไม่เต็มวันได้ค่าไฟเฉลี่ยของรอบ ผลรวม = บิลจริง
  - ไฟที่มิเตอร์นับเพิ่ม (W) ติดลบ → ใช้ 0 (ไม่มีค่าไฟรายวันติดลบ) · Ft อัตโนมัติใช้ Ft ของบิลรอบนั้นกับวันย้อนหลัง · ช่วงก่อน TOU คิดอัตราขั้นบันไดแทนอัตราขั้นสูงสุด
  - วันที่ข้อมูลไม่ถึงสิ้นวัน (เช่น วันนี้ที่ sync ตอนเช้า) นับเป็นวันไม่เต็มวันอัตโนมัติ · แจ้งเตือน "ใช้แบตกลางคืนสูง" ดูช่วง 22:00–06:00 จริง
  - บันทึกลงเครื่องไม่สำเร็จ (พื้นที่ browser เต็ม) → มีแจ้งเตือน · Import backup ตรวจทั้งไฟล์ก่อน ไฟล์ไม่ครบจะไม่ทับข้อมูลเดิม
  - บิลจาก Gmail ที่ยอดตรงกับบิลเดิม ไม่ลบหน่วย kWh ที่อ่านไม่เจออีก · บิลที่ยังไม่ได้ตรวจ (ปิดหน้า/ข้ามทั้งหมด) จะขึ้นมาให้ตรวจอีกครั้ง
  - Battery cycle (EFC) เทียบความจุ nominal ตามสเปกผู้ผลิต · PR ระบุว่าเป็นแบบ DC (ปกติ 78–88%)
  - ความปลอดภัย: library จาก CDN มี integrity (SRI) · เลิก fallback ไป SheetJS 0.18.5 · pdf.js ปิด eval (CVE-2024-4367) · ไฟล์บิลใน backup เปิดได้เฉพาะ PDF/รูป
  - สคริปต์ `deye-sync`: เขียนผลรอบล่าสุดใน `deye-data/_status.json` (แอปเตือนเมื่อรอบตอนเช้าล้มเหลว) · วันที่ Deye ตอบว่าไม่มีข้อมูลต้องยืนยัน 2 รอบก่อนข้ามถาวร · กลุ่ม measure point ที่ว่างไม่ทำให้คอลัมน์อื่นหาย
- **☁️ ดึงข้อมูล inverter อัตโนมัติ** จาก Deye Cloud ด้วยสคริปต์ `deye-sync` (Windows) ตั้งให้รันเองทุกเช้า 07:00 ได้ — แอปอ่านไฟล์จากโฟลเดอร์ `deye-data` ให้เอง
- **📄 Import บิลค่าไฟจาก PDF / รูปถ่าย** — แอปอ่านเดือน หน่วย Ft และยอดเงิน ให้ตรวจก่อนบันทึก และเก็บไฟล์บิลต้นฉบับไว้ (กด 📎 เปิดดูได้) · อ่านบิล PDF ของ MEA (e-Invoice) ได้ครบ
- **📧 สรุปรายเดือนทางอีเมล (v2.2.17)** — หลังบันทึกบิลเดือนล่าสุด แอปเตรียมสรุปไว้ใน `deye-data/_outbox` แล้วสคริปต์ส่งทาง Gmail · PR แยกตามทิศแผงของแต่ละ String (อ่านจากช่อง String เช่น "3 South + 2 West")
- **💡 Insights ใหม่ (v2.2.16)** ในแท็บวิเคราะห์: (1) **ค่าไฟ On-Peak หลังแบตหมด** แยก เช้า (แบตหมดตั้งแต่กลางคืน) / เย็น / ตอนแบตยังมีไฟ พร้อมคำแนะนำ เช่น % แบตที่ควรเก็บไว้ช่วงกลางคืน และขนาดแบตที่คุ้ม (2) **PR เทียบแดดจริง** จาก Open-Meteo แยกผลจากเมฆกับแผงสกปรก/เงา + อัตราส่วน String 2/1 (3) **Ft อัตโนมัติจากบิลล่าสุด**
- **🧾 หน้าต่างบิลค่าไฟแบบใหม่ (v2.2.12)** — รายการบิลเดียว แยก ปกติ/TOU ให้เห็นชัด แถวที่ข้อมูลไม่ครบเป็นสีส้ม บอกเดือนที่ยังไม่มีบิล เพิ่มได้ 3 ทาง และบันทึกทันที · ใบเสร็จรับเงินถูกข้ามเสมอ
- **☀️/🌙 โหมดสว่าง / มืด (v2.2.11)** — ปุ่มมุมขวาบน แอปจำค่าไว้ ครั้งแรกใช้ตามที่ตั้งใน Windows
- **📧 ดึงบิล MEA จาก Gmail อัตโนมัติ (v2.2.9 · ไม่บังคับ)** — สคริปต์ `deye-sync` ดาวน์โหลด PDF บิลจากอีเมล `ebill@mea.or.th` มาไว้ใน `deye-data/bills` แล้วแอปเปิดหน้าตรวจบิลให้เอง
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
4. ถ้ามีบิลจริง ไปที่ `🧾 บิลค่าไฟ` → `📧 ดึงบิลใหม่จาก Gmail` / `📄 จากไฟล์ PDF / รูป` / `✏️ กรอกเอง` → ตรวจ → `บันทึก`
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

6. กดปุ่ม `⚙` ข้างปุ่ม `☁️ ดึงข้อมูล` → หัวข้อ `🧭 ตั้งค่าครั้งแรก`
7. **ขั้น 1** ใส่ AppId, AppSecret, Email, Password — บันทึกเองทันที (เคยตั้งค่าแล้ว: กด `📂 เติมจากไฟล์ deye-sync.config.json`)
8. **ขั้น 2** กด `⬇️ ดาวน์โหลด 5 ไฟล์` แล้วย้ายทั้ง 5 ไฟล์จาก Downloads ไปไว้โฟลเดอร์เดียวกับแอป

**ขั้น C — ดึงครั้งแรกและตั้งเวลา**

9. ดับเบิลคลิก `deye-sync.cmd` (ถ้าถาม Email/Password ให้พิมพ์ · ถ้า Windows เตือนให้กด More info → Run anyway) รอจนขึ้น `Done`
10. ดับเบิลคลิก `deye-sync-schedule.cmd` 1 ครั้ง → รันเองทุกวัน 07:00 (ถ้าปิดเครื่องอยู่ จะรันหลังเปิดเครื่อง)
11. **ขั้น 4** ในแอป กด `📁 เลือกโฟลเดอร์ deye-data` → เลือก `deye-data` → อนุญาต — แอปนำเข้าให้ทันที และหน้า `⚙` ขึ้น `✅ พร้อมใช้งาน`

**ใช้ประจำวัน:** เปิดแอป ข้อมูลเข้าเอง · ถ้าแอปขอสิทธิ์อ่านโฟลเดอร์ ให้กด `☁️ ดึงข้อมูล` แล้วอนุญาต · ถ้าสคริปต์รอบเช้าล้มเหลว แอปจะเตือนตอน sync (อ่านจาก `deye-data/_status.json`)

| ไฟล์ | หน้าที่ |
|---|---|
| `deye-sync.ps1` | สคริปต์ดึงข้อมูล (ต้องมี) |
| `deye-sync.cmd` | ดับเบิลคลิกเพื่อดึงเอง / แก้รหัสผ่าน |
| `deye-sync-schedule.cmd` | ตั้งเวลารันทุกเช้า (รันใหม่เมื่อย้ายโฟลเดอร์ · `/remove` เพื่อยกเลิก) |
| `deye-sync.config.json` | ข้อมูลล็อกอิน (มี AppSecret + รหัสผ่านแบบ SHA-256 ซึ่ง Deye ใช้ล็อกอินได้เหมือนรหัสจริง — **ห้ามแชร์ / ห้าม commit / อย่าเก็บในโฟลเดอร์ที่แชร์ให้คนอื่น**) |
| `deye-sync-gmail.cmd` | ตั้งค่า / เปลี่ยน Gmail สำหรับดึงบิล MEA (ไม่บังคับ) |
| `deye-data/` | คลังข้อมูลรายวัน + `_sync.log` + `_status.json` (ผลรอบล่าสุด) + `_nodata.txt` (**ห้ามลบ**) · บิลจาก Gmail อยู่ใน `deye-data/bills/` |

## ดึงบิลค่าไฟ MEA จาก Gmail อัตโนมัติ (ไม่บังคับ · ทำตามลำดับ)

ใช้ได้เมื่อสมัคร MEA e-Invoice ให้ส่งบิลเข้า Gmail แล้ว (อีเมลจาก `ebill@mea.or.th` ที่แนบไฟล์ PDF) และตั้งค่าดึงข้อมูลอัตโนมัติด้านบนเสร็จแล้ว

1. เปิด **การยืนยันแบบ 2 ขั้นตอน** ใน Google Account
2. สร้าง **App Password** ที่ `myaccount.google.com/apppasswords` (ตั้งชื่อ Solar Insight) → จดรหัส 16 ตัว
3. ดับเบิลคลิก `deye-sync-gmail.cmd` (หรือ `deye-sync.cmd` รอบแรกหลังอัปเดตจะถามเอง) → ใส่อีเมล Gmail และ App Password
4. รอขึ้น `Bills done` → PDF อยู่ใน `deye-data/bills/`
5. ในแอปกด `☁️ ดึงข้อมูล` → หน้า **ตรวจข้อมูลบิลก่อนบันทึก** จะขึ้นทีละใบ (เก่า → ใหม่) → ตรวจ → `บันทึกบิลนี้`

หลังจากนั้นสคริปต์ที่รันทุกเช้าจะดึงบิลใหม่มาเอง · บิลที่มีในแอปอยู่แล้ว (เดือนเดียวกัน ยอดเท่ากัน) จะแค่แนบ PDF ไม่ถามซ้ำ · ครั้งแรกดึงย้อนหลังถึง 13 เดือนก่อนวันเริ่ม Solar · App Password ถูกเข้ารหัสด้วย Windows (DPAPI) ใช้ได้เฉพาะ user นี้บนเครื่องนี้ — ไม่มีรหัสเก็บเป็นข้อความธรรมดา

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

## บิลค่าไฟ, การปรับตามบิลจริง และไฟที่มิเตอร์นับเพิ่ม

ปุ่ม `🧾 บิลค่าไฟ` (v2.2.12) — **ทุกการเพิ่ม/แก้/ลบ บันทึกทันที**

1. เพิ่มบิล เลือกทางใดทางหนึ่ง: `📧 ดึงบิลใหม่จาก Gmail` · `📄 จากไฟล์ PDF / รูป` · `✏️ กรอกเอง`
2. หน้า **ตรวจบิลก่อนบันทึก**: เดือนบิล (= เดือนที่จดหน่วย เช่น "บิลประจำเดือน 04/69" → เม.ย. 2569) → ประเภท **อัตราปกติ** (ช่อง "จำนวนหน่วย") หรือ **TOU** (On-Peak / Off-Peak รวม Holiday) → Ft → ยอดรวม → `บันทึก`
3. รายการบิลเรียงตามปี: แถวสีส้ม = ข้อมูลไม่ครบ (กด `✏️`) · `📎` เปิดไฟล์ต้นฉบับ · `🗑️` ลบ · สรุปด้านบนบอกเดือนที่ยังไม่มีบิล

ใช้เฉพาะ **ใบแจ้งค่าไฟฟ้า** — ใบเสร็จรับเงินถูกข้ามอัตโนมัติ · "บิลก่อนติด Solar แบบประมาณ" (ด้านล่างของหน้าต่าง) ใช้เฉพาะเดือนที่ไม่มีบิลจริงก่อนติด

หลักการคำนวณ:

```text
Coverage       = วันที่มีข้อมูล inverter ÷ จำนวนวันในรอบบิล
รอบที่มีบิลจริง : BillRatio = ยอดบิล × Coverage ÷ ค่าไฟที่แอปคำนวณ (เฉพาะวันเต็มที่มีข้อมูล)
                 ค่าไฟรายวันที่ปรับแล้ว = ค่าไฟรายวัน × BillRatio
                 วันไม่เต็มวัน = ยอดบิล × Coverage ÷ จำนวนวันเต็ม (ค่าเฉลี่ยต่อวันของรอบ) → ผลรวมทั้งรอบ = ยอดบิล   (v2.2.20)
ไฟที่มิเตอร์นับเพิ่ม W = (หน่วยในบิล × Coverage − ไฟซื้อจาก inverter) ÷ ชั่วโมงของวันที่มีข้อมูล   (v2.2.19 · ถ้าติดลบใช้ 0)
ค่าไฟรายวัน     = (ไฟซื้อจาก inverter + W × ชั่วโมงช่วงนั้น) × อัตรา + Ft + ค่าบริการ, × 1.07
รอบที่ยังไม่มีบิล: ใช้ W มัธยฐานของ 3 บิลล่าสุดที่ Coverage ≥ 90% (ถ้ายังไม่มีบิลที่มีหน่วย ใช้ K-Factor แบบเดิม)
ถ้าไม่มี Solar  : ไฟที่บ้านใช้ = load จาก inverter + W × 24 ชม.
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
├── deye-sync-gmail.cmd      # ตั้งค่า Gmail สำหรับดึงบิล MEA (ไม่บังคับ)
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

- **Monthly e-mail: ROI + system health + temperatures (v2.2.33):** the payback card now says how many years to pay back counted from the start of Solar (plain and discounted, the same figures as the ROI card in the Analysis tab). The observations add whether the system ran normally (same checker as the daily tab) and the highest battery/inverter temperatures of the cycle; advice lines were removed. Re-send with ✉️ on the bill row. No calculation changed.
- **In-app guide that points at the real buttons (v2.2.31):** the **📘 วิธีใช้** tab now has four parts (how the system fits together with one diagram + limits · first-time and daily use · what every button/tab/number means · when something goes wrong). A **👉 พาไปดู** button next to a step switches to the right tab or window and blinks a frame around the real button for about 4 seconds (the app never clicks for you). A search box at the top understands the names people actually use ("sync folder" → ☁️ ดึงข้อมูล). New topics: button table, how to read the numbers (red `*`, the three sell-card kinds, the four source tags, the saving table, the meter-change date), seven "I deleted a file" cases (what is lost / can it be restored / what to do) and 14 FAQs. `tools/check.js` fails when a guide target points at a missing id, a button name in the guide is not spelled as on screen, or a search misses its section. No calculation changed.
- **Automatic data sync** from DeyeCloud OpenAPI via the `deye-sync` PowerShell helper (Windows), optionally scheduled daily at 07:00. The app imports the downloaded files from the `deye-data` folder (File System Access API, Edge/Chrome).
- **Bill import from PDF/photo** (pdf.js + Tesseract OCR) with a review step; original bill files are kept and included in backups. MEA e-Invoice PDFs are parsed fully (month, units, Ft, total).
- **Monthly e-mail summary (v2.2.17):** after the latest bill is saved the app writes `deye-data/_outbox/summary_YYYY-MM.html` (needs read-write folder permission once); `deye-sync` e-mails it via Gmail SMTP and moves it to `_outbox/sent`. PR now models each roof face from the string specs.
- **Insights (v2.2.16):** on-peak energy bought because the battery was empty (morning vs evening, with a suggested night-hold SOC and battery-size estimate), Performance Ratio against real irradiance (Open-Meteo, tilt/azimuth configurable, string-2/string-1 ratio), and Ft taken automatically from the latest bill.
- **Simpler bill window (v2.2.12):** one list of bills (Normal or TOU per row, missing data highlighted, missing months listed), three ways to add, edit/delete per row, everything saved immediately; MEA receipts are always ignored.
- **Light / dark mode (v2.2.11):** toggle at the top right; remembered per browser, first visit follows the OS setting.
- **MEA e-bills from Gmail (v2.2.9, optional):** `deye-sync` downloads bill PDFs from `ebill@mea.or.th` over IMAP (Gmail App Password, stored DPAPI-encrypted) into `deye-data/bills/`; the app queues them for review on the next sync.
- **Full backup** including all inverter rows (streamed NDJSON + gzip).
- Same-day imports now **merge** instead of overwrite; one bad file no longer stops a batch.
- Better ROI: tiered no-solar baseline, real tax refund (deduction × marginal rate), separate discount / tariff-escalation / panel-degradation rates, last ≤365 full days.
- Logic fixes: yearly heatmap, zero-value inputs, coverage-aware bill calibration, no-recharge (cloudy) battery days, double-counted service fee, simulation column misuse.
- **v2.2.28 analysis tab:** new per-bill-cycle saving table that does not depend on how much was used: kWh the house used (inverter load + meter-only load), net paid (bill − sale income), no-solar cost, saved baht and %, and baht per kWh used, next to the baht per kWh of the pre-solar bills. Every card carries a source tag (measured / bill / estimate / assumption). Removed: optimizer simulation, "if I could sell" simulation, efficiency vs a fixed theoretical day, the K-factor reference line.
- **v2.2.27 buy cards follow the meter:** in a billed cycle the On-peak / Off-peak / total-buy cards show the bill's kWh (shared over the days in proportion to each day's meter-side kWh) and On/Off baht are bill kWh × tariff scaled to the bill. In an unbilled cycle kWh = inverter + the gap learned from recent bills (cost already was), and after selling began the sell card is inverter export × (kWh sold ÷ inverter export) of the latest sale bills, labelled "ประมาณ". New setting "meter change date": the gap is learned per meter; a new meter without a bill uses the old meter's gap until its first bill. Energy charts and self-sufficiency still use inverter values.
- **v2.2.26 sell card from the bill:** in a bill cycle whose buy/sell bill reports a real sale, the "ขายไฟ(if)" card (estimate = export + clipping × sell price) becomes "ขายไฟ (บิลจริง)": kWh sold and money received (sale amount − withholding tax) from the bill. Day and week tabs get each day's share of the bill in proportion to that day's inverter export (shares of a cycle add up to the bill). Periods holding both billed and unbilled days are labelled "บิลจริง + if". Cycles without such a bill are unchanged.
- **v2.2.25 internal clean-up, no number changes:** week / bill-cycle / year / all-time / analysis / e-mail totals now come from one function (`aggregateDays`) instead of seven copies, and VAT, 30.4 days per month and the 09:00–22:00 on-peak window are defined once. Checked on 239 real days: every card, chart, analysis row and e-mail of every week, bill cycle and year is unchanged.
- **v2.2.24 real sale income:** money actually received from selling to the grid (bill sale amount − withholding tax) is added to the ROI saving per day (`realSellRate()`: total received ÷ days of the bill cycles since the first cycle with a real sale) and to "saved" in the monthly e-mail; the "if we sold" payback line shows the fact instead of a simulation once such a bill exists. Without buy/sell bills every number is unchanged.
- **v2.2.23 MEA buy/sell bill layout:** bills issued to customers registered to sell solar power were classed as receipts and skipped; the reader now takes month, on/off-peak kWh, Ft and the amount ("รวมค่าไฟฟ้าเดือนปัจจุบัน" = this month's purchase incl. VAT, excluding arrears and before netting the sale) from the PDF text, stores `sellKwh` / `sellAmt` / `sellWht` with the bill, ignores the withholding-tax certificate, and re-reads the bills folder once (`BILL_SEEN_VER` v5).
- **v2.2.22 settings window redesign:** status first ("ready — nothing to set up" or the one thing left to do), every field saves on change, per-field hints on where each value comes from, one-click fill from an existing `deye-sync.config.json`, one button downloads the 5 script files, picking the folder imports immediately and accepts the app folder as well as `deye-data`.
- **v2.2.21 data-safety + maintainability release** (no calculated number changes on the reference data set: 239 days compared before/after): weekly automatic backup into `deye-data/_backup` (3 newest kept), version and backup age in the header, restore keeps bills entered after the backup, backups now carry Ft-auto and PV site; a re-download missing a measure-point group no longer wipes that column for the day; failed IndexedDB saves are retried on the next sync; deleting a day lets the folder re-import it; problem heatmaps no longer depend on the last day viewed; end-of-cycle projection ignores the unfinished day; monthly e-mail queued once per bill month; pre-TOU billed cycles with meter > inverter now sum to the bill; provisional 2027 off-peak holidays (flagged until MEA publishes); `deye-sync` re-downloads half-day files, e-mails after 2 failed scheduled runs, has `-Plan`; the app warns when the script has not run for 3 days. Maintainers: `release.cmd` = checks (`tools/check.js`) + before/after comparison on real data + install.
- **v2.2.20 correctness + data-safety release:** Year tab purchase cards no longer show 0 kWh; billed cycles with partial days now add up to the real bill; negative hidden-load W is clamped to 0; per-cycle Ft for history; tiered pre-TOU rate; incomplete days (e.g. today) detected automatically; night-battery alert uses 22:00–06:00; IndexedDB writes wait for commit and failures are shown; backup restore validates the whole file first; folder bills no longer erase stored kWh and unreviewed bills come back; EFC uses nominal capacity; PR labelled as DC; SRI on CDN scripts, no SheetJS 0.18.5 fallback, pdf.js `isEvalSupported:false`; `deye-sync` writes `_status.json`, confirms "no data" days twice, keeps fetching after an empty measure-point group.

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
4. Add real bills in `🧾 บิลค่าไฟ` (Bills): from Gmail, from a PDF/photo, or by hand — every change is saved immediately.
5. Review the daily, monthly and analysis tabs. Make a `Backup ทั้งหมด` (full backup) monthly.

## Automatic Sync (Windows)

Browsers block direct calls from the HTML file to DeyeCloud (CORS), so a small PowerShell helper downloads the data and the app reads it from a folder.

1. Create an application at [developer.deyecloud.com](https://developer.deyecloud.com) (Access Control: Station Monitoring + Device Monitoring) and copy the App ID / App Secret.
2. In the app, click `⚙` next to `☁️ ดึงข้อมูล`, enter data center (EU for Asia-Pacific), AppId, AppSecret, email and password; set mode to folder; save.
3. Download the script config (`deye-sync.config.json`) and put it next to `deye-sync.ps1` / `deye-sync.cmd` / `deye-sync-schedule.cmd`.
4. Run `deye-sync.cmd` once, then `deye-sync-schedule.cmd` once to schedule a daily run.
5. In the app, pick the `deye-data` folder and click `📁 Sync`.

Optional: run `deye-sync-gmail.cmd` once (Gmail address + App Password from `myaccount.google.com/apppasswords`) to also download MEA e-bill PDFs; the app shows each new bill for review.

`deye-sync.config.json` contains your AppSecret and must never be shared or committed. The password is stored as a SHA-256 hash (as required by the DeyeCloud API) — but that hash is enough to log in to the API, so treat the file like a password and keep it out of shared folders.

## Data and Privacy

- Inverter data, bills and settings are stored in the current browser only; the project has no server.
- Data does not move to another browser or machine automatically — use `Backup ทั้งหมด` / `Import backup`.
- DeyeCloud credentials are never included in backups.

## Calibration

```text
Coverage   = days with inverter data / days in bill cycle
BillRatio  = bill amount × Coverage / app-estimated cost (full days with data); partial days get the cycle's average full-day cost, so the cycle sums to the bill (v2.2.20)
HiddenW    = (bill kWh × Coverage − inverter import kWh) / hours with data — constant load the meter sees but the inverter CT does not (v2.2.19);
             added to daily cost, to projections (median of last 3 cycles with Coverage ≥ 90%, clamped ≥ 0) and to the no-solar baseline
```

Adjusted currency values are marked with `*`. Raw kWh values are never changed.

## Documentation

- `README.md`: public user guide and project overview
- `README.ai.md`: technical reference, formulas, implementation notes and AI handoff context
- In-app `📘 วิธีใช้` tab: numbered how-to for every task

## Status

Public Beta. Useful for Deye users today; other inverter brands and edge cases may still need work.
