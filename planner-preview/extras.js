// Snowball Society tracker extras (2026-12-08): every tip and number here comes from our videos.
import { GOAL, balance, cents, money, today, forecast, plan, advance } from "./core.js?v=20261208r";

// Paste a video's YouTube link here and its tip gets a "Watch" link.
const VIDEOS = {
  first1000: { title: "How to invest your first $1,000", url: "" },
  leaks: { title: "We tracked every cent for 30 days", url: "" },
  rules: { title: "Six money rules", url: "" },
  dwm: { title: "Once a day, week, month", url: "" },
  kid: { title: "$100 a month from birth", url: "" },
};
// step 0: $0-99, 1: $100-499, 2: $500-999, 3: $1,000
const TIPS = [
  [0, "You can't plug a leak you can't see. Write down every cent for one week.", "leaks"],
  [0, "People guess they spend $86 a month on subscriptions. The real number was $219. Check yours today.", "leaks"],
  [0, "Pay yourself first. Move your savings on payday, before you spend.", "dwm"],
  [0, "Plan your meals once a week. Delivery fees are one of the quietest leaks.", "dwm"],
  [1, "A plugged leak isn't savings until you move it. Move what you saved this week.", "leaks"],
  [1, "Give every dollar a job before the month starts.", "rules"],
  [1, "Check your balance once a day. Ten seconds, no surprises.", "dwm"],
  [1, "The habit matters more than the amount. $25 a month still adds up.", "first1000"],
  [2, "Paying off a 20% credit card is a guaranteed 20% return. Do that before investing.", "first1000"],
  [2, "One month of expenses in cash is a fine start. Aim for three to six.", "first1000"],
  [2, "Most beginners don't lose money to a crash. They lose it to a forced sale. That's why the buffer comes first.", "first1000"],
  [2, "Once a year, raise your savings amount, even by 1%.", "dwm"],
  [3, "One broad index fund buys hundreds of companies at once. That's the whole trick.", "first1000"],
  [3, "Set a recurring buy on payday. You decide once.", "first1000"],
  [3, "When it drops, we don't sell. The plan doesn't care if the screen is red or green.", "first1000"],
  [3, "Time beats amount. Money invested early gets more doublings.", "kid"],
];
const LEAKS = [
  ["subs", "Subscriptions you forgot", 45],
  ["delivery", "Delivery fees and tips", 40],
  ["drinks", "Drinks and coffee out", 40],
  ["fees", "Bank and overdraft fees", 27],
  ["atm", "Out-of-network ATM fees", 15],
  ["impulse", "Late-night impulse buys", 50],
];
const D = (s) => new Date(s + "T12:00:00");
const fmtDate = (d) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const weeksBetween = (a, b) => Math.max(1, Math.ceil((b - a) / (7 * 864e5)));
function weekKey(d) { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return today(x); }

export function streak(S) {
  const weeks = new Set(S.log.filter((r) => cents(r.add) > 0 && r.date).map((r) => weekKey(D(r.date))));
  let n = 0; const w = new Date();
  if (!weeks.has(weekKey(w))) w.setDate(w.getDate() - 7);
  while (weeks.has(weekKey(w))) { n++; w.setDate(w.getDate() - 7); }
  return { n, thisWeek: weeks.has(weekKey(new Date())) };
}
function weeklyCents(S) { const p = plan(S); return p.cadence === "weekly" ? p.amount : p.cadence === "fortnightly" ? p.amount / 2 : (p.amount * 12) / 52; }


const RINGS = [100, 250, 500, 1000];
const rOf = (d) => 34 + 116 * Math.pow(Math.min(1000, Math.max(0, d)) / 1000, 0.7);
function hero(b) {
  const d = b / 100, W = 360, H = 320, base = 300, cx = W / 2;
  let g = "";
  for (const v of RINGS) {
    if (v <= d) continue;
    const r = rOf(v);
    g += `<circle cx="${cx}" cy="${base - r}" r="${r}" class="ring"/><text x="${cx}" y="${base - 2 * r - 8}" class="ring-t">$${v.toLocaleString("en-US")}</text>`;
  }
  const r = rOf(d), sz = r * 2 * 1.1;
  g += `<image href="snowball.svg" x="${cx - sz / 2}" y="${base - sz * (250 / 220) * 0.94}" width="${sz}" height="${sz * 250 / 220}" class="ball"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your snowball and the sizes it grows to next">${g}</svg>`;
}

