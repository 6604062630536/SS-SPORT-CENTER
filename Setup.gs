/**
 * Invalidates record caches after a form submission.
 * @return {void}
 */
function onFormSubmit() {
  invalidateRecordCaches_();
}

/**
 * Recreates the spreadsheet form-submit trigger.
 * @return {void}
 */
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "onFormSubmit") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("onFormSubmit")
    .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet())
    .onFormSubmit()
    .create();
  Logger.log("ติดตั้ง trigger เรียบร้อย");
}

/**
 * Logs the detected source-sheet columns and recent records.
 * @return {void}
 */
function checkHeaders() {
  var headers = getSheet_()
    .getRange(1, 1, 1, getSheet_().getLastColumn())
    .getValues()[0];
  var map = mapColumns_(headers);
  Object.keys(map).forEach(function (f) {
    Logger.log(
      f +
        " → " +
        (map[f].length
          ? map[f]
              .map(function (i) {
                return '"' + headers[i] + '"';
              })
              .join(", ")
          : "*** ไม่พบ ***"),
    );
  });
  var recs = readRecords_();
  Logger.log("อ่านได้ " + recs.length + " รายการ; 3 รายการล่าสุด:");
  recs.slice(-3).forEach(function (r) {
    Logger.log(JSON.stringify(r));
  });
  Logger.log("stats: " + JSON.stringify(getStats_()));
}
