const fs = require("fs");
const path = require("path");
const { test, expect } = require("./helpers/e2e-test");
const { serveBranchCode } = require("./helpers/branch-code");
const { loginAsGuest } = require("./helpers/login");

const LOCAL = process.env.E2E_BYPASS_SECRET === "local";

test.use({ serviceWorkers: "block" });
test.use({ needs: { standard: 1 } });
test.beforeEach(async ({ context }) => {
  await serveBranchCode(context, { pages: ["games"] });
  // Serwuj moduły tej strony z checkouta, bo test celuje w kod z brancha.
  await context.route("**/games/js/*.js*", async (route) => {
    const pathname = new URL(route.request().url()).pathname.replace(/^\/games\//, "");
    const file = path.resolve(__dirname, "../../web/games", pathname.replace(/^js\//, "js/"));
    await route.fulfill({
      status: 200,
      contentType: "text/javascript; charset=utf-8",
      body: fs.readFileSync(file),
    });
  });
  await context.route("**/rest/v1/app_ratings*", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    } else {
      await route.continue();
    }
  });
});

// Data rejestracji przesunięta o `days` dni wstecz (konta e2e i goście mają
// inną datę, a prośba o ocenę liczy dni od rejestracji). Strona bierze
// użytkownika z sesji zapisanej w przeglądarce (auth.js loadUser), więc
// zmieniamy ją tam i przeładowujemy; /auth/v1/user -- dla ścieżki „fresh”.
// moment: „udana chwila” (rating-moment.js) zapisana przed przeładowaniem --
// "game" / "poll" albo null (bez chwili: prośba dopiero po 7 dniach).
async function registeredDaysAgo(page, context, days, { moment = "game" } = {}) {
  const createdAt = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  await context.route("**/auth/v1/user", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch().catch(() => null);
    if (!response) return route.abort().catch(() => {});
    const user = await response.json().catch(() => null);
    if (!response.ok() || !user?.id) return route.fulfill({ response });
    user.created_at = createdAt;
    await route.fulfill({ response, json: user });
  });
  const changed = await page.evaluate(([iso, kind]) => {
    if (kind) localStorage.setItem("fam:app_rating_moment", JSON.stringify({ kind, at: Date.now() }));
    else localStorage.removeItem("fam:app_rating_moment");
    let n = 0;
    for (const key of Object.keys(localStorage)) {
      if (!/^sb-.*-auth-token$/.test(key)) continue;
      const session = JSON.parse(localStorage.getItem(key) || "null");
      if (!session?.user) continue;
      session.user.created_at = iso;
      localStorage.setItem(key, JSON.stringify(session));
      n += 1;
    }
    return n;
  }, [createdAt, moment]);
  expect(changed, "sesja Supabase w localStorage").toBeGreaterThan(0);
  await page.reload({ waitUntil: "domcontentloaded" });
}

