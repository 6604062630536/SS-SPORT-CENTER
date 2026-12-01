/**
 * SS SPORT CENTER — Card Loan API (Google Apps Script)
 *
 * วิธีติดตั้ง
 * 1) เปิด Google Sheet ที่เก็บคำตอบของ Google Form  →  Extensions > Apps Script
 * 2) วางโค้ดนี้ทั้งไฟล์ แล้วกด Save
 * 3) แก้ CONFIG ด้านล่างให้ตรงกับฟอร์ม (เช่น TOTAL_CARDS)
 * 4) รันฟังก์ชัน checkHeaders() 1 ครั้ง (กดอนุญาตสิทธิ์) แล้วดู Execution log ว่าจับคู่คอลัมน์ถูกต้อง
 * 5) รันฟังก์ชัน installTrigger() 1 ครั้ง เพื่อให้ตัวเลขบัตรคงเหลืออัปเดตทันทีหลังส่งฟอร์ม
 * 6) Deploy > New deployment > Web app
 *      Execute as: Me   |   Who has access: Anyone
 *    หน้าเว็บและ API ใช้ URL deployment เดียวกัน
 *    ระบบจะสร้างชีต "คำขอยืมบัตร" เมื่อมีการส่งคำขอครั้งแรก
 *    และสร้างชีต "สถิติความสนใจกิจกรรม" เมื่อมีการบันทึก Quiz ครั้งแรก
 *    และสร้างชีต "ข้อเสนอแนะ" เมื่อมีการส่งข้อเสนอแนะครั้งแรก
 * หมายเหตุ: ทุกครั้งที่แก้โค้ดต้อง Deploy > Manage deployments > Edit > New version
 *
 * API
 *   GET <URL>?action=stats            → { ok, total, available, out }
 *   GET <URL>?action=cards            → สถานะรายรอบวันนี้ และจำนวนบัตรว่างรวม
 *   GET <URL>?action=lookup&card=7    → { ok, card, last: { type, date, time, activities, submittedAt } | null }
 *   google.script.run.getBookingHistoryForSession(token) → ประวัติยืม/คืนของผู้ใช้ใน session
 *   GET <URL>?page=login              → หน้าเข้าสู่ระบบ
 *   GET <URL>?page=request            → แบบฟอร์มขอยืมบัตร
 *   GET <URL>?page=request&card=000007&slot=afternoon → เปิดฟอร์มพร้อมบัตร/รอบที่เลือก
 *   GET <URL>?page=return-request     → แบบฟอร์มขอคืนบัตร
 * Pages
 *   GET <URL>?page=login|index|request|return-request|loan|return
 */

var CONFIG = {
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

var USER_SHEET_NAME = "รายชื่อ สำหรับ SS SPORT CENTER";
var INTEREST_SHEET_NAME = "สถิติความสนใจกิจกรรม";
var FEEDBACK_SHEET_NAME = "ข้อเสนอแนะ";
var SESSION_TTL_SECONDS = 21600;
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
  "อื่นๆ",
];

var SLOTS = {
  morning: { label: "รอบเช้า", start: 360, end: 540 },
  afternoon: { label: "รอบบ่าย", start: 720, end: 1200 },
};

function slotOf_(minutes) {
  if (minutes >= SLOTS.morning.start && minutes <= SLOTS.morning.end)
    return "morning";
  if (minutes >= SLOTS.afternoon.start && minutes <= SLOTS.afternoon.end)
    return "afternoon";
  return "";
}

