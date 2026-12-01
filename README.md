# SS SPORT CENTER

เว็บแอป Google Apps Script สำหรับยืม/คืนบัตรและดูสถานะบัตร

## โครงสร้างโปรเจกต์

ไฟล์ Apps Script และ HTML อยู่ที่ root ของโปรเจกต์ (ไม่มี `src/`)

| ไฟล์ | หน้าที่ |
|---|---|
| `Config.gs` | ค่าระบบ หน่วยงาน กิจกรรม และช่วงเวลา |
| `Router.gs` | route ของหน้าเว็บและ JSON API |
| `Auth.gs`, `Quiz.gs` | session, ข้อมูลบุคลากร และแบบสอบถาม |
| `Cards.gs`, `Loans.gs` | สถานะบัตร ประวัติ และคำขอยืม/คืน |
| `Sheets.gs`, `Utils.gs` | อ่าน/เขียนชีตและ helper |
| `Setup.gs` | trigger และเครื่องมือตรวจสอบ |
| `Tests.gs` | การทดสอบ pure functions (`runAllTests`) |
| `login.html`, `index.html`, `request-form.html`, `return-form.html` | หน้าหลักและฟอร์ม |
| `result.html` | หน้าสรุปผลที่ใช้กับ `?page=loan` และ `?page=return` |
| `css-base.html`, `js-common.html` | CSS และ JavaScript ที่ใช้ร่วมกัน |
| `Image.html` | URL รูปจาก Google Drive ที่ใช้ในหน้าเว็บ |
| `docs/smoke-test.md` | checklist ทดสอบผ่าน test deployment |

## รูปภาพจาก Google Drive

ตั้งสิทธิ์ไฟล์รูปเป็น Anyone with the link — Viewer หากเปลี่ยนรูป ให้แก้ URL ใน `Image.html` ซึ่งใช้รูปแบบ `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w800` โดยค่า `data-drive-image` ของรูปในหน้าเว็บต้องตรงกับ key ในไฟล์นี้ รูปข่าวควรกว้างไม่เกิน 800px และมีขนาดประมาณไม่เกิน 60KB ต่อรูป

## ตั้งค่าและ deploy ด้วย clasp

ต้องใช้ Node.js 20 ขึ้นไป, npm, สิทธิ์เข้าถึง Apps Script project และเปิดใช้ Apps Script API

ติดตั้งและเข้าสู่ระบบ:

```sh
npm install --global @google/clasp
clasp login
```

สร้าง `.clasp.json` ไว้ใน root ของ working copy โดยใช้ Script ID ของโปรเจกต์จริง และกำหนด `rootDir` เป็น `.`:

```json
{
  "scriptId": "<SCRIPT_ID>",
  "rootDir": "."
}
```

ไฟล์ `.clasp.json` และ `.clasprc.json` เป็นไฟล์ local และถูก ignore โดย Git ห้ามนำ Script ID หรือข้อมูลรับรองจริงไปใส่ในเอกสารหรือ commit

ส่งไฟล์ขึ้น Apps Script และสร้าง version:

```sh
clasp push
clasp version "คำอธิบายเวอร์ชัน"
```

สำหรับ deployment แรก สร้าง version และ deployment ด้วย clasp แล้วตั้งค่า Execute as / Who has access ใน Apps Script ตามนโยบายของโปรเจกต์:

```sh
clasp version "เวอร์ชันแรก"
clasp deploy <VERSION> "SS SPORT CENTER web app"
```

สำหรับ deployment เดิม ใช้ `clasp deployments` เพื่อดู Deployment ID แล้วสร้าง version และอัปเดต:

```sh
clasp deployments
clasp version "คำอธิบายเวอร์ชันใหม่"
clasp redeploy <DEPLOYMENT_ID> <VERSION> "คำอธิบายเวอร์ชันใหม่"
```

อย่า commit Script ID, Deployment ID หรือ URL ของ deployment จริง

## ทดสอบ

- รัน `runAllTests()` จาก Apps Script editor หรือ local GAS FAKES runner แล้วตรวจ log ว่าแสดง `ALL TESTS PASSED`
- ทดสอบ flow บนมือถือผ่าน test deployment ตาม [docs/smoke-test.md](./docs/smoke-test.md)

## ล้าง cache รายชื่อบุคลากร

ชีตรายชื่อบุคลากรใช้หัวคอลัมน์ `คำนำหน้าชื่อ`, `ชื่อ`, `นามสกุล`, `กลุ่มบุคลากร`, `อีเมล`, `ภาควิชา` และ `งาน` (ระบบค้นหาตามหัวคอลัมน์ ไม่ยึดตำแหน่งคอลัมน์) หลังแก้ข้อมูลหรือเพิ่มคอลัมน์ ให้รัน `clearUserCache()` จาก Apps Script editor เพื่อให้ระบบโหลดข้อมูลใหม่

## แก้รายการในระบบ

- เพิ่ม/แก้หน่วยงานใน `CONFIG.DEPARTMENTS` ที่ `Config.gs`
- เพิ่ม/แก้กิจกรรมใน `INTEREST_ACTIVITIES` ที่ `Config.gs`
- รายการประเภทบุคลากรและช่วงเวลายืมก็อยู่ใน `Config.gs`
- เวลารับคำขอยืมและคืน: วันจันทร์–ศุกร์ 05:30–21:00 น. และวันเสาร์–อาทิตย์ 07:30–21:00 น. โดยใช้เวลา `Asia/Bangkok`
- หากเปลี่ยนลำดับกิจกรรม ให้ตรวจ `DEMO_ACTIVITIES_` ในไฟล์เดียวกันด้วย
