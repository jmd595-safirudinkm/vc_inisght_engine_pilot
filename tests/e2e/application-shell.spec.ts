import { expect, test } from "@playwright/test";

test("renders the recommendation-only application shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Turn data context into an honest recommendation plan",
  );
  await expect(
    page.getByText("Recommendation only", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Phase 01 boundary")).toBeVisible();
});

test("renders the safe not-found error page", async ({ page }) => {
  await page.goto("/missing-phase-one-route");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "That page does not exist.",
  );
  await expect(page.getByRole("link", { name: "Return home" })).toBeVisible();
});