test.describe("system ocen", () => {
  test("po skończonej grze modal pojawia się zalogowanemu bez oceny po 2 dniach", async ({ page, context, accounts, loginAs }) => {
    // 546: pokazanie i wybór zapisywane w bazie (konto e2e -- poza statystykami).
    const logged = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && req.url().includes("/rest/v1/rpc/app_rating_prompt_log")) logged.push(req.postDataJSON());
    });
    const laterSaved = page.waitForResponse((res) => res.url().includes("/rest/v1/rpc/app_rating_prompt_log")
      && res.request().postDataJSON()?.p_outcome === "later", { timeout: 20000 });
    await loginAs(page, context, accounts.standard[0], { suppressRating: false });
    await registeredDaysAgo(page, context, 2.1);
    await expect(page.locator("#ratingOverlay .rating-modal")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#ratingOverlay .star-btn")).toHaveCount(5);
    await page.locator('#ratingOverlay button[data-value="later"]').click();
    const res = await laterSaved;
    expect(res.status(), "zapis wyboru").toBe(200);
    expect(await res.json()).toBe(true);
    expect(logged).toEqual(expect.arrayContaining([
      expect.objectContaining({ p_outcome: "shown", p_page: "games", p_device: "desktop", p_trigger: "game" }),
      expect.objectContaining({ p_outcome: "later", p_page: "games", p_device: "desktop" }),
    ]));
    // 555: czas od pokazania do wyboru
    const later = logged.find((x) => x.p_outcome === "later");
    expect(typeof later.p_ms).toBe("number");
    expect(later.p_ms).toBeGreaterThanOrEqual(0);
  });

  test("modal nie pojawia się przed upływem 2 dni od rejestracji", async ({ page, context, accounts, loginAs }) => {
    // Bez oceny i bez „Później”: przed 2 dniami okno się nie pojawia.
    await loginAs(page, context, accounts.standard[0], { suppressRating: false });
    await registeredDaysAgo(page, context, 1.5);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await expect(page.locator("#ratingOverlay")).toHaveCount(0);
  });

  test("bez udanej chwili: nie po 2 dniach, dopiero po 7 (zapas)", async ({ page, context, accounts, loginAs }) => {
    const shown = page.waitForRequest((req) => req.url().includes("/rest/v1/rpc/app_rating_prompt_log")
      && req.postDataJSON()?.p_outcome === "shown", { timeout: 30000 });
    await loginAs(page, context, accounts.standard[0], { suppressRating: false });
    await registeredDaysAgo(page, context, 2.1, { moment: null });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await expect(page.locator("#ratingOverlay")).toHaveCount(0);
    await registeredDaysAgo(page, context, 7.1, { moment: null });
    await expect(page.locator("#ratingOverlay .rating-modal")).toBeVisible({ timeout: 15000 });
    expect((await shown).postDataJSON()).toEqual(expect.objectContaining({ p_trigger: "fallback" }));
  });

  test("gość (tylko CI) też dostaje prośbę o ocenę po 2 dniach", async ({ page, context }) => {
    test.skip(LOCAL, "konto gościa zakłada Worker");
    test.setTimeout(120_000);
    await loginAsGuest(page, context, { suppressRating: false });
    // Okno informacji dla gościa helper oznacza jako widziane; po przeładowaniu
    // z datą rejestracji sprzed 2 dni zostaje sama prośba o ocenę.
    await registeredDaysAgo(page, context, 2.1);
    await expect(page.locator("#ratingOverlay .rating-modal")).toBeVisible({ timeout: 20000 });
    await expect(page.locator("#ratingOverlay .star-btn")).toHaveCount(5);
  });
});

// Telefon: w stopce samo „Wyślij ocenę”, „Nie pytaj więcej” i „Później”
// z napisami pod komentarzem (decyzja użytkownika 2026-11-27).
test.describe("system ocen — telefon", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("przyciski z napisami pod komentarzem, wybór zapisany", async ({ page, context, accounts, loginAs }) => {
    const neverSaved = page.waitForResponse((res) => res.url().includes("/rest/v1/rpc/app_rating_prompt_log")
      && res.request().postDataJSON()?.p_outcome === "never", { timeout: 20000 });
    await loginAs(page, context, accounts.standard[0], { suppressRating: false });
    await registeredDaysAgo(page, context, 2.1);
    const overlay = page.locator("#ratingOverlay");
    await expect(overlay.locator(".rating-modal")).toBeVisible({ timeout: 15000 });
    await expect(overlay.locator(".uni-foot button[data-value]")).toHaveCount(1);
    await expect(overlay.locator('.uni-foot button[data-value="send"]')).toBeVisible();
    const never = overlay.locator('.rating-secondary button[data-value="never"]');
    const later = overlay.locator('.rating-secondary button[data-value="later"]');
    await expect(never).toBeVisible();
    await expect(later).toBeVisible();
    // napis widoczny (nie sama ikona)
    expect((await never.innerText()).trim().length).toBeGreaterThan(3);
    expect((await later.innerText()).trim().length).toBeGreaterThan(3);
    // gwiazdka przed rezygnacją (555: stars w zdarzeniu)
    await overlay.locator('.star-btn[data-value="3"]').click();
    await never.click();
    const saved = await neverSaved;
    expect(saved.status()).toBe(200);
    expect(saved.request().postDataJSON()).toEqual(expect.objectContaining({ p_device: "phone", p_stars: 3 }));
    await expect(overlay).toHaveCount(0);
  });
});
