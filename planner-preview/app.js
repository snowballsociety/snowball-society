import {
  GOAL,
  MILESTONES,
  CHALLENGES,
  defaults,
  merge,
  cents,
  parseAmount,
  balance,
  money,
  today,
  validDate,
  advance,
  plan,
  forecast,
  cadenceLabel,
  transaction,
  removeTransaction,
  csv,
} from "./core.js?v=20261208q";
import { renderExtras } from "./extras.js?v=20261208q";
const $ = (id) => document.getElementById(id),
  $$ = (s) => [...document.querySelectorAll(s)];
const text = (id, value) => ($(id).textContent = value);
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateLabel = (d) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const sameVersion = (a, b) =>
  a === b || (a && b && Date.parse(a) === Date.parse(b));
const DATA = (e) => "sb1k-data:" + e.toLowerCase(),
  PENDING = (e) => "sb1k-pending:" + e.toLowerCase();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let S = defaults(),
  email = "",
  user = null,
  sb = null,
  demo = false,
  page = "home",
  filter = "all",
  base = null,
  rowExists = false,
  pending = false,
  saving = false,
  revision = 0,
  saveTimer,
  remoteConflict = null,
  authBusy = false,
  loadingUser = false,
  editIndex = null,
  txType = "deposit",
  txChallenge = null,
  confirmAction = null,
  authEmail = "",
  resendUntil = 0,
  toastTimer,
  focusBeforeDialog,
  localAvailable = true;
