import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
const legacy = {
  start: 75,
  monthly: 100,
  expenses: 2222,
  debt: 320,
  buffer: 3,
  rate: 6,
  years: 22,
  done: { "2-1": true },
  unknown: "preserved",
  log: [
    { m: "Dec 2026", add: 25 },
    { m: "Custom legacy label", add: 25 },
  ],
  updated: "2026-01-01T10:00:00.000Z",
};
async function boot(
  page,
  {
    data = legacy,
    signed = true,
    failLoad = false,
    failSave = false,
    failAuth = false,
    failVerify = false,
    local = null,
    meta = null,
  } = {},
) {
  await page.addInitScript(
    ({
      data,
      signed,
      failLoad,
      failSave,
      failAuth,
      failVerify,
      local,
      meta,
    }) => {
      const user = { id: "test-user", email: "beginner@example.com" };
      window.mock = {
        row: data
          ? {
              data: structuredClone(data),
              updated_at: data.updated || "2026-01-01T10:00:00.000Z",
            }
          : null,
        writes: [],
        auth: [],
        failLoad,
        failSave,
        failAuth,
        failVerify,
        session: signed ? { user } : null,
      };
      if (sessionStorage.getItem("mock-row"))
        window.mock.row = JSON.parse(sessionStorage.getItem("mock-row"));
      if (local)
        localStorage.setItem(
          "sb1k-data:beginner@example.com",
          JSON.stringify(local),
        );
      if (meta)
        localStorage.setItem(
          "sb1k-pending:beginner@example.com",
          JSON.stringify(meta),
        );
      window.createMock = () => ({
        auth: {
          getSession: async () => ({ data: { session: window.mock.session } }),
          onAuthStateChange: (fn) => {
            window.authChange = fn;
          },
          signInWithOtp: async (options) => {
            window.mock.auth.push(options);
            return {
              error: window.mock.failAuth ? { message: "rate limited" } : null,
            };
          },
          verifyOtp: async () =>
            window.mock.failVerify
              ? { error: { message: "invalid" } }
              : { data: { user } },
          signOut: async () => {
            window.mock.session = null;
            window.authChange("SIGNED_OUT", null);
            return { error: null };
          },
        },
        from: (table) => {
          let op = "read",
            payload = null,
            filters = {};
          const q = {
            select: () => q,
            eq: (key, val) => {
              filters[key] = val;
              return q;
            },
            is: (key, val) => {
              filters[key] = val;
              return q;
            },
            update: (value) => {
              op = "update";
              payload = value;
              return q;
            },
            insert: (value) => {
              op = "insert";
              payload = value;
              return q;
            },
            maybeSingle: () => q,
            then: (resolve, reject) =>
              Promise.resolve()
                .then(() => {
                  const m = window.mock;
                  if (op === "read")
                    return m.failLoad
                      ? { error: { message: "offline" } }
                      : { data: structuredClone(m.row) };
                  m.writes.push({ op, payload, filters, table });
                  if (m.failSave) return { error: { message: "offline" } };
                  if (op === "insert" && m.row)
                    return { error: { code: "23505" } };
                  if (
                    op === "update" &&
                    (!m.row || filters.updated_at !== m.row.updated_at)
                  )
                    return { data: [] };
                  m.row = {
                    data: structuredClone(payload.data),
                    updated_at: payload.updated_at,
                  };
                  sessionStorage.setItem("mock-row", JSON.stringify(m.row));
                  return { data: [{ user_id: user.id }] };
                })
                .then(resolve, reject),
          };
          return q;
        },
      });
    },
    { data, signed, failLoad, failSave, failAuth, failVerify, local, meta },
  );
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: "window.supabase={createClient:window.createMock};",
    }),
  );
  await page.route("https://*.supabase.co/**", (route) => route.abort());
  await page.goto("/planner/");
  await expect(page.locator(signed ? "#workspace" : "#landing")).toBeVisible();
}
async function add(page, amount, type = "deposit") {
  await page.locator(`[data-transaction="${type}"]`).first().click();
  await page.locator("#transaction-amount").fill(amount);
  await page.locator("#transaction-submit").click();
}
async function nav(page, name) {
  await page.locator(`.navigation [data-page="${name}"]`).click();
}
test("legacy account survives deposits, withdrawals, edits, reload and unknown fields", async ({
  page,
}) => {
  await boot(page);
  await expect(page.locator("#balance")).toHaveText("$125");
  await add(page, "0.25");
  await expect(page.locator("#balance")).toHaveText("$125.25");
  await add(page, "10", "withdrawal");
  await expect(page.locator("#balance")).toHaveText("$115.25");
  await nav(page, "log");
  await page.locator('[data-edit="2"]').click();
  await page.locator("#transaction-amount").fill("12.50");
  await page.locator("#transaction-note").fill("Small win");
  await page.locator("#transaction-submit").click();
  await expect(page.locator("#history-balance")).toHaveText("$127.50");
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  const saved = await page.evaluate(() => window.mock.row.data);
  expect(saved.expenses).toBe(2222);
  expect(saved.done).toEqual({ "2-1": true });
  expect(saved.unknown).toBe("preserved");
  expect(saved.log[1].m).toBe("Custom legacy label");
  expect(saved.log[3].add).toBe(-10);
  expect(saved.log[2].add).toBe(12.5);
  await page.reload();
  await expect(page.locator("#balance")).toHaveText("$127.50");
});
test("deposit, withdrawal and delete validation protect balances", async ({
  page,
}) => {
  await boot(page);
  await add(page, "126", "withdrawal");
  await expect(page.locator("#transaction-error")).toContainText("negative");
  await page.locator("#transaction-amount").fill("-1");
  await page.locator("#transaction-submit").click();
  await expect(page.locator("#transaction-error")).toContainText("two decimal");
  await page.locator("#transaction-amount").fill("125");
  await page.locator("#transaction-submit").click();
  await expect(page.locator("#balance")).toHaveText("$0");
  await nav(page, "log");
  await page.locator('[data-edit="0"]').click();
  await page.locator("#delete-transaction").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#confirm-error")).toContainText("negative");
  await page.locator("#confirm-dialog [data-close]").click();
  await page.locator("#transaction-dialog [data-close]").click();
  await page.locator('[data-edit="2"]').click();
  await page.locator("#delete-transaction").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#history-balance")).toHaveText("$125");
});
test("fresh email code acquisition, invalid code, onboarding and persistence", async ({
  page,
}) => {
  await boot(page, { signed: false, data: null, failVerify: true });
  await page.locator("#email").fill("new@example.com");
  await page.locator("#signin-submit").click();
  await expect(page.locator("#sent")).toBeVisible();
  await expect(page.locator("#resend")).toBeDisabled();
  await page.locator("#code").fill("123456");
  await page.locator("#code-submit").click();
  await expect(page.locator("#code-error")).toContainText("didn’t work");
  await page.evaluate(() => (window.mock.failVerify = false));
  await page.locator("#code-submit").click();
  await expect(page.locator("#onboarding")).toBeVisible();
  await page.locator("#setup-start").fill("10");
  await page.locator("#setup-amount").fill("5");
  await page.locator("#setup-cadence").selectOption("weekly");
  await page.locator("#setup-form .button").click();
  await expect(page.locator("#balance")).toHaveText("$10");
  await expect(page.locator("#pace-amount")).toHaveText("$5");
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  expect(await page.evaluate(() => window.mock.row.data.setup)).toBe(true);
});
test("email failure is recoverable, and changing email clears code", async ({
  page,
}) => {
  await boot(page, { signed: false, failAuth: true });
  await page.locator("#email").fill("test@example.com");
  await page.locator("#signin-submit").click();
  await expect(page.locator("#signin-error")).toContainText("couldn’t send");
  await expect(page.locator("#signin-submit")).toBeEnabled();
  await page.evaluate(() => (window.mock.failAuth = false));
  await page.locator("#signin-submit").click();
  await page.locator("#code").fill("123456");
  await page.locator("#change-email").click();
  await expect(page.locator("#signin")).toBeVisible();
  await expect(page.locator("#code")).toHaveValue("");
});
test("sample experience never writes account or local tracker data", async ({
  page,
}) => {
  await boot(page, { signed: false });
  await page.locator("#preview").click();
  await add(page, "875");
  await expect(page.locator("#balance")).toHaveText("$1,000");
  await expect(page.locator("#home-title")).toContainText("You did that");
  await expect(page.locator("#milestone-count")).toHaveText("6 of 6 reached");
  await expect(page.locator("#forecast-title")).toContainText("here");
  expect(await page.evaluate(() => window.mock.writes.length)).toBe(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("sb1k-data:beginner@example.com"),
    ),
  ).toBeNull();
  await page.locator("#demo-signup").click();
  await expect(page.locator("#landing")).toBeVisible();
});
test("plan, zero pace and what-if estimates update without altering original fields", async ({
  page,
}) => {
  await boot(page);
  await nav(page, "plan");
  await page.locator("#plan-amount").fill("0");
  await page.locator("#plan-reason").fill("Emergency breathing room");
  await page.locator("#plan-form .button").click();
  await nav(page, "home");
  await expect(page.locator("#forecast-copy")).toContainText(
    "Choose an amount",
  );
  await expect(page.locator("#calendar-button")).toBeDisabled();
  await nav(page, "plan");
  await page.locator("#plan-amount").fill("25");
  await page.locator("#plan-cadence").selectOption("fortnightly");
  await page.locator("#plan-form .button").click();
  await nav(page, "home");
  await expect(page.locator("#pace-cadence")).toHaveText("every two weeks");
  await expect(page.locator("#home-subtitle")).toHaveText(
    "Emergency breathing room",
  );
  await expect(page.locator("#boost-result")).toContainText("5 fewer deposits");
});
test("challenges require a real deposit and reflect edits and deletion", async ({
  page,
}) => {
  await boot(page);
  await nav(page, "challenges");
  await page.locator('[data-challenge="pantry"]').click();
  await page.locator("#transaction-dialog [data-close]").click();
  await expect(page.locator("#challenge-count")).toHaveText("0 of 4 tried");
  await page.locator('[data-challenge="pantry"]').click();
  await page.locator("#transaction-amount").fill("6");
  await page.locator("#transaction-submit").click();
  await expect(page.locator("#challenge-count")).toHaveText("1 of 4 tried");
  await nav(page, "log");
  await page.locator('[data-edit="2"]').click();
  await page.locator("#delete-transaction").click();
  await page.locator("#confirm-yes").click();
  await nav(page, "challenges");
  await expect(page.locator("#challenge-count")).toHaveText("0 of 4 tried");
});
test("failed writes retain local data and retry, and signout waits for sync", async ({
  page,
}) => {
  await boot(page, { failSave: true });
  await add(page, "5");
  await expect(page.locator("#sync-banner")).toContainText("Not synced");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("sb1k-data:beginner@example.com"),
        ).log.at(-1).add,
    ),
  ).toBe(5);
  await page.locator("#account-button").click();
  await page.locator("#signout").click();
  await expect(page.locator("#workspace")).toBeVisible();
  await page.evaluate(() => (window.mock.failSave = false));
  await page.locator("#retry-sync").click();
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  await page.locator("#signout").click();
  await expect(page.locator("#landing")).toBeVisible();
});
test("concurrent account writes trigger conflict instead of overwrite", async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => {
    window.mock.row = {
      data: { ...window.mock.row.data, start: 500 },
      updated_at: "2026-12-06T19:00:00.000Z",
    };
  });
  await add(page, "5");
  await expect(page.locator("#conflict-dialog")).toBeVisible();
  expect(await page.evaluate(() => window.mock.row.data.start)).toBe(500);
  await page.locator("#conflict-remote").click();
  await expect(page.locator("#balance")).toHaveText("$550");
});
test("local pending changes with another-device update require a choice", async ({
  page,
}) => {
  await boot(page, {
    local: { ...legacy, start: 80, updated: "2026-02-01T10:00:00.000Z" },
    meta: { pending: true, base: "older" },
  });
  await expect(page.locator("#conflict-dialog")).toBeVisible();
  await page.locator("#conflict-local").click();
  await expect(page.locator("#balance")).toHaveText("$130");
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  expect(await page.evaluate(() => window.mock.row.data.start)).toBe(80);
});
test("exports include legacy data and calendar reminder", async ({ page }) => {
  await boot(page);
  let wait = page.waitForEvent("download");
  await page.locator("#calendar-button").click();
  let file = await wait;
  expect(file.suggestedFilename()).toBe("snowball-check-in.ics");
  await nav(page, "log");
  wait = page.waitForEvent("download");
  await page.locator("#export-csv").click();
  expect((await wait).suggestedFilename()).toBe("snowball-savings.csv");
  await page.locator("#account-button").click();
  wait = page.waitForEvent("download");
  await page.locator("#download-data").click();
  expect((await wait).suggestedFilename()).toBe("snowball-first-1000.json");
});
test("user notes render as text and keyboard dialogs restore focus", async ({
  page,
}) => {
  await boot(page);
  await page.locator('[data-transaction="deposit"]').first().click();
  await expect(page.locator("#transaction-amount")).toBeFocused();
  await page.locator("#transaction-amount").fill("5");
  await page.locator("#transaction-note").fill("<img src=x onerror=alert(1)>");
  await page.locator("#transaction-submit").click();
  await nav(page, "log");
  await expect(page.locator("#transaction-list")).toContainText(
    "<img src=x onerror=alert(1)>",
  );
  await expect(page.locator("#transaction-list img")).toHaveCount(0);
  await page.locator('[data-edit="2"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-edit="2"]')).toBeFocused();
});
test("all screens fit narrow phones, assets load and reduced motion is respected", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await boot(page, { signed: false });
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator("#landing")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".landing-ball")
      .evaluate((el) => el.complete && el.naturalWidth > 0),
  ).toBe(true);
  await page.locator("#preview").click();
  for (const name of ["home", "log", "plan", "challenges"]) {
    await nav(page, name);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await nav(page, "home");
  expect(
    await page
      .locator("#snowball-button img")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
});
test("reset requires confirmation and only resets the signed-in tracker", async ({
  page,
}) => {
  await boot(page);
  await page.locator("#account-button").click();
  await page.locator("#page-account summary").click();
  await page.locator("#reset-data").click();
  await page.locator("#confirm-dialog [data-close]").click();
  expect(await page.evaluate(() => window.mock.row.data.start)).toBe(75);
  await page.locator("#reset-data").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#balance")).toHaveText("$0");
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  expect(
    await page.evaluate(() => window.mock.writes.at(-1).filters.user_id),
  ).toBe("test-user");
});
test("load error cannot overwrite existing account data", async ({ page }) => {
  await boot(page, { signed: false });
  await page.evaluate(() => {
    window.mock.failLoad = true;
    window.authChange("SIGNED_IN", {
      user: { id: "test-user", email: "beginner@example.com" },
    });
  });
  await expect(page.locator("#retry-load")).toBeVisible();
  expect(await page.evaluate(() => window.mock.writes.length)).toBe(0);
  await page.evaluate(() => (window.mock.failLoad = false));
  await page.locator("#retry-load").click();
  await expect(page.locator("#balance")).toHaveText("$125");
});

