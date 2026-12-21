(function (root) {
  "use strict";

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const short = (names) => names.map((n) => n.slice(0, 3).toLowerCase());

  const FIELDS = [
    { key: "minute", label: "minute", min: 0, max: 59 },
    { key: "hour", label: "hour", min: 0, max: 23 },
    { key: "dom", label: "day of month", min: 1, max: 31 },
    { key: "month", label: "month", min: 1, max: 12, names: short(MONTHS), offset: 1 },
    // 7 is accepted as Sunday and normalised to 0.
    { key: "dow", label: "day of week", min: 0, max: 7, names: short(DAYS), offset: 0 },
  ];

  const MACROS = {
    "@yearly": "0 0 1 1 *",
    "@annually": "0 0 1 1 *",
    "@monthly": "0 0 1 * *",
    "@weekly": "0 0 * * 0",
    "@daily": "0 0 * * *",
    "@midnight": "0 0 * * *",
    "@hourly": "0 * * * *",
  };

  function fail(field, message) {
    const error = new Error(`${field.label}: ${message}`);
    error.field = field.key;
    throw error;
  }

  function toNumber(text, field) {
    const named = field.names ? field.names.indexOf(text.toLowerCase()) : -1;
    if (named !== -1) return named + field.offset;
    if (!/^\d+$/.test(text)) fail(field, `"${text}" is not a valid value`);
    const value = Number(text);
    if (value < field.min || value > field.max) {
      fail(field, `${value} is outside ${field.min}-${field.max}`);
    }
    return value;
  }

  function parseField(text, field) {
    const values = new Set();
    for (const part of text.split(",")) {
      const pieces = part.split("/");
      if (part === "" || pieces.length > 2) fail(field, `cannot read "${text}"`);
      const [range, stepText] = pieces;

      let step = 1;
      if (stepText !== undefined) {
        if (!/^\d+$/.test(stepText) || Number(stepText) === 0) {
          fail(field, "step must be a whole number above 0");
        }
        step = Number(stepText);
      }

      let from;
      let to;
      if (range === "*") {
        from = field.min;
        to = field.key === "dow" ? 6 : field.max;
      } else {
        const ends = range.split("-");
        if (ends.length > 2) fail(field, `cannot read "${range}"`);
        from = toNumber(ends[0], field);
        if (ends.length === 2) {
          to = toNumber(ends[1], field);
          // Allow "fri-sun", where Sunday closes the range.
          if (field.key === "dow" && to === 0 && from > 0) to = 7;
        } else {
          to = stepText === undefined ? from : field.key === "dow" ? 6 : field.max;
          to = Math.max(to, from);
        }
        if (from > to) fail(field, `range "${range}" runs backwards`);
      }

      for (let v = from; v <= to; v += step) {
        values.add(field.key === "dow" ? v % 7 : v);
      }
    }
    return {
      text,
      any: text.startsWith("*"), // how classic cron decides whether a day field is restricted
      values: [...values].sort((a, b) => a - b),
    };
  }

  function parse(expression) {
    let source = expression.trim();
    if (source.startsWith("@")) {
      source = MACROS[source.toLowerCase()];
      if (!source) throw new Error(`Unknown macro "${expression.trim()}"`);
    }
    const parts = source ? source.split(/\s+/) : [];
    if (parts.length !== 5) {
      throw new Error(`Expected 5 fields but found ${parts.length}`);
    }
    const cron = {};
    FIELDS.forEach((field, i) => { cron[field.key] = parseField(parts[i], field); });
    return cron;
  }

  function join(items, word = "and") {
    if (items.length < 2) return items.join("");
    return `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
  }

  // Lists values, folding runs of three or more into "a through b".
  function phrase(values, name) {
    const out = [];
    for (let i = 0; i < values.length;) {
      let j = i;
      while (j + 1 < values.length && values[j + 1] === values[j] + 1) j++;
      if (j - i >= 2) out.push(`${name(values[i])} through ${name(values[j])}`);
      else for (let k = i; k <= j; k++) out.push(name(values[k]));
      i = j + 1;
    }
    return join(out);
  }

  const pad = (n) => String(n).padStart(2, "0");
  const isFull = (field, size) => field.values.length === size;
  const starStep = (field) => (/^\*\/\d+$/.test(field.text) ? Number(field.text.slice(2)) : 0);

  function describeTime(minute, hour) {
    const everyMinute = isFull(minute, 60);
    const everyHour = isFull(hour, 24);

    if (!everyMinute && !everyHour && minute.values.length * hour.values.length <= 6) {
      const times = hour.values.flatMap((h) => minute.values.map((m) => `${pad(h)}:${pad(m)}`));
      return `At ${join(times)}`;
    }

    const step = starStep(minute);
    const even = step && minute.values.length > 1 && 60 % step === 0;
    let text;
    if (everyMinute) text = "Every minute";
    else if (even) text = `Every ${step} minutes`;
    else if (everyHour && minute.values.join() === "0") return "Every hour, on the hour";
    else text = `At minute ${phrase(minute.values, String)}`;

    if (everyHour) return everyMinute || even ? text : `${text} of every hour`;
    return `${text} during hour ${phrase(hour.values, pad)}`;
  }

  function describe(cron) {
    let text = describeTime(cron.minute, cron.hour);
    const allDom = isFull(cron.dom, 31);
    const allDow = isFull(cron.dow, 7);
    const dom = `on day ${phrase(cron.dom.values, String)} of the month`;
    const dow = cron.dow.values.join() === "1,2,3,4,5"
      ? "on weekdays"
      : `on ${phrase(cron.dow.values, (d) => DAYS[d])}`;

    if (cron.dom.any || cron.dow.any) {
      // At least one field starts with "*", so both have to match.
      const limits = [];
      if (!allDom) limits.push(dom);
      if (!allDow) limits.push(dow);
      if (limits.length === 2) text += `, ${dom}, but only ${dow}`;
      else if (limits.length === 1) text += `, ${limits[0]}`;
      else if (text.startsWith("At ") && !text.endsWith("every hour")) text += ", every day";
    } else if (allDom || allDow) {
      text += ", every day";
    } else {
      text += `, ${dom} or ${dow}`;
    }

    if (!isFull(cron.month, 12)) {
      text += `, in ${phrase(cron.month.values, (m) => MONTHS[m - 1])}`;
    }
    return `${text}.`;
  }

  function dayMatches(cron, date) {
    if (!cron.month.values.includes(date.getMonth() + 1)) return false;
    const dom = cron.dom.values.includes(date.getDate());
    const dow = cron.dow.values.includes(date.getDay());
    return cron.dom.any || cron.dow.any ? dom && dow : dom || dow;
  }

  // Returns up to `count` run times strictly after `after`, in local time.
  function nextRuns(cron, count = 5, after = new Date()) {
    const runs = [];
    const day = new Date(after.getFullYear(), after.getMonth(), after.getDate());
    // 40 years covers every leap-day and weekday combination, even across a
    // skipped leap year such as 2100, so an empty search means "never".
    const lastYear = day.getFullYear() + 40;

    while (runs.length < count && day.getFullYear() <= lastYear) {
      if (dayMatches(cron, day)) {
        for (const h of cron.hour.values) {
          for (const m of cron.minute.values) {
            const run = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
            // Skip times that do not exist because clocks moved forward.
            if (run.getHours() !== h || run.getMinutes() !== m) continue;
            if (run > after) runs.push(run);
            if (runs.length === count) return runs;
          }
        }
      }
      day.setDate(day.getDate() + 1);
    }
    return runs;
  }

  const api = { parse, describe, nextRuns, FIELDS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Cron = api;
})(typeof self !== "undefined" ? self : this);
