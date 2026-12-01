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

  Logger.log("ALL TESTS PASSED");
}
