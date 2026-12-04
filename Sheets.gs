/**
 * Stores user feedback in the feedback sheet.
 * @param {string} feedback Feedback text.
 * @return {Object} Save status.
 */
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
    "สถานะเตือน",
    "Timestamp แจ้งเตือน",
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

function invalidateRecordCaches_() {
  var cache = CacheService.getScriptCache();
  cache.remove("stats");
  cache.remove("snapshot");
}
