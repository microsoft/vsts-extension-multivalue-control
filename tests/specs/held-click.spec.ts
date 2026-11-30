import { expect, test } from "@playwright/test";
import { HarnessConfig, MultiValuePage } from "../support/MultiValuePage";

const targetValue = "Pineapple with a long descriptive label";
const sources: { name: string; config: HarnessConfig }[] = [
  { name: "explicit Values", config: { Values: `Apple;${targetValue};Banana` } },
  { name: "backing-field suggestions", config: { allowedValues: ["Apple", targetValue, "Banana"] } },
  { name: "picklist suggestions", config: { isPicklist: true, allowedValues: ["Apple", targetValue, "Banana"] } },
  {
    name: "Values overriding picklist suggestions",
    config: { Values: `Apple;${targetValue};Banana`, isPicklist: true, allowedValues: ["Ignored"] },
  },
];

test.describe("filtered held-click selection", () => {
  for (const source of sources) {
    for (const hitTarget of ["label text", "checkbox square"] as const) {
      test(`held single click, ${source.name}, ${hitTarget}`, async ({ page }) => {
        const control = await MultiValuePage.open(page, { ...source.config, LabelDisplayLength: 100 });
        await control.noSelection.click();
        await control.filterInput.pressSequentially("pine");
        const option = control.checkbox(targetValue);
        await expect(control.filterInput).toBeFocused();
        await expect(option).toBeVisible();

        // Hold one click beyond the 150ms blur timeout; never retry or double-click.
        await option.locator(hitTarget === "label text" ? ".ms-Checkbox-text" : ".ms-Checkbox-checkbox")
          .click({ delay: 250 });

        await expect(control.tags.locator(".tag-text")).toHaveText([targetValue]);
        await expect(control.noSelection).toHaveCount(0);
        await expect.poll(() => control.fieldValue()).toBe(targetValue);
        await expect.poll(() => control.setFieldValueCalls()).toEqual([targetValue]);
        await expect(control.options).toBeVisible();
        await expect(option.locator("input")).toBeChecked();
      });
    }
  }

  test("an aborted held press does not select an option", async ({ page }) => {
    const control = await MultiValuePage.open(page, { Values: "Apple;Banana" });
    await control.noSelection.click();
    await control.filterInput.pressSequentially("ban");
    const position = await control.checkbox("Banana").locator(".ms-Checkbox-text").evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    });

    await page.mouse.move(position.x, position.y);
    await page.mouse.down();
    await page.waitForTimeout(250);
    await expect(control.options).toBeVisible();
    await expect(control.filterInput).toBeFocused();
    expect(await control.setFieldValueCalls()).toEqual([]);
    await page.mouse.move(600, 500);
    await page.mouse.up();

    await expect(control.tags).toHaveCount(0);
    await expect(control.noSelection).toBeVisible();
    expect(await control.fieldValue()).toBe("");
    expect(await control.setFieldValueCalls()).toEqual([]);
    await expect(control.options).toBeVisible();

    await page.mouse.click(600, 500);
    await expect(control.options).toBeHidden();
  });

  test("a filtered checkbox remains keyboard accessible", async ({ page }) => {
    const control = await MultiValuePage.open(page, { Values: "Apple;Banana" });
    await control.noSelection.click();
    await control.filterInput.pressSequentially("ban");
    await control.filterInput.press("Tab");
    const checkbox = control.checkbox("Banana").locator("input");
    await expect(checkbox).toBeFocused();

    await checkbox.press("Space");

    await expect(checkbox).toBeChecked();
    await expect(control.tags.locator(".tag-text")).toHaveText(["Banana"]);
    await expect.poll(() => control.fieldValue()).toBe("Banana");
    await expect.poll(() => control.setFieldValueCalls()).toEqual(["Banana"]);
    await expect(control.options).toBeVisible();
  });
});
