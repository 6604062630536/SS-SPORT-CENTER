/**
 * Saves the authenticated user's activity selections.
 * @param {string} token Session token.
 * @param {Array<string>} selections Selected activity names.
 * @return {Object} Save result.
 */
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
