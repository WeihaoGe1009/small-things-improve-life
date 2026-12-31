export const METRICS = Object.freeze({
  total_sleep_min: "Total sleep",
  night_sleep_min: "Night sleep",
  awakening_count: "Night awakenings",
  night_awake_min: "Night awake",
  morning_resleep_min: "Morning resleep",
  lingering_in_bed_min: "Awake in bed",
  sleep_latency_min: "Sleep latency",
  time_in_bed_min: "Time in bed"
});

const dailyKeys = ["date", "bedtime", "sleep_onset", "awakenings", "morning_wake",
  "morning_resleeps", "final_wake", "out_of_bed", "summary"];
const timeKeys = ["bedtime", "sleep_onset", "morning_wake", "final_wake", "out_of_bed"];

export function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + "T00:00:00Z")) &&
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
}

// Treat timestamps as local wall-clock values for positioning, not as UTC
// events. Daily durations are supplied in the JSON, never recalculated here.
export function minute(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value) ||
      !validDate(value.slice(0, 10))) return null;
  return Date.parse(value + "Z") / 60000;
}

function keys(value, expected, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(label + " must be a JSON object.");
  }
  if (Object.keys(value).length !== expected.length ||
      expected.some(k => !Object.hasOwn(value, k))) {
    throw new Error(label + " fields do not match the template: " + expected.join(", "));
  }
}

function timestamp(value, label) {
  if (value !== null && minute(value) === null) {
    throw new Error(label + " must be YYYY-MM-DDTHH:mm:ss or null.");
  }
}

function nonnegative(value, label, integer = false) {
  if (value !== null && (typeof value !== "number" || !Number.isFinite(value) ||
      value < 0 || (integer && !Number.isInteger(value)))) {
    throw new Error(label + " must be a non-negative " + (integer ? "integer" : "number") + " or null.");
  }
}

export function validateRecord(record) {
  keys(record, dailyKeys, "Record");
  if (!validDate(record.date)) throw new Error("date must be a valid YYYY-MM-DD date.");
  for (const k of timeKeys) timestamp(record[k], k);
  for (const [name, start, end] of [
    ["awakenings", "wake", "resume"], ["morning_resleeps", "start", "end"]
  ]) {
    if (!Array.isArray(record[name])) throw new Error(name + " must be an array.");
    for (const [i, item] of record[name].entries()) {
      const label = name + "[" + i + "]";
      keys(item, [start, end, "duration_min"], label);
      timestamp(item[start], label + "." + start);
      timestamp(item[end], label + "." + end);
      nonnegative(item.duration_min, label + ".duration_min");
    }
  }
  keys(record.summary, Object.keys(METRICS), "summary");
  for (const [k, v] of Object.entries(record.summary)) {
    nonnegative(v, "summary." + k, k === "awakening_count");
  }
  return record; // preserve all supplied values
}

export function readImport(raw) {
  let value;
  try {
    value = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new Error("Unable to parse JSON. Check the formatting.");
  }
  const records = Array.isArray(value) ? value : [value];
  if (!records.length) throw new Error("The JSON array is empty.");
  const seen = new Set();
  return records.map(record => {
    validateRecord(record);
    if (seen.has(record.date)) throw new Error("Duplicate date in imported data: " + record.date);
    seen.add(record.date);
    return record;
  });
}

export const shiftDate = (date, days) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);

export function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")].join("-");
}

export function rollingWindow(records, end, days) {
  const start = shiftDate(end, 1 - days);
  const byDate = new Map(records.map(r => [r.date, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = shiftDate(start, i);
    return { date, record: byDate.get(date) ?? null };
  });
}

export function average(window, metric) {
  const values = window.map(x => x.record?.summary[metric])
    .filter(v => typeof v === "number" && Number.isFinite(v));
  return { value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    count: values.length };
}

export function duration(value, count = false) {
  if (value === null || value === undefined) return "—";
  if (count) return String(Math.round(value * 10) / 10);
  const n = Math.round(value);
  return n < 60 ? n + "m" : Math.floor(n / 60) + "h " + n % 60 + "m";
}

export const hhmm = time => time ? time.slice(11, 16) : "—";

export function axisTime(value) {
  const m = ((Math.round(value) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}

export function segments(record) {
  const base = minute(record.date + "T00:00:00");
  const result = [];
  const add = (a, b, type, label) => {
    const x = minute(a), y = minute(b);
    // Invalid or missing intervals are not fabricated.
    if (x !== null && y !== null && y >= x) result.push({start: x - base, end: y - base, type, label});
  };
  const aw = [...record.awakenings].sort((a, b) => (minute(a.wake) ?? -Infinity) - (minute(b.wake) ?? -Infinity));
  const rs = [...record.morning_resleeps].sort((a, b) => (minute(a.start) ?? -Infinity) - (minute(b.start) ?? -Infinity));
  add(record.bedtime, record.sleep_onset, "latency", "Sleep latency");
  let cursor = record.sleep_onset;
  for (const event of aw) {
    add(cursor, event.wake, "sleep", "Night sleep");
    add(event.wake, event.resume, "awake", "Night awakening");
    cursor = event.resume;
  }
  const morning = record.morning_wake ?? record.final_wake;
  add(cursor, morning, "sleep", "Night sleep");
  cursor = morning;
  for (const event of rs) {
    add(cursor, event.start, "linger", "Awake in bed");
    add(event.start, event.end, "resleep", "Morning resleep");
    cursor = event.end;
  }
  if (record.final_wake !== null) {
    add(cursor, record.out_of_bed, "linger", "Awake in bed");
  }
  return result;
}

export function domain(records) {
  const all = records.flatMap(segments);
  return [
    Math.min(-360, ...all.map(s => Math.floor(s.start / 180) * 180)),
    Math.max(1080, ...all.map(s => Math.ceil(s.end / 180) * 180))
  ];
}