function submitFeedback(feedback) {
  var message = String(feedback || "").trim();
  if (!message) throw new Error("กรุณากรอกข้อเสนอแนะ");
  if (message.length > 2000) {
    throw new Error("ข้อเสนอแนะต้องมีความยาวไม่เกิน 2,000 ตัวอักษร");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getFeedbackSheet_();
    sheet.appendRow([new Date(), sheetValue_(message)]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function getFeedbackSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(FEEDBACK_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(FEEDBACK_SHEET_NAME);

  var headers = ["ประทับเวลา", "ข้อเสนอแนะ"];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    var currentHeaders = sheet
      .getRange(1, 1, 1, headers.length)
      .getDisplayValues()[0];
    if (
      !headers.every(function (header, index) {
        return currentHeaders[index] === header;
      })
    ) {
      throw new Error(
        'หัวคอลัมน์ในชีต "' + FEEDBACK_SHEET_NAME + '" ไม่ถูกต้อง',
      );
    }
  }
  return sheet;
}

function nowInfo_() {
  var tz = CONFIG.TIME_ZONE;
  var formatted = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm");
  var parts = formatted.split(" ");
  var timeParts = parts[1].split(":");
  return {
    date: parts[0],
    time: parts[1],
    timezone: tz,
    minutes: Number(timeParts[0]) * 60 + Number(timeParts[1]),
  };
}

function slotState_(cardRecs, slot, dateIso, now) {
  var cfg = SLOTS[slot];
  if (!cfg) return "closed";
  if (dateIso === now.date && now.minutes > cfg.end) return "closed";

  var lastInSlot = -1;
  cardRecs.forEach(function (record, index) {
    if (
      record.type === "loan" &&
      record.dateIso === dateIso &&
      slotOf_(record.minutes) === slot
    ) {
      lastInSlot = index;
    }
  });
  if (lastInSlot !== -1) {
    var returned = cardRecs.slice(lastInSlot + 1).some(function (record) {
      return record.type === "return";
    });
    if (!returned) return "busy";
  }

  var latest = cardRecs.length ? cardRecs[cardRecs.length - 1] : null;
  if (latest && latest.type === "loan") {
    if (latest.dateIso < dateIso) return "busy";
    if (latest.dateIso === dateIso && !slotOf_(latest.minutes)) return "busy";
  }
  return "free";
}

function isoDate_(p, tz, fallback) {
  if (p && p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "yyyy-MM-dd");
  if (p && /^\d{4}-\d{2}-\d{2}$/.test(p.d)) return p.d;
  return Utilities.formatDate(fallback, tz, "yyyy-MM-dd");
}

function minutesOf_(p, tz, fallback) {
  if (!p || p.v instanceof Date) {
    var date = p ? p.v : fallback;
    return (
      Number(Utilities.formatDate(date, tz, "H")) * 60 +
      Number(Utilities.formatDate(date, tz, "m"))
    );
  }
  var match = p.d.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return -1;
  var hour = parseInt(match[1], 10);
  if (/pm|หลังเที่ยง/i.test(p.d) && hour < 12) hour += 12;
  if (/am|ก่อนเที่ยง/i.test(p.d) && hour === 12) hour = 0;
  return hour * 60 + parseInt(match[2], 10);
}

function getSnapshot_() {
  return cached_("snapshot", function () {
    var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    var yesterday = Utilities.formatDate(
      new Date(Date.now() - 86400000),
      tz,
      "yyyy-MM-dd",
    );
    var all = readRecords_().filter(function (r) {
      return r.key;
    });

    var latest = {},
      lastIndex = {};
    all.forEach(function (r, i) {
      latest[r.key] = r;
      lastIndex[r.key] = i;
    });

    var recent = all
      .filter(function (r, i) {
        return r.dateIso >= yesterday || lastIndex[r.key] === i;
      })
      .map(function (r) {
        return {
          key: r.key,
          type: r.type,
          dateIso: r.dateIso,
          minutes: r.minutes,
        };
      });

    return { latest: latest, recent: recent };
  });
}

function getLatestRecords_() {
  return getSnapshot_().latest;
}

function getRecentRecords_() {
  return getSnapshot_().recent;
}

/* ---------- Web app ---------- */

function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function includeTemplate_(filename, vars) {
  var template = HtmlService.createTemplateFromFile(filename);
  Object.keys(vars || {}).forEach(function (key) {
    template[key] = vars[key];
  });
  return template.evaluate().getContent();
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (Object.prototype.hasOwnProperty.call(p, "action")) {
    var out;
    try {
      switch (p.action) {
        case "stats":
          out = getStats();
          break;
        case "cards":
          out = getCardStatuses();
          break;
        case "lookup":
          out = lookupCard(p.card);
          break;
        default:
          out = { ok: false, error: "unknown action" };
      }
    } catch (err) {
      out = { ok: false, error: String(err) };
    }
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(
      ContentService.MimeType.JSON,
    );
  }

  var pages = {
    login: "login",
    index: "index",
    request: "request-form",
    "return-request": "return-form",
    loan: "loan-result",
    return: "return-result",
  };
  var page = pages[p.page] || pages.login;
  var template = HtmlService.createTemplateFromFile(page);
  template.appUrl = ScriptApp.getService().getUrl() || "";
  template.token = String(p.token || "").replace(/[^a-zA-Z0-9\-]/g, "");
  template.departments = CONFIG.DEPARTMENTS;
  template.activities = INTEREST_ACTIVITIES;
  template.demoActivities = DEMO_ACTIVITIES_;
  template.card = /^\d{1,6}$/.test(String(p.card || ""))
    ? String(p.card)
    : "";
  template.slot =
    p.slot === "morning" || p.slot === "afternoon" ? p.slot : "";
  return template
    .evaluate()
    .addMetaTag(
      "viewport",
      "width=device-width, initial-scale=1, viewport-fit=cover",
    )
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getStats() {
  return cached_("stats", getStats_);
}

function getCardStatuses() {
  var latest = getLatestRecords_();
  var recent = getRecentRecords_();
  var now = nowInfo_();
  var byCard = {};
  recent.forEach(function (record) {
    (byCard[record.key] = byCard[record.key] || []).push(record);
  });

  var cards = [];
  var available = 0;
  for (var i = 0; i < CONFIG.TOTAL_CARDS; i++) {
    var key = String(CONFIG.FIRST_CARD_NUMBER + i);
    var last = latest[key] || null;
    var isAvailable = !last || last.type !== "loan";
    if (isAvailable) available++;
    var slots = {};
    Object.keys(SLOTS).forEach(function (slot) {
      slots[slot] = slotState_(byCard[key] || [], slot, now.date, now);
    });
    cards.push({
      card: cardLabel_(key),
      available: isAvailable,
      slots: slots,
      last: last
        ? {
            date: last.date,
            time: last.time,
            type: last.type,
          }
        : null,
    });
  }
  return {
    ok: true,
    date: now.date,
    time: now.time,
    timezone: now.timezone,
    total: CONFIG.TOTAL_CARDS,
    available: available,
    out: CONFIG.TOTAL_CARDS - available,
    cards: cards,
  };
}

function getCardStatusesForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false };

  var quizCompleted = hasInterestAnswer_(user.email);
  if (!quizCompleted) return { ok: true, quizCompleted: false };

  var statuses = getCardStatuses();
  return {
    ok: true,
    quizCompleted: true,
    profile: profileForSession_(user),
    date: statuses.date,
    time: statuses.time,
    timezone: statuses.timezone,
    total: statuses.total,
    available: statuses.available,
    out: statuses.out,
    cards: statuses.cards,
  };
}

function getReturnableCardsForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false };
  if (!hasInterestAnswer_(user.email)) {
    return { ok: true, quizCompleted: false };
  }
  return {
    ok: true,
    quizCompleted: true,
    profile: profileForSession_(user),
    returnableCards: getReturnableCards_(user.email),
  };
}

function getBookingHistoryForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false, records: [] };
  if (!hasInterestAnswer_(user.email)) {
    return { ok: true, quizCompleted: false, records: [] };
  }

  var email = user.email.toLowerCase();
  var records = readRecords_()
    .filter(function (record) {
      return record.email && record.email.toLowerCase() === email;
    })
    .map(function (record) {
      return {
        type: record.type,
        card: record.key ? cardLabel_(record.key) : "",
        date: record.date,
        time: record.time,
        submittedAt: record.submittedAt,
      };
    })
    .reverse();

  return { ok: true, quizCompleted: true, records: records };
}

function getReturnableCards_(email) {
  var latest = {};
  readRecords_().forEach(function (record) {
    if (record.key) latest[record.key] = record;
  });
  var normalizedEmail = String(email || "").toLowerCase();
  var cards = [];
  for (var i = 0; i < CONFIG.TOTAL_CARDS; i++) {
    var key = String(CONFIG.FIRST_CARD_NUMBER + i);
    var record = latest[key];
    if (
      record &&
      record.type === "loan" &&
      record.email &&
      record.email.toLowerCase() === normalizedEmail
    ) {
      cards.push(cardLabel_(key));
    }
  }
  return cards;
}

function lookupCard(card) {
  return lookup_(card);
}

