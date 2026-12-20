import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const dev = process.argv.includes("--dev");
const base =
  process.env.HOMELOG_URL || "http://127.0.0.1:" + (dev ? "3179" : "3178");
const screenshots = process.argv.includes("--screenshots");
if (screenshots) mkdirSync("docs", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 930 },
  });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  const errors = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol.startsWith("http") && url.origin !== base) {
      errors.push("Unexpected external request to " + url.origin);
      return route.abort();
    }
    return route.continue();
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = (name, value) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const photo = async (name) => {
    if (!screenshots) return;
    await page.screenshot({ path: "docs/" + name + ".png" });
  };
  await page.goto(base + "/");
  await page.getByText("Кавомашина", { exact: true }).waitFor();
  await photo("catalog");
  await page.getByRole("searchbox").fill("sony");
  assert.equal(await page.locator(".card").count(), 1);
  await page.getByRole("searchbox").clear();
  await page.getByText("Кавомашина", { exact: true }).click();
  await page.getByText("Декальцинація", { exact: false }).waitFor();
  await photo("item");
  await click("Додати · Документ");
  const upload = page.locator("input[type=file]");
  await upload.setInputFiles({
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(10485761),
  });
  await page.getByText("Файл понад 10 МБ").waitFor();
  await upload.setInputFiles({
    name: "receipt.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF"),
  });
  await click("Зберегти");
  const receipt = page.locator(".entry").filter({ hasText: "Чек" });
  await receipt.getByLabel("Редагувати").click();
  await page.locator("form select").selectOption("Фото");
  await click("Зберегти");
  await page.getByText("Для фото виберіть JPEG або PNG.").waitFor();
  await click("Закрити");
  await page.reload();
  await receipt.waitFor();
  await page.getByText("← Усі речі").click();
  await click("Додати річ");
  await click("Зберегти");
  await page.getByText("Мінімум 2 символи").waitFor();
  await page.locator("form input").first().fill("Чернетка");
  await page.reload();
  await click("Додати річ");
  assert.equal(
    await page.locator("form input").first().inputValue(),
    "Чернетка",
  );
  for (const [name, v] of [
    ["Назва", "Радіо"],
    ["Категорія", "Звук"],
    ["Кімната", "Дім"],
    ["Ціна, ₴", "123"],
  ])
    await page
      .locator("label")
      .filter({ hasText: name })
      .locator("input")
      .fill(v);
  await click("Зберегти");
  await page.getByText("Радіо").click();
  await click("Додати · Обслуговування");
  await field("Опис", "Перевірка");
  await field("Вартість, ₴", "");
  await click("Зберегти");
  await page.getByText("Вкажіть число").waitFor();
  await page.locator("form input").last().fill("321");
  await click("Зберегти");
  await page.getByText(/Перевірка/).waitFor();
  await page.reload();
  await page.getByText(/Перевірка/).waitFor();
  await click("Додати · Нагадування");
  await field("Назва", "Тестове нагадування");
  await click("Зберегти");
  await page.getByText("Тестове нагадування").waitFor();
  await page.getByText("Статистика").click();
  await page.getByText("Сервіс · 321 ₴").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/homes/demo");
  await page.getByText("Кавомашина", { exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await photo("compact");
  await click("Меню");
  await page.getByText("Нагадування", { exact: false }).first().click();
  const entry = (name) => page.locator(".entry").filter({ hasText: name });
  await entry("Тестове нагадування").getByLabel("Виконано").click();
  await entry("Тестове нагадування").waitFor({ state: "detached" });
  const recurring = entry("Замінити фільтр");
  const date = await recurring.locator("p").innerText();
  await recurring.getByLabel("Виконано").click();
  await recurring
    .locator("p")
    .filter({ hasText: date.split(" ")[0] })
    .waitFor({ state: "detached" });
  await page.reload();
  await recurring.waitFor();
  assert.equal(await entry("Тестове нагадування").count(), 0);
  assert.notEqual(await recurring.locator("p").innerText(), date);
  await recurring.getByLabel("Редагувати").click();
  await page.locator("form input").first().fill("Оновити фільтр");
  await click("Зберегти");
  await entry("Оновити фільтр").waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await entry("Оновити фільтр").getByLabel("Видалити").click();
  await entry("Оновити фільтр").waitFor({ state: "detached" });
  await page.reload();
  await entry("Очищення фільтра").waitFor();
  assert.equal(await page.locator(".entry").count(), 1);
  const tabs = [page, await context.newPage()];
  await Promise.all(
    tabs.map(async (tab, index) => {
      await tab.goto(base + "/homes");
      await tab.getByRole("button", { name: "Створити дім" }).click();
      await tab.locator("form input").fill("Оселя " + index);
    }),
  );
  await Promise.all(
    tabs.map((tab) => tab.getByRole("button", { name: "Зберегти" }).click()),
  );
  await Promise.all(
    tabs.map((tab) => tab.locator("form").waitFor({ state: "detached" })),
  );
  await page.reload();
  await page.getByText("Оселя 0 →").waitFor();
  await page.getByText("Оселя 1 →").waitFor();
  await tabs[1].close();
  if (!dev) {
    await page.waitForFunction(async () => !!(await caches.match("/homes")));
    await page.context().setOffline(true);
    await page.goto(base + "/homes/demo");
    await page.getByText(/Офлайн/).waitFor();
    await page.getByText("Радіо").click();
    await page.getByText(/Перевірка/).waitFor();
    await click("Додати · Нагадування");
    await field("Назва", "Без мережі");
    await click("Зберегти");
    await page.getByText("Без мережі").waitFor();
    await page.reload();
    await page.getByText("Без мережі").waitFor();
    await page.context().setOffline(false);
  }
  assert.deepEqual(errors, []);
  console.log("Web journey passed");
} finally {
  await browser.close();
}