test("accessible landing, dashboard, plan, history, challenges and transaction dialog", async ({
  page,
}) => {
  await boot(page, { signed: false });
  const audit = async () => {
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter(
            (animation) => animation.effect.getTiming().iterations !== Infinity,
          )
          .map((animation) => animation.finished.catch(() => {})),
      ),
    );
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    ).toEqual([]);
  };
  await audit();
  await page.locator("#preview").click();
  await audit();
  for (const name of ["log", "plan", "challenges"]) {
    await nav(page, name);
    await audit();
  }
  await nav(page, "home");
  await page.locator('[data-transaction="deposit"]').first().click();
  await audit();
});
test("nullable legacy updated_at supports safe conditional updates", async ({
  page,
}) => {
  await boot(page, { signed: false });
  await page.evaluate(() => {
    window.mock.row.updated_at = null;
    window.authChange("SIGNED_IN", {
      user: { id: "test-user", email: "beginner@example.com" },
    });
  });
  await expect(page.locator("#balance")).toHaveText("$125");
  await add(page, "5");
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
  expect(await page.evaluate(() => window.mock.row.data.log.at(-1).add)).toBe(
    5,
  );
});
test("onboarding skip starts without an assumed contribution", async ({
  page,
}) => {
  await boot(page, { data: null });
  await page.locator("#setup-skip").click();
  await expect(page.locator("#pace-amount")).toHaveText("$0");
  await expect(page.locator("#forecast-copy")).toContainText(
    "Choose an amount",
  );
  await expect(page.locator("#sync-status")).toHaveText(
    "Saved to your account",
  );
});

test("direct preview bypasses sign-in and never loads or writes an account", async ({
  page,
}) => {
  await boot(page, { signed: false, data: { ...legacy, start: 950 } });
  await page.goto("/planner/?preview=1");
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#landing")).toBeHidden();
  await expect(page.locator("#balance")).toHaveText("$125");
  expect(await page.evaluate(() => typeof window.authChange)).toBe("undefined");
  await add(page, "5");
  await expect(page.locator("#balance")).toHaveText("$130");
  expect(await page.evaluate(() => window.mock.writes)).toEqual([]);
  await page.locator("#demo-signup").click();
  await expect(page.locator("#landing")).toBeVisible();
  expect(page.url()).not.toContain("preview=1");
});
test("optional forecast controls expand, calculate and remain accessible", async ({
  page,
}) => {
  await boot(page);
  await expect(page.locator("#boost")).toBeHidden();
  await page.locator(".forecast-options summary").click();
  await expect(page.locator("#boost")).toBeVisible();
  await page.locator("#boost").fill("50");
  await expect(page.locator("#boost-label")).toHaveText("$50");
  await expect(page.locator("#boost-result")).toContainText("3 fewer deposits");
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
});
