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

test("navigation remains usable on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const developmentButton = page.getByRole("button", {
    name: "Состояние разработки"
  });

  await expect(developmentButton).toBeVisible();
  await developmentButton.click();
  await expect(
    page.getByRole("heading", { name: "Состояние разработки" })
  ).toBeVisible();
});

test("loads the application's design tokens", async ({ page }) => {
  await page.goto("/");

  const backgroundColor = await page.locator("body").evaluate((body) => {
    return getComputedStyle(body).backgroundColor;
  });

  expect(backgroundColor).toBe("rgb(11, 17, 23)");
});
