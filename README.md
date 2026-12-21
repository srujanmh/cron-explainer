# Cron Explainer

Type a cron expression, get plain English and the next run times. Works entirely in the browser.

## Features

- Explains standard 5-field cron expressions as you type
- Lists the next 5 runs in your local time zone
- Supports `*`, lists (`1,15`), ranges (`9-17`), steps (`*/5`), month and weekday names, and macros such as `@daily`
- Follows the classic cron rule: when both day-of-month and day-of-week are restricted, either one can match
- Points at the field that is wrong when an expression is invalid
- One-click examples, light and dark themes

## Run it

Open `index.html` in a browser. There is nothing to install or build.

## Tests

Requires Node 18 or newer:

```
node --test
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup |
| `style.css` | Styling |
| `cron.js` | Parser, describer and next-run search (no DOM code) |
| `app.js` | Connects the page to `cron.js` |
| `cron.test.js` | Unit tests |

## Limits

Seconds fields and the Quartz extensions (`L`, `W`, `#`, `?`) are not supported.

## Tech

Vanilla HTML, CSS and JavaScript. Tests use Node's built-in test runner.