function saveLoanRequest(data, sessionToken) {
  var user = requireUserSession_(sessionToken, true);
  if (!data || typeof data !== "object") {
    throw new Error("ไม่พบข้อมูลคำขอ");
  }

  var prefix = String(data.prefix || "").trim();
  var name = String(data.name || "").trim();
  var department = String(data.department || "").trim();
  var employeeType = String(data.employeeType || "").trim();
  var phone = String(data.phone || "").trim();
  var loanDate = String(data.loanDate || "").trim();
  var loanTime = String(data.loanTime || "").trim();
  var card = String(data.card || "").trim();
  var prefixes = ["นาย", "นางสาว", "นาง"];
  if (prefixes.indexOf(prefix) === -1) throw new Error("กรุณาเลือกคำนำหน้า");
  if (!name || name.length > 120) throw new Error("กรุณากรอกชื่อ-สกุล");
  if (!department || department.length > 200)
    throw new Error("กรุณาระบุหน่วยงาน");
  if (CONFIG.DEPARTMENTS.indexOf(department) === -1)
    throw new Error("กรุณาเลือกหน่วยงานจากรายการ");
  if (EMPLOYEE_TYPES.indexOf(employeeType) === -1)
    throw new Error("กรุณาเลือกประเภทบุคลากร");
  if (!/^[0-9+\-()\s]{9,20}$/.test(phone))
    throw new Error("กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(loanDate))
    throw new Error("กรุณาเลือกวันที่ยืมบัตร");
  if (!/^\d{2}:\d{2}$/.test(loanTime))
    throw new Error("กรุณาเลือกเวลาที่ยืมบัตร");
  if (!/^\d{6}$/.test(card)) throw new Error("กรุณาเลือกเลขบัตรสมาชิก");

  var now = nowInfo_();
  var dateParts = loanDate.split("-");
  var parsedDate = new Date(
    Date.UTC(
      Number(dateParts[0]),
      Number(dateParts[1]) - 1,
      Number(dateParts[2]),
    ),
  );
  if (
    Utilities.formatDate(parsedDate, "UTC", "yyyy-MM-dd") !== loanDate ||
    loanDate !== now.date
  ) {
    throw new Error("วันที่ยืมบัตรต้องเป็นวันปัจจุบัน");
  }
  var timeParts = loanTime.split(":");
  var hour = Number(timeParts[0]);
  var minute = Number(timeParts[1]);
  var loanMinutes = hour * 60 + minute;
  if (
    hour > 23 ||
    minute > 59 ||
    !(
      (hour === 6 && minute >= 0) ||
      (hour > 6 && hour < 9) ||
      (hour === 9 && minute === 0) ||
      (hour >= 12 && hour < 20) ||
      (hour === 20 && minute === 0)
    )
  ) {
    throw new Error("เวลาให้ยืมได้ระหว่าง 06:00–09:00 หรือ 12:00–20:00 น.");
  }
  if (loanMinutes < now.minutes) {
    throw new Error("เวลายืมบัตรต้องไม่เป็นเวลาที่ผ่านมาแล้ว");
  }
  var requestedSlot = slotOf_(loanMinutes);
  var cardNumber = Number(card);
  if (
    cardNumber < CONFIG.FIRST_CARD_NUMBER ||
    cardNumber >= CONFIG.FIRST_CARD_NUMBER + CONFIG.TOTAL_CARDS
  ) {
    throw new Error("ไม่พบเลขบัตรสมาชิกนี้");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var currentNow = nowInfo_();
    if (loanDate !== currentNow.date) {
      throw new Error("วันที่ยืมบัตรต้องเป็นวันปัจจุบัน");
    }
    if (loanMinutes < currentNow.minutes) {
      throw new Error("เวลายืมบัตรต้องไม่เป็นเวลาที่ผ่านมาแล้ว");
    }
    var key = cardKey_(card);
    var cardRecs = readRecords_().filter(function (record) {
      return record.key === key;
    });
    if (slotState_(cardRecs, requestedSlot, loanDate, currentNow) !== "free") {
      throw new Error(
        "บัตร " +
          cardLabel_(key) +
          " ไม่ว่างในรอบนี้ กรุณาเลือกบัตรหรือรอบอื่น",
      );
    }

    appendRequest_({
      ประทับเวลา: new Date(),
      มีความประสงค์: "ขอยืมบัตร",
      คำนำหน้า: prefix,
      "ชื่อ-สกุล": name,
      หน่วยงาน: department,
      ประเภทบุคลากร: employeeType,
      เบอร์โทรศัพท์: phone,
      วันที่ยืม: loanDate,
      เวลาที่ขอยืม: loanTime,
      "เลขบัตรประจำตัวสมาชิก SS": card,
      กิจกรรม: "",
      "อีเมลผู้ใช้": user.email,
    });
    invalidateRecordCaches_();
    return { ok: true, card: cardLabel_(key) };
  } finally {
    lock.releaseLock();
  }
}

function saveReturnRequest(data, sessionToken) {
  var user = requireUserSession_(sessionToken, true);
  if (!data || typeof data !== "object") {
    throw new Error("ไม่พบข้อมูลคำขอ");
  }
  var prefix = String(data.prefix || "").trim();
  var name = String(data.name || "").trim();
  var department = String(data.department || "").trim();
  var returnDate = String(data.returnDate || "").trim();
  var returnTime = String(data.returnTime || "").trim();
  var card = String(data.card || "").trim();
  if (["นาย", "นางสาว", "นาง"].indexOf(prefix) === -1)
    throw new Error("กรุณาเลือกคำนำหน้า");
  if (!name || name.length > 120) throw new Error("กรุณากรอกชื่อ-สกุล");
  if (!department || department.length > 200)
    throw new Error("กรุณาระบุหน่วยงาน");
  if (CONFIG.DEPARTMENTS.indexOf(department) === -1)
    throw new Error("กรุณาเลือกหน่วยงานจากรายการ");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate))
    throw new Error("กรุณาเลือกวันที่คืนบัตร");
  if (!/^\d{2}:\d{2}$/.test(returnTime))
    throw new Error("กรุณาเลือกเวลาที่คืนบัตร");
  if (!/^\d{6}$/.test(card)) throw new Error("กรุณาเลือกเลขบัตรสมาชิก");
  var cardNumber = Number(card);
  if (
    cardNumber < CONFIG.FIRST_CARD_NUMBER ||
    cardNumber >= CONFIG.FIRST_CARD_NUMBER + CONFIG.TOTAL_CARDS
  ) {
    throw new Error("ไม่พบเลขบัตรสมาชิกนี้");
  }
  var parts = returnDate.split("-");
  var parsedDate = new Date(
    Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])),
  );
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = CONFIG.TIME_ZONE;
  if (
    Utilities.formatDate(parsedDate, "UTC", "yyyy-MM-dd") !== returnDate ||
    returnDate > Utilities.formatDate(new Date(), tz, "yyyy-MM-dd")
  ) {
    throw new Error("วันที่คืนบัตรไม่ถูกต้อง");
  }
  var timeParts = returnTime.split(":");
  if (Number(timeParts[0]) > 23 || Number(timeParts[1]) > 59) {
    throw new Error("เวลาที่คืนบัตรไม่ถูกต้อง");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var key = cardKey_(card);
    var latest = null;
    readRecords_().forEach(function (record) {
      if (record.key === key) latest = record;
    });
    if (!latest || latest.type !== "loan") {
      throw new Error(
        "ไม่พบรายการยืมที่ยังไม่ได้คืนของบัตร " + cardLabel_(key),
      );
    }
    if (
      !latest.email ||
      latest.email.toLowerCase() !== user.email.toLowerCase()
    ) {
      throw new Error("บัตรนี้ไม่ได้ถูกยืมจากบัญชีของคุณ");
    }

    appendRequest_({
      ประทับเวลา: new Date(),
      มีความประสงค์: "ขอคืนบัตร",
      คำนำหน้า: prefix,
      "ชื่อ-สกุล": name,
      หน่วยงาน: department,
      วันที่คืน: returnDate,
      เวลาที่คืน: returnTime,
      "เลขบัตรประจำตัวสมาชิก SS": card,
      "อีเมลผู้ใช้": user.email,
    });
    invalidateRecordCaches_();
    return { ok: true, card: cardLabel_(key) };
  } finally {
    lock.releaseLock();
  }
}

