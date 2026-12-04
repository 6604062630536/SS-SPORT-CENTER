/**
 * Shared settings for the root-level Apps Script project and HTML templates.
 * Edit options here; use clasp with rootDir "." (see README.md for setup).
 */
var CONFIG = {
  SPREADSHEET_ID: "1O7_YOzQY6KKxQ6SnxCvFupvJmpBgl_1C1kJWGZLbI8w",
  TOTAL_CARDS: 5, // จำนวนบัตรทั้งหมด
  CARD_DIGITS: 6, // แสดงเลขบัตรกี่หลัก (เติม 0 ข้างหน้า) เช่น 000007
  SHEET_NAME: "การตอบแบบฟอร์ม 1",
  REQUEST_SHEET_NAME: "คำขอยืมบัตร",
  FIRST_CARD_NUMBER: 7,
  CACHE_SECONDS: 90,
  TIME_ZONE: "Asia/Bangkok",
  DEPARTMENTS: [
    "ภาควิชา : วิศวกรรมคอมพิวเตอร์",
    "ภาควิชา : วิศวกรรมเคมี",
    "ภาควิชา : วิศวกรรมเครื่องกล",
    "ภาควิชา : วิศวกรรมชีวการแพทย์",
    "ภาควิชา : วิศวกรรมไฟฟ้า",
    "ภาควิชา : วิศวกรรมโยธาและสิ่งแวดล้อม",
    "ภาควิชา : วิศวกรรมอุตสาหการ",
    "กลุ่มสาขาวิชา : เทคโนโลยีการจัดการระบบสารสนเทศ",
    "กลุ่มสาขาวิชา : โลจิสติกส์และระบบขนส่งทางราง",
    "ศูนย์ : เครือข่ายประยุกต์ทางเทคโนโลยีหุ่นยนต์ และชีวการแพทย์",
    "ศูนย์เครื่อข่ายวิจัยประยุกต์ทางเทคโนฯ",
    "ศูนย์ : การจัดการโลจิสติกส์ และโซ่อุปทานสุขภาพ",
    "สำนักงานคณบดี : งานทรัพยากรบุคคล",
    "สำนักงานคณบดี : งานคลังและพัสดุ",
    "สำนักงานคณบดี : งานกายภาพและสิ่งแวดล้อม",
    "สำนักงานคณบดี : งานเทคโนโลยีสารสนเทศ",
    "สำนักงานคณบดี : งานบริหารทั่วไป",
    "สำนักงานจัดการกลยุทธ์ : งานยุทธศาสตร์และงบประมาณ",
    "สำนักงานจัดการกลยุทธ์ : งานสื่อสารองค์กรและวิเทศสัมพันธ์",
    "สำนักงานจัดการกลยุทธ์ : งานประกันคุณภาพและบริหารความเสี่ยง",
    "สำนักงานการศึกษา : งานบริหารการศึกษาเพื่อความเป็นเลิศ",
    "สำนักงานการศึกษา : งานกิจการนักศึกษาและศิษย์เก่าสัมพันธ์",
    "สำนักวิจัย นวัตกรรม และบริการวิชาการ : งานบริหารการวิจัยและบริการวิชาการ",
    "สำนักวิจัย นวัตกรรม และบริการวิชาการ : งานบ่มเพาะและสนับสนุนการพัฒนานวัตกรรม",
    "สำนักวิจัย นวัตกรรม และบริการวิชาการ : หน่วยวิศวกรรมเพื่อความรับผิดชอบต่อสังคม",
    "สำนักงานจัดการกลยุทธ์",
    "สำนักงานวิจัย นวัตกรรม และบริการวิชาการ",
    "สำนักงานวิจัย นวัตกรรม และบริการวิชาการ : งานบริหารการวิจัยและบริการวิชาการ",
    "สำนักงานวิจัย นวัตกรรม และบริการวิชาการ : งานบ่มเพาะและสนับสนุนการพัฒนานวัตกรรม",
  ],

  // คำที่ใช้จับคู่ "หัวคอลัมน์" ในชีต (ตรงบางส่วนก็ได้ ไม่สนช่องว่าง)
  // ถ้าชื่อคำถามในฟอร์มต่างจากนี้ ให้เพิ่มคำลงในอาร์เรย์
  COLS: {
    timestamp: ["Timestamp", "ประทับเวลา"],
    purpose: ["มีความประสงค์"],
    card: ["เลขบัตรประจำตัวสมาชิก SS"],
    email: ["อีเมลผู้ใช้", "อีเมล", "Email Address", "Email"],
    loanDate: ["วันที่ยืม"],
    loanTime: ["เวลาที่ขอยืม", "เวลาที่ยืม"],
    returnDate: ["วันที่คืน"],
    returnTime: ["เวลาที่คืน"],
    activities: ["กิจกรรม"],
  },
};

function getSpreadsheet_() {
  return CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
}

var USER_SHEET_NAME = "รายชื่อ สำหรับ SS SPORT CENTER";
var INTEREST_SHEET_NAME = "สถิติความสนใจกิจกรรม";
var FEEDBACK_SHEET_NAME = "ข้อเสนอแนะ";
var SESSION_TTL_SECONDS = 30 * 60;
var INTEREST_ACTIVITIES = [
  "AERO-BOX",
  "BODY CHALLENGE",
  "STEP",
  "TABATA(FREE)",
  "ZUMBA",
  "AEROBIC",
  "YOGA",
  "CIRCUIT",
  "STEP & TONE",
  "FITBALL",
  "FITNESS",
  "SAUNA",
  "SWIMING POOL",
];
// Keep the preview activities in the same order as the existing result-page demo.
var DEMO_ACTIVITIES_ = [INTEREST_ACTIVITIES[12], INTEREST_ACTIVITIES[10]];
var EMPLOYEE_TYPES = [
  "ข้าราชการ",
  "พนักงานมหาวิทยาลัย",
  "พนักงานมหาวิทยาลัย(ส่วนงาน)",
  "พนักงานส่วนงาน",
  "ลูกจ้างชั่วคราว",
  "ลูกจ้างประจำ",
  "ลูกจ้างโครงการ",
  "ลูกจ้างเงินงบประมาณ",
  "ลูกจ้างเงินรายได้",
];

var RECORD_SCAN = {
  CHUNK_ROWS: 200,
  MAX_ROWS: 2000,
  LEGACY_MAX_ROWS: 300,
  RECENT_MS: 2 * 24 * 60 * 60 * 1000,
};

var SLOTS = {
  morning: { label: "รอบเช้า", start: 360, end: 540 },
  afternoon: { label: "รอบบ่าย", start: 720, end: 1200 },
};

var BOOKING_HOURS = {
  weekday: { start: 330, end: 1260 },
  weekend: { start: 450, end: 1260 },
};
