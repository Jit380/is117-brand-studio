import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const key = "eko.demo.orders.v1";
async function add(page, quantity = "2") {
  await page.getByRole("radio", { name: "M", exact: true }).check();
  await page.getByLabel("Quantity", { exact: true }).fill(quantity);
  await page.getByRole("button", { name: "Add to demo bag" }).click();
}
for (const width of [320, 375, 768, 1280]) {
  test(`edit, confirm once and recover the same receipt at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await add(page);
    await page.getByLabel("Decrease size M").click();
    await expect(page.locator("#total")).toHaveText("$20.00");
    await page.getByLabel("Increase size M").click();
    await expect(page.locator("#total")).toHaveText("$40.00");
    await page.locator("#review").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#panel-title")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#review")).toBeFocused();
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
    await page.keyboard.press("Enter");
    const confirm = page.getByRole("button", { name: "Confirm demo order" });
    await confirm.evaluate((b) => {
      b.click();
      b.click();
    });
    await expect(page.locator("#panel-title")).toHaveText("Order confirmed.");
    const ref = await page.locator(".receipt-ref").innerText();
    expect(ref).toMatch(/^EKO-[a-f0-9-]{36}$/);
    await page.reload();
    for (const productFirst of [false, true]) {
      if (productFirst) {
        await page.goto("/?view=product");
        await expect(
          page.getByRole("radio", { name: "M", exact: true }),
        ).toBeInViewport();
      }
      await page.locator("[data-history]").first().click();
      await expect(page.locator(".receipt-ref")).toHaveText([ref]);
      await expect(page.locator("#panel-content")).toContainText(
        "Size M · Qty 2 · $40.00",
      );
      await expect(page.locator("#panel-content")).toContainText(
        "Total · $40.00",
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator("dialog")
          .evaluate((d) => d.scrollWidth <= d.clientWidth),
      ).toBe(true);
      if (width === 375)
        expect(
          (await new AxeBuilder({ page }).analyze()).violations.map(
            (v) => v.id,
          ),
        ).toEqual([]);
      await page.keyboard.press("Escape");
    }
    await page.locator("[data-history]").first().click();
    await page.getByText("Clear order history", { exact: true }).click();
    await page.getByText("Confirm clear", { exact: true }).click();
    await expect(page.locator("#panel-content")).toContainText(
      "No saved demo orders",
    );
  });
}
test("invalid quantity, multiple sizes and last removal", async ({ page }) => {
  await page.goto("/?view=product");
  await add(page, "0");
  await expect(page.locator("#quantity-error")).toBeVisible();
  await expect(page.locator("#review")).toBeDisabled();
  await add(page);
  await page.getByRole("radio", { name: "XL", exact: true }).check();
  await page.getByRole("button", { name: "Add to demo bag" }).click();
  await expect(page.locator("#total")).toHaveText("$80.00");
  await page.getByLabel("Remove size M").click();
  await page.getByLabel("Remove size XL").click();
  await expect(page.locator("#total")).toHaveText("$0.00");
  await expect(page.locator("#review")).toBeDisabled();
});
for (const mode of ["corrupt", "blocked"]) {
  test(`${mode} storage preserves bag without false confirmation`, async ({
    page,
  }) => {
    await page.addInitScript(
      ({ mode, key }) => {
        if (mode === "corrupt") localStorage.setItem(key, "{}");
        else
          Storage.prototype.setItem = () => {
            throw new Error("Blocked");
          };
      },
      { mode, key },
    );
    await page.goto("/");
    await add(page);
    await page.locator("#review").click();
    await page.getByText("Confirm demo order", { exact: true }).click();
    await expect(page.locator("#panel-error")).toContainText("Couldn’t save");
    await expect(page.locator("#bag-count")).toHaveText("2");
    await expect(page.locator(".receipt-ref")).toHaveCount(0);
  });
}
