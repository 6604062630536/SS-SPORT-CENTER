var RETURN_STATUS_PENDING = "ยังไม่คืน";
var RETURN_REMINDER_FIRST = "เตือนครั้งที่ 1";
var RETURN_REMINDER_SECOND = "เตือนครั้งที่ 2";
var RETURN_REMINDER_TIMESTAMP_HEADER = "Timestamp แจ้งเตือน";
var RETURN_REMINDER_INTERVAL_MS = 24 * 60 * 60 * 1000;

function returnReminderDueAt_(dateValue, timeValue) {
  var date = reminderDateKey_(dateValue);
  var time = reminderTimeMinutes_(timeValue);
  if (!date || time === null) return "";

  var dateParts = date.split("-").map(Number);
  var weekday = new Date(
    Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2]),
  ).getUTCDay();
  var isWeekend = weekday === 0 || weekday === 6;
  var isMorning = time < 12 * 60;
  var dueMinutes = isMorning
    ? isWeekend
      ? 11 * 60 + 30
      : 9 * 60 + 30
    : 20 * 60 + 30;
  return date + " " + formatMinutes_(dueMinutes);
}

function reminderDateKey_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, CONFIG.TIME_ZONE, "yyyy-MM-dd");
  }
  var date = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
}

function reminderTimeMinutes_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return (
      Number(Utilities.formatDate(value, CONFIG.TIME_ZONE, "H")) * 60 +
      Number(Utilities.formatDate(value, CONFIG.TIME_ZONE, "m"))
    );
  }
  var match = String(value || "")
    .trim()
    .match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  var hour = Number(match[1]);
  var minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function reminderDateText_(value) {
  var date = reminderDateKey_(value);
  if (!date) return "";
  var parts = date.split("-");
  return parts[2] + "/" + parts[1] + "/" + parts[0].slice(-2);
}

function reminderTimeText_(value) {
  var minutes = reminderTimeMinutes_(value);
  return minutes === null ? "" : formatMinutes_(minutes);
}

function reminderDueHasPassed_(now, dueAt) {
  if (!dueAt) return false;
  var nowKey = Utilities.formatDate(now, CONFIG.TIME_ZONE, "yyyy-MM-dd HH:mm");
  return nowKey > dueAt;
}

function reminderTimestampDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (value === "" || value == null) return null;
  var date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

function escapeReminderHtml_(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c];
  });
}

function reminderEmailHtml_(name, card, loanDate, loanTime, reminderNumber) {
  var date = escapeReminderHtml_(reminderDateText_(loanDate));
  var time = escapeReminderHtml_(reminderTimeText_(loanTime));
  var displayCard = escapeReminderHtml_(cardLabel_(cardKey_(card)));
  return (
    '<div style="font-family:Arial,sans-serif;line-height:1.7;color:#1b2d51">' +
    "<p>เรียน คุณ" +
    escapeReminderHtml_(name) +
    "</p>" +
    "<p>ขอแจ้งเตือนการคืนบัตร SS SPORT CENTER " +
    "<strong>ครั้งที่ " +
    reminderNumber +
    "</strong></p>" +
    "<p>หมายเลขบัตร: <strong>" +
    displayCard +
    "</strong><br>วันที่ยืม: <strong>" +
    date +
    "</strong> เวลา: <strong>" +
    time +
    "</strong></p>" +
    "<p>กรุณานำบัตรมาคืนที่เคาน์เตอร์ รปภ. อาคาร 1 ชั้น 1 ขอขอบคุณที่ให้ความร่วมมือ</p>" +
    "<p>ติดต่อเพิ่มเติม: 02-889-2138 ต่อ 6076</p>" +
    "<p>ขอแสดงความนับถือ<br>งานทรัพยากรบุคคล<br>คณะวิศวกรรมศาสตร์ มหาวิทยาลัยมหิดล</p>" +
    "</div>"
  );
}

function reminderEmailText_(name, card, loanDate, loanTime, reminderNumber) {
  return (
    "เรียน คุณ" +
    name +
    "\nขอแจ้งเตือนการคืนบัตร SS SPORT CENTER ครั้งที่ " +
    reminderNumber +
    "\nหมายเลขบัตร: " +
    cardLabel_(cardKey_(card)) +
    "\nวันที่ยืม: " +
    reminderDateText_(loanDate) +
    " เวลา: " +
    reminderTimeText_(loanTime) +
    "\nกรุณานำบัตรมาคืนที่เคาน์เตอร์ รปภ. อาคาร 1 ชั้น 1 ขอขอบคุณที่ให้ความร่วมมือ" +
    "\nติดต่อเพิ่มเติม: 02-889-2138 ต่อ 6076" +
    "\nขอแสดงความนับถือ\nงานทรัพยากรบุคคล\nคณะวิศวกรรมศาสตร์ มหาวิทยาลัยมหิดล"
  );
}

