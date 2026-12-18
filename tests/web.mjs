import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("docs", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 930 },
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = (name, value) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const photo = async (name) => {
    await page.screenshot({ path: "docs/" + name + ".png" });
  };
  await page.goto("http://127.0.0.1:3178/homes/demo");
  await page.getByText("Кавомашина", { exact: true }).waitFor();
  await photo("catalog");
  await page.getByRole("searchbox").fill("sony");
  assert.equal(await page.locator(".card").count(), 1);
  await page.getByRole("searchbox").clear();
  await page.getByText("Кавомашина", { exact: true }).click();
  await page.getByText("Декальцинація", { exact: false }).waitFor();
  await photo("item");
  await page.getByText("← Усі речі").click();
  await click("Додати річ");
  await click("Зберегти");
  await page.getByText("Мінімум 2 символи").waitFor();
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
  await field("Вартість, ₴", "321");
  await click("Зберегти");
  await page.getByText(/Перевірка/).waitFor();
  await page.reload();
  await page.getByText(/Перевірка/).waitFor();
  await page.getByText("Статистика").click();
  await page.getByText("Сервіс · 321 ₴").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:3178/homes/demo");
  await page.getByText("Кавомашина", { exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await photo("compact");
  await click("Меню");
  await page.getByText("Нагадування", { exact: false }).first().click();
  await click("Виконано");
  await page.waitForFunction(async () => !!(await caches.match("/homes")));
  await page.context().setOffline(true);
  await page.goto("http://127.0.0.1:3178/homes/demo");
  await page.getByText(/Офлайн/).waitFor();
  await page.getByText("Радіо").click();
  await page.getByText(/Перевірка/).waitFor();
  await page.context().setOffline(false);
  assert.deepEqual(errors, []);
  console.log("Web journey passed");
} finally {
  await browser.close();
}
