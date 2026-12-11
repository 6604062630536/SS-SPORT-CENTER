function assertEqual_(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      "FAIL " +
        label +
        ": got " +
        JSON.stringify(actual) +
        ", expected " +
        JSON.stringify(expected),
    );
  }
}

function assertThrows_(fn, message, label) {
  try {
    fn();
  } catch (error) {
    assertEqual_(error.message, message, label);
    return;
  }
  throw new Error("FAIL " + label + ": expected error " + message);
}

/**
 * Runs pure-function regression tests and logs the result.
 * @return {void}
 */
function runAllTests() {
  testCards_();
  testBooking_();
  testLoginEmailNormalization_();
  testAuthProfile_();
  testReminders_();
  testLoanValidation_();
  testRecordScan_();
  testRecordOrdering_();
  testRecordSource_();
  testReturnableCardsUseSnapshot_();
  testUpdateLoanReturnTime_();
  testStats_();
  Logger.log("ALL TESTS PASSED");
}

function testLoginEmailNormalization_() {
  assertEqual_(
    normalizeLoginEmail_(" Staff.Abc "),
    "staff.abc@mahidol.ac.th",
    "login accepts a local part and adds the organization domain",
  );
  assertEqual_(
    normalizeLoginEmail_("STAFF.ABC@MAHIDOL.AC.TH"),
    "staff.abc@mahidol.ac.th",
    "login preserves full email input and normalizes case",
  );
  assertEqual_(
    normalizeLoginEmail_(""),
    "",
    "login leaves empty input empty",
  );
}

function testCards_() {
  assertEqual_(cardKey_("000007"), "7", "cardKey_ strips leading zeros");
  assertEqual_(cardLabel_("7"), "000007", "cardLabel_ pads to 6 digits");
  assertEqual_(slotOf_(360), "morning", "slotOf_ morning start");
  assertEqual_(slotOf_(540), "morning", "slotOf_ morning end");
  assertEqual_(slotOf_(600), "", "slotOf_ gap between slots");
  assertEqual_(slotOf_(1200), "afternoon", "slotOf_ afternoon end");

  var now = { date: "2026-12-01", minutes: 480 };
  var morningLoan = [
    { type: "loan", dateIso: "2026-12-01", minutes: 400 },
  ];
  assertEqual_(
    slotState_(morningLoan, "morning", "2026-12-01", now),
    "busy",
    "morning busy after loan",
  );
  assertEqual_(
    slotState_(morningLoan, "afternoon", "2026-12-01", now),
    "free",
    "afternoon free after morning loan",
  );
  assertEqual_(
    slotState_([], "morning", "2026-12-01", {
      date: "2026-12-01",
      minutes: 600,
    }),
    "closed",
    "morning closed after end",
  );
  assertEqual_(
    slotState_(
      [
        { type: "loan", dateIso: "2026-12-01", minutes: 400 },
        { type: "return", dateIso: "2026-12-01", minutes: 500 },
      ],
      "morning",
      "2026-12-01",
      now,
    ),
    "free",
    "returned card is free",
  );
  assertEqual_(
    slotState_(
      [{ type: "loan", dateIso: "2026-11-30", minutes: 400 }],
      "afternoon",
      "2026-12-01",
      now,
    ),
    "busy",
    "previous day loan remains busy",
  );
}

function testBooking_() {
  assertEqual_(
    bookingAvailability_({ weekday: 1, minutes: 329 }).open,
    false,
    "weekday before opening",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 1, minutes: 330 }).open,
    true,
    "weekday opens at 05:30",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 5, minutes: 1259 }).open,
    true,
    "weekday before closing",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 5, minutes: 1260 }).open,
    false,
    "weekday closes at 21:00",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 6, minutes: 449 }).open,
    false,
    "weekend before opening",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 7, minutes: 450 }).open,
    true,
    "weekend opens at 07:30",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 6, minutes: 1259 }).open,
    true,
    "weekend before closing",
  );
  assertEqual_(
    bookingAvailability_({ weekday: 7, minutes: 1260 }).open,
    false,
    "weekend closes at 21:00",
  );
  assertEqual_(
    bookingScheduleText_(),
    "จันทร์–ศุกร์ 05:30–21:00 น. และเสาร์–อาทิตย์ 07:30–21:00 น.",
    "booking schedule text from config",
  );
  assertThrows_(
    function () {
      assertBookingOpen_({ weekday: 1, minutes: 329 });
    },
    "ขณะนี้ปิดรับคำขอ จันทร์–ศุกร์ 05:30–21:00 น. และเสาร์–อาทิตย์ 07:30–21:00 น.",
    "booking rejected outside opening hours",
  );
}

