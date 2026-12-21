const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, describe, nextRuns } = require("./cron.js");

const explain = (expression) => describe(parse(expression));
const local = (d) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}`;
const runs = (expression, count, after) => nextRuns(parse(expression), count, after).map(local);

test("describes common schedules", () => {
  assert.equal(explain("* * * * *"), "Every minute.");
  assert.equal(explain("*/5 * * * *"), "Every 5 minutes.");
  assert.equal(explain("@hourly"), "Every hour, on the hour.");
  assert.equal(explain("30 9 * * 1-5"), "At 09:30, on weekdays.");
  assert.equal(explain("@daily"), "At 00:00, every day.");
  assert.equal(explain("15 * * * *"), "At minute 15 of every hour.");
  assert.equal(explain("0 0 1 jan *"), "At 00:00, on day 1 of the month, in January.");
  assert.equal(explain("*/15 9-17 * * *"), "Every 15 minutes during hour 09 through 17.");
});

test("does not claim an even interval when the step does not divide the hour", () => {
  assert.equal(explain("*/25 * * * *"), "At minute 0, 25 and 50 of every hour.");
});

test("parses lists, ranges, steps and names", () => {
  assert.deepEqual(parse("1,5-7,50/5 * * * *").minute.values, [1, 5, 6, 7, 50, 55]);
  assert.deepEqual(parse("* * * mar,DEC *").month.values, [3, 12]);
  assert.deepEqual(parse("* * * * 7").dow.values, [0]);
  assert.deepEqual(parse("* * * * fri-sun").dow.values, [0, 5, 6]);
});

test("rejects invalid input", () => {
  for (const bad of ["", "* * * *", "60 * * * *", "* 24 * * *", "* * 0 * *", "*/0 * * * *",
    "9-5 * * * *", "1,,2 * * * *", "* * * foo *", "1/2/3 * * * *", "@never"]) {
    assert.throws(() => parse(bad), Error, bad);
  }
});

test("reports which field failed", () => {
  assert.throws(() => parse("0 25 * * *"), (e) => e.field === "hour");
});

test("finds the next runs, strictly after the start", () => {
  const start = new Date(2026, 0, 2, 9, 30); // Friday
  assert.deepEqual(runs("30 9 * * 1-5", 2, start), ["2026-1-5 9:30", "2026-1-6 9:30"]);
});

test("day-of-month and day-of-week combine with OR when both are restricted", () => {
  const start = new Date(2026, 0, 1); // Thursday
  assert.deepEqual(runs("0 12 13 * 5", 4, start),
    ["2026-1-2 12:0", "2026-1-9 12:0", "2026-1-13 12:0", "2026-1-16 12:0"]);
});

test("handles leap days and dates that never happen", () => {
  assert.deepEqual(runs("0 12 29 2 *", 2, new Date(2026, 0, 1)), ["2028-2-29 12:0", "2032-2-29 12:0"]);
  assert.deepEqual(runs("0 12 31 2 *", 1, new Date(2026, 0, 1)), []);
});
