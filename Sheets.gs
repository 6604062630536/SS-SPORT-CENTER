function getSnapshot_() {
  return cached_("snapshot", function () {
    var tz = CONFIG.TIME_ZONE;
    var yesterday = Utilities.formatDate(
      new Date(Date.now() - 86400000),
      tz,
      "yyyy-MM-dd",
    );
    var all = readRecords_({ untilAllCardsFound: true }).filter(function (r) {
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

function invalidateRecordCaches_() {
  var cache = CacheService.getScriptCache();
  cache.remove("stats");
  cache.remove("snapshot");
}