function appendRequest_(values) {
  var sheet = getLoanRequestsSheet_(true);
  var headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  sheet.appendRow(
    headers
      .map(function (header) {
        return Object.prototype.hasOwnProperty.call(values, header)
          ? values[header]
          : "";
      })
      .map(sheetValue_),
  );
}

function sheetValue_(value) {
  if (typeof value !== "string") return value;
  return /^\s*[=+\-@]/.test(value) ? "'" + value : value;
}

function getLoanRequestsSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.REQUEST_SHEET_NAME);
  var headers = [
    "ประทับเวลา",
    "มีความประสงค์",
    "คำนำหน้า",
    "ชื่อ-สกุล",
    "หน่วยงาน",
    "ประเภทบุคลากร",
    "เบอร์โทรศัพท์",
    "วันที่ยืม",
    "เวลาที่ขอยืม",
    "เลขบัตรประจำตัวสมาชิก SS",
    "กิจกรรม",
    "วันที่คืน",
    "เวลาที่คืน",
    "อีเมลผู้ใช้",
  ];
  if (!sheet && create) {
    sheet = ss.insertSheet(CONFIG.REQUEST_SHEET_NAME);
  }
  if (sheet && create) {
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
    } else {
      var existing = sheet
        .getRange(1, 1, 1, sheet.getLastColumn())
        .getDisplayValues()[0];
      var missing = headers.filter(function (header) {
        return existing.indexOf(header) === -1;
      });
      if (missing.length) {
        sheet
          .getRange(1, sheet.getLastColumn() + 1, 1, missing.length)
          .setValues([missing]);
      }
    }
  }
  return sheet;
}

function getStats_() {
  var status = {},
    loose = 0; // loose = รายการที่ไม่มีเลขบัตร
  readRecords_().forEach(function (r) {
    if (r.key) status[r.key] = r.type;
    else loose = Math.max(0, loose + (r.type === "loan" ? 1 : -1));
  });
  var out = loose;
  Object.keys(status).forEach(function (k) {
    if (status[k] === "loan") out++;
  });
  var total = CONFIG.TOTAL_CARDS;
  return {
    ok: true,
    total: total,
    out: out,
    available: Math.max(0, total - out),
  };
}

function lookup_(card) {
  var key = cardKey_(card);
  if (!key) return { ok: false, error: "missing card" };
  var last = getLatestRecords_()[key] || null;
  var label = cardLabel_(key);
  if (!last) return { ok: true, card: label, last: null };
  return {
    ok: true,
    card: label,
    last: {
      type: last.type,
      date: last.date,
      time: last.time,
      activities: last.activities,
      submittedAt: last.submittedAt,
    },
  };
}

/* ---------- อ่านข้อมูลจากชีต ---------- */

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return CONFIG.SHEET_NAME
    ? ss.getSheetByName(CONFIG.SHEET_NAME)
    : ss.getSheets()[0];
}

