function validatePrefixNameDept_(data) {
  if (["นาย", "นางสาว", "นาง"].indexOf(data.prefix) === -1)
    throw new Error("กรุณาเลือกคำนำหน้า");
  if (!data.name || data.name.length > 120)
    throw new Error("กรุณากรอกชื่อ-สกุล");
  if (!data.department || data.department.length > 200)
    throw new Error("กรุณาระบุหน่วยงาน");
  if (CONFIG.DEPARTMENTS.indexOf(data.department) === -1)
    throw new Error("กรุณาเลือกหน่วยงานจากรายการ");
}

function validateDateNotPast_(iso, tz, currentDate) {
  var dateParts = iso.split("-");
  var parsedDate = new Date(
    Date.UTC(
      Number(dateParts[0]),
      Number(dateParts[1]) - 1,
      Number(dateParts[2]),
    ),
  );
  if (
    Utilities.formatDate(parsedDate, "UTC", "yyyy-MM-dd") !== iso ||
    iso !==
      (currentDate || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd"))
  ) {
    throw new Error("วันที่ยืมบัตรต้องเป็นวันปัจจุบัน");
  }
}

function validateDateNotFuture_(iso, tz) {
  var parts = iso.split("-");
  var parsedDate = new Date(
    Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])),
  );
  if (
    Utilities.formatDate(parsedDate, "UTC", "yyyy-MM-dd") !== iso ||
    iso > Utilities.formatDate(new Date(), tz, "yyyy-MM-dd")
  ) {
    throw new Error("วันที่คืนบัตรไม่ถูกต้อง");
  }
}

function validateCardNumber_(card) {
  var cardNumber = Number(card);
  if (
    cardNumber < CONFIG.FIRST_CARD_NUMBER ||
    cardNumber >= CONFIG.FIRST_CARD_NUMBER + CONFIG.TOTAL_CARDS
  ) {
    throw new Error("ไม่พบเลขบัตรสมาชิกนี้");
  }
  return cardNumber;
}

function validateLoanTime_(hour, minute) {
  var minutes = hour * 60 + minute;
  var isAllowed = Object.keys(SLOTS).some(function (slot) {
    return minutes >= SLOTS[slot].start && minutes <= SLOTS[slot].end;
  });
  if (hour > 23 || minute > 59 || !isAllowed) {
    throw new Error("เวลาให้ยืมได้ระหว่าง 06:00–09:00 หรือ 12:00–20:00 น.");
  }
  return minutes;
}

function hasActiveLoanForUser_(records, email) {
  var normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  if (!normalizedEmail) return false;

  var latestByCard = {};
  records.forEach(function (record) {
    if (record.key) latestByCard[record.key] = record;
  });
  return Object.keys(latestByCard).some(function (key) {
    var latest = latestByCard[key];
    return (
      latest.type === "loan" &&
      String(latest.email || "")
        .trim()
        .toLowerCase() === normalizedEmail
    );
  });
}

/**
 * Saves a validated card loan request.
 * @param {Object} data Loan request fields.
 * @param {string} sessionToken Session token.
 * @return {Object} Save result and card label.
 */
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
  validatePrefixNameDept_({
    prefix: prefix,
    name: name,
    department: department,
  });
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
  assertBookingOpen_(now);
  validateDateNotPast_(loanDate, CONFIG.TIME_ZONE, now.date);
  var timeParts = loanTime.split(":");
  var hour = Number(timeParts[0]);
  var minute = Number(timeParts[1]);
  var loanMinutes = validateLoanTime_(hour, minute);
  if (loanMinutes < now.minutes) {
    throw new Error("เวลายืมบัตรต้องไม่เป็นเวลาที่ผ่านมาแล้ว");
  }
  var requestedSlot = slotOf_(loanMinutes);
  validateCardNumber_(card);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var currentNow = nowInfo_();
    assertBookingOpen_(currentNow);
    if (loanDate !== currentNow.date) {
      throw new Error("วันที่ยืมบัตรต้องเป็นวันปัจจุบัน");
    }
    if (loanMinutes < currentNow.minutes) {
      throw new Error("เวลายืมบัตรต้องไม่เป็นเวลาที่ผ่านมาแล้ว");
    }
    var key = cardKey_(card);
    var records = readRecords_({ untilAllCardsFound: true });
    if (hasActiveLoanForUser_(records, user.email)) {
      throw new Error(
        "คุณมีบัตรที่ยังไม่ได้คืนอยู่แล้ว กรุณาคืนบัตรก่อนยืมใบใหม่",
      );
    }
    var cardRecs = records.filter(function (record) {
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
      เวลาที่คืน: "ยังไม่คืน",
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

/**
 * Saves a validated card return request.
 * @param {Object} data Return request fields.
 * @param {string} sessionToken Session token.
 * @return {Object} Save result and card label.
 */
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
  validatePrefixNameDept_({
    prefix: prefix,
    name: name,
    department: department,
  });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate))
    throw new Error("กรุณาเลือกวันที่คืนบัตร");
  if (!/^\d{2}:\d{2}$/.test(returnTime))
    throw new Error("กรุณาเลือกเวลาที่คืนบัตร");
  if (!/^\d{6}$/.test(card)) throw new Error("กรุณาเลือกเลขบัตรสมาชิก");
  validateCardNumber_(card);
  var tz = CONFIG.TIME_ZONE;
  validateDateNotFuture_(returnDate, tz);
  var timeParts = returnTime.split(":");
  if (Number(timeParts[0]) > 23 || Number(timeParts[1]) > 59) {
    throw new Error("เวลาที่คืนบัตรไม่ถูกต้อง");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    assertBookingOpen_(nowInfo_());
    var key = cardKey_(card);
    var latest = null;
    var records = readRecords_({ untilAllCardsFound: true });
    for (var index = records.length - 1; index >= 0; index--) {
      if (records[index].key === key) {
        latest = records[index];
        break;
      }
    }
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
    try {
      if (
        latest.sheetName !== CONFIG.REQUEST_SHEET_NAME ||
        !updateLoanReturnTime_(latest.row, returnTime)
      ) {
        console.warn(
          "ไม่พบแถวคำขอยืมในชีตคำขอยืมบัตรเพื่ออัปเดตเวลาคืนของบัตร " +
            cardLabel_(key),
        );
      }
    } catch (error) {
      console.error("อัปเดตเวลาคืนในแถวคำขอยืมไม่สำเร็จ", error);
    }
    invalidateRecordCaches_();
    return { ok: true, card: cardLabel_(key) };
  } finally {
    lock.releaseLock();
  }
}
