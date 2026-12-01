function isoDate_(p, tz, fallback) {
  if (p && p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "yyyy-MM-dd");
  if (p && /^\d{4}-\d{2}-\d{2}$/.test(p.d)) return p.d;
  return Utilities.formatDate(fallback, tz, "yyyy-MM-dd");
}

function minutesOf_(p, tz, fallback) {
  if (!p || p.v instanceof Date) {
    var date = p ? p.v : fallback;
    return (
      Number(Utilities.formatDate(date, tz, "H")) * 60 +
      Number(Utilities.formatDate(date, tz, "m"))
    );
  }
  var match = p.d.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return -1;
  var hour = parseInt(match[1], 10);
  if (/pm|หลังเที่ยง/i.test(p.d) && hour < 12) hour += 12;
  if (/am|ก่อนเที่ยง/i.test(p.d) && hour === 12) hour = 0;
  return hour * 60 + parseInt(match[2], 10);
}

function sheetValue_(value) {
  if (typeof value !== "string") return value;
  return /^\s*[=+\-@]/.test(value) ? "'" + value : value;
}

/* ---------- ตัวช่วยจัดรูปแบบ ---------- */

// ชีตอาจแปลง "000007" เป็นเลข 7 จึงเทียบด้วยค่าตัวเลขไม่รวมศูนย์นำหน้า
function cardKey_(raw) {
  var s = String(raw == null ? "" : raw).trim();
  if (!s) return "";
  return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s.toUpperCase();
}

function cardLabel_(key) {
  if (!/^\d+$/.test(key)) return key;
  var s = key;
  while (s.length < CONFIG.CARD_DIGITS) s = "0" + s;
  return s;
}

function fmtDate_(p, tz, fallback) {
  if (p && p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "MM/dd/yy");
  return p ? p.d : Utilities.formatDate(fallback, tz, "MM/dd/yy");
}

function fmtTime_(p, tz, fallback) {
  if (!p) return Utilities.formatDate(fallback, tz, "HH:mm");
  if (p.v instanceof Date)
    return Utilities.formatDate(p.v, tz, "HH:mm");
  var m = p.d.match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return p.d;
  var h = parseInt(m[1], 10);
  if (/pm|หลังเที่ยง/i.test(p.d) && h < 12) h += 12;
  if (/am|ก่อนเที่ยง/i.test(p.d) && h === 12) h = 0;
  return (h < 10 ? "0" : "") + h + ":" + m[2];
}

function cached_(key, fn) {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var val = fn();
  cache.put(key, JSON.stringify(val), CONFIG.CACHE_SECONDS);
  return val;
}

/* ---------- ตั้งค่า / ตรวจสอบ (รันเองจากเมนู Run) ---------- */