function mapColumns_(headers) {
  var map = {};
  Object.keys(CONFIG.COLS).forEach(function (field) {
    map[field] = [];
    headers.forEach(function (h, i) {
      var t = String(h).replace(/\s+/g, "");
      var hit =
        field === "card"
          ? t.indexOf(CONFIG.COLS.card[0].replace(/\s+/g, "")) === 0
          : CONFIG.COLS[field].some(function (k) {
              return t.indexOf(k.replace(/\s+/g, "")) !== -1;
            });
      if (hit) map[field].push(i);
    });
  });
  return map;
}

// คืนค่าแรกที่ไม่ว่างจากหลายคอลัมน์ (ฟอร์มแยกหน้ายืม/คืน จึงอาจมีคอลัมน์ซ้ำชื่อ)
function pick_(vals, idxs) {
  for (var i = 0; i < idxs.length; i++) {
    var d = String(vals[idxs[i]]).trim();
    if (d !== "") return { v: vals[idxs[i]], d: d };
  }
  return null;
}

function readRecords_() {
  var sheets = [getSheet_(), getLoanRequestsSheet_(false)].filter(function (s) {
    return s;
  });
  var tz = CONFIG.TIME_ZONE;
  var out = [];
  sheets.forEach(function (sh) {
    out = out.concat(readRecordsFromSheet_(sh, tz));
  });
  return out.sort(function (a, b) {
    return (
      new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
    );
  });
}

function readRecordsFromSheet_(sh, tz) {
  var lastRow = sh.getLastRow(),
    lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  var MAX_ROWS = 300;
  var startRow = Math.max(2, lastRow - MAX_ROWS + 1);
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var body = sh
    .getRange(startRow, 1, lastRow - startRow + 1, lastCol)
    .getValues();
  var map = mapColumns_(header);
  var out = [];

  for (var r = 0; r < body.length; r++) {
    var v = body[r];
    var purpose = pick_(v, map.purpose);
    var loanDate = pick_(v, map.loanDate);
    var type = purpose
      ? /คืน/.test(purpose.d)
        ? "return"
        : /ยืม/.test(purpose.d)
          ? "loan"
          : null
      : loanDate
        ? "loan"
        : null;
    if (!type) continue;

    var tsP = pick_(v, map.timestamp);
    var ts = tsP && tsP.v instanceof Date ? tsP.v : new Date();
    var cardP = pick_(v, map.card);
    var emailP = pick_(v, map.email);
    var dateP = type === "loan" ? loanDate : pick_(v, map.returnDate);
    var timeP = pick_(v, type === "loan" ? map.loanTime : map.returnTime);
    var actP = pick_(v, map.activities);

    out.push({
      row: startRow + r,
      type: type,
      key: cardP ? cardKey_(cardP.d) : "",
      email: emailP ? emailP.d.toLowerCase() : "",
      date: fmtDate_(dateP, tz, ts),
      time: fmtTime_(timeP, tz, ts),
      dateIso: isoDate_(dateP, tz, ts),
      minutes: minutesOf_(timeP, tz, ts),
      activities: actP ? actP.d.split(/\s*,\s*/) : [],
      submittedAt: ts.toISOString(),
    });
  }
  return out;
}

/* ---------- ตัวช่วยจัดรูปแบบ ---------- */

// ชีตอาจแปลง "000007" เป็นเลข 7 จึงเทียบด้วยค่าตัวเลขไม่รวมศูนย์นำหน้า
function cardKey_(raw) {
  var s = String(raw == null ? "" : raw).trim();
  if (!s) return "";
  return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s.toUpperCase();
}

function cardLabel_(key) {
  if (!/^\d+$/.test(key)) return key;
  var s = key;
  while (s.length < CONFIG.CARD_DIGITS) s = "0" + s;
  return s;
}

function fmtDate_(p, tz, fallback) {
  if (p && p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "MM/dd/yy");
  return p ? p.d : Utilities.formatDate(fallback, tz, "MM/dd/yy");
}

function fmtTime_(p, tz, fallback) {
  if (!p) return Utilities.formatDate(fallback, tz, "HH:mm");
  if (p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "HH:mm");
  var m = p.d.match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return p.d;
  var h = parseInt(m[1], 10);
  if (/pm|หลังเที่ยง/i.test(p.d) && h < 12) h += 12;
  if (/am|ก่อนเที่ยง/i.test(p.d) && h === 12) h = 0;
  return (h < 10 ? "0" : "") + h + ":" + m[2];
}

function cached_(key, fn) {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var val = fn();
  cache.put(key, JSON.stringify(val), CONFIG.CACHE_SECONDS);
  return val;
}

/* ---------- ตั้งค่า / ตรวจสอบ (รันเองจากเมนู Run) ---------- */

function onFormSubmit() {
  invalidateRecordCaches_();
}

