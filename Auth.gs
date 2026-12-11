/**
 * Authenticates a staff member by email and creates a session.
 * @param {string} emailInput Email address to authenticate.
 * @return {Object} Login result and session data.
 */
function loginUser(emailInput) {
  var email = normalizeLoginEmail_(emailInput);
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

function normalizeLoginEmail_(emailInput) {
  var email = String(emailInput || "")
    .trim()
    .toLowerCase();
  return email && email.indexOf("@") === -1
    ? email + "@mahidol.ac.th"
    : email;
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
  if (department.indexOf("ภาควิชา") === 0) {
    candidates.push("ภาควิชา : " + department.slice("ภาควิชา".length).trim());
  }
  if (department.indexOf("กลุ่มสาขาวิชา") === 0) {
    var groupName = department
      .slice("กลุ่มสาขาวิชา".length)
      .trim()
      .replace(/&\s*/g, "และ");
    if (/ระบบฯ$/.test(groupName)) {
      groupName = groupName.replace(/ระบบฯ$/, "ระบบสารสนเทศ");
    }
    candidates.push("กลุ่มสาขาวิชา : " + groupName);
  }
  if (unit) candidates.push(unit);
  var validDepartment = candidates
    .map(function (candidate) {
      return CONFIG.DEPARTMENTS.filter(function (option) {
        return normalizeDepartment_(candidate) === normalizeDepartment_(option);
      })[0];
    })
    .filter(function (option) {
      return Boolean(option);
    })[0];
  if (!validDepartment && department) {
    var departmentName = normalizeDepartment_(department);
    var matches = CONFIG.DEPARTMENTS.filter(function (option) {
      return normalizeDepartment_(option).split(":").pop() === departmentName;
    });
    if (matches.length === 1) validDepartment = matches[0];
  }
  var normalizedEmployeeType = employeeType.replace(/\s+/g, "");
  var matchedEmployeeType = EMPLOYEE_TYPES.filter(function (type) {
    return type.replace(/\s+/g, "") === normalizedEmployeeType;
  })[0];
  if (
    !matchedEmployeeType &&
    [
      "พนักงานส่วนงาน",
      "ลูกจ้างโครงการ",
      "ลูกจ้างเงินงบประมาณ",
      "ลูกจ้างเงินรายได้",
    ].some(function (type) {
      return type.replace(/\s+/g, "") === normalizedEmployeeType;
    })
  ) {
    matchedEmployeeType = OTHER_EMPLOYEE_TYPE;
  }
  return {
    prefix: normalizePrefix_(user.prefixTh),
    name: String(user.fullNameTh || "").trim(),
    department: validDepartment || "",
    employeeType: matchedEmployeeType || employeeType,
  };
}

function normalizeDepartment_(value) {
  return String(value || "")
    .trim()
    .replace(/\s*:\s*/g, ":")
    .replace(/เครื่อข่าย/g, "เครือข่าย")
    .replace(/\s+/g, " ");
}

function normalizePrefix_(value) {
  var prefix = String(value || "").trim();
  if (/^(น\.ส\.?|ms\.?|miss)$/i.test(prefix)) return "นางสาว";
  if (/^(นาย|mr\.?)$/i.test(prefix)) return "นาย";
  if (/^(นาง|mrs\.?)$/i.test(prefix)) return "นาง";
  return ["นาย", "นางสาว", "นาง"].indexOf(prefix) !== -1 ? prefix : "";
}

function directoryUsersFromRows_(rows) {
  if (!rows.length) return [];
  var headers = rows[0].map(function (header) {
    return String(header || "")
      .trim()
      .replace(/\s+/g, "")
      .toLowerCase();
  });
  function columnIndex(names) {
    var accepted = names.map(function (name) {
      return name.replace(/\s+/g, "").toLowerCase();
    });
    return headers.findIndex(function (header) {
      return accepted.indexOf(header) !== -1;
    });
  }
  var columns = {
    prefix: columnIndex(["คำนำหน้าชื่อ", "คำนำหน้า"]),
    firstName: columnIndex(["ชื่อ"]),
    lastName: columnIndex(["นามสกุล"]),
    staffGroup: columnIndex(["กลุ่มบุคลากร"]),
    email: columnIndex(["อีเมล", "อีเมลผู้ใช้", "Email", "Email Address"]),
    department: columnIndex(["ภาควิชา"]),
    unit: columnIndex(["งาน"]),
  };
  if (columns.email === -1) {
    throw new Error('ไม่พบคอลัมน์ "อีเมล" ในรายชื่อบุคลากร');
  }

  return rows
    .slice(1)
    .filter(function (row) {
      return row[columns.email] && row[columns.email].trim() !== "";
    })
    .map(function (row) {
      return {
        prefixTh: columns.prefix === -1 ? "" : row[columns.prefix],
        fullNameTh:
          (columns.firstName === -1 ? "" : row[columns.firstName]) +
          (columns.lastName === -1 || !row[columns.lastName]
            ? ""
            : " " + row[columns.lastName]),
        staffGroup: columns.staffGroup === -1 ? "" : row[columns.staffGroup],
        department: columns.department === -1 ? "" : row[columns.department],
        unit: columns.unit === -1 ? "" : row[columns.unit],
        email: row[columns.email].trim(),
      };
    });
}

function getCachedUsers_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = "ALL_STAFF_USERS_V4";
  const cachedData = cache.get(cacheKey);

  if (cachedData) {
    return JSON.parse(cachedData);
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(USER_SHEET_NAME);
  if (!sheet) {
    throw new Error('ไม่พบแท็บชีตชื่อ "' + USER_SHEET_NAME + '"');
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return []; // ไม่มีข้อมูล (มีแต่หัวตาราง)

  const lastColumn = sheet.getLastColumn();
  const rows = sheet.getRange(1, 1, lastRow, lastColumn).getDisplayValues();
  const userList = directoryUsersFromRows_(rows);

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
  CacheService.getScriptCache().remove("ALL_STAFF_USERS_V4");
  Logger.log("ล้าง Cache รายชื่อเรียบร้อยแล้ว");
}