function testAuthProfile_() {
  assertEqual_(
    profileFromDirectory_({
      prefixTh: "น.ส.",
      fullNameTh: "ทดสอบ ระบบ",
      department: CONFIG.DEPARTMENTS[0],
      staffGroup: "ข้าราชการ",
    }),
    {
      prefix: "นางสาว",
      name: "ทดสอบ ระบบ",
      department: CONFIG.DEPARTMENTS[0],
      employeeType: "ข้าราชการ",
    },
    "directory profile autofill",
  );
  assertEqual_(
    directoryUsersFromRows_([
      [
        "คำนำหน้าชื่อ",
        "ชื่อ",
        "นามสกุล",
        "กลุ่มบุคลากร",
        "อีเมล",
        "คำนำหน้าภาษาอังกฤษ",
        "ชื่อภาษาอังกฤษ",
        "นามสกุลอังกฤษ",
        "ภาควิชา",
        "งาน",
      ],
      [
        "น.ส.",
        "ทดสอบ",
        "ระบบ",
        "ข้าราชการ",
        "test@example.com",
        "Ms.",
        "Test",
        "System",
        CONFIG.DEPARTMENTS[0],
        "",
      ],
    ]),
    [
      {
        prefixTh: "น.ส.",
        fullNameTh: "ทดสอบ ระบบ",
        staffGroup: "ข้าราชการ",
        department: CONFIG.DEPARTMENTS[0],
        unit: "",
        email: "test@example.com",
      },
    ],
    "directory fields mapped by header",
  );
  assertEqual_(
    profileFromDirectory_({
      prefixTh: "นาย",
      fullNameTh: "ทดสอบ",
      department: "ภาควิชาวิศวกรรมคอมพิวเตอร์",
      staffGroup: "ข้าราชการ",
    }).department,
    CONFIG.DEPARTMENTS[0],
    "directory department prefix normalized",
  );
  assertEqual_(
    profileFromDirectory_({
      department: "กลุ่มสาขาวิชาโลจิสติกส์& ระบบขนส่งทางราง",
    }).department,
    CONFIG.DEPARTMENTS[8],
    "directory abbreviated study group normalized",
  );
  assertEqual_(
    profileFromDirectory_({
      department: "ศูนย์เครื่อข่ายวิจัยประยุกต์ทางเทคโนฯ",
    }).department,
    CONFIG.DEPARTMENTS[10],
    "legacy misspelled department maps to corrected option",
  );
  assertEqual_(
    profileFromDirectory_({
      department: "สำนักงานคณบดี",
      unit: "งานทรัพยากรบุคคล",
    }).department,
    CONFIG.DEPARTMENTS.filter(function (option) {
      return option === "สำนักงานคณบดี : งานทรัพยากรบุคคล";
    })[0],
    "directory department and job combined",
  );
  assertEqual_(
    profileFromDirectory_({
      department: "สำนักงานวิจัย นวัตกรรม และบริการวิชาการ",
      unit: "งานบริหารการวิจัยและบริการวิชาการ",
    }).department,
    "สำนักงานวิจัย นวัตกรรม และบริการวิชาการ : งานบริหารการวิจัยและบริการวิชาการ",
    "directory research office alias retained",
  );
  assertEqual_(
    EMPLOYEE_TYPES.indexOf(OTHER_EMPLOYEE_TYPE) !== -1,
    true,
    "combined employee type is available",
  );
  [
    "พนักงานส่วนงาน",
    "ลูกจ้างโครงการ",
    "ลูกจ้างเงินงบประมาณ",
    "ลูกจ้างเงินรายได้",
  ].forEach(function (staffGroup) {
    assertEqual_(
      profileFromDirectory_({ staffGroup: staffGroup }).employeeType,
      OTHER_EMPLOYEE_TYPE,
      "legacy employee type maps to combined option: " + staffGroup,
    );
  });
  assertEqual_(
    EMPLOYEE_TYPES.indexOf("อื่นๆ"),
    -1,
    "other employee type removed",
  );
}