function startPage(S, save, st) {
  const el = document.getElementById("st");
  if (!el) return;
  const b = balance(S), remaining = Math.max(0, GOAL - b);
  const leaks = S.leaks || {};
  const s1 = !!S.goal, s2 = b > 0 || S.log.length > 0, s3 = Object.values(leaks).some((l) => l.on), s4 = !!S.remind;
  const n = [s1, s2, s3, s4].filter(Boolean).length;
  window.__needsStart = n < 2;
  const def = S.goal?.date || today(advance(new Date(), "monthly", 6));
  const step = (i, done, title, sub, inner) => `<li class="st-step${done ? " done" : ""}"><span class="st-n">${done ? "✓" : i}</span><div><h2>${title}</h2><p class="st-sub">${sub}</p>${inner}</div></li>`;
  el.innerHTML = `<h1 class="st-h">Start here.</h1><p class="st-lead">Four small steps. About two minutes.</p>
  <div class="st-bar" aria-label="${n} of 4 done"><b style="width:${n * 25}%"></b></div><p class="st-count">${n} of 4 done</p>
  <ol class="st-list">
  ${step(1, s1, "Pick your date", "When do you want your first $1,000?", s1 && !S.goalEdit ? `<p class="st-done">${money(Math.ceil(weeklyCents(S) / 100) * 100)} a week, done by ${fmtDate(D(S.goal.date))}. <button class="x-link" id="st-edit">Change</button></p>` : `<div class="st-row"><input type="date" id="st-date" value="${def}" min="${today()}"><button class="button" id="st-go">Set my date</button></div><p class="st-out" id="st-out"></p>`)}
  ${step(2, s2, "Add what you already have", "Even $0 counts. Most people start from nothing.", s2 ? `<p class="st-done">${money(b)} saved so far.</p>` : `<button class="button" id="st-dep">Add savings</button>`)}
  ${step(3, s3, "Find one leak", "Money that leaves and gives you nothing you'd miss.", `<button class="button ghost" id="st-leak">${s3 ? "See my leaks" : "Find a leak"}</button>`)}
  ${step(4, s4, "Get a Sunday check-in", "One email a week. Five minutes. Stop anytime.", `<label class="x-check"><input type="checkbox" id="st-remind" ${s4 ? "checked" : ""}> Email me every Sunday</label>`)}
  </ol>
  ${n === 4 ? `<button class="button" id="st-home">Go to my snowball</button>` : ""}`;
  const di = el.querySelector("#st-date");
  if (di) {
    const upd = () => { const w = weeksBetween(new Date(), D(di.value || today())); el.querySelector("#st-out").innerHTML = `That's <b>${money(Math.ceil(remaining / w / 100) * 100)} a week</b>.`; };
    di.oninput = upd; upd();
    el.querySelector("#st-go").onclick = () => { const w = weeksBetween(new Date(), D(di.value)); save({ ...S, goal: { date: di.value }, goalEdit: false, savingsPlan: { ...plan(S), amount: Math.ceil(remaining / w / 100), cadence: "weekly", day: today() } }, "Date set."); };
  }
  const q = (id, f) => { const x = el.querySelector(id); if (x) x.onclick = f; };
  q("#st-edit", () => save({ ...S, goalEdit: true }));
  q("#st-dep", () => window.__deposit?.());
  q("#st-leak", () => { window.__go?.("home"); setTimeout(() => { const d = document.getElementById("x-leaks-d"); if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth" }); } }, 50); });
  q("#st-home", () => window.__go?.("home"));
  const r = el.querySelector("#st-remind"); if (r) r.onchange = () => save({ ...S, remind: r.checked }, r.checked ? "See you Sunday." : "Reminder off.");
}

export function renderExtras(S, save) {
  const root = document.getElementById("x-home");
  if (!root) return;
  const b = balance(S), done = b >= GOAL, remaining = Math.max(0, GOAL - b);
  startPage(S, save);
  const hz = document.getElementById("x-hero");
  if (hz) hz.innerHTML = hero(b);
  const nextRing = RINGS.find((v) => v * 100 > b);
  const note = document.getElementById("oh-note");
  if (note) note.innerHTML = done ? "You did it." : `<b>${money(nextRing * 100 - b)}</b> to your next size: ${money(nextRing * 100)}.`;

  if (done) { root.innerHTML = finish(S); wire(root, S, save); return; }

  const st = streak(S);
  const step = b >= 50000 ? 2 : b >= 10000 ? 1 : 0;
  const pool = TIPS.filter((t) => t[0] === step);
  const tip = pool[Math.floor(Date.now() / (7 * 864e5)) % pool.length], v = VIDEOS[tip[2]];
  const leaks = S.leaks || {};
  const leakMonthly = LEAKS.reduce((n, [id, , def]) => n + (leaks[id]?.on ? Number(leaks[id].amt ?? def) || 0 : 0), 0);
  const weekly = weeklyCents(S);

  let h = `<div class="x-meta">`;
  h += S.goal ? `<span><b>${money(Math.ceil(weekly / 100) * 100)}</b> a week · done by <b>${fmtDate(D(S.goal.date))}</b></span>` : `<button class="x-link" data-go="start">Pick your date</button>`;
  h += `<span>${st.n ? `🔥 <b>${st.n}</b> ${st.n === 1 ? "week" : "weeks"} in a row` : "No streak yet"}</span></div>`;
  h += `<div class="x-tipbox"><p class="x-k">This week's tip</p><p class="x-tip">${esc(tip[1])}</p><p class="x-src">From “${esc(v.title)}”${v.url ? ` · <a href="${esc(v.url)}" target="_blank" rel="noopener">Watch</a>` : ""}</p></div>`;
  h += `<details class="x-d"${weekly > 0 ? "" : " hidden"}><summary>What if I saved a little more?</summary>
    <label class="x-row">+ <b id="x-wi-v">$10</b> a week <input type="range" id="x-wi" min="0" max="50" step="5" value="10"></label><p class="x-big" id="x-wi-out"></p></details>`;
  h += `<details class="x-d" id="x-leaks-d"${S.leaksOpen ? " open" : ""}><summary>Find your leaks${leakMonthly ? ` <em>${money(leakMonthly * 1200)} a year</em>` : ""}</summary><div class="x-leaks">`;
  for (const [id, label, def] of LEAKS) {
    const L = leaks[id] || {};
    h += `<label class="x-leak"><input type="checkbox" data-leak="${id}" ${L.on ? "checked" : ""}><span>${label}</span><span class="x-amt">$<input inputmode="decimal" data-leak-amt="${id}" value="${L.amt ?? def}"> a month</span></label>`;
  }
  h += `</div><p class="x-big">${leakMonthly ? `That's <b>${money(leakMonthly * 1200)}</b> a year.${remaining ? ` Your $1,000 in about ${Math.max(1, Math.ceil(remaining / (leakMonthly * 100)))} months from leaks alone.` : ""}` : "Tick a leak to see what it costs you in a year."}</p><p class="x-src">A plugged leak isn't savings until you move it.</p></details>`;
  h += `<details class="x-d"><summary>Sunday check-in${S.remind ? " <em>On</em>" : ""}</summary><label class="x-check"><input type="checkbox" id="x-remind" ${S.remind ? "checked" : ""}> Email me a 5-minute money check every Sunday</label></details>`;
  root.innerHTML = h;
  wire(root, S, save);
  root.querySelectorAll("[data-go]").forEach((x) => (x.onclick = () => window.__go?.(x.dataset.go)));
  const wi = root.querySelector("#x-wi");
  if (wi) {
    const upd = () => {
      const extra = Number(wi.value);
      root.querySelector("#x-wi-v").textContent = "$" + extra;
      const p = plan(S), per = p.cadence === "weekly" ? 1 : p.cadence === "fortnightly" ? 2 : 52 / 12;
      const a = forecast(S), f = forecast(S, new Date(), Math.round(extra * 100 * per));
      const o = root.querySelector("#x-wi-out");
      if (!f.date) { o.textContent = ""; return; }
      const sooner = a.date ? Math.round((a.date - f.date) / (7 * 864e5)) : 0;
      o.innerHTML = extra ? `Done by <b>${fmtDate(f.date)}</b>${sooner > 0 ? `, <b>${sooner} ${sooner === 1 ? "week" : "weeks"} sooner</b>` : ""}.` : `At your pace: done by <b>${fmtDate(f.date)}</b>.`;
    };
    wi.oninput = upd; upd();
  }
}

function finish(S) {
  const exp = Number(S.expenses) || 0;
  return `<section class="x-sec x-finish"><h3>You did it. Here's what to do now.</h3>
  <ol class="x-steps">
    <li><b>Kill expensive debt first.</b> Paying off a 20% credit card is a guaranteed 20% return.</li>
    <li><b>Keep a cash buffer.</b> One month of expenses${exp ? ` (about ${money(exp * 100)})` : ""} is a fine start. Aim for three to six.</li>
    <li><b>Then invest the rest.</b> A big, boring broker, one broad index fund, a recurring buy on payday. And don't touch it.</li>
  </ol>
  <div class="x-course"><h3>Next: from $1,000 to $10,000</h3>
  <p class="x-sub">Our course for the next step. Same boring plan, bigger snowball.</p>
  ${S.courseWaitlist ? `<p class="x-big"><b>You're on the list.</b> We'll email you first.</p>` : `<button class="button" id="x-course">Join the waitlist</button>`}</div></section>`;
}

function wire(root, S, save) {
  const e = root.querySelector("#x-start-edit"); if (e) e.onclick = () => save({ ...S, goalEdit: true });
  const r = root.querySelector("#x-remind"); if (r) r.onchange = () => save({ ...S, remind: r.checked }, r.checked ? "We'll email you every Sunday." : "Reminder off.");
  const c = root.querySelector("#x-course"); if (c) c.onclick = () => save({ ...S, courseWaitlist: today() }, "You're on the list.");
  root.querySelectorAll("[data-leak]").forEach((el) => (el.onchange = () => {
    const id = el.dataset.leak, L = { ...(S.leaks || {}) }; L[id] = { ...(L[id] || {}), on: el.checked }; save({ ...S, leaks: L, leaksOpen: true });
  }));
  root.querySelectorAll("[data-leak-amt]").forEach((el) => (el.onchange = () => {
    const id = el.dataset.leakAmt, n = Math.max(0, Math.min(10000, Number(el.value) || 0)), L = { ...(S.leaks || {}) }; L[id] = { ...(L[id] || {}), amt: n }; save({ ...S, leaks: L, leaksOpen: true });
  }));
}
