/* ---------- Web app ---------- */

function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function includeTemplate_(filename, vars) {
  var template = HtmlService.createTemplateFromFile(filename);
  Object.keys(vars || {}).forEach(function (key) {
    template[key] = vars[key];
  });
  return template.evaluate().getContent();
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (Object.prototype.hasOwnProperty.call(p, "action")) {
    var out;
    try {
      switch (p.action) {
        case "stats":
          out = getStats();
          break;
        case "cards":
          out = getCardStatuses();
          break;
        case "lookup":
          out = lookupCard(p.card);
          break;
        default:
          out = { ok: false, error: "unknown action" };
      }
    } catch (err) {
      out = { ok: false, error: String(err) };
    }
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(
      ContentService.MimeType.JSON,
    );
  }

  var pages = {
    login: "login",
    index: "index",
    request: "request-form",
    "return-request": "return-form",
    loan: "loan-result",
    return: "return-result",
  };
  var page = pages[p.page] || pages.login;
  var template = HtmlService.createTemplateFromFile(page);
  template.appUrl = ScriptApp.getService().getUrl() || "";
  template.token = String(p.token || "").replace(/[^a-zA-Z0-9\-]/g, "");
  template.departments = CONFIG.DEPARTMENTS;
  template.activities = INTEREST_ACTIVITIES;
  template.demoActivities = DEMO_ACTIVITIES_;
  template.slots = SLOTS;
  template.card = /^\d{1,6}$/.test(String(p.card || ""))
    ? String(p.card)
    : "";
  template.slot =
    p.slot === "morning" || p.slot === "afternoon" ? p.slot : "";
  return template
    .evaluate()
    .addMetaTag(
      "viewport",
      "width=device-width, initial-scale=1, viewport-fit=cover",
    )
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