function invalidateRecordCaches_() {
  var cache = CacheService.getScriptCache();
  cache.remove("stats");
  cache.remove("snapshot");
}

function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "onFormSubmit") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("onFormSubmit")
    .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet())
    .onFormSubmit()
    .create();
  Logger.log("ติดตั้ง trigger เรียบร้อย");
}

function checkHeaders() {
  var headers = getSheet_()
    .getRange(1, 1, 1, getSheet_().getLastColumn())
    .getValues()[0];
  var map = mapColumns_(headers);
  Object.keys(map).forEach(function (f) {
    Logger.log(
      f +
        " → " +
        (map[f].length
          ? map[f]
              .map(function (i) {
                return '"' + headers[i] + '"';
              })
              .join(", ")
          : "*** ไม่พบ ***"),
    );
  });
  var recs = readRecords_();
  Logger.log("อ่านได้ " + recs.length + " รายการ; 3 รายการล่าสุด:");
  recs.slice(-3).forEach(function (r) {
    Logger.log(JSON.stringify(r));
  });
  Logger.log("stats: " + JSON.stringify(getStats_()));
}

function loginUser(emailInput) {
  var email = String(emailInput || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { success: false, message: "กรุณากรอกอีเมลให้ถูกต้อง" };
  }

  var matchedUser = getCachedUsers_().filter(function (user) {
    return user.email.toLowerCase() === email;
  })[0];
  if (!matchedUser) {
    return {
      success: false,
      message: "ไม่พบอีเมลนี้ในรายชื่อบุคลากร",
    };
  }

  var profile = profileFromDirectory_(matchedUser);
  var token = Utilities.getUuid();
  var sessionUser = {
    name: profile.name,
    email: email,
    prefix: profile.prefix,
    department: profile.department,
    employeeType: profile.employeeType,
  };
  CacheService.getScriptCache().put(
    "SS_LOGIN_" + token,
    JSON.stringify(sessionUser),
    SESSION_TTL_SECONDS,
  );
  return {
    success: true,
    token: token,
    user: sessionUser,
    quizCompleted: hasInterestAnswer_(sessionUser.email),
  };
}

function validateSession(token) {
  var user = getUserSession_(token);
  if (!user) return { ok: false };
  return {
    ok: true,
    user: user,
    quizCompleted: hasInterestAnswer_(user.email),
  };
}

function requireUserSession_(token, requireQuiz) {
  var user = getUserSession_(token);
  if (!user) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
  if (requireQuiz && !hasInterestAnswer_(user.email)) {
    throw new Error("กรุณาตอบแบบสอบถามความสนใจก่อนใช้งานระบบ");
  }
  return user;
}

function getUserSession_(token) {
  var value = String(token || "").trim();
  if (!value) return null;
  var serialized = CacheService.getScriptCache().get("SS_LOGIN_" + value);
  if (!serialized) return null;
  return JSON.parse(serialized);
}

function profileForSession_(sessionUser) {
  var directoryUser = getCachedUsers_().filter(function (user) {
    return user.email.toLowerCase() === sessionUser.email.toLowerCase();
  })[0];
  if (directoryUser) return profileFromDirectory_(directoryUser);
  return {
    prefix: sessionUser.prefix || "",
    name: sessionUser.name || "",
    department: sessionUser.department || "",
    employeeType: sessionUser.employeeType || "",
  };
}

function profileFromDirectory_(user) {
  var department = String(user.department || "").trim();
  var unit = String(user.unit || "").trim();
  var employeeType = String(user.staffGroup || "").trim();
  var candidates = [];
  if (department && unit) candidates.push(department + " : " + unit);
  if (department) candidates.push(department);
  if (unit) candidates.push(unit);
  var validDepartment = candidates.filter(function (candidate) {
    return CONFIG.DEPARTMENTS.indexOf(candidate) !== -1;
  })[0];
  var normalizedEmployeeType = employeeType.replace(/\s+/g, "");
  var matchedEmployeeType = EMPLOYEE_TYPES.filter(function (type) {
    return type.replace(/\s+/g, "") === normalizedEmployeeType;
  })[0];
  return {
    prefix: normalizePrefix_(user.prefixTh),
    name: String(user.fullNameTh || "").trim(),
    department: validDepartment || "",
    employeeType: matchedEmployeeType || employeeType,
  };
}

function normalizePrefix_(value) {
  var prefix = String(value || "").trim();
  if (/^(น\.ส\.?|ms\.?|miss)$/i.test(prefix)) return "นางสาว";
  if (/^(นาย|mr\.?)$/i.test(prefix)) return "นาย";
  if (/^(นาง|mrs\.?)$/i.test(prefix)) return "นาง";
  return ["นาย", "นางสาว", "นาง"].indexOf(prefix) !== -1 ? prefix : "";
}

