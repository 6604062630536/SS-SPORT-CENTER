function slotOf_(minutes) {
  if (minutes >= SLOTS.morning.start && minutes <= SLOTS.morning.end)
    return "morning";
  if (minutes >= SLOTS.afternoon.start && minutes <= SLOTS.afternoon.end)
    return "afternoon";
  return "";
}

function nowInfo_() {
  var tz = CONFIG.TIME_ZONE;
  var currentDate = new Date();
  var formatted = Utilities.formatDate(
    currentDate,
    tz,
    "yyyy-MM-dd HH:mm",
  );
  var parts = formatted.split(" ");
  var timeParts = parts[1].split(":");
  return {
    date: parts[0],
    time: parts[1],
    timezone: tz,
    minutes: Number(timeParts[0]) * 60 + Number(timeParts[1]),
    weekday: Number(Utilities.formatDate(currentDate, tz, "u")),
  };
}

function bookingAvailability_(now) {
  var isWeekday = now.weekday >= 1 && now.weekday <= 5;
  var hours = isWeekday ? BOOKING_HOURS.weekday : BOOKING_HOURS.weekend;
  return {
    open: now.minutes >= hours.start && now.minutes < hours.end,
    openTime: formatMinutes_(hours.start),
    closeTime: formatMinutes_(hours.end),
    schedule: bookingScheduleText_(),
  };
}

function bookingScheduleText_() {
  var weekday = BOOKING_HOURS.weekday;
  var weekend = BOOKING_HOURS.weekend;
  return (
    "จันทร์–ศุกร์ " +
    formatMinutes_(weekday.start) +
    "–" +
    formatMinutes_(weekday.end) +
    " น. และเสาร์–อาทิตย์ " +
    formatMinutes_(weekend.start) +
    "–" +
    formatMinutes_(weekend.end) +
    " น."
  );
}

function assertBookingOpen_(now) {
  var availability = bookingAvailability_(now);
  if (!availability.open)
    throw new Error("ขณะนี้ปิดรับคำขอ " + availability.schedule);
}

function formatMinutes_(minutes) {
  var hour = Math.floor(minutes / 60);
  var minute = minutes % 60;
  return (
    (hour < 10 ? "0" : "") +
    hour +
    ":" +
    (minute < 10 ? "0" : "") +
    minute
  );
}

function slotState_(cardRecs, slot, dateIso, now) {
  var cfg = SLOTS[slot];
  if (!cfg) return "closed";
  if (dateIso === now.date && now.minutes > cfg.end) return "closed";

  var lastInSlot = -1;
  cardRecs.forEach(function (record, index) {
    if (
      record.type === "loan" &&
      record.dateIso === dateIso &&
      slotOf_(record.minutes) === slot
    ) {
      lastInSlot = index;
    }
  });
  if (lastInSlot !== -1) {
    var returned = cardRecs.slice(lastInSlot + 1).some(function (record) {
      return record.type === "return";
    });
    if (!returned) return "busy";
  }

  var latest = cardRecs.length ? cardRecs[cardRecs.length - 1] : null;
  if (latest && latest.type === "loan") {
    if (latest.dateIso < dateIso) return "busy";
    if (latest.dateIso === dateIso && !slotOf_(latest.minutes)) return "busy";
  }
  return "free";
}

/**
 * Returns cached aggregate card counts.
 * @return {Object} Card statistics.
 */
function getStats() {
  return cached_("stats", getStats_);
}

/**
 * Returns current card and time-slot statuses.
 * @return {Object} Card statuses and summary counts.
 */
function getCardStatuses() {
  var latest = getLatestRecords_();
  var recent = getRecentRecords_();
  var now = nowInfo_();
  var byCard = {};
  recent.forEach(function (record) {
    (byCard[record.key] = byCard[record.key] || []).push(record);
  });

  var cards = [];
  var available = 0;
  for (var i = 0; i < CONFIG.TOTAL_CARDS; i++) {
    var key = String(CONFIG.FIRST_CARD_NUMBER + i);
    var last = latest[key] || null;
    var isAvailable = !last || last.type !== "loan";
    if (isAvailable) available++;
    var slots = {};
    Object.keys(SLOTS).forEach(function (slot) {
      slots[slot] = slotState_(byCard[key] || [], slot, now.date, now);
    });
    cards.push({
      card: cardLabel_(key),
      available: isAvailable,
      slots: slots,
      last: last
        ? {
            date: last.date,
            time: last.time,
            type: last.type,
          }
        : null,
    });
  }
  return {
    ok: true,
    date: now.date,
    time: now.time,
    timezone: now.timezone,
    total: CONFIG.TOTAL_CARDS,
    available: available,
    out: CONFIG.TOTAL_CARDS - available,
    cards: cards,
  };
}

