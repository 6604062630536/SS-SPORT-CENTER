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
