function requiredCardKeys_() {
  var keys = [];
  for (var i = 0; i < CONFIG.TOTAL_CARDS; i++) {
    keys.push(String(CONFIG.FIRST_CARD_NUMBER + i));
  }
  return keys;
}

function nextChunkRange_(endRow, chunkRows, scannedRows, maxRows) {
  if (endRow < 2 || scannedRows >= maxRows) return null;
  var rowCount = Math.min(chunkRows, maxRows - scannedRows, endRow - 1);
  return {
    start: endRow - rowCount + 1,
    end: endRow,
  };
}

function needMoreRows_(seenKeys, requiredKeys, oldestSubmittedMs, cutoffMs) {
  var missingKey = requiredKeys.some(function (key) {
    return seenKeys.indexOf(key) === -1;
  });
  if (missingKey) return true;
  return oldestSubmittedMs === Infinity || oldestSubmittedMs > cutoffMs;
}

function readRecords_(options) {
  var sheets = [getSheet_(), getLoanRequestsSheet_(false)].filter(function (s) {
    return s;
  });
  var tz = CONFIG.TIME_ZONE;
  var out = [];
  sheets.forEach(function (sh) {
    out = out.concat(readRecordsFromSheet_(sh, tz, options));
  });
  return out.sort(function (a, b) {
    return compareRecordOrder_(a, b);
  });
}

function compareRecordOrder_(a, b) {
  if (a.submittedAt < b.submittedAt) return -1;
  if (a.submittedAt > b.submittedAt) return 1;
  return a.row - b.row;
}

function parseRecordRow_(v, map, tz, rowNumber, sheetName) {
  var purpose = pick_(v, map.purpose);
  var loanDate = pick_(v, map.loanDate);
  var type = purpose
    ? /คืน/.test(purpose.d)
      ? "return"
      : /ยืม/.test(purpose.d)
        ? "loan"
        : null
    : loanDate
      ? "loan"
      : null;
  if (!type) return null;

  var tsP = pick_(v, map.timestamp);
  var ts = tsP && tsP.v instanceof Date ? tsP.v : new Date();
  var cardP = pick_(v, map.card);
  var emailP = pick_(v, map.email);
  var dateP = type === "loan" ? loanDate : pick_(v, map.returnDate);
  var timeP = pick_(v, type === "loan" ? map.loanTime : map.returnTime);
  var actP = pick_(v, map.activities);

  return {
    row: rowNumber,
    sheetName: sheetName,
    type: type,
    key: cardP ? cardKey_(cardP.d) : "",
    email: emailP ? emailP.d.toLowerCase() : "",
    date: fmtDate_(dateP, tz, ts),
    time: fmtTime_(timeP, tz, ts),
    dateIso: isoDate_(dateP, tz, ts),
    minutes: minutesOf_(timeP, tz, ts),
    activities: actP ? actP.d.split(/\s*,\s*/) : [],
    submittedAt: ts.toISOString(),
  };
}

function readRecordsFromSheet_(sh, tz, options) {
  var lastRow = sh.getLastRow(),
    lastCol = sh.getLastColumn(),
    sheetName = sh.getName();
  if (lastRow < 2) return [];
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = mapColumns_(header);

  if (!options || !options.untilAllCardsFound) {
    var maxRows = (options && options.maxRows) || RECORD_SCAN.LEGACY_MAX_ROWS;
    var startRow = Math.max(2, lastRow - maxRows + 1);
    var body = sh
      .getRange(startRow, 1, lastRow - startRow + 1, lastCol)
      .getValues();
    var out = [];
    for (var r = 0; r < body.length; r++) {
      var record = parseRecordRow_(
        body[r],
        map,
        tz,
        startRow + r,
        sheetName,
      );
      if (record) out.push(record);
    }
    return out;
  }

  var requiredKeys = requiredCardKeys_();
  var seenKeys = [];
  var chunks = [];
  var scannedRows = 0;
  var endRow = lastRow;
  var maxScanRows = options.maxRows || RECORD_SCAN.MAX_ROWS;
  var cutoffMs = Date.now() - RECORD_SCAN.RECENT_MS;
  var range;

  while (
    (range = nextChunkRange_(
      endRow,
      RECORD_SCAN.CHUNK_ROWS,
      scannedRows,
      maxScanRows,
    ))
  ) {
    var chunkBody = sh
      .getRange(range.start, 1, range.end - range.start + 1, lastCol)
      .getValues();
    var chunkRecords = [];
    var firstRecord = null;
    for (var i = 0; i < chunkBody.length; i++) {
      var parsed = parseRecordRow_(
        chunkBody[i],
        map,
        tz,
        range.start + i,
        sheetName,
      );
      if (!parsed) continue;
      if (!firstRecord) firstRecord = parsed;
      chunkRecords.push(parsed);
      if (
        requiredKeys.indexOf(parsed.key) !== -1 &&
        seenKeys.indexOf(parsed.key) === -1
      ) {
        seenKeys.push(parsed.key);
      }
    }

    chunks.push(chunkRecords);
    scannedRows += chunkBody.length;
    var oldestSubmittedMs = firstRecord
      ? new Date(firstRecord.submittedAt).getTime()
      : Infinity;
    if (
      !needMoreRows_(
        seenKeys,
        requiredKeys,
        oldestSubmittedMs,
        cutoffMs,
      )
    ) {
      break;
    }
    endRow = range.start - 1;
  }

  if (scannedRows >= maxScanRows) {
    var missingKeys = requiredKeys.filter(function (key) {
      return seenKeys.indexOf(key) === -1;
    });
    if (missingKeys.length) {
      console.warn(
        'สแกนชีต "' +
          sh.getName() +
          '" ครบเพดาน ' +
          maxScanRows +
          " แถว แต่ยังไม่พบรายการบัตร: " +
          missingKeys.join(", "),
      );
    }
  }

  var records = [];
  for (var chunkIndex = chunks.length - 1; chunkIndex >= 0; chunkIndex--) {
    records = records.concat(chunks[chunkIndex]);
  }
  return records;
}