/**
 * Returns card statuses for an authenticated session.
 * @param {string} sessionToken Session token.
 * @return {Object} Session, quiz, and card status data.
 */
function getCardStatusesForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false };

  var quizCompleted = hasInterestAnswer_(user.email);
  if (!quizCompleted) return { ok: true, quizCompleted: false };

  var statuses = getCardStatuses();
  return {
    ok: true,
    quizCompleted: true,
    profile: profileForSession_(user),
    bookingAvailability: bookingAvailability_(nowInfo_()),
    date: statuses.date,
    time: statuses.time,
    timezone: statuses.timezone,
    total: statuses.total,
    available: statuses.available,
    out: statuses.out,
    cards: statuses.cards,
  };
}

/**
 * Returns cards the authenticated user can return.
 * @param {string} sessionToken Session token.
 * @return {Object} Returnable cards and session status.
 */
function getReturnableCardsForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false };
  if (!hasInterestAnswer_(user.email)) {
    return { ok: true, quizCompleted: false };
  }
  return {
    ok: true,
    quizCompleted: true,
    profile: profileForSession_(user),
    returnableCards: getReturnableCards_(user.email),
    bookingAvailability: bookingAvailability_(nowInfo_()),
  };
}

/**
 * Returns the authenticated user's loan and return history.
 * @param {string} sessionToken Session token.
 * @return {Object} Booking history and session status.
 */
function getBookingHistoryForSession(sessionToken) {
  var user = getUserSession_(sessionToken);
  if (!user) return { ok: false, quizCompleted: false, records: [] };
  if (!hasInterestAnswer_(user.email)) {
    return { ok: true, quizCompleted: false, records: [] };
  }

  var email = user.email.toLowerCase();
  var records = readRecords_()
    .filter(function (record) {
      return record.email && record.email.toLowerCase() === email;
    })
    .map(function (record) {
      return {
        type: record.type,
        card: record.key ? cardLabel_(record.key) : "",
        date: record.date,
        time: record.time,
        submittedAt: record.submittedAt,
      };
    })
    .reverse();

  return { ok: true, quizCompleted: true, records: records };
}

function getReturnableCards_(email) {
  var latest = {};
  readRecords_({ untilAllCardsFound: true }).forEach(function (record) {
    if (record.key) latest[record.key] = record;
  });
  var normalizedEmail = String(email || "").toLowerCase();
  var cards = [];
  for (var i = 0; i < CONFIG.TOTAL_CARDS; i++) {
    var key = String(CONFIG.FIRST_CARD_NUMBER + i);
    var record = latest[key];
    if (
      record &&
      record.type === "loan" &&
      record.email &&
      record.email.toLowerCase() === normalizedEmail
    ) {
      cards.push(cardLabel_(key));
    }
  }
  return cards;
}

/**
 * Looks up the latest record for a card.
 * @param {string} card Card number.
 * @return {Object} Lookup result.
 */
function lookupCard(card) {
  return lookup_(card);
}

function getStats_() {
  var status = {},
    loose = 0; // loose = รายการที่ไม่มีเลขบัตร
  readRecords_().forEach(function (r) {
    if (r.key) status[r.key] = r.type;
    else loose = Math.max(0, loose + (r.type === "loan" ? 1 : -1));
  });
  var out = loose;
  Object.keys(status).forEach(function (k) {
    if (status[k] === "loan") out++;
  });
  var total = CONFIG.TOTAL_CARDS;
  return {
    ok: true,
    total: total,
    out: out,
    available: Math.max(0, total - out),
  };
}

function lookup_(card) {
  var key = cardKey_(card);
  if (!key) return { ok: false, error: "missing card" };
  var last = getLatestRecords_()[key] || null;
  var label = cardLabel_(key);
  if (!last) return { ok: true, card: label, last: null };
  return {
    ok: true,
    card: label,
    last: {
      type: last.type,
      date: last.date,
      time: last.time,
      activities: last.activities,
      submittedAt: last.submittedAt,
    },
  };
}

/* ---------- อ่านข้อมูลจากชีต ---------- */