function testReminders_() {
  assertEqual_(
    reminderDateText_("2026-12-11"),
    "11/12/26",
    "reminder date display uses day/month/two-digit year",
  );
  assertEqual_(
    reminderTimeText_("14:32"),
    "14:32",
    "reminder time display uses 24-hour time",
  );
  var emailBody = reminderEmailText_(
    "ทดสอบ",
    "000007",
    "2026-12-11",
    "14:32",
    1,
  );
  assertEqual_(
    emailBody.indexOf("วันที่ยืม: 11/12/26 เวลา: 14:32") !== -1,
    true,
    "plain reminder includes the consistent loan date and time",
  );
  assertEqual_(
    emailBody.indexOf("ติดต่อเพิ่มเติม: 02-889-2138 ต่อ 6076") !== -1 &&
      emailBody.indexOf("พิ้งค์") === -1,
    true,
    "reminder contact omits personal name",
  );
  var htmlEmail = reminderEmailHtml_(
    "ทดสอบ",
    "000007",
    "2026-12-11",
    "14:32",
    1,
  );
  assertEqual_(
    htmlEmail.indexOf("วันที่ยืม: <strong>11/12/26</strong> เวลา: <strong>14:32</strong>") !==
      -1,
    true,
    "HTML reminder includes the same loan date and time",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-07", "08:00"),
    "2026-12-07 09:30",
    "weekday morning return reminder",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-07", "12:00"),
    "2026-12-07 20:30",
    "weekday afternoon return reminder",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-05", "08:00"),
    "2026-12-05 11:30",
    "weekend return reminder",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-05", "12:00"),
    "2026-12-05 20:30",
    "weekend afternoon return reminder",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-06", "08:00"),
    "2026-12-06 11:30",
    "Sunday morning return reminder",
  );
  assertEqual_(
    returnReminderDueAt_("2026-12-06", "14:00"),
    "2026-12-06 20:30",
    "Sunday afternoon return reminder",
  );
  assertEqual_(
    reminderDueHasPassed_(new Date("2026-12-07T02:30:00Z"), "2026-12-07 09:30"),
    false,
    "reminder is not due at deadline",
  );
  assertEqual_(
    reminderDueHasPassed_(new Date("2026-12-07T02:31:00Z"), "2026-12-07 09:30"),
    true,
    "reminder is due after deadline",
  );
  assertEqual_(
    escapeReminderHtml_('<A&B "test">'),
    "&lt;A&amp;B &quot;test&quot;&gt;",
    "reminder email HTML escaping",
  );
}

