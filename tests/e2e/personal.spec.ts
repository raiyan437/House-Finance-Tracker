import { expect, test } from "./fixtures";

test("Personal combines the saved household share with private records across reloads and account switches", { tag: "@critical" }, async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/cards");
  await page.getByRole("button", { name: "Add Card" }).first().click();
  const cardDialog = page.getByRole("dialog", { name: "Add Card" });
  await cardDialog.getByLabel("Card Name").fill("Travel Card");
  await cardDialog.getByRole("radio", { name: "Credit" }).click();
  await cardDialog.getByRole("radio", { name: "Red", exact: true }).click();
  await cardDialog.getByRole("button", { name: "Add Card" }).click();
  await expect(page.getByRole("list", { name: "Your active Cards" }).getByText("Travel Card", { exact: true })).toBeVisible();

  await page.goto("/expenses/new");
  await page.getByRole("button", { name: "Multiple Expense" }).click();
  await page.getByLabel("Expense Name").fill("Shared grocery run");
  for (const [index, name, price] of [[1, "Shared groceries", "90"], [2, "Assigned item", "20"]] as const) {
    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByRole("textbox", { name: `Item ${index} name` }).fill(name);
    await page.getByRole("textbox", { name: `Item ${index} price (BDT)` }).fill(price);
  }
  await page.getByRole("combobox", { name: "Assign to for item 2" }).click();
  await page.getByRole("option", { name: "You only" }).click();
  await page.getByRole("button", { name: "Create Expense" }).click();
  await expect(page).toHaveURL(/\/expenses\/(?!new$)[^/]+$/);

  const sidebar = page.getByRole("navigation", { name: "Primary navigation" });
  const header = page.getByRole("navigation", { name: "Header navigation" });
  for (const navigation of [sidebar, header]) {
    const destinations = await navigation.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    const index = destinations.indexOf("/personal");
    expect(destinations.slice(index - 1, index + 2)).toEqual(["/settlements", "/personal", "/cards"]);
  }
  await header.getByRole("link", { name: "Navigate to Personal" }).click();
  await expect(sidebar.getByRole("link", { name: "Personal", exact: true })).toHaveAttribute("aria-current", "page");
  const sharedEntry = page.getByRole("listitem").filter({ hasText: "Shared grocery run" });
  await expect(sharedEntry).toContainText("Your share ৳50.00");
  await expect(sharedEntry).toContainText("You paid ৳110.00");

  await page.getByRole("button", { name: "Set salary" }).click();
  await page.getByLabel("Salary (BDT)").fill("1000.01");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("৳950.01", { exact: true })).toBeVisible();

  const privateExpenses = page.getByRole("region", { name: "Personal expenses" });
  await privateExpenses.getByRole("button", { name: "Add expense" }).click();
  const addDialog = page.getByRole("dialog", { name: "Add personal expense" });
  await expect(addDialog.locator('input[type="file"]')).toHaveCount(0);
  await addDialog.getByLabel("Expense name").fill("Private transit");
  await addDialog.getByLabel("Expense date").fill("2026-09-13");
  await addDialog.getByLabel("Amount (BDT)").fill("12.345");
  await addDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(addDialog.getByText(/up to two decimal places/)).toBeVisible();
  await addDialog.getByLabel("Amount (BDT)").fill("12.34");
  await expect(addDialog.getByText("Loading your cards…")).toHaveCount(0);
  await addDialog.getByRole("combobox", { name: "Card used" }).click();
  await expect(page.getByRole("option", { name: "John Credit", exact: false })).toHaveCount(0);
  await page.getByRole("option", { name: "Travel Card · Credit" }).click();
  await addDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("৳937.67", { exact: true })).toBeVisible();

  await page.reload();
  await expect(privateExpenses.getByText("Private transit", { exact: true })).toBeVisible();
  await expect(privateExpenses.getByText("Travel Card · Credit", { exact: true })).toBeVisible();
  await expect(page.getByText("৳1,000.01", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit Private transit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit personal expense" });
  await expect(editDialog.getByRole("combobox", { name: "Card used" })).toHaveText("Travel Card · Credit");
  await editDialog.getByLabel("Amount (BDT)").fill("15.34");
  await editDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("৳934.67", { exact: true })).toBeVisible();
  await expect(header.locator('.journey-glass-ink-item').filter({ hasText: "Personal" })).toHaveCount(1);
  await expect(sidebar.locator('.journey-glass-ink-item .lucide-wallet')).toHaveCount(1);
  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-john").click();
  await expect(sharedEntry).toContainText("Your share ৳30.00");
  await expect(privateExpenses.getByText("Private transit", { exact: true })).toHaveCount(0);
  await expect(privateExpenses.getByText("Travel Card · Credit", { exact: true })).toHaveCount(0);
  await expect(page.getByText("৳1,000.01", { exact: true })).toHaveCount(0);
  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-alex").click();
  await expect(page.getByText(/after you join a household/)).toBeVisible();
  await expect(page).toHaveURL(/\/personal$/);
  expect(errors).toEqual([]);
});