function getReturnReminderColumns_(sheet) {
  var headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  var names = {
    purpose: "มีความประสงค์",
    name: "ชื่อ-สกุล",
    loanDate: "วันที่ยืม",
    loanTime: "เวลาที่ขอยืม",
    card: "เลขบัตรประจำตัวสมาชิก SS",
    email: "อีเมลผู้ใช้",
    returnTime: "เวลาที่คืน",
    reminderStatus: "สถานะเตือน",
    reminderTimestamp: RETURN_REMINDER_TIMESTAMP_HEADER,
  };
  var columns = {};
  Object.keys(names).forEach(function (key) {
    columns[key] = headers.indexOf(names[key]);
    if (columns[key] === -1) {
      throw new Error('ไม่พบคอลัมน์ "' + names[key] + '" ในชีตคำขอยืมบัตร');
    }
  });
  return columns;
}

function recordReturnReminderSent_(sheet, row, columns, reminderNumber, now) {
  var status =
    reminderNumber === 1 ? RETURN_REMINDER_FIRST : RETURN_REMINDER_SECOND;
  if (reminderNumber === 2) {
    sheet.getRange(row, columns.reminderStatus + 1).setValue(status);
    return;
  }

  var firstColumn = Math.min(columns.reminderStatus, columns.reminderTimestamp);
  var lastColumn = Math.max(columns.reminderStatus, columns.reminderTimestamp);
  var values = sheet
    .getRange(row, firstColumn + 1, 1, lastColumn - firstColumn + 1)
    .getValues()[0];
  values[columns.reminderStatus - firstColumn] = status;
  values[columns.reminderTimestamp - firstColumn] = now;
  sheet.getRange(row, firstColumn + 1, 1, values.length).setValues([values]);
}

/**
 * Sends overdue card-return reminders and records each successful reminder.
 * @return {void}
 */
function sendReturnReminders() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    console.warn("ข้ามการตรวจเตือนคืนบัตร: มีงานอื่นกำลังทำงานอยู่");
    return;
  }

  try {
    var sheet = getLoanRequestsSheet_(true);
    if (sheet.getLastRow() < 2) return;
    var columns = getReturnReminderColumns_(sheet);
    var rows = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
      .getValues();
    var now = new Date();
    var nowMs = now.getTime();

    rows.forEach(function (row, index) {
      var sheetRow = index + 2;
      if (String(row[columns.purpose] || "").trim() !== "ขอยืมบัตร") return;
      if (
        String(row[columns.returnTime] || "").trim() !== RETURN_STATUS_PENDING
      )
        return;

      var status = String(row[columns.reminderStatus] || "").trim();
      var reminderNumber;
      if (!status) {
        var dueAt = returnReminderDueAt_(
          row[columns.loanDate],
          row[columns.loanTime],
        );
        if (!reminderDueHasPassed_(now, dueAt)) return;
        reminderNumber = 1;
      } else if (status === RETURN_REMINDER_FIRST) {
        var firstReminderAt = reminderTimestampDate_(
          row[columns.reminderTimestamp],
        );
        if (!firstReminderAt) {
          console.error(
            "ไม่ส่งเตือนแถว " +
              sheetRow +
              ": Timestamp แจ้งเตือนครั้งแรกไม่ถูกต้อง",
          );
          return;
        }
        if (nowMs - firstReminderAt.getTime() < RETURN_REMINDER_INTERVAL_MS)
          return;
        reminderNumber = 2;
      } else {
        return;
      }

      var recipient = String(row[columns.email] || "").trim();
      if (!recipient) {
        console.error("ไม่ส่งเตือนแถว " + sheetRow + ": ไม่มีอีเมลผู้ยืม");
        return;
      }

      var name = String(row[columns.name] || "").trim();
      var card = String(row[columns.card] || "").trim();
      var loanDate = row[columns.loanDate];
      var loanTime = row[columns.loanTime];
      var htmlBody = reminderEmailHtml_(
        name,
        card,
        loanDate,
        loanTime,
        reminderNumber,
      );
      var subject =
        "แจ้งเตือนคืนบัตร SS SPORT CENTER (ครั้งที่ " + reminderNumber + ")";
      var body = reminderEmailText_(
        name,
        card,
        loanDate,
        loanTime,
        reminderNumber,
      );

      try {
        MailApp.sendEmail({
          to: recipient,
          subject: subject,
          body: body,
          htmlBody: htmlBody,
        });
        recordReturnReminderSent_(
          sheet,
          sheetRow,
          columns,
          reminderNumber,
          now,
        );
      } catch (error) {
        console.error(
          "ส่ง/บันทึกอีเมลเตือนคืนบัตรแถว " + sheetRow + " ไม่สำเร็จ",
          error,
        );
      }
    });
  } finally {
    lock.releaseLock();
  }
}

function updateLoanReturnTime_(rowNumber, returnTime) {
  var sheet = getLoanRequestsSheet_(false);
  if (!sheet || rowNumber < 2 || rowNumber > sheet.getLastRow()) return false;
  var columns = getReturnReminderColumns_(sheet);
  sheet.getRange(rowNumber, columns.returnTime + 1).setValue(returnTime);
  return true;
}

/**
 * Replaces the existing time-driven reminder trigger with a 15-minute trigger.
 * @return {void}
 */
function installReturnReminderTrigger() {
  getLoanRequestsSheet_(true);
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === "sendReturnReminders") {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger("sendReturnReminders")
    .timeBased()
    .everyMinutes(15)
    .create();
  Logger.log("ติดตั้ง trigger แจ้งเตือนคืนบัตรทุก 15 นาทีเรียบร้อย");
}