function testLoanValidation_() {
  assertEqual_(validateLoanTime_(6, 0), 360, "morning start time");
  assertEqual_(validateLoanTime_(9, 0), 540, "morning end time");
  assertEqual_(validateLoanTime_(12, 0), 720, "afternoon start time");
  assertEqual_(validateLoanTime_(20, 0), 1200, "afternoon end time");
  assertThrows_(
    function () {
      validateLoanTime_(9, 5);
    },
    "เวลาให้ยืมได้ระหว่าง 06:00–09:00 หรือ 12:00–20:00 น.",
    "loan time outside slot",
  );
  assertThrows_(
    function () {
      validateLoanTime_(20, 5);
    },
    "เวลาให้ยืมได้ระหว่าง 06:00–09:00 หรือ 12:00–20:00 น.",
    "loan time after afternoon end",
  );

  validatePrefixNameDept_({
    prefix: "นาย",
    name: "ทดสอบ",
    department: CONFIG.DEPARTMENTS[0],
  });
  assertThrows_(
    function () {
      validatePrefixNameDept_({
        prefix: "คุณ",
        name: "ทดสอบ",
        department: CONFIG.DEPARTMENTS[0],
      });
    },
    "กรุณาเลือกคำนำหน้า",
    "invalid prefix",
  );
  assertThrows_(
    function () {
      validatePrefixNameDept_({
        prefix: "นาย",
        name: "",
        department: CONFIG.DEPARTMENTS[0],
      });
    },
    "กรุณากรอกชื่อ-สกุล",
    "missing name",
  );
  assertThrows_(
    function () {
      validatePrefixNameDept_({
        prefix: "นาย",
        name: "ทดสอบ",
        department: "หน่วยงานที่ไม่มีในรายการ",
      });
    },
    "กรุณาเลือกหน่วยงานจากรายการ",
    "department outside list",
  );
  assertThrows_(
    function () {
      validateDateNotPast_("2026-02-30", CONFIG.TIME_ZONE);
    },
    "วันที่ยืมบัตรต้องเป็นวันปัจจุบัน",
    "invalid loan date",
  );
  assertThrows_(
    function () {
      validateDateNotFuture_("2999-01-01", CONFIG.TIME_ZONE);
    },
    "วันที่คืนบัตรไม่ถูกต้อง",
    "future return date",
  );
  assertEqual_(validateCardNumber_("000007"), 7, "first card number");
  assertThrows_(
    function () {
      validateCardNumber_("000012");
    },
    "ไม่พบเลขบัตรสมาชิกนี้",
    "card number above range",
  );
  assertEqual_(
    hasActiveLoanForUser_(
      [
        { key: "7", type: "loan", email: "staff@example.com" },
        { key: "8", type: "loan", email: "other@example.com" },
      ],
      "STAFF@example.com",
    ),
    true,
    "account has one outstanding loan",
  );
  assertEqual_(
    hasActiveLoanForUser_(
      [
        { key: "7", type: "loan", email: "staff@example.com" },
        { key: "7", type: "return", email: "staff@example.com" },
      ],
      "staff@example.com",
    ),
    false,
    "returned card does not block another loan",
  );
  assertEqual_(
    hasActiveLoanForUser_(
      [{ key: "7", type: "loan", email: "other@example.com" }],
      "staff@example.com",
    ),
    false,
    "another account loan does not block this account",
  );
}

function testRecordScan_() {
  assertEqual_(
    requiredCardKeys_(),
    ["7", "8", "9", "10", "11"],
    "required card keys",
  );
  assertEqual_(
    nextChunkRange_(500, 200, 0, 2000),
    { start: 301, end: 500 },
    "first record scan chunk",
  );
  assertEqual_(
    nextChunkRange_(300, 200, 200, 2000),
    { start: 101, end: 300 },
    "second record scan chunk",
  );
  assertEqual_(
    nextChunkRange_(100, 200, 400, 2000),
    { start: 2, end: 100 },
    "final short record scan chunk",
  );
  assertEqual_(
    nextChunkRange_(1, 200, 0, 2000),
    null,
    "record scan without data rows",
  );
  assertEqual_(
    nextChunkRange_(500, 200, 2000, 2000),
    null,
    "record scan at row limit",
  );
  assertEqual_(
    nextChunkRange_(500, 200, 1900, 2000),
    { start: 401, end: 500 },
    "record scan final bounded chunk",
  );
  assertEqual_(
    needMoreRows_(["7", "8"], ["7", "8", "9", "10", "11"], 0, 0),
    true,
    "record scan missing card keys",
  );
  assertEqual_(
    needMoreRows_(["7", "8", "9", "10", "11"], ["7", "8", "9", "10", "11"], 20, 10),
    true,
    "record scan recent coverage needed",
  );
  assertEqual_(
    needMoreRows_(["7", "8", "9", "10", "11"], ["7", "8", "9", "10", "11"], 5, 10),
    false,
    "record scan has card keys and recent coverage",
  );
  assertEqual_(
    needMoreRows_(
      ["7", "8", "9", "10", "11"],
      ["7", "8", "9", "10", "11"],
      Infinity,
      10,
    ),
    true,
    "record scan empty chunk needs older rows",
  );
}

