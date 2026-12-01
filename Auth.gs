/**
 * Authenticates a staff member by email and creates a session.
 * @param {string} emailInput Email address to authenticate.
 * @return {Object} Login result and session data.
 */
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

/**
 * Checks whether a session token is valid.
 * @param {string} token Session token.
 * @return {Object} Session status and user data.
 */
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
/**
 * Clears cached staff directory data after the source list changes.
 * @return {void}
 */
function clearUserCache() {
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V1");
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V2");
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V3");
  Logger.log("ล้าง Cache รายชื่อเรียบร้อยแล้ว");
}
