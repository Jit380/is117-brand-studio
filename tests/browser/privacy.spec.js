import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("consent persists and can be changed with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Your privacy matters." });
  const essential = banner.getByRole("button", { name: "Essential Only" });
  const preferences = page.getByRole("button", { name: "Cookie Preferences" });
  await expect(banner).toBeVisible();
  expect(await banner.boundingBox()).toMatchObject({ x: 0, width: 320 });
  const { height, y } = await banner.boundingBox();
  expect(y + height).toBe(640);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    banner.getByRole("link", { name: "Privacy Policy" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(essential).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(banner).toBeHidden();

  await page.goto("/?view=product");
  await expect(banner).toBeHidden();
  await expect(preferences).toHaveAttribute("aria-expanded", "false");
  await preferences.press("Enter");
  await expect(banner.getByRole("heading")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(banner).toBeHidden();
  await expect(preferences).toBeFocused();
  await preferences.press("Enter");
  await banner.getByRole("button", { name: "Accept All" }).press("Enter");
  await expect(preferences).toBeFocused();
  await page.reload();
  await expect(banner).toBeHidden();
  expect(
    await page.evaluate(() => ({
      preference: localStorage.getItem("eko.cookie.preference.v1"),
      orders: localStorage.getItem("eko.demo.orders.v1"),
      cookies: document.cookie,
    })),
  ).toEqual({ preference: "all", orders: null, cookies: "" });
});

for (const name of ["Privacy Policy", "Terms & Conditions"]) {
  test(`${name} opens from the banner and is accessible`, async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("region", { name: "Your privacy matters." })
      .getByRole("link", { name })
      .click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("link", { name: /back to storefront/i }).click();
    await expect(
      page.getByRole("button", { name: "Essential Only" }),
    ).toBeVisible();
  });
}
