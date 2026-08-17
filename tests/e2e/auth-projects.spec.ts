import { expect, test } from "@playwright/test";

const ownerEmail = process.env.SUPABASE_E2E_OWNER_EMAIL;
const ownerPassword = process.env.SUPABASE_E2E_OWNER_PASSWORD;
const viewerEmail = process.env.SUPABASE_E2E_VIEWER_EMAIL;
const viewerPassword = process.env.SUPABASE_E2E_VIEWER_PASSWORD;
const viewerUserId = process.env.SUPABASE_E2E_VIEWER_USER_ID;
const liveCredentialsAvailable = Boolean(
  ownerEmail && ownerPassword && viewerEmail && viewerPassword && viewerUserId,
);

test("renders email/password login and redirects protected workspaces", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("rejects an external post-login redirect", async ({ page }) => {
  await page.goto("/login?next=https%3A%2F%2Fattacker.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("/dashboard");
});

test("login, create, add viewer, enforce role, and logout", async ({
  page,
}) => {
  test.skip(
    !liveCredentialsAvailable,
    "Live Supabase E2E owner/viewer credentials were not supplied",
  );

  await page.goto("/login");
  await page.getByLabel("Email").fill(ownerEmail ?? "");
  await page.getByLabel("Password").fill(ownerPassword ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("link", { name: "New project" }).click();
  const projectName = `Phase 02 E2E ${Date.now()}`;
  await page.getByLabel("Project name").fill(projectName);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();

  await page.getByRole("link", { name: "Members" }).click();
  await page.getByLabel("Supabase user ID").fill(viewerUserId ?? "");
  await page.getByLabel("Role").selectOption("VIEWER");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(
    page.getByText(viewerUserId ?? "", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(viewerEmail ?? "");
  await page.getByLabel("Password").fill(viewerPassword ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: projectName }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Your role has read-only access.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Archive" })).toHaveCount(0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