function testRecordOrdering_() {
  var records = [
    { submittedAt: "2026-12-08T02:00:00.000Z", row: 12, type: "return" },
    { submittedAt: "2026-12-08T02:00:00.000Z", row: 10, type: "loan" },
    { submittedAt: "2026-12-08T01:59:59.000Z", row: 20, type: "loan" },
  ];
  records.sort(compareRecordOrder_);
  assertEqual_(
    records.map(function (record) {
      return record.type;
    }),
    ["loan", "loan", "return"],
    "records with matching timestamps use sheet row order",
  );
}

function testRecordSource_() {
  var record = parseRecordRow_(
    ["ขอยืมบัตร", new Date("2026-12-08T02:00:00.000Z"), "000007"],
    {
      purpose: [0],
      timestamp: [1],
      card: [2],
      loanDate: [],
      loanTime: [],
      returnDate: [],
      returnTime: [],
      email: [],
      activities: [],
    },
    CONFIG.TIME_ZONE,
    17,
    CONFIG.REQUEST_SHEET_NAME,
  );
  assertEqual_(
    [record.row, record.sheetName, record.type],
    [17, CONFIG.REQUEST_SHEET_NAME, "loan"],
    "parsed records preserve their source row",
  );
}

function testReturnableCardsUseSnapshot_() {
  var originalReadRecords = readRecords_;
  var originalGetLatestRecords = getLatestRecords_;
  readRecords_ = function () {
    throw new Error("returnable cards should reuse the snapshot");
  };
  getLatestRecords_ = function () {
    return {
      "7": {
        type: "loan",
        email: "staff@example.com",
      },
    };
  };
  try {
    assertEqual_(
      getReturnableCards_("STAFF@example.com"),
      ["000007"],
      "returnable cards reuse the cached latest records",
    );
  } finally {
    readRecords_ = originalReadRecords;
    getLatestRecords_ = originalGetLatestRecords;
  }
}

function testUpdateLoanReturnTime_() {
  var originalGetLoanRequestsSheet = getLoanRequestsSheet_;
  var originalGetReturnReminderColumns = getReturnReminderColumns_;
  var writes = [];
  var sheet = {
    getLastRow: function () {
      return 100;
    },
    getRange: function (row, column) {
      return {
        setValue: function (value) {
          writes.push([row, column, value]);
        },
      };
    },
  };
  getLoanRequestsSheet_ = function () {
    return sheet;
  };
  getReturnReminderColumns_ = function () {
    return { returnTime: 12 };
  };
  try {
    assertEqual_(
      updateLoanReturnTime_(42, "10:00"),
      true,
      "return update targets the known loan row",
    );
    assertEqual_(
      writes,
      [[42, 13, "10:00"]],
      "return update writes one cell without scanning rows",
    );
  } finally {
    getLoanRequestsSheet_ = originalGetLoanRequestsSheet;
    getReturnReminderColumns_ = originalGetReturnReminderColumns;
  }
}

function testStats_() {
  var originalReadRecords = readRecords_;
  var records = [{ key: "7", type: "loan" }];
  for (var i = 0; i < 300; i++) {
    records.push({ key: "8", type: "return" });
  }
  readRecords_ = function (options) {
    return options && options.untilAllCardsFound
      ? records
      : records.slice(-RECORD_SCAN.LEGACY_MAX_ROWS);
  };
  try {
    assertEqual_(
      getStats_().out,
      1,
      "statistics include active loans older than the legacy row limit",
    );
  } finally {
    readRecords_ = originalReadRecords;
  }
}
