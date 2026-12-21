(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const input = $("expression");
  const formatter = new Intl.DateTimeFormat(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  function fromNow(date) {
    const minutes = Math.max(1, Math.round((date - Date.now()) / 60000));
    if (minutes < 60) return `in ${minutes} min`;
    if (minutes < 48 * 60) return `in ${Math.round(minutes / 60)} h`;
    return `in ${Math.round(minutes / 1440)} days`;
  }

  function showFields(cron, badField) {
    const parts = input.value.trim().split(/\s+/);
    $("fields").replaceChildren(...Cron.FIELDS.map((field, i) => {
      const box = document.createElement("div");
      const value = document.createElement("dd");
      const label = document.createElement("dt");
      value.textContent = cron ? cron[field.key].text : parts[i] || "–";
      label.textContent = field.label;
      box.classList.toggle("bad", field.key === badField);
      box.append(label, value);
      return box;
    }));
  }

  function showRuns(dates) {
    $("runs").replaceChildren(...dates.map((date) => {
      const item = document.createElement("li");
      const time = document.createElement("time");
      const relative = document.createElement("span");
      time.dateTime = date.toISOString();
      time.textContent = formatter.format(date);
      relative.textContent = fromNow(date);
      item.append(time, relative);
      return item;
    }));
  }

  function update() {
    const summary = $("summary");
    let cron = null;
    let problem = null;
    try {
      cron = Cron.parse(input.value);
    } catch (error) {
      problem = error;
    }

    showFields(cron, problem && problem.field);
    summary.classList.toggle("error", Boolean(problem));
    input.setAttribute("aria-invalid", String(Boolean(problem)));
    if (problem) {
      summary.textContent = problem.message;
      showRuns([]);
      return;
    }
    const dates = Cron.nextRuns(cron, 5);
    summary.textContent = Cron.describe(cron) +
      (dates.length ? "" : " That date never occurs, so this job will not run.");
    showRuns(dates);
  }

  document.querySelectorAll("[data-cron]").forEach((button) => {
    button.addEventListener("click", () => {
      input.value = button.dataset.cron;
      update();
    });
  });
  input.addEventListener("input", update);
  $("zone").textContent = Intl.DateTimeFormat().resolvedOptions().timeZone;
  update();
  setInterval(update, 30000); // keep the relative times fresh
})();
