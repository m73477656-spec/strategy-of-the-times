import { expect, test } from "@playwright/test";

test("starts in the playable world map workspace", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Карта мира" })).toBeVisible();
  await expect(page.locator(".player-country-card__label")).toBeVisible();
  await expect(page.getByRole("button", { name: /Следующий месяц/ })).toBeVisible();
  await expect(page.locator("svg.political-map")).toBeVisible();
});

test("monthly simulation advances from the command bar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".campaign-clock__revision")).toHaveText("REV. 00000");

  await page.getByRole("button", { name: /Следующий месяц/ }).click();

  await expect(page.locator(".campaign-clock__revision")).toHaveText("REV. 00001");
  await expect(page.locator(".campaign-clock strong")).toHaveText("01 февраля 2025 г.");
});

test("economy controls apply a validated infrastructure investment", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Экономика/ }).click();

  await expect(page.getByRole("heading", { name: "Экономика", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Запустить программу/ }).click();
  await expect(page.getByText("Инвестиции в инфраструктуру профинансированы.")).toBeVisible();
});

test("navigation remains usable on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const economyButton = page.getByRole("button", { name: /Экономика/ });
  await expect(economyButton).toBeVisible();
  await economyButton.click();
  await expect(page.getByRole("heading", { name: "Экономика", exact: true })).toBeVisible();
});