test("Personal fits the phone dock and moves and removes private expenses", { tag: "@critical" }, async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 320, height: 720 });
  const dock = page.getByRole("navigation", { name: "Mobile navigation" });
  await dock.getByRole("button", { name: /^More/ }).click();
  const sheet = page.getByRole("dialog");
  const items = await sheet.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(items.slice(0, 2)).toEqual(["/personal", "/cards"]);
  await sheet.getByRole("link", { name: "Personal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Personal", exact: true })).toBeVisible();
  await expect(dock.getByRole("button", { name: /^More/ })).toHaveAttribute("aria-current", "page");
  await page.getByRole("region", { name: "Personal expenses" }).getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add personal expense" });
  await dialog.getByLabel("Expense name").fill("Private mobile entry");
  await dialog.getByLabel("Expense date").fill("2026-09-13");
  await dialog.getByLabel("Amount (BDT)").fill("25.31");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await page.getByRole("button", { name: "Edit Private mobile entry" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit personal expense" });
  await editDialog.getByLabel("Expense date").fill("2026-08-31");
  await editDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("No personal expenses for this month.")).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  const entry = page.getByRole("listitem").filter({ hasText: "Private mobile entry" });
  await expect(entry).toContainText("৳25.31");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await entry.getByRole("button", { name: "Remove Private mobile entry" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove expense" }).click();
  await expect(page.getByText("No personal expenses for this month.")).toBeVisible();
  await page.getByRole("button", { name: "Current month" }).click();
  await expect(page.getByRole("heading", { name: "September 2026" })).toBeVisible();
});

test("Personal bounds calendar navigation, shows ten newest rows, and keeps the full monthly total", { tag: "@critical" }, async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-05T12:00:00.000Z"));
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("house-finance-tracker-local");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(["personalExpenses", "expenses"], "readwrite");
        const personal = tx.objectStore("personalExpenses");
        const household = tx.objectStore("expenses");
        const write = (id: string, name: string, date: string, createdAt: string) => {
          personal.add({ ownerId: "user-raiyan", id, name, date, amount: 100, revision: 1, createdAt, updatedAt: createdAt });
        };
        const source = household.get("expense-groceries");
        source.onsuccess = () => {
          for (let index = 1; index <= 11; index += 1) {
            const number = String(index).padStart(2, "0");
            const createdAt = `2026-12-05T01:${number}:00.000Z`;
            write(`private-${number}`, `Private entry ${number}`, "2026-12-05", createdAt);
            household.add({ ...source.result, id: `household-${number}`, name: `Household entry ${number}`, expenseDate: "2026-12-05", createdAt, updatedAt: createdAt });
          }
          write("october-data", "October boundary entry", "2026-10-01", "2026-10-01T12:00:00.000Z");
          write("september-data", "Expired private entry", "2026-09-30", "2026-09-30T12:00:00.000Z");
          write("future-data", "Future private entry", "2026-12-06", "2026-12-05T12:00:00.000Z");
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  });
  await page.goto("/personal");

  const previousMonth = page.getByRole("button", { name: "Previous month" });
  const nextMonth = page.getByRole("button", { name: "Next month" });
  await expect(nextMonth).toBeDisabled();
  const personal = page.getByRole("region", { name: "Personal expenses" });
  const household = page.getByRole("region", { name: "Household expenses" });
  const personalPager = personal.getByRole("navigation", { name: "Personal expenses pagination" });
  const householdPager = household.getByRole("navigation", { name: "Household expenses pagination" });
  const personalRows = personal.getByRole("listitem");
  await expect(personalRows).toHaveCount(10);
  await expect(personalRows.first()).toContainText("Private entry 11");
  await expect(personalRows.last()).toContainText("Private entry 02");
  await expect(household.getByRole("listitem")).toHaveCount(10);
  await expect(household.getByRole("listitem").first()).toContainText("Household entry 11");
  await expect(page.getByText("৳11.00", { exact: true })).toBeVisible();
  await expect(page.getByText("Future private entry", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Expired private entry", { exact: true })).toHaveCount(0);

  await personalPager.getByRole("button", { name: "Next expenses page" }).click();
  await expect(personalRows).toHaveCount(1);
  await expect(personalRows.first()).toContainText("Private entry 01");
  await expect(householdPager.getByText("1 / 2", { exact: true })).toBeVisible();
  await expect(page.getByText("৳11.00", { exact: true })).toBeVisible();
  await previousMonth.click();
  await expect(page.getByRole("heading", { name: "November 2026" })).toBeVisible();
  await previousMonth.click();
  await expect(previousMonth).toBeDisabled();
  await expect(personal.getByText("October boundary entry", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Current month" }).click();
  await expect(personalRows).toHaveCount(10);
  await personalPager.getByRole("button", { name: "Next expenses page" }).click();
  await personal.getByRole("button", { name: "Remove Private entry 01" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove expense" }).click();
  await expect(personalRows).toHaveCount(10);
  await expect(personalPager).toHaveCount(0);
  await expect(page.getByText("৳10.00", { exact: true })).toBeVisible();

  await personal.getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add personal expense" });
  const date = dialog.getByLabel("Expense date");
  await expect(date).toHaveAttribute("min", "2026-10-01");
  await expect(date).toHaveAttribute("max", "2026-12-05");
  await dialog.getByLabel("Expense name").fill("Invalid date expense");
  await dialog.getByLabel("Amount (BDT)").fill("1");
  await date.fill("2027-01-01");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Choose today or an earlier date.")).toBeVisible();
  await date.fill("2026-09-30");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Choose a date in the current month or the previous two months.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

  await previousMonth.click();
  await previousMonth.click();
  await expect(personal.getByText("October boundary entry", { exact: true })).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-12-31T18:00:00.000Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("heading", { name: "January 2027" })).toBeVisible();
  await expect(nextMonth).toBeDisabled();
  await expect(personal.getByText("October boundary entry", { exact: true })).toHaveCount(0);

  await page.goto("/expenses?month=2026-12");
  const expenses = page.locator(".journey-expense-row");
  const householdExpensePager = page.getByRole("navigation", { name: "Expenses pagination", exact: true });
  await expect(expenses).toHaveCount(10);
  await expect(expenses.first()).toContainText("Household entry 11");
  await expect(expenses.last()).toContainText("Household entry 02");
  await householdExpensePager.getByRole("button", { name: "Next expenses page" }).click();
  await expect(expenses).toHaveCount(1);
  await expect(expenses.first()).toContainText("Household entry 01");
  await expect(householdExpensePager.getByRole("button", { name: "Next expenses page" })).toBeDisabled();
  await page.getByRole("combobox", { name: "Month", exact: true }).click();
  await expect(page.getByRole("option", { name: "October 2026", exact: true })).toHaveCount(0);
  await page.getByRole("option", { name: "Last 3 Months", exact: true }).click();
  await expect(expenses).toHaveCount(10);
  const stored = await page.evaluate(async () => new Promise<readonly unknown[]>((resolve, reject) => {
    const open = indexedDB.open("house-finance-tracker-local");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(["expenses", "personalExpenses", "receiptMetadata", "carriedExpenseBalances"], "readonly");
      const oldExpense = tx.objectStore("expenses").get("expense-groceries");
      const oldPersonal = tx.objectStore("personalExpenses").get(["user-raiyan", "october-data"]);
      const oldReceipt = tx.objectStore("receiptMetadata").get("receipt-groceries");
      const carried = tx.objectStore("carriedExpenseBalances").get("household-main");
      tx.oncomplete = () => { db.close(); resolve([oldExpense.result, oldPersonal.result, oldReceipt.result, Boolean(carried.result)]); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  }));
  expect(stored).toEqual([undefined, undefined, undefined, true]);
});