function saveInterestQuiz(token, selections) {
  var user = requireUserSession_(token, false);
  if (!Array.isArray(selections) || !selections.length) {
    throw new Error("กรุณาเลือกกิจกรรมที่สนใจอย่างน้อย 1 รายการ");
  }
  var interests = selections.map(function (selection) {
    var value = String(selection);
    if (INTEREST_ACTIVITIES.indexOf(value) === -1) {
      throw new Error("พบกิจกรรมที่ไม่ถูกต้อง");
    }
    return value;
  });
  interests = interests.filter(function (activity, index) {
    return interests.indexOf(activity) === index;
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getInterestSheet_(true);
    var lastRow = sheet.getLastRow();
    var existingRow = 0;
    if (lastRow > 1) {
      var emails = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
      for (var i = 0; i < emails.length; i++) {
        if (String(emails[i][0]).trim().toLowerCase() === user.email) {
          existingRow = i + 2;
          break;
        }
      }
    }
    var values = [
      new Date(),
      sheetValue_(user.email),
      sheetValue_(user.name),
      sheetValue_(interests.join(", ")),
    ];
    if (existingRow) {
      sheet.getRange(existingRow, 1, 1, values.length).setValues([values]);
    } else {
      sheet.appendRow(values);
    }
    CacheService.getScriptCache().put("QUIZ_" + user.email, "1", 21600);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function getInterestSheet_(create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(INTEREST_SHEET_NAME);
  if (!sheet && !create) return null;
  if (!sheet) sheet = ss.insertSheet(INTEREST_SHEET_NAME);

  var headers = ["ประทับเวลา", "อีเมล", "ชื่อ-สกุล", "กิจกรรมที่สนใจ"];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    var currentHeaders = sheet
      .getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length))
      .getDisplayValues()[0];
    if (
      !headers.every(function (header, index) {
        return currentHeaders[index] === header;
      })
    ) {
      throw new Error(
        'หัวคอลัมน์ในชีต "' + INTEREST_SHEET_NAME + '" ไม่ถูกต้อง',
      );
    }
  }
  return sheet;
}

function hasInterestAnswer_(email) {
  var cache = CacheService.getScriptCache();
  var cacheKey = "QUIZ_" + email;
  if (cache.get(cacheKey) === "1") return true;

  var sheet = getInterestSheet_(false);
  if (!sheet || sheet.getLastRow() < 2) return false;
  var found = sheet
    .getRange(2, 2, sheet.getLastRow() - 1, 1)
    .getDisplayValues()
    .some(function (row) {
      return String(row[0]).trim().toLowerCase() === String(email).trim().toLowerCase();
    });

  if (found) cache.put(cacheKey, "1", 21600);
  return found;
}

/**
 * ฟังก์ชันอ่านข้อมูลจาก Sheet และเก็บลง Cache (จำไว้ 1 ชั่วโมง)
 * ช่วยรองรับคนใช้งาน 300+ คนได้ลื่นไหลโดยไม่ติดโควตาอ่าน Sheet ช้า
 */
function getCachedUsers_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = "ALL_STAFF_USERS_V3";
  const cachedData = cache.get(cacheKey);

  if (cachedData) {
    return JSON.parse(cachedData);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(USER_SHEET_NAME);
  if (!sheet) {
    throw new Error('ไม่พบแท็บชีตชื่อ "' + USER_SHEET_NAME + '"');
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return []; // ไม่มีข้อมูล (มีแต่หัวตาราง)

  // ดึงข้อมูลตั้งแต่แถวที่ 2 ถึงแถวสุดท้าย จำนวน 10 คอลัมน์ (A-J)
  const data = sheet.getRange(2, 1, lastRow - 1, 10).getValues();

  const userList = data
    .filter((row) => row[4] && row[4].toString().trim() !== "") // กรองเฉพาะแถวที่มีอีเมล
    .map((row) => ({
      fullNameTh: `${row[1] || ""} ${row[2] || ""}`.trim(),
      email: row[4].toString().trim(),
    }));

  // บันทึกลง Cache เป็นเวลา 3600 วินาที (1 ชั่วโมง)
  try {
    cache.put(cacheKey, JSON.stringify(userList), 3600);
  } catch (e) {
    // กรณีข้อมูลใหญ่เกิน 100KB ของ CacheService ให้ข้ามการเก็บ Cache แล้วอ่านตรงปกติ
    console.warn("Cache size limit exceeded, reading directly from sheet.");
  }

  return userList;
}

/**
 * ฟังก์ชันล้าง Cache (กดรันฟังก์ชันนี้ใน Apps Script เมื่อมีการเพิ่ม/แก้ไขรายชื่อใน Sheet)
 */
function clearUserCache() {
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V1");
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V2");
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V3");
  Logger.log("ล้าง Cache รายชื่อเรียบร้อยแล้ว");
}
