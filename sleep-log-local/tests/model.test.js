import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { average, readImport, rollingWindow, segments, validateRecord, validDate } from "../dashboard/model.js";

const sample = JSON.parse(readFileSync(new URL("../examples/sample.json", import.meta.url), "utf8"));

test("validates a fictional record and preserves values", () => {
  const record = structuredClone(sample);
  record.summary.total_sleep_min = 123;
  assert.deepEqual(validateRecord(record), record);
  assert.equal(readImport(JSON.stringify(record))[0].summary.total_sleep_min, 123);
});

test("rejects unknown or incomplete fields and invalid dates", () => {
  assert.equal(validDate("2027-02-30"), false);
  assert.throws(() => validateRecord({...sample, extra: "unexpected"}));
  assert.throws(() => validateRecord({...sample, date: null}));
});

test("supports fenced JSON and exported arrays", () => {
  assert.equal(readImport("```json\n" + JSON.stringify(sample) + "\n```").length, 1);
  assert.equal(readImport(JSON.stringify([sample])).length, 1);
  assert.throws(() => readImport(JSON.stringify([sample, sample])));
});

test("calendar windows preserve missing dates and exclude null from averages", () => {
  const second = {...sample, date: "2027-02-02", summary: {...sample.summary, total_sleep_min: null}};
  const third = {...sample, date: "2027-02-03", summary: {...sample.summary, total_sleep_min: 0}};
  const window = rollingWindow([sample, second, third], "2027-02-04", 7);
  assert.equal(window.length, 7);
  assert.equal(window[0].date, "2027-01-29");
  assert.deepEqual(average(window, "total_sleep_min"), {value: 285, count: 2});
});

test("timeline uses supplied categories, with a preceding calendar day", () => {
  const interval = segments(sample);
  assert.deepEqual(interval.map(x => x.type), ["latency", "sleep", "awake", "sleep", "linger", "resleep", "linger"]);
  assert.equal(interval[0].start, -75);
  assert.equal(interval[0].end, -60);
  assert.equal(interval.at(-1).end, 570);
});
