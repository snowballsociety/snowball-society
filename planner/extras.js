// Snowball Society tracker extras (2026-12-08): every tip and number here comes from our videos.
import { GOAL, balance, cents, money, today, forecast, plan, advance } from "./core.js?v=20261208a";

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

export function renderExtras(S, save) {
  const root = document.getElementById("x-home");
  if (!root) return;
  const b = balance(S), done = b >= GOAL, remaining = Math.max(0, GOAL - b);
  // growing snowball
  const ball = document.getElementById("x-ball");
  if (ball) ball.style.setProperty("--s", (0.45 + 0.75 * Math.min(1, b / GOAL)).toFixed(3));

  if (done) { root.innerHTML = finish(S); wire(root, S, save); return; }

  const st = streak(S);
  const step = b >= 50000 ? 2 : b >= 10000 ? 1 : 0;
  const pool = TIPS.filter((t) => t[0] === step);
  const wk = Math.floor(Date.now() / (7 * 864e5));
  const tip = pool[wk % pool.length], v = VIDEOS[tip[2]];
  const leaks = S.leaks || {};
  const leakMonthly = LEAKS.reduce((n, [id, , def]) => n + (leaks[id]?.on ? Number(leaks[id].amt ?? def) || 0 : 0), 0);
  const weekly = weeklyCents(S);

  let h = "";
  // 1. 60-second start
  if (!S.goal || S.goalEdit) {
    const def = S.goal?.date || today(advance(new Date(), "monthly", 6));
    h += `<section class="x-sec x-start"><h3>Your 60-second start</h3>
      <label class="x-row">I want my first $1,000 by <input type="date" id="x-date" value="${def}" min="${today()}"></label>
      <p class="x-big" id="x-start-out"></p>
      <button class="button" id="x-start-go">Start this plan</button></section>`;
  } else {
    h += `<section class="x-sec"><p class="x-line"><b>${money(Math.ceil(weekly / 100) * 100)} a week</b> gets you there by <b>${fmtDate(D(S.goal.date))}</b>. <button class="x-link" id="x-start-edit">Change</button></p></section>`;
  }
  // 5. streak
  h += `<section class="x-sec"><p class="x-line">${st.n ? `<b>${st.n} ${st.n === 1 ? "week" : "weeks"} in a row.</b> ${st.thisWeek ? "This week is done." : "Save any amount this week to keep it going."}` : "<b>No streak yet.</b> Save any amount this week to start one."}</p></section>`;
  // 4. tip of the week
  h += `<section class="x-sec"><h3>This week's tip</h3><p class="x-tip">${esc(tip[1])}</p>
    <p class="x-src">From our video “${esc(v.title)}”${v.url ? ` · <a href="${esc(v.url)}" target="_blank" rel="noopener">Watch</a>` : ""}</p></section>`;
  // 6. what if
  if (weekly > 0) h += `<section class="x-sec"><h3>What if you saved a little more?</h3>
    <label class="x-row">+ <b id="x-wi-v">$10</b> a week <input type="range" id="x-wi" min="0" max="50" step="5" value="10"></label>
    <p class="x-big" id="x-wi-out"></p></section>`;
  // 3. leak finder
  h += `<section class="x-sec"><h3>Find your leaks</h3><p class="x-sub">Tick what you'll cut. A leak is money that leaves and gives you nothing you'd miss.</p><div class="x-leaks">`;
  for (const [id, label, def] of LEAKS) {
    const L = leaks[id] || {};
    h += `<label class="x-leak"><input type="checkbox" data-leak="${id}" ${L.on ? "checked" : ""}><span>${label}</span><span class="x-amt">$<input inputmode="decimal" data-leak-amt="${id}" value="${L.amt ?? def}"> a month</span></label>`;
  }
  h += `</div><p class="x-big">${leakMonthly ? `That's <b>${money(leakMonthly * 1200)}</b> a year.${remaining ? ` Your $1,000 in about ${Math.max(1, Math.ceil(remaining / (leakMonthly * 100)))} months from leaks alone.` : ""}` : "Tick a leak to see what it costs you in a year."}</p>
    <p class="x-src">A plugged leak isn't savings until you move it.</p></section>`;
  // 7. reminder
  h += `<section class="x-sec"><label class="x-check"><input type="checkbox" id="x-remind" ${S.remind ? "checked" : ""}> Email me a 5-minute money check every Sunday</label></section>`;
  root.innerHTML = h;
  wire(root, S, save);

  const out = root.querySelector("#x-start-out"), di = root.querySelector("#x-date");
  if (out && di) {
    const upd = () => { const w = weeksBetween(new Date(), D(di.value || today())); out.innerHTML = `<b>${money(Math.ceil(remaining / w / 100) * 100)} a week</b> gets you there by <b>${fmtDate(D(di.value || today()))}</b>.`; };
    di.oninput = upd; upd();
    root.querySelector("#x-start-go").onclick = () => {
      const w = weeksBetween(new Date(), D(di.value)), amt = Math.ceil(remaining / w / 100);
      const p = plan(S);
      save({ ...S, goal: { date: di.value }, goalEdit: false, savingsPlan: { ...p, amount: amt, cadence: "weekly", day: today() } }, "Plan saved. Let's roll.");
    };
  }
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
    const id = el.dataset.leak, L = { ...(S.leaks || {}) }; L[id] = { ...(L[id] || {}), on: el.checked }; save({ ...S, leaks: L });
  }));
  root.querySelectorAll("[data-leak-amt]").forEach((el) => (el.onchange = () => {
    const id = el.dataset.leakAmt, n = Math.max(0, Math.min(10000, Number(el.value) || 0)), L = { ...(S.leaks || {}) }; L[id] = { ...(L[id] || {}), amt: n }; save({ ...S, leaks: L });
  }));
}
