import { METRICS, readImport, today, rollingWindow, average, duration,
  hhmm, axisTime, segments, domain, validDate } from "./model.js";

const $ = id => document.getElementById(id);
const labels = [["sleep", "Night sleep"], ["awake", "Night awakening"], ["resleep", "Morning resleep"],
  ["linger", "Awake in bed"], ["latency", "Sleep latency"], ["unknown", "Unrecorded"]];
const state = { records: [], days: 7, end: today(), selected: null, metric: "total_sleep_min", editDate: null };
let database;

function el(tag, text, classes) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (classes) node.className = classes;
  return node;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("sleep-time-log-local", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("records", {keyPath: "date"});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("The database is in use in another tab. Close other tabs and retry."));
  });
}

function transaction(mode, work) {
  return new Promise((resolve, reject) => {
    if (!database) return reject(new Error("The local database is not connected."));
    const tx = database.transaction("records", mode);
    let request;
    try { request = work(tx.objectStore("records")); }
    catch (e) { reject(e); return; }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Database transaction aborted."));
  });
}

function status(message, error = false) {
  const box = $("status"); box.hidden = false; box.textContent = message; box.className = error ? "error" : "";
}

async function reload() {
  state.records = (await transaction("readonly", store => store.getAll()))
    .sort((a, b) => b.date.localeCompare(a.date));
  render();
}

function legend() {
  const node = el("div", null, "legend");
  for (const [cls, label] of labels) {
    const item = el("span"); item.append(el("i", null, cls), document.createTextNode(label)); node.append(item);
  }
  return node;
}

function axis(range) {
  const [start, end] = range;
  const row = el("div", null, "axis"), ticks = el("div", null, "ticks");
  const step = Math.max(180, Math.ceil((end - start) / 1440) * 180);
  for (let t = start; t <= end; t += step) {
    const mark = el("span", axisTime(t));
    mark.style.left = 100 * (t - start) / (end - start) + "%";
    mark.style.transform = t === start ? "none" : t + step > end ? "translateX(-100%)" : "translateX(-50%)";
    ticks.append(mark);
  }
  row.append(el("span", "", "date-cell"), ticks, el("span", "", "total-cell"));
  return row;
}

function timeRow(date, record, range, interactive = false) {
  const [start, end] = range, width = end - start;
  const row = el("div", null, "time-row"), track = el("div", null, "track");
  row.append(el("span", date.slice(5).replace("-", "/"), "date-cell"), track,
    el("span", duration(record?.summary.total_sleep_min), "total-cell"));
  if (record) {
    for (const s of segments(record)) {
      const piece = el("div", null, "seg " + s.type);
      piece.style.left = 100 * (s.start - start) / width + "%";
      piece.style.width = s.start === s.end ? "3px" : 100 * (s.end - s.start) / width + "%";
      piece.title = s.label + " " + axisTime(s.start) + "–" + axisTime(s.end);
      piece.setAttribute("aria-label", piece.title);
      track.append(piece);
    }
    if (interactive) {
      row.classList.add("clickable"); row.tabIndex = 0; row.setAttribute("role", "button");
      row.setAttribute("aria-label", "View " + date);
      const choose = () => { state.selected = date; render(); $("daily-timeline").scrollIntoView({block:"nearest"}); };
      row.addEventListener("click", choose);
      row.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } });
    }
  }
  return row;
}

