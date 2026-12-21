import { expect, test } from "@playwright/test";

test("application shell reports the uninitialized campaign honestly", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Strategy of the Times" })
  ).toBeVisible();
  await expect(page.getByText("Симуляция не запущена")).toBeVisible();
  await expect(
    page.getByText("Геоданные не подключены: пакет источников ещё проходит проверку.")
  ).toBeVisible();
});