const safeGet = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
function localWrite() {
  if (demo) return;
  try {
    localStorage.setItem(DATA(email), JSON.stringify(S));
    localStorage.setItem(PENDING(email), JSON.stringify({ base, pending }));
    localAvailable = true;
    return true;
  } catch {
    localAvailable = false;
    syncState("Keep this tab open: browser storage is unavailable.", "warning");
    return false;
  }
}
function toast(message) {
  text("toast", message);
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4000);
}
function openDialog(id) {
  focusBeforeDialog = document.activeElement;
  $(id).showModal();
}
function closeDialog(dialog) {
  dialog.close();
  focusBeforeDialog?.focus();
}
$$("[data-close]").forEach(
  (b) => (b.onclick = () => closeDialog(b.closest("dialog"))),
);
function syncState(message, kind = "saved") {
  text("sync-status", message);
  text("account-save-state", message);
  $("sync-banner").hidden = kind !== "warning";
  text("sync-message", kind === "warning" ? message : "");
}
function celebrate(message) {
  toast(message);
  bounce();
  if (reduced.matches) return;
  const layer = $("celebration");
  layer.replaceChildren();
  for (let i = 0; i < 34; i++) {
    const p = document.createElement("i");
    p.className = "confetti";
    p.style.setProperty("--x", `${(Math.random() - 0.5) * 700}px`);
    p.style.setProperty("--y", `${Math.random() * 450 - 200}px`);
    p.style.setProperty("--r", `${Math.random() * 720}deg`);
    p.style.background = i % 3 ? "#c8f58a" : "#f2f0e8";
    layer.append(p);
  }
  setTimeout(() => layer.replaceChildren(), 1500);
}
function bounce() {
  const el = $("snowball-button");
  el.classList.remove("bounce");
  requestAnimationFrame(() => el.classList.add("bounce"));
  setTimeout(() => el.classList.remove("bounce"), 700);
}
$("snowball-button").onclick = bounce;
function save(next, message) {
  const before = balance(S);
  S = next;
  S.updated = new Date().toISOString();
  revision++;
  pending = !demo;
  localWrite();
  render();
  if (message) toast(message);
  if (balance(S) > before) {
    const crossed = MILESTONES.filter((m) => before < m && balance(S) >= m);
    if (crossed.length)
      celebrate(({10000:"$100 saved. The first snowball is packed.",25000:"$250. A quarter of the way. Keep it rolling.",50000:"$500. Halfway. Most people never get here.",100000:"$1,000. You did it."})[crossed.at(-1)] || `${money(crossed.at(-1))} saved. Look at you go!`);
    else bounce();
  }
  if (demo) {
    syncState("Sample tracker · not saved");
    return;
  }
  syncState("Saving…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
async function flush() {
  if (demo || !pending || !user || saving || remoteConflict) return !pending;
  saving = true;
  const snapshot = structuredClone(S),
    version = revision;
  try {
    const payload = {
      user_id: user.id,
      email,
      data: snapshot,
      updated_at: snapshot.updated,
    };
    let result;
    if (rowExists) {
      let query = sb.from("trackers").update(payload).eq("user_id", user.id);
      query =
        base === null
          ? query.is("updated_at", null)
          : query.eq("updated_at", base);
      result = await query.select("user_id");
    } else result = await sb.from("trackers").insert(payload).select("user_id");
    if (
      (!result.error && Array.isArray(result.data) && !result.data.length) ||
      result.error?.code === "23505"
    ) {
      const latest = await sb
        .from("trackers")
        .select("data,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (latest.error) throw latest.error;
      remoteConflict = latest.data
        ? { ...latest.data, exists: true }
        : { data: defaults(), updated_at: null, exists: false };
      syncState("Sync paused: choose which version to keep.", "warning");
      if (!$("conflict-dialog").open) openDialog("conflict-dialog");
      return false;
    }
    if (result.error) throw result.error;
    base = snapshot.updated;
    rowExists = true;
    if (revision === version) pending = false;
    localWrite();
    syncState(pending ? "Saving…" : "Saved to your account");
    return !pending;
  } catch {
    syncState(
      localAvailable
        ? "Not synced yet. Your changes stay on this device. Retry when you’re connected."
        : "Not saved yet. Keep this tab open and download a copy in Account; browser storage and sync are unavailable.",
      "warning",
    );
    return false;
  } finally {
    saving = false;
    if (pending && !remoteConflict && revision !== version)
      saveTimer = setTimeout(flush, 300);
  }
}
$("retry-sync").onclick = () => {
  if (remoteConflict) {
    if (!$("conflict-dialog").open) openDialog("conflict-dialog");
  } else flush();
};
addEventListener("online", () => {
  if (user && !demo) flush();
});
addEventListener("beforeunload", (event) => {
  if (pending) {
    event.preventDefault();
    event.returnValue = "";
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && pending) flush();
});
addEventListener("storage", (event) => {
  if (user && !demo && event.key === DATA(email) && event.newValue) {
    try {
      const other = JSON.parse(event.newValue);
      if (other.updated !== S.updated) {
        syncState(
          "This tracker changed in another tab. Reload after syncing your changes.",
          "warning",
        );
      }
    } catch {}
  }
});
function download(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportData() {
  download(
    JSON.stringify(
      { email, exported: new Date().toISOString(), tracker: S },
      null,
      2,
    ),
    "snowball-first-1000.json",
    "application/json",
  );
}
$("download-data").onclick = exportData;
$("conflict-download").onclick = exportData;
$("conflict-remote").onclick = () => {
  S = merge(remoteConflict.data);
  base = remoteConflict.updated_at;
  rowExists = remoteConflict.exists !== false;
  pending = false;
  remoteConflict = null;
  revision++;
  localWrite();
  closeDialog($("conflict-dialog"));
  render();
  syncState("Saved to your account");
};
$("conflict-local").onclick = () => {
  base = remoteConflict.updated_at;
  rowExists = remoteConflict.exists !== false;
  remoteConflict = null;
  closeDialog($("conflict-dialog"));
  save(S, "Keeping this device’s version.");
};
$("conflict-dialog").addEventListener("cancel", (e) => e.preventDefault());
function go(name, { focus = false } = {}) {
  if (name === "steps") name = "challenges";
  if (!["start", "home", "log", "plan", "challenges", "account"].includes(name))
    name = window.__needsStart ? "start" : "home";
  page = name;
  $$(".page").forEach((el) => (el.hidden = el.id !== `page-${name}`));
  $$(".navigation button").forEach((b) => {
    if (b.dataset.page === name) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  history.replaceState(null, "", "#" + name);
  if (name === "plan") fillPlan();
  if (name === "log") renderHistory();
  if (name === "challenges") renderChallenges();
  window.scrollTo({ top: 0, behavior: "instant" });
  if (focus) {
    const heading = $(`page-${name}`).querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}
$$("[data-page]").forEach(
  (b) => (b.onclick = () => go(b.dataset.page, { focus: true })),
);
$("account-button").onclick = () => go("account", { focus: true });
function showWorkspace() {
  $("landing").hidden = true;
  $("loading").hidden = true;
  $("workspace").hidden = false;
  $("account-button").hidden = false;
  $("back-home").hidden = true;
  $("demo-banner").hidden = !demo;
  text("account-email", demo ? "Sample tracker" : email);
  $("signout").textContent = demo ? "Leave preview" : "Sign out";
  $("reset-data").disabled = demo;
  render();
  go(location.hash.slice(1));
}
window.__go = (n) => go(n, { focus: false });
window.__deposit = () => openTransaction("deposit");
function leavePreview() {
  demo = false;
  $("workspace").hidden = true;
  location.replace("../");
  $("account-button").hidden = true;
  $("back-home").hidden = false;
  history.replaceState(null, "", location.pathname);
  window.scrollTo(0, 0);
  $("email").focus();
  if (!sb) init();
}
$("preview").onclick = () => {
  demo = true;
  S = merge({
    start: 75,
    setup: true,
    monthly: 108.33,
    savingsPlan: {
      amount: 25,
      cadence: "weekly",
      reason: "A little breathing room",
    },
    log: [
      { m: "This week", date: today(), add: 25, note: "A little on payday" },
      { m: "This week", date: today(), add: 25, note: "Cooked at home" },
    ],
  });
  showWorkspace();
  syncState("Sample tracker · not saved");
};
$("demo-signup").onclick = leavePreview;
function previewAmount() {
  const n = +$("preview-amount").value;
  text("preview-value", `$${n}`);
  text(
    "preview-estimate",
    `$${n} a week. Your first $1,000 in ${Math.ceil(1000 / n)} weeks.`,
  );
  $("setup-amount").value = n;
}
$("preview-amount").oninput = previewAmount;
function render() {
  renderHome();
  try { renderExtras(S, save); } catch (e) { console.error("extras", e); }
  renderHistory();
  renderChallenges();
  if (page === "plan") fillPlan();
  text("account-email", demo ? "Sample tracker" : email);
}
function renderHome() {
  const b = balance(S),
    pct = Math.min(100, Math.max(0, (b / GOAL) * 100)),
    p = plan(S),
    f = forecast(S),
    next = MILESTONES.find((v) => v > b);
  text("balance", money(b));
  text("progress-pct", `${Math.floor(pct)}% there`);
  $("progress-fill").style.width = pct + "%";
  $("progress").setAttribute(
    "aria-valuenow",
    String(Math.min(1000, Math.max(0, b / 100))),
  );
  $("progress").setAttribute(
    "aria-valuetext",
    `${money(b)} saved toward $1,000`,
  );
  text("remaining", b >= GOAL ? "You did it!" : `${money(GOAL - b)} to go`);
  text(
    "next-milestone",
    next ? `Next milestone: ${money(next)}` : "Goal reached",
  );
  $("snowball-size").style.transform =
    `scale(${0.45 + 0.55 * Math.cbrt(pct / 100)})`;
  text(
    "home-title",
    b >= GOAL ? "Your first $1,000. You did that." : "Your snowball.",
  );
  text("home-subtitle", p.reason || "Every little bit adds up.");
  text("pace-amount", money(p.amount));
  text("pace-cadence", `every ${cadenceLabel(p.cadence)}`);
  $("calendar-button").disabled = !p.amount;
  text(
    "milestone-count",
    `${MILESTONES.filter((v) => b >= v).length} of ${MILESTONES.length} reached`,
  );
  $("milestones").innerHTML = MILESTONES.map(
    (v, i) =>
      `<div class="milestone ${b >= v ? "reached" : v === next ? "next" : ""}"><div class="milestone-icon" aria-hidden="true">${b >= v ? "✓" : i === 5 ? "✳" : "✧"}</div><strong>${money(v)}</strong><span class="sr-only">${b >= v ? "Reached" : v === next ? "Up next" : "Ahead"}</span></div>`,
  ).join("");
  text(
    "forecast-title",
    f.count === 0
      ? "Your $1,000 day is here."
      : f.date
        ? f.date.toLocaleDateString("en-US", { month: "long", year: "numeric" })
        : "Set your pace",
  );
  text(
    "forecast-copy",
    f.count === 0
      ? "Your first goal, reached."
      : f.count === null
        ? "Choose an amount to see your forecast."
        : f.date
          ? `${f.count} more deposits at this pace.`
          : "More than 12,000 deposits at this pace.",
  );
  if ($("oh-total")) {
  {
    const el = $("oh-total"), to = b, from = window.__ohLast ?? 0;
    window.__ohLast = to;
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) el.textContent = money(to);
    else {
      const t0 = performance.now(), d = 900;
      const step = (t) => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
        el.textContent = money(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
  }
  let cells = "";
  let nowSet = false;
  for (let i = 0; i < 10; i++) {
    const fill = Math.max(0, Math.min(1, (b / 100 - i * 100) / 100));
    const cls = fill >= 1 ? "full" : !nowSet ? ((nowSet = true), "now") : "";
    cells += `<div class="${cls}" style="--i:${i}"><b style="width:${fill * 100}%"></b><i aria-hidden="true">❄</i><span>$${(i + 1) * 100}</span></div>`;
  }
  $("oh-cells").innerHTML = cells;
  const NAMES = ["Snowflake", "Flurry", "Snowball", "Rolling", "Snowdrift", "Snowbank", "Blizzard", "Glacier", "Avalanche", "Snow legend"];
  const dollars = Math.max(0, b / 100);
  const lvl = Math.min(10, Math.floor(dollars / 100) + 1);
  text("oh-level", `${lvl} · ${NAMES[lvl - 1]}`);
  text("oh-level-s", lvl >= 10 ? "Max level" : `$${Math.ceil(lvl * 100 - dollars)} to level ${lvl + 1}`);
  $("oh-xp").style.width = (lvl >= 10 ? 100 : (dollars % 100)) + "%";
  const weeks = new Set(
    S.log
      .filter((r) => cents(r.add) > 0 && r.date)
      .map((r) => {
        const d = new Date(r.date + "T12:00:00");
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        return d.toISOString().slice(0, 10);
      }),
  );
  let streak = 0;
  const wk = new Date();
  wk.setHours(12, 0, 0, 0);
  wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7));
  if (!weeks.has(wk.toISOString().slice(0, 10))) wk.setDate(wk.getDate() - 7);
  while (weeks.has(wk.toISOString().slice(0, 10))) {
    streak++;
    wk.setDate(wk.getDate() - 7);
  }
  text("oh-streak", `${streak} ${streak === 1 ? "week" : "weeks"} 🔥`);
  text("oh-streak-s", streak ? "Save this week to keep it going" : "Save this week to start one");
  const BADGES = [[10, "First $10", "❄"], [100, "$100 club", "★"], [250, "Quarter way", "◆"], [500, "Halfway", "▲"], [750, "Almost there", "⚡"], [1000, "First $1,000", "♛"]];
  const got = BADGES.filter((x) => dollars >= x[0]);
  text("oh-bcount", `${got.length} of ${BADGES.length}`);
  const nb = BADGES.find((x) => dollars < x[0]);
  text("oh-bnext", nb ? `Next: ${nb[1]}` : "All badges earned");
  $("oh-badges").innerHTML = BADGES.map((x) => `<span class="oh-badge ${dollars >= x[0] ? "on" : ""}"><i aria-hidden="true">${x[2]}</i>${x[1]}</span>`).join("");
  $("oh-note").innerHTML =
    b >= GOAL
      ? "<b>You made it.</b> Your first $1,000 is saved."
      : f.date
        ? `<b>${money(GOAL - b)} to go.</b> At your pace, you're there by <b>${f.date.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>.`
        : `<b>${money(GOAL - b)} to go.</b> Set your pace in My plan.`;
  }
  renderBoost();
}
function renderBoost() {
  const extra = +$("boost").value * 100,
    p = plan(S),
    f = forecast(S),
    boosted = forecast(S, new Date(), extra);
  text("boost-label", money(extra));
  text("boost-cadence", cadenceLabel(p.cadence));
  text(
    "boost-result",
    !boosted.remaining
      ? "You’ve already reached $1,000. Keep building at your own pace."
      : !extra
        ? "Your current plan, just as it is."
        : boosted.count === null
          ? "Choose a savings amount to see your path."
          : f.count === null
            ? `At ${money(extra)} every ${cadenceLabel(p.cadence)}, you’d need ${boosted.count} deposits.`
            : `That’s ${Math.max(0, f.count - boosted.count)} fewer deposits to reach your goal. ${boosted.date ? "You could arrive by " + dateLabel(boosted.date) + "." : ""}`,
  );
}
$("boost").oninput = renderBoost;
function renderHistory() {
  text("history-balance", money(balance(S)));
  text(
    "history-deposits",
    money(S.log.reduce((n, r) => n + Math.max(0, cents(r.add)), 0)),
  );
  text(
    "history-withdrawals",
    money(-S.log.reduce((n, r) => n + Math.min(0, cents(r.add)), 0)),
  );
  let html = "";
  if (filter === "all" && cents(S.start) !== 0)
    html = `<div class="transaction-row"><span class="tx-icon">◷</span><div><strong>Saved before starting</strong><p>Your original starting balance</p></div><span class="tx-amount">${money(cents(S.start))}</span><button class="text-button" id="edit-start">Edit</button></div>`;
  const rows = S.log
    .map((r, index) => ({ r, index }))
    .filter(
      ({ r }) =>
        filter === "all" ||
        (filter === "deposit" ? cents(r.add) > 0 : cents(r.add) < 0),
    )
    .reverse();
  html += rows
    .map(({ r, index }) => {
      const amount = cents(r.add);
      return `<div class="transaction-row ${amount < 0 ? "withdrawal" : ""}"><span class="tx-icon" aria-hidden="true">${amount < 0 ? "↗" : "＋"}</span><div><strong>${escape(r.note || (amount < 0 ? "Withdrawal" : amount ? "Savings deposit" : "Empty legacy entry"))}</strong><p>${escape(validDate(r.date || "") ? dateLabel(new Date(r.date + "T12:00:00")) : r.m || "Original entry")}${r.challenge ? " · Challenge win" : ""}</p></div><span class="tx-amount ${amount > 0 ? "lime-text" : ""}">${amount > 0 ? "+" : ""}${money(amount)}</span><button class="text-button" data-edit="${index}" aria-label="Edit ${escape(r.note || r.m || "entry")}">Edit ↗</button></div>`;
    })
    .join("");
  $("transaction-list").innerHTML =
    html ||
    '<div class="empty-state"><h2>Your story starts with one small win.</h2><p>No ' +
      (filter === "withdrawal"
        ? "withdrawals"
        : filter === "deposit"
          ? "deposits"
          : "transactions") +
      ' yet. When you put money aside, log it here.</p><button class="button" id="empty-add">Log my first saving ↗</button></div>';
  $$("[data-edit]").forEach(
    (b) => (b.onclick = () => openTransaction("deposit", +b.dataset.edit)),
  );
  if ($("edit-start"))
    $("edit-start").onclick = () => go("plan", { focus: true });
  if ($("empty-add")) $("empty-add").onclick = () => openTransaction();
}
$$("[data-filter]").forEach(
  (b) =>
    (b.onclick = () => {
      filter = b.dataset.filter;
      $$("[data-filter]").forEach((x) =>
        x.setAttribute("aria-pressed", String(x === b)),
      );
      renderHistory();
    }),
);
$("export-csv").onclick = () =>
  download(csv(S), "snowball-savings.csv", "text/csv;charset=utf-8");
function openTransaction(type = "deposit", index = null, challenge = null) {
  editIndex = index;
  txChallenge = challenge;
  const r = index === null ? null : S.log[index];
  txType = r ? (cents(r.add) < 0 ? "withdrawal" : "deposit") : type;
  $("transaction-form").reset();
  $("transaction-amount").value = r
    ? Math.abs(Number(r.add) || 0)
    : challenge
      ? CHALLENGES.find((c) => c.id === challenge).amount
      : "";
  $("transaction-date").value = validDate(r?.date || "") ? r.date : today();
  $("transaction-date").max = today();
  $("transaction-note").value =
    r?.note ||
    (challenge ? CHALLENGES.find((c) => c.id === challenge).title : "");
  $("legacy-note").hidden = !r || !!r.date;
  text(
    "legacy-note",
    r
      ? `Original label “${r.m || "unlabelled"}” is kept in your data. Choose a date for this entry when saving.`
      : "",
  );
  text("transaction-error", "");
  $("delete-transaction").hidden = index === null;
  updateType();
  openDialog("transaction-dialog");
  $("transaction-amount").focus();
}
function updateType() {
  const withdraw = txType === "withdrawal";
  $$("[data-type]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.type === txType)),
  );
  text(
    "transaction-title",
    editIndex !== null
      ? "Edit entry."
      : withdraw
        ? "Record a withdrawal."
        : "Add savings.",
  );
  text(
    "transaction-description",
    withdraw
      ? "Log money you’ve taken out of savings."
      : "Log money you’ve already put aside.",
  );
  text(
    "transaction-submit",
    editIndex !== null
      ? "Save changes ↗"
      : withdraw
        ? "Record withdrawal ↗"
        : "Add savings ↗",
  );
}
$$("[data-type]").forEach(
  (b) =>
    (b.onclick = () => {
      txType = b.dataset.type;
      updateType();
    }),
);
$$("[data-amount]").forEach(
  (b) =>
    (b.onclick = () => {
      $("transaction-amount").value = b.dataset.amount;
      $("transaction-amount").focus();
    }),
);
$$("[data-transaction]").forEach(
  (b) => (b.onclick = () => openTransaction(b.dataset.transaction)),
);
$("transaction-form").onsubmit = (e) => {
  e.preventDefault();
  try {
    const next = transaction(S, {
      index: editIndex,
      type: txType,
      amount: $("transaction-amount").value,
      date: $("transaction-date").value,
      note: $("transaction-note").value,
      challenge: txType === "deposit" ? txChallenge : null,
    });
    const message =
      editIndex !== null
        ? "Entry updated. "
        : txType === "withdrawal"
          ? "Withdrawal recorded. You’re still moving forward."
          : `${money(parseAmount($("transaction-amount").value))} saved. Nice work.`;
    closeDialog($("transaction-dialog"));
    save(next, message);
  } catch (error) {
    text("transaction-error", error.message);
  }
};
function confirm(title, copy, label, action) {
  text("confirm-title", title);
  text("confirm-copy", copy);
  text("confirm-yes", label);
  text("confirm-error", "");
  confirmAction = action;
  openDialog("confirm-dialog");
}
$("confirm-yes").onclick = async () => {
  try {
    await confirmAction();
    closeDialog($("confirm-dialog"));
  } catch (error) {
    text("confirm-error", error.message);
  }
};
$("delete-transaction").onclick = () =>
  confirm(
    "Delete this entry?",
    "This changes your savings total. The rest of your history stays exactly as it is.",
    "Delete entry",
    () => {
      const next = removeTransaction(S, editIndex);
      $("transaction-dialog").close();
      save(next, "Entry deleted.");
    },
  );
function fillPlan() {
  const p = plan(S);
  $("plan-amount").value = p.amount / 100;
  $("plan-cadence").value = p.cadence;
  $("plan-start").value = S.start;
  $("plan-reason").value = p.reason || "A little breathing room";
  estimate("plan");
}
function readPlan(prefix) {
  const amount = parseAmount($(prefix + "-amount").value, { zero: true }),
    start = parseAmount($(prefix + "-start").value, { zero: true }),
    cadence = $(prefix + "-cadence").value;
  const next = merge(S);
  next.start = start / 100;
  if (balance(next) < 0)
    throw new Error(
      "This starting balance would make your savings negative. Check your withdrawals first.",
    );
  next.savingsPlan = {
    ...S.savingsPlan,
    amount: amount / 100,
    cadence,
    reason: $(prefix + "-reason").value.trim() || "A little breathing room",
  };
  next.monthly =
    Math.round(
      (amount / 100) *
        (cadence === "weekly"
          ? 52 / 12
          : cadence === "fortnightly"
            ? 26 / 12
            : 1) *
        100,
    ) / 100;
  next.setup = true;
  return next;
}
function estimate(prefix) {
  try {
    const next = readPlan(prefix),
      p = plan(next),
      f = forecast(next);
    const message = !f.remaining
      ? "You already have your first $1,000. Let’s keep the habit going."
      : !p.amount
        ? "Start at $0. Add an amount whenever you’re ready."
        : f.date
          ? `${money(p.amount)} every ${cadenceLabel(p.cadence)}. ${f.count} deposits could get you to $1,000 by ${dateLabel(f.date)}.`
          : "A tiny start is still a start. You can increase your pace anytime.";
    text(prefix === "plan" ? "plan-preview" : "setup-estimate", message);
  } catch {
    text(
      prefix === "plan" ? "plan-preview" : "setup-estimate",
      "Use a positive amount or $0, with up to two decimal places.",
    );
  }
}
for (const prefix of ["plan", "setup"]) {
  ["amount", "cadence", "start"].forEach((k) =>
    $(prefix + "-" + k).addEventListener("input", () => estimate(prefix)),
  );
  $(prefix + "-form").onsubmit = (e) => {
    e.preventDefault();
    try {
      const next = readPlan(prefix);
      text(prefix + "-error", "");
      if (prefix === "setup") closeDialog($("onboarding"));
      save(
        next,
        prefix === "setup"
          ? "Your snowball has a plan. Let’s start small."
          : "Your plan is updated. Make it work for you.",
      );
    } catch (error) {
      text(prefix + "-error", error.message);
    }
  };
}
$("setup-skip").onclick = () => {
  closeDialog($("onboarding"));
  save(
    {
      ...S,
      setup: true,
      monthly: 0,
      savingsPlan: {
        amount: 0,
        cadence: "weekly",
        reason: "A little breathing room",
      },
    },
    "Start where you are. Find your pace anytime.",
  );
};
$("onboarding").addEventListener("cancel", (e) => e.preventDefault());
function renderChallenges() {
  const tried = CHALLENGES.filter((c) =>
    S.log.some((r) => r.challenge === c.id && cents(r.add) > 0),
  );
  text("challenge-count", `${tried.length} of ${CHALLENGES.length} tried`);
  $("challenge-list").innerHTML = CHALLENGES.map((c) => {
    const count = S.log.filter(
      (r) => r.challenge === c.id && cents(r.add) > 0,
    ).length;
    return `<article class="card challenge-card"><span class="challenge-symbol" aria-hidden="true">${c.icon}</span><div class="eyebrow">${c.tag}</div><h2>${c.title}</h2><p>${c.description}</p><button class="button secondary" data-challenge="${c.id}">${count ? "Try it again" : "I did this · log my saving"} ↗</button><p class="challenge-state">${count ? `✓ ${count} savings win${count === 1 ? "" : "s"} logged` : "Suggested amount only. Log what you really saved."}</p></article>`;
  }).join("");
  $$("[data-challenge]").forEach(
    (b) =>
      (b.onclick = () => openTransaction("deposit", null, b.dataset.challenge)),
  );
}
$("calendar-button").onclick = () => {
  const p = plan(S),
    d = advance(new Date(), p.cadence),
    start = today(d).replaceAll("-", ""),
    end = today(
      new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1),
    ).replaceAll("-", "");
  const interval = p.cadence === "fortnightly" ? 2 : 1,
    frequency = p.cadence === "monthly" ? "MONTHLY" : "WEEKLY";
  download(
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Snowball Society//First 1000//EN",
      "BEGIN:VEVENT",
      `UID:${crypto.randomUUID()}@snowballsociety.com`,
      `DTSTAMP:${new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, "")}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `RRULE:FREQ=${frequency};INTERVAL=${interval}`,
      `SUMMARY:A little savings check-in - ${money(p.amount)}`,
      "DESCRIPTION:Put aside what feels comfortable. Then log it in your Snowball Society tracker.",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    "snowball-check-in.ics",
    "text/calendar",
  );
  toast("Open the calendar file to add your reminder.");
};
$("reset-data").onclick = () =>
  confirm(
    "Start your tracker over?",
    "This clears all saved numbers and history in your account. Download a copy before continuing. This cannot be undone.",
    "Reset tracker",
    async () => {
      if (demo) return;
      save(
        { ...defaults(), setup: true, monthly: 0 },
        "Tracker reset. Here’s to a fresh start.",
      );
      go("home");
    },
  );
$("signout").onclick = async () => {
  if (demo) {
    leavePreview();
    return;
  }
  if (pending) {
    const ok = await flush();
    if (!ok) {
      toast(
        "Sync your changes before signing out. You can download a copy in Account.",
      );
      return;
    }
  }
  try {
    const result = await sb.auth.signOut();
    if (result.error) throw result.error;
    try {
      localStorage.removeItem("sb1k-session");
    } catch {}
    user = null;
    S = defaults();
    $("workspace").hidden = true;
    location.replace("../");
    $("account-button").hidden = true;
    $("back-home").hidden = false;
    history.replaceState(null, "", location.pathname);
    toast("Signed out. Your snowball will be here.");
  } catch {
    toast("Couldn’t sign out. Please try again.");
  }
};
async function sendCode(resend = false) {
  if (authBusy) return;
  if (!sb) {
    text(
      "signin-error",
      "We couldn’t connect to sign-in. Check your connection and reload. Your existing savings are safe.",
    );
    return;
  }
  if (resend && Date.now() < resendUntil) return;
  authBusy = true;
  const button = resend ? $("resend") : $("signin-submit");
  button.disabled = true;
  text("signin-error", "");
  text("code-error", "");
  try {
    const result = await sb.auth.signInWithOtp({
      email: authEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: location.origin + location.pathname,
      },
    });
    if (result.error) throw result.error;
    $("signin").hidden = true;
    $("sent").hidden = false;
    text("sent-to", authEmail);
    resendUntil = Date.now() + 60000;
    updateResend();
    $("code").focus();
  } catch {
    text(
      resend ? "code-error" : "signin-error",
      "We couldn’t send your code. Wait a minute and try again.",
    );
  } finally {
    authBusy = false;
    button.disabled = false;
    updateResend();
  }
}
$("signin").onsubmit = (e) => {
  e.preventDefault();
  if (e.target.elements.company.value) return;
  authEmail = $("email").value.trim().toLowerCase();
  sendCode();
};
$("resend").onclick = () => sendCode(true);
function updateResend() {
  const remaining = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000));
  $("resend").disabled = remaining > 0 || authBusy;
  text("resend", remaining ? `Resend in ${remaining}s` : "Resend code");
}
setInterval(() => {
  if (!$("sent").hidden) updateResend();
}, 1000);
$("change-email").onclick = () => {
  $("sent").hidden = true;
  $("signin").hidden = false;
  $("code").value = "";
  text("code-error", "");
  $("email").focus();
};
$("codeform").onsubmit = async (e) => {
  e.preventDefault();
  if (authBusy || !sb) return;
  authBusy = true;
  $("code-submit").disabled = true;
  text("code-error", "");
  try {
    const result = await sb.auth.verifyOtp({
      email: authEmail,
      token: $("code").value.trim(),
      type: "email",
    });
    if (result.error) throw result.error;
    if (result.data?.user && !user) {
      user = result.data.user;
      await pull();
    }
  } catch {
    text("code-error", "That code didn’t work. Check it or request a new one.");
  } finally {
    authBusy = false;
    $("code-submit").disabled = false;
  }
};
async function pull() {
  if (loadingUser || !user) return;
  loadingUser = true;
  demo = false;
  email = user.email.toLowerCase();
  $("landing").hidden = true;
  $("workspace").hidden = true;
  $("loading").hidden = false;
  $("retry-load").hidden = true;
  text("loading-copy", "Bringing your savings home.");
  try {
    const result = await sb
      .from("trackers")
      .select("data,updated_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (result.error) throw result.error;
    const remote = result.data;
    let local = null,
      meta = null;
    try {
      local = JSON.parse(safeGet(DATA(email)) || "null");
      meta = JSON.parse(safeGet(PENDING(email)) || "null");
    } catch {}
    base = remote?.updated_at || null;
    rowExists = !!remote;
    pending = false;
    remoteConflict = null;
    S = merge(remote?.data || local);
    if (
      local &&
      (meta?.pending ||
        (!meta &&
          local.updated &&
          remote?.data &&
          local.updated > remote.data.updated))
    ) {
      S = merge(local);
      pending = true;
      if (
        remote &&
        !sameVersion(base, meta?.base) &&
        remote.data?.updated !== local.updated
      )
        remoteConflict = remote;
      else if (remote?.data?.updated === local.updated) pending = false;
    } else if (!remote && local) {
      pending = true;
    }
    try {
      localStorage.setItem("sb1k-session", email);
    } catch {}
    showWorkspace();
    syncState(pending ? "Changes waiting to sync" : "Saved to your account");
    if (remoteConflict) openDialog("conflict-dialog");
    else if (pending) flush();
    if (!remoteConflict && !S.setup && !cents(S.start) && !S.log.length) {
      $("setup-start").value = 0;
      estimate("setup");
      openDialog("onboarding");
    }
  } catch (e) {
    console.error("tracker load failed", e);
    text(
      "loading-copy",
      "We couldn’t load your saved tracker. Please retry when connected. We haven’t changed your data.",
    );
    $("retry-load").hidden = false;
  } finally {
    loadingUser = false;
  }
}
$("retry-load").onclick = pull;
async function init() {
  if (window.supabase) {
    sb = window.supabase.createClient(
      window.SB_CONFIG.url,
      window.SB_CONFIG.key,
    );
    sb.auth.onAuthStateChange((event, session) => {
      if (session?.user && !user) {
        user = session.user;
        setTimeout(pull, 0);
      } else if (event === "SIGNED_OUT" && user) {
        user = null;
        if (pending)
          syncState(
            "Your session ended. Changes remain on this device. Sign in again to sync.",
            "warning",
          );
        $("workspace").hidden = true;
        location.replace("../");
        $("account-button").hidden = true;
        $("back-home").hidden = false;
      }
    });
    try {
      const result = await sb.auth.getSession();
      if (result.error) throw result.error;
      if (result.data?.session && !user) {
        user = result.data.session.user;
        await pull();
      } else if (!user && !new URLSearchParams(location.search).has("preview")) location.replace("../");
    } catch {
      text(
        "signin-error",
        "Couldn’t restore your session. Sign in again to continue.",
      );
    }
  } else
    text(
      "signin-error",
      "Sign-in is unavailable while offline. Reconnect and reload to access your saved tracker.",
    );
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("sw.js").catch(() => {});
}
if (new URLSearchParams(location.search).get("preview") === "1") {
  $("preview").click();
} else {
  init();
}