function render() {
  const win = rollingWindow(state.records, state.end, state.days);
  $("record-count").textContent = state.records.length + (state.records.length === 1 ? " day recorded" : " days recorded");
  $("window-end").value = state.end;
  $("window-label").textContent = win[0].date + " to " + state.end;
  for (const button of document.querySelectorAll("[data-days]")) {
    const active = Number(button.dataset.days) === state.days;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  const statBox = $("metrics"); statBox.replaceChildren();
  for (const key of Object.keys(METRICS).slice(0, 6)) {
    const m = average(win, key), card = el("div", null, "stat");
    card.append(el("span", METRICS[key]), el("strong", duration(m.value, key === "awakening_count")),
      el("small", "Daily avg · " + m.count + "/" + state.days + " days available"));
    statBox.append(card);
  }
  const daily = $("daily-timeline"), select = $("daily-select");
  const active = state.records.find(r => r.date === state.selected) ?? state.records[0];
  daily.replaceChildren(); select.replaceChildren(); select.hidden = !active;
  if (active) {
    state.selected = active.date;
    for (const record of state.records) {
      const option = el("option", record.date); option.value = record.date; select.append(option);
    }
    select.value = active.date;
    const facts = el("div", null, "day-facts");
    for (const [key, label] of [["bedtime","Bedtime"], ["sleep_onset","Sleep onset"], ["morning_wake","Morning wake"],
      ["final_wake","Final wake"], ["out_of_bed","Out of bed"]]) {
      const box = el("div"); box.append(el("span", label, "muted"), el("strong", hhmm(active[key]))); facts.append(box);
    }
    const range = domain([active]);
    daily.append(facts, axis(range), timeRow(active.date, active, range), legend());
  } else {
    const empty = el("div", null, "empty");
    empty.append(el("b", "No sleep records yet"), el("p", "Import JSON to view your daily timeline.")); daily.append(empty);
  }
  const multi = $("period-timeline"), range = domain(win.flatMap(x => x.record ? [x.record] : []));
  multi.replaceChildren(axis(range));
  for (const item of win) multi.append(timeRow(item.date, item.record, range, true));
  multi.append(legend());
  const trend = $("trend");
  const max = Math.max(1, ...win.map(x => x.record?.summary[state.metric] ?? 0));
  trend.replaceChildren();
  for (const {date, record} of win) {
    const val = record?.summary[state.metric], row = el("div", null, "trend-row"), track = el("div", null, "bar-track");
    if (val !== null && val !== undefined) {
      const bar = el("div", null, "bar"); bar.style.width = val === 0 ? "3px" : val / max * 100 + "%"; track.append(bar);
    }
    row.append(el("span", date.slice(5).replace("-", "/")), track, el("span", duration(val, state.metric === "awakening_count")));
    trend.append(row);
  }
  renderHistory();
}

function renderHistory() {
  const history = $("history"); history.replaceChildren();
  for (const id of ["export-json", "export-csv", "clear-all"]) $(id).disabled = state.records.length === 0;
  if (!state.records.length) { history.append(el("p", "No saved records.", "empty")); return; }
  const table = el("table"), head = el("thead"), hr = el("tr"), body = el("tbody");
  for (const col of ["Date", "Sleep onset", "Out of bed", "Total sleep", "Awakenings", "Morning resleep", "Awake in bed", "Actions"]) hr.append(el("th", col));
  head.append(hr);
  for (const record of state.records) {
    const row = el("tr");
    const date = el("td"), dateButton = el("button", record.date);
    dateButton.addEventListener("click", () => { state.selected = record.date; render(); });
    date.append(dateButton); row.append(date);
    for (const value of [hhmm(record.sleep_onset), hhmm(record.out_of_bed), duration(record.summary.total_sleep_min),
      duration(record.summary.awakening_count, true), duration(record.summary.morning_resleep_min),
      duration(record.summary.lingering_in_bed_min)]) row.append(el("td", value));
    const actions = el("td"), edit = el("button", "Edit"), del = el("button", "Delete", "danger-text");
    edit.addEventListener("click", () => openEditor(record));
    del.addEventListener("click", async () => {
      if (!confirm("Delete " + record.date + "? This cannot be undone.")) return;
      try { await transaction("readwrite", store => store.delete(record.date)); await reload(); status("Record deleted."); }
      catch (e) { status("Delete failed: " + e.message, true); }
    });
    actions.append(edit, del); row.append(actions); body.append(row);
  }
  table.append(head, body); history.append(table);
}

function openEditor(record = null) {
  state.editDate = record?.date ?? null;
  $("dialog-title").textContent = record ? "Edit " + record.date : "Import sleep records";
  $("json-input").value = record ? JSON.stringify(record, null, 2) : "";
  $("file-input").value = ""; $("form-error").hidden = true;
  $("import-dialog").showModal();
  $("json-input").focus();
}

function formError(message) {
  $("form-error").textContent = message;
  $("form-error").hidden = false;
}

async function save(event) {
  event.preventDefault();
  $("form-error").hidden = true;
  $("save-record").disabled = true;
  try {
    const records = readImport($("json-input").value);
    if (state.editDate && (records.length !== 1 || records[0].date !== state.editDate)) {
      throw new Error("You cannot change the date when editing a single record.");
    }
    const duplicates = records.filter(r => state.records.some(old => old.date === r.date));
    if (!state.editDate && duplicates.length && !confirm("Replace existing records for the following dates?\n" + duplicates.map(r => r.date).join(", "))) return;
    await transaction("readwrite", store => { for (const record of records) store.put(record); });
    state.selected = records[records.length - 1].date;
    const win = rollingWindow([], state.end, state.days);
    if (state.selected > state.end || state.selected < win[0].date) state.end = state.selected;
    await reload();
    $("import-dialog").close();
    status("Saved " + records.length + (records.length === 1 ? " record." : " records."));
  } catch (e) { formError(e.message); }
  finally { $("save-record").disabled = false; }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = el("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCSV() {
  const metricKeys = Object.keys(METRICS), basic = ["date", "bedtime", "sleep_onset", "morning_wake", "final_wake", "out_of_bed"];
  const rows = [[...basic, ...metricKeys, "awakenings", "morning_resleeps"],
    ...state.records.map(r => [...basic.map(k => r[k]), ...metricKeys.map(k => r.summary[k]),
      JSON.stringify(r.awakenings), JSON.stringify(r.morning_resleeps)])];
  const csv = rows.map(row => row.map(v => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(",")).join("\n");
  download("sleep-records.csv", "\uFEFF" + csv, "text/csv;charset=utf-8");
}

async function localText(path) {
  const result = await fetch(path);
  if (!result.ok) throw new Error("Unable to load the local template. Start the static server as described in the README.");
  return result.text();
}

async function init() {
  for (const [key, label] of Object.entries(METRICS)) {
    const option = el("option", label); option.value = key; $("trend-metric").append(option);
  }
  $("trend-metric").value = state.metric;
  $("window-end").value = state.end;
  $("open-import").addEventListener("click", () => openEditor());
  for (const id of ["close-import", "cancel-import"]) $(id).addEventListener("click", () => $("import-dialog").close());
  $("import-form").addEventListener("submit", save);
  $("fill-template").addEventListener("click", async () => {
    try { $("json-input").value = await localText("../template.json"); }
    catch (e) { formError(e.message); }
  });
  $("copy-prompt").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(await localText("../prompt.md")); $("copy-prompt").textContent = "Prompt copied"; }
    catch (e) { formError("Copy failed. Open prompt.md in the repository and copy it manually."); }
  });
  $("file-input").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (file) { try { $("json-input").value = await file.text(); } catch (e) { formError(e.message); } }
  });
  for (const button of document.querySelectorAll("[data-days]")) {
    button.addEventListener("click", () => { state.days = Number(button.dataset.days); render(); });
  }
  $("window-end").addEventListener("change", e => {
    if (validDate(e.target.value)) { state.end = e.target.value; render(); }
    else e.target.value = state.end;
  });
  $("daily-select").addEventListener("change", e => { state.selected = e.target.value; render(); });
  $("trend-metric").addEventListener("change", e => { state.metric = e.target.value; render(); });
  $("export-json").addEventListener("click", () => download("sleep-records.json", JSON.stringify(state.records, null, 2), "application/json"));
  $("export-csv").addEventListener("click", exportCSV);
  $("clear-all").addEventListener("click", async () => {
    if (!confirm("Clear all records? This cannot be undone. Export JSON first if you need a backup.")) return;
    try { await transaction("readwrite", store => store.clear()); state.selected = null; await reload(); status("All records cleared."); }
    catch (e) { status("Delete failed: " + e.message, true); }
  });
  render();
  try { database = await openDatabase(); await reload(); }
  catch (e) { status("Local database unavailable: " + e.message + " Use the local server described in the README.", true); }
}

init();
