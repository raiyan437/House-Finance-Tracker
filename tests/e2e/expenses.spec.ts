import AxeBuilder from "@axe-core/playwright";
import { expect, selectExpenseDate, test, type Page } from "./fixtures";

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) === 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const chunk = Buffer.alloc(12 + data.byteLength);
  chunk.writeUInt32BE(data.byteLength, 0);
  typeBytes.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 8 + data.byteLength);
  return chunk;
}

function structurallyValidUndecodablePng(): Buffer {
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", Buffer.from([0x78, 0x9c, 0xff, 0xff, 0xff, 0xff])),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const browserReceiptFormats = [
  {
    label: "JPEG",
    extension: "jpg",
    mimeType: "image/jpeg",
  },
  {
    label: "WebP",
    extension: "webp",
    mimeType: "image/webp",
  },
] as const;

async function chooseSelectOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function setSeedReceiptTerminalState(
  page: Page,
  status: "user-deleted" | "retention-expired",
): Promise<void> {
  await page.evaluate(async (terminalStatus) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("house-finance-tracker-local");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction(
          ["receiptMetadata", "receiptBlobs"],
          "readwrite",
        );
        const metadataStore = transaction.objectStore("receiptMetadata");
        const read = metadataStore.get("receipt-groceries");
        read.onerror = () => reject(read.error);
        read.onsuccess = () => {
          const current = read.result;
          if (!current) {
            transaction.abort();
            reject(new Error("The seeded receipt metadata is missing."));
            return;
          }
          metadataStore.put({
            ...current,
            contentStatus: terminalStatus,
            contentRemovedAt: "2026-08-22T10:00:00.000Z",
            ...(terminalStatus === "user-deleted"
              ? { contentRemovedByUserId: "user-raiyan" }
              : {}),
          });
          transaction.objectStore("receiptBlobs").delete("receipt-groceries");
        };
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error);
        };
        transaction.onabort = () => database.close();
      };
    });
  }, status);
}

async function attachSeedReceiptToInternetExpense(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("house-finance-tracker-local");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction(["receiptMetadata", "receiptBlobs"], "readwrite");
        const metadataStore = transaction.objectStore("receiptMetadata");
        const blobStore = transaction.objectStore("receiptBlobs");
        const metadataRead = metadataStore.get("receipt-groceries");
        const blobRead = blobStore.get("receipt-groceries");
        let metadata: Record<string, unknown> | undefined;
        let blob: Record<string, unknown> | undefined;
        metadataRead.onsuccess = () => {
          metadata = metadataRead.result as Record<string, unknown> | undefined;
        };
        blobRead.onsuccess = () => {
          blob = blobRead.result as Record<string, unknown> | undefined;
        };
        transaction.oncomplete = () => {
          database.close();
          if (!metadata || !blob) {
            reject(new Error("The seeded Receipt fixture is missing."));
            return;
          }
          const writeRequest = indexedDB.open("house-finance-tracker-local");
          writeRequest.onerror = () => reject(writeRequest.error);
          writeRequest.onsuccess = () => {
            const writeDatabase = writeRequest.result;
            const writeTransaction = writeDatabase.transaction(["receiptMetadata", "receiptBlobs"], "readwrite");
            writeTransaction.objectStore("receiptMetadata").put({ ...metadata, id: "receipt-internet", expenseId: "expense-internet", createdByUserId: "user-john", originalFilename: "internet-receipt.png" });
            writeTransaction.objectStore("receiptBlobs").put({ ...blob, receiptId: "receipt-internet" });
            writeTransaction.oncomplete = () => {
              writeDatabase.close();
              resolve();
            };
            writeTransaction.onerror = () => {
              writeDatabase.close();
              reject(writeTransaction.error);
            };
          };
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error);
        };
      };
    });
  });
}

async function insertConfirmedSettlement(
  page: Page,
  id: string,
  resolvedAt = "2026-08-13T01:00:00.000Z",
): Promise<void> {
  await page.evaluate(
    async ({ settlementId, confirmedAt }) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("house-finance-tracker-local");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("settlements", "readwrite");
          transaction.objectStore("settlements").add({
            recordVersion: 1,
            id: settlementId,
            householdId: "household-main",
            senderId: "user-sarah",
            receiverId: "user-raiyan",
            amountPoisha: 500,
            recommendationHouseholdId: "household-main",
            recommendationSenderId: "user-sarah",
            recommendationReceiverId: "user-raiyan",
            recommendationAmountPoisha: 500,
            createdAt: "2026-08-13T00:30:00.000Z",
            status: "confirmed",
            resolvedAt: confirmedAt,
          });
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => {
            database.close();
            reject(transaction.error);
          };
          transaction.onabort = () => database.close();
        };
      });
    },
    { settlementId: id, confirmedAt: resolvedAt },
  );
}

test("Multiple Expense allocates one purchase, persists its items, and honors a new financial lock", { tag: "@critical" }, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await page.goto("/expenses/new");
  await expect(page.getByRole("button", { name: "Single Expense", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Amount (BDT)").fill("12.34");
  await page.getByRole("button", { name: "Multiple Expense" }).click();
  const detailsHeading = await page.getByRole("heading", { name: "Expense Details", exact: true }).boundingBox();
  const itemsHeading = await page.getByRole("heading", { name: "Split Expense", exact: true }).boundingBox();
  expect(detailsHeading!.y).toBeLessThan(itemsHeading!.y);
  await page.getByRole("button", { name: "Single Expense", exact: true }).click();
  await expect(page.getByLabel("Amount (BDT)")).toHaveValue("12.34");
  await page.getByRole("button", { name: "Multiple Expense" }).click();
  await page.getByLabel("Expense Name").fill("Grocery run");
  await page.getByRole("button", { name: "Create Expense" }).click();
  await expect(page.getByText("Add at least one item.")).toBeVisible();

  const items = [
    ["Spinach", "80"],
    ["Vegetables", "120"],
    ["Fish", "400"],
    ["Chicken", "400"],
    ["Cream", "300"],
    ["Chips", "100"],
  ];
  for (const [index, [name, amount]] of items.entries()) {
    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByRole("textbox", { name: `Item ${index + 1} name` }).fill(name);
    await page.getByRole("textbox", { name: `Item ${index + 1} price (BDT)` }).fill(amount);
  }
  await page.getByRole("group", { name: "Shared participants" }).getByLabel("John").uncheck();
  await expect(page.getByRole("group", { name: "Items", exact: true }).locator('[draggable="true"]')).toHaveCount(0);
  await expect(page.getByText("Drag items here to assign")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Assign to for item 5" }).click();
  await expect(page.getByRole("option", { name: "Shared", exact: true }).locator("svg.lucide-users")).toBeVisible();
  const sarahOption = page.getByRole("option", { name: "Sarah only", exact: true });
  await expect(sarahOption.locator('[data-slot="avatar-fallback"]')).toHaveText("S");
  await sarahOption.click();
  const creatorAssignment = page.getByRole("combobox", { name: "Assign to for item 6" });
  await creatorAssignment.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("y");
  await expect(page.getByRole("option", { name: "You only" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(creatorAssignment).toHaveText("You only");
  await expect.poll(() => creatorAssignment.evaluate((trigger) => {
    const chevron = trigger.querySelector("svg")!;
    return trigger.getBoundingClientRect().right - chevron.getBoundingClientRect().right;
  })).toBeGreaterThanOrEqual(16);

  const summary = page.getByRole("complementary", { name: "Expense summary and actions" });
  const shares = summary.getByRole("table", { name: "Multiple Expense split by member" });
  await expect(page.getByLabel("Amount (BDT)")).toHaveValue("৳1,400.00");
  await expect(shares.getByRole("row", { name: "You ৳500.00 ৳100.00 ৳600.00" })).toBeVisible();
  await expect(shares.getByRole("row", { name: "Sarah ৳500.00 ৳300.00 ৳800.00" })).toBeVisible();
  const reimbursement = summary.getByText("Sarah owes you ৳800.00 for this expense.");
  await expect(reimbursement).toBeVisible();
  await expect(reimbursement.locator("..")).toHaveClass(/\brounded-lg\b/);
  await expect(summary.getByText("৳1,000.00", { exact: true })).toBeVisible();
  await expect(summary.getByText("৳400.00", { exact: true })).toBeVisible();
  const personalItems = summary.getByText("Personal items", { exact: true }).locator("..");
  const personalItemsDividers = () => personalItems.evaluate((row) => [
    getComputedStyle(row).borderBottomWidth,
    getComputedStyle(row.nextElementSibling!).borderTopWidth,
  ]);
  expect(await personalItemsDividers()).toEqual(["1px", "0px"]);

  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await personalItemsDividers()).toEqual(["1px", "0px"]);
  const itemName = await page.getByRole("textbox", { name: "Item 6 name" }).boundingBox();
  const assignment = await creatorAssignment.boundingBox();
  expect(assignment!.y).toBeCloseTo(itemName!.y, 0);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("button", { name: "Delete Fish" }).click();
  await expect(page.getByLabel("Amount (BDT)")).toHaveValue("৳1,000.00");
  await expect(shares.getByRole("row", { name: "You ৳300.00 ৳100.00 ৳400.00" })).toBeVisible();
  await expect(shares.getByRole("row", { name: "Sarah ৳300.00 ৳300.00 ৳600.00" })).toBeVisible();
  await expect(summary.getByText("Sarah owes you ৳600.00 for this expense.")).toBeVisible();
  expect(await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth <= root.clientWidth;
  })).toBe(true);
  await page.getByRole("button", { name: "Create Expense" }).click();
  await expect(page.getByRole("heading", { name: "Grocery run" })).toBeVisible();
  const detailsUrl = page.url();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Expense items" })).toBeVisible();
  await expect(page.getByText("Multiple Expense", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Fish", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Cream", { exact: true }).locator("..")).toContainText("Sarah only");
  await expect(page.getByText("Chips", { exact: true }).locator("..")).toContainText("You only");

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Item 4 name" })).toHaveValue("Cream");
  await page.getByRole("textbox", { name: "Item 4 name" }).fill("Body cream");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Body cream", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("textbox", { name: "Item 4 name" }).fill("Stale rename");
  await insertConfirmedSettlement(page, "settlement-manual-lock", "2026-09-13T12:00:00.000Z");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Financial details are locked", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Item 4 name" })).toHaveValue("Body cream");
  await expect(page.getByRole("combobox", { name: "Assign to for item 4" })).toBeDisabled();
  await page.getByLabel("Expense Name").fill("Grocery run after review");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page).toHaveURL(detailsUrl);
  await expect(page.getByRole("heading", { name: "Grocery run after review" })).toBeVisible();
  await expect(page.getByText("Body cream", { exact: true })).toBeVisible();
  expect(failures).toEqual([]);
});

test("expense list composes filters and opens accessible desktop rows", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/expenses");
  await expect(page.getByRole("heading", { name: "Expenses", exact: true })).toBeVisible();
  const month = page.getByRole("combobox", { name: "Month", exact: true });
  await expect(month).toContainText("September 2026");
  await month.click();
  await page.getByRole("option", { name: "August 2026", exact: true }).click();
  const paymentMethod = page.getByRole("combobox", { name: "Payment Method", exact: true });
  await expect(paymentMethod).toContainText("Payment Method");
  await expect(paymentMethod).not.toContainText("All Payment Methods");
  await expect(page.getByText("Groceries", { exact: true })).toBeVisible();
  await expect(page.getByText("Internet", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Unsettled" })).toHaveCount(2);
  await page.reload();
  await chooseSelectOption(page, "Month", "August 2026");
  await expect(page.getByRole("img", { name: "Unsettled" })).toHaveCount(2);

  await page.getByLabel("Search expenses by name").fill(" inter ");
  await chooseSelectOption(page, "Paid By", "John");
  await chooseSelectOption(page, "Payment Method", "Card");
  await expect(paymentMethod).toContainText("Card");
  await expect(page.getByText("Internet", { exact: true })).toBeVisible();
  await expect(page.getByText("Groceries", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Clear Filters" }).click();
  await expect(paymentMethod).toContainText("Payment Method");
  await month.click();
  await page.getByRole("option", { name: "August 2026", exact: true }).click();

  await page.getByRole("link", { name: "Open Internet expense details" }).focus();
  await expect(page.getByRole("link", { name: "Open Internet expense details" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Internet" })).toBeVisible();
  await expect(page.getByText("Payment Method")).toBeVisible();
  await expect(page.getByText("John Credit")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("creates, edits, reloads, and lists semantic icons with append-only plain-text comments", { tag: "@critical" }, async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/expenses/new");
  const category = page.getByRole("group", { name: "Expense Category" });
  await expect(category.getByRole("radio")).toHaveCount(12);
  await expect(category.getByRole("radio", { name: "Other" })).toBeChecked();
  await category.getByRole("radio", { name: "Pet" }).check();
  await page.getByLabel("Expense Name").fill("Cat supplies");
  await page.getByLabel("Amount (BDT)").fill("12.34");
  await selectExpenseDate(page, "2026-08-18");
  await page.getByRole("button", { name: "Create Expense" }).click();

  await expect(page).toHaveURL(/\/expenses\/(?!new$)[^/?#]+$/u);
  await expect(page.getByRole("heading", { name: "Cat supplies" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Pet category" })).toBeVisible();
  const comments = page.getByRole("heading", { name: "Comments (0)" }).locator("..");
  const body = "<script>alert('no')</script>\nSecond line";
  await comments.getByLabel("Write a comment").fill(body);
  await comments.getByRole("button", { name: "Send" }).click();
  const populatedComments = page.getByRole("heading", { name: "Comments (1)" }).locator("..");
  await expect(populatedComments).toBeVisible();
  await expect(populatedComments.getByText(body)).toBeVisible();
  await expect(populatedComments.locator("script")).toHaveCount(0);
  const longBody = "x".repeat(1000);
  await populatedComments.getByLabel("Write a comment").fill(longBody);
  await populatedComments.getByRole("button", { name: "Send" }).click();
  const longComment = page.getByRole("heading", { name: "Comments (2)" }).locator("..").getByText(longBody);
  await expect(longComment).toBeVisible();
  expect(await longComment.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.reload();
  await expect(page.getByRole("img", { name: "Pet category" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comments (2)" })).toBeVisible();
  await expect(page.getByText(body)).toBeVisible();

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await category.getByRole("radio", { name: "Repair" }).check();
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("img", { name: "Repair category" })).toBeVisible();

  await page.getByRole("link", { name: "Back to expenses" }).click();
  await chooseSelectOption(page, "Month", "August 2026");
  const headings = page.locator('[aria-hidden="true"]').filter({ hasText: "Comments" }).first().locator("span");
  await expect(headings).toHaveText(["Expense", "Settlement", "Comments", "Date", "Paid By", "Payment", "Split", "Amount"]);
  const row = page.getByRole("listitem").filter({ hasText: "Cat supplies" });
  await expect(row.getByRole("img", { name: "Repair category" })).toBeVisible();
  await expect(row).toContainText("2");

  await insertConfirmedSettlement(page, "settlement-expense-status-ui", "2026-09-12T00:00:00.000Z");
  await page.reload();
  await chooseSelectOption(page, "Month", "August 2026");
  await expect(page.locator('[role="img"][aria-label="Settled"]:visible')).toHaveCount(2);
  await expect(page.locator('[role="img"][aria-label="Unsettled"]:visible')).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: "Cat supplies" }).locator('[role="img"][aria-label="Unsettled"]:visible')).toBeVisible();

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.filter((violation) => ["serious", "critical"].includes(violation.impact ?? ""))).toEqual([]);
});

test("renders retention-expired receipt history without a broken image on Details and Edit", async ({ page }) => {
  await setSeedReceiptTerminalState(page, "retention-expired");
  await page.goto("/expenses/expense-groceries");

  await expect(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
  await expect(page.getByText("Receipt no longer available")).toBeVisible();
  await expect(page.getByText("groceries.png")).toBeVisible();
  await expect(page.getByText("Receipt files are kept for the current month and the previous two calendar months.").first()).toBeVisible();
  await expect(page.getByRole("img", { name: "groceries.png" })).toHaveCount(0);
  await expect(page.getByText("Preview unavailable")).toHaveCount(0);

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit Expense" })).toBeVisible();
  await expect(page.getByText("Receipt no longer available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter((violation) =>
      ["serious", "critical"].includes(violation.impact ?? ""),
    ),
  ).toEqual([]);
});

test("renders manually removed receipt history as a distinct terminal state", async ({ page }) => {
  await setSeedReceiptTerminalState(page, "user-deleted");
  await page.goto("/expenses/expense-groceries");

  await expect(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
  await expect(page.getByText("Receipt removed")).toBeVisible();
  await expect(page.getByText("Receipt no longer available")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "groceries.png" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove groceries.png" })).toHaveCount(0);
});

test("active members can preview another creator's Receipt while mutation remains creator-only", async ({ page }) => {
  await page.goto("/expenses/expense-groceries");
  await attachSeedReceiptToInternetExpense(page);

  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-sarah").click();
  await page.goto("/expenses/expense-groceries");
  await expect(page.getByRole("img", { name: "groceries.png" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open groceries.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove groceries.png" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);

  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-raiyan").click();
  await page.goto("/expenses/expense-internet");
  await expect(page.getByRole("img", { name: "internet-receipt.png" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open internet-receipt.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove internet-receipt.png" })).toHaveCount(0);
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("img", { name: "internet-receipt.png" })).toBeVisible();
  await expect(page.getByText("All active Household members can view available receipts. Only the Expense creator can add or remove them.")).toBeVisible();
  await expect(page.getByText("Add receipt images")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);

  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-alex").click();
  await page.goto("/expenses/expense-groceries");
  await expect(page.getByRole("img", { name: "groceries.png" })).toHaveCount(0);
  await expect(page.getByText("groceries.png")).toHaveCount(0);
});

for (const viewport of [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 900 },
  { width: 1440, height: 1024 },
] as const) {
  test(`expense controls stay usable at ${viewport.width}px @critical`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/expenses");
    if (viewport.width < 640) await page.getByRole("button", { name: "Filters", exact: true }).click();
    const paymentMethod = page.getByRole("combobox", { name: "Payment Method", exact: true });
    await expect(paymentMethod).toContainText("Payment Method");
    if (viewport.width < 640) await page.keyboard.press("Escape");
    if (viewport.width < 900) {
      await chooseSelectOption(page, "Month", "August 2026");
      const mobileMetadata = page.locator('[data-slot="expense-mobile-metadata"]').first();
      await expect(mobileMetadata.getByRole("img", { name: "Unsettled" })).toBeVisible();
      const statusBox = await mobileMetadata.getByRole("img", { name: "Unsettled" }).boundingBox();
      const dateBox = await mobileMetadata.locator("time").boundingBox();
      expect(statusBox).not.toBeNull();
      expect(dateBox).not.toBeNull();
      // The phone status pill is taller than the date and metadata can wrap.
      const sameRow = Math.abs(statusBox!.y + statusBox!.height / 2 - dateBox!.y - dateBox!.height / 2) <= 1;
      if (sameRow) expect(statusBox!.x).toBeLessThan(dateBox!.x);
      else expect(statusBox!.y + statusBox!.height).toBeLessThanOrEqual(dateBox!.y);
      if (viewport.width < 640) {
        const commentsBox = await mobileMetadata.locator('span:not([role]):has(svg)').boundingBox();
        expect(commentsBox).not.toBeNull();
        expect(dateBox!.y).toBeGreaterThanOrEqual(commentsBox!.y + commentsBox!.height);
        expect(dateBox!.x).toBeCloseTo(statusBox!.x, 0);
      }
      expect(mobileMetadata).toContainText("·");
    }
    if (viewport.width < 640) await page.getByRole("button", { name: "Filters", exact: true }).click();
    const paymentMetrics = await paymentMethod.evaluate((element) => {
      const value = element.querySelector<HTMLElement>('[data-slot="select-value"]');
      return {
        triggerWidth: element.getBoundingClientRect().width,
        valueWidth: value?.getBoundingClientRect().width ?? 0,
        whiteSpace: value ? getComputedStyle(value).whiteSpace : "",
        valueClass: value?.className ?? "",
        valueText: value?.textContent ?? "",
      };
    });
    expect(paymentMetrics.triggerWidth).toBeGreaterThanOrEqual(144);
    expect(paymentMetrics.valueWidth).toBeGreaterThan(0);
    expect(paymentMetrics.whiteSpace).toBe("nowrap");
    if (viewport.width < 640) await page.keyboard.press("Escape");

    await page.goto("/expenses/new");
    const category = page.getByRole("group", { name: "Expense Category" });
    await expect(category.getByRole("radio")).toHaveCount(12);
    for (const label of ["Wifi", "Electricity", "Gas", "Groceries", "Food", "Entertainment", "Cigarettes", "Pet", "Repair", "Household", "Loan", "Other"]) {
      await expect(category.getByText(label, { exact: true })).toHaveCount(0);
    }
    await category.getByRole("radio", { name: "Wifi" }).focus();
    await expect(page.getByRole("tooltip")).toHaveText("Wifi");
    const nameBounds = await page.getByLabel("Expense Name").boundingBox();
    const categoryBounds = await category.boundingBox();
    expect(nameBounds).not.toBeNull();
    expect(categoryBounds).not.toBeNull();
    expect(categoryBounds!.y).toBeGreaterThanOrEqual(nameBounds!.y + nameBounds!.height);
    expect(categoryBounds!.x).toBeGreaterThanOrEqual(0);
    expect(categoryBounds!.x + categoryBounds!.width).toBeLessThanOrEqual(viewport.width);
    const strip = page.getByTestId("expense-category-scroll-strip");
    const selectorMetrics = await strip.evaluate((element) => {
      const row = element.firstElementChild as HTMLElement;
      const input = row.querySelector<HTMLInputElement>('input[aria-label="Wifi"]')!;
      const button = input.closest("label") as HTMLElement;
      const icon = button.querySelector("img") as HTMLImageElement;
      return {
        stripClientWidth: element.clientWidth,
        stripScrollWidth: element.scrollWidth,
        overflowX: getComputedStyle(element).overflowX,
        rowFlexWrap: getComputedStyle(row).flexWrap,
        buttonWidth: button.getBoundingClientRect().width,
        buttonHeight: button.getBoundingClientRect().height,
        iconWidth: icon.getBoundingClientRect().width,
        iconHeight: icon.getBoundingClientRect().height,
        pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(selectorMetrics.rowFlexWrap).toBe("nowrap");
    expect(selectorMetrics.buttonWidth).toBeGreaterThanOrEqual(40);
    expect(selectorMetrics.buttonWidth).toBeLessThanOrEqual(44);
    expect(selectorMetrics.buttonHeight).toBeGreaterThanOrEqual(40);
    expect(selectorMetrics.buttonHeight).toBeLessThanOrEqual(44);
    expect(selectorMetrics.iconWidth).toBeGreaterThanOrEqual(22);
    expect(selectorMetrics.iconWidth).toBeLessThanOrEqual(24);
    expect(selectorMetrics.iconHeight).toBeGreaterThanOrEqual(22);
    expect(selectorMetrics.iconHeight).toBeLessThanOrEqual(24);
    expect(selectorMetrics.pageOverflow).toBe(false);
    if (viewport.width <= 430) {
      expect(selectorMetrics.overflowX).toBe("auto");
      expect(selectorMetrics.stripScrollWidth).toBeGreaterThan(selectorMetrics.stripClientWidth);
      await strip.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
      await expect(category.getByRole("radio", { name: "Other" })).toBeInViewport();
    }
    const dateTrigger = page.locator('[data-slot="date-picker-trigger"]');
    await expect(dateTrigger).toBeVisible();
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
    await dateTrigger.click();
    const calendar = page.getByRole("dialog");
    await expect(calendar).toBeVisible();
    const calendarBox = await calendar.boundingBox();
    expect(calendarBox).not.toBeNull();
    expect(calendarBox!.x).toBeGreaterThanOrEqual(0);
    expect(calendarBox!.y).toBeGreaterThanOrEqual(0);
    expect(calendarBox!.x + calendarBox!.width).toBeLessThanOrEqual(viewport.width);
    expect(calendarBox!.y + calendarBox!.height).toBeLessThanOrEqual(viewport.height);
    const mobileNavigation = page.getByRole("navigation", { name: "Mobile navigation" });
    if (await mobileNavigation.isVisible()) {
      const navigationBox = await mobileNavigation.boundingBox();
      expect(navigationBox).not.toBeNull();
      expect(calendarBox!.y + calendarBox!.height <= navigationBox!.y || calendarBox!.y >= navigationBox!.y + navigationBox!.height).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dateTrigger).toBeFocused();

    await page.goto("/expenses/expense-groceries");
    const comments = page.getByRole("heading", { name: /Comments \(\d+\)/u }).locator("..");
    await expect(comments.getByLabel("Write a comment")).toBeVisible();
    const commentBounds = await comments.boundingBox();
    expect(commentBounds).not.toBeNull();
    expect(commentBounds!.x).toBeGreaterThanOrEqual(0);
    expect(commentBounds!.x + commentBounds!.width).toBeLessThanOrEqual(viewport.width);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axe.violations.filter((violation) => ["serious", "critical"].includes(violation.impact ?? ""))).toEqual([]);
  });
}

test("Expense Date calendar disables dates and navigation outside the Dhaka entry window", async ({ page }) => {
  await page.goto("/expenses/new");
  await page.locator('[data-slot="date-picker-trigger"]').click();

  const calendar = page.locator("table[aria-label]");
  await expect(calendar).toBeVisible();
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();

  await page.getByRole("button", { name: "Previous month" }).click();
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled();

  const earliestMonth = await calendar.getAttribute("aria-label");
  expect(earliestMonth).toMatch(/^\w+ \d{4}$/u);
  await expect(page.getByRole("button", { name: new RegExp(`^1 ${earliestMonth}(?:,|$)`, "u") })).toBeEnabled();

  const disabledVisibleDates = calendar.locator("button:disabled");
  expect(await disabledVisibleDates.count()).toBeGreaterThan(0);
  await expect(disabledVisibleDates.first()).toHaveAttribute("aria-label", /\d/u);

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.filter((violation) => ["serious", "critical"].includes(violation.impact ?? ""))).toEqual([]);
});

test("Expense Date bounds stay server-authoritative across browser timezones", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Timezone emulation in this test uses Chromium CDP.",
  );
  const session = await page.context().newCDPSession(page);
  let authoritativeMonth: string | null = null;

  for (const timezoneId of ["UTC", "Asia/Dhaka", "America/Los_Angeles"]) {
    await session.send("Emulation.setTimezoneOverride", { timezoneId });
    await page.goto("/expenses/new");
    await page.locator('[data-slot="date-picker-trigger"]').click();
    const calendar = page.locator("table[aria-label]");
    const month = await calendar.getAttribute("aria-label");
    authoritativeMonth ??= month;
    expect(month).toBe(authoritativeMonth);
    await expect(
      page.getByRole("button", { name: "Next month" }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
  }
});

for (const withReceipt of [true, false]) {
  test(
    `creates and reloads an exact percentage expense ${withReceipt ? "with" : "without"} a receipt`,
    { tag: "@critical" },
    async ({ page }) => {
      await page.goto("/expenses/new");
      await expect(
        page.getByRole("heading", { name: "Add Expense" }),
      ).toBeVisible();
      await expect(
        page.getByText("You", { exact: true }).first(),
      ).toBeVisible();
      await expect(page.getByRole("radio", { name: "cash" })).toBeChecked();
      await expect(page.getByRole("checkbox", { name: "You" })).toBeChecked();

      await page.getByLabel("Expense Name").fill("Percentage dinner");
      await page.getByLabel("Amount (BDT)").fill("100");
      await selectExpenseDate(page, "2026-08-18");
      await page.getByRole("radio", { name: "percentage" }).check();
      await page.getByLabel("Percentage share for Raiyan").fill("33.34");
      await page.getByLabel("Percentage share for John").fill("33.33");
      await page.getByLabel("Percentage share for Sarah").fill("33.33");
      await expect(
        page.getByText("Percentages must total exactly 100%."),
      ).toHaveCount(0);

      if (withReceipt) {
        const png = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        );
        await page.locator('input[type="file"]').setInputFiles({
          name: "dinner.png",
          mimeType: "image/png",
          buffer: png,
        });
        await expect(page.getByText("dinner.png")).toBeVisible();
      }
      await page.getByRole("button", { name: "Create Expense" }).click();

      await expect(
        page.getByRole("heading", { name: "Percentage dinner" }),
      ).toBeVisible();
      await expect(
        page.getByText("18 Aug 2026", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText("33.34%", { exact: false })).toBeVisible();
      if (withReceipt) {
        await expect(page.getByText("dinner.png")).toBeVisible();
        await expect(
          page.getByRole("img", { name: "dinner.png" }),
        ).toBeVisible();
      }
      await expect(page.getByText("Preview unavailable")).toHaveCount(0);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Percentage dinner" }),
      ).toBeVisible();
      await expect(page.getByText("33.34%", { exact: false })).toBeVisible();
      if (withReceipt)
        await expect(
          page.getByRole("img", { name: "dinner.png" }),
        ).toBeVisible();
      await expect(page.getByText("Preview unavailable")).toHaveCount(0);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        results.violations.filter((violation) =>
          ["serious", "critical"].includes(violation.impact ?? ""),
        ),
      ).toEqual([]);
    },
  );
}

for (const format of browserReceiptFormats) {
  test(`decodes, persists, reloads, and previews a valid ${format.label} receipt`, async ({ page }) => {
    await page.goto("/expenses/new");
    await page.getByLabel("Expense Name").fill(`${format.label} receipt expense`);
    await page.getByLabel("Amount (BDT)").fill("1.01");
    await selectExpenseDate(page, "2026-08-18");
    const filename = `receipt.${format.extension}`;
    const imageBytes = await page.evaluate(async (mimeType) => {
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");
      context.fillStyle = "#b7ef46";
      context.fillRect(0, 0, 2, 2);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error(`Could not encode ${mimeType}.`)), mimeType, 0.9),
      );
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, format.mimeType);
    await page.locator('input[type="file"]').setInputFiles({
      name: filename,
      mimeType: format.mimeType,
      buffer: Buffer.from(imageBytes),
    });
    await page.getByRole("button", { name: "Create Expense" }).click();

    await expect(page.getByRole("heading", { name: `${format.label} receipt expense` })).toBeVisible();
    await expect(page.getByRole("img", { name: filename })).toBeVisible();
    await expect(page.getByText("Preview unavailable")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("img", { name: filename })).toBeVisible();
    await expect(page.getByText("Preview unavailable")).toHaveCount(0);
  });
}

test("expense validation stays quiet until interaction and focuses invalid fields on submit", { tag: "@critical" }, async ({ page }) => {
  await page.goto("/expenses/new");
  const name = page.getByLabel("Expense Name");
  const amount = page.getByLabel("Amount (BDT)");

  await expect(name).toHaveAttribute("aria-invalid", "false");
  await expect(amount).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByText("Expense Name is required.", { exact: true })).toHaveCount(0);

  await name.focus();
  await amount.focus();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Expense Name is required.", { exact: true })).toBeVisible();

  await name.fill("Temporary");
  await name.fill("");
  await expect(name).toHaveAttribute("aria-invalid", "true");

  await page.getByRole("button", { name: "Create Expense" }).click();
  await expect(name).toBeFocused();
  await expect(amount).toHaveAttribute("aria-invalid", "true");

  await name.fill("Focused validation");
  await page.getByRole("button", { name: "Create Expense" }).click();
  await expect(amount).toBeFocused();
});

test("rejects structurally valid but undecodable receipt content before persistence", async ({ page }) => {
  await page.goto("/expenses/new");
  await page.getByLabel("Expense Name").fill("Malformed receipt expense");
  await page.getByLabel("Amount (BDT)").fill("10");
  await selectExpenseDate(page, "2026-08-18");
  await page.locator('input[type="file"]').setInputFiles({
    name: "malformed.png",
    mimeType: "image/png",
    buffer: structurallyValidUndecodablePng(),
  });
  await page.getByRole("button", { name: "Create Expense" }).click();

  await expect(page.getByText("Receipt content is not a valid supported image.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/u);
  await page.goto("/expenses");
  await expect(page.getByText("Malformed receipt expense", { exact: true })).toHaveCount(0);
});

test("mobile expense cards and the one-page form remain clear of bottom navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/expenses");
  await page.getByRole("combobox", { name: "Month", exact: true }).click();
  await page.getByRole("option", { name: "August 2026", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open Groceries expense details" })).toBeVisible();
  await page.goto("/expenses/new");
  await expect(page.getByRole("heading", { name: "Add Expense" })).toBeVisible();
  const createButton = page.getByRole("button", { name: "Create Expense" });
  await createButton.scrollIntoViewIfNeeded();
  const [buttonBox, navigationBox] = await Promise.all([
    createButton.boundingBox(),
    page.locator('nav[aria-label="Mobile navigation"]').boundingBox(),
  ]);
  expect(buttonBox).not.toBeNull();
  expect(navigationBox).not.toBeNull();
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(navigationBox!.y);
});

test("leader Card editing stays opaque and normal members remain view-only", { tag: "@critical" }, async ({ page }) => {
  await page.goto("/expenses/expense-internet");
  await expect(page.getByRole("heading", { name: "Internet" })).toBeVisible();
  await expect(page.getByText("11 Aug 2026", { exact: true })).toBeVisible();
  await expect(page.getByText("John Credit")).toHaveCount(0);
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.locator('[data-slot="date-picker-trigger"]')).toContainText("11 Aug 2026");
  await expect(page.getByText("The existing private Card association will be preserved opaquely.")).toBeVisible();
  await expect(page.getByText("John Credit")).toHaveCount(0);
  await page.getByRole("radio", { name: "cash" }).check();
  await page.getByText("Confirm changing the current Payment Method from Card to Cash.").click();
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("heading", { name: "Internet" })).toBeVisible();
  await expect(page.getByText("cash", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("John Credit")).toHaveCount(0);

  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-sarah").click();
  await page.goto("/expenses/expense-groceries");
  await expect(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
});

test(
  "a stale Expense Save reloads the confirmed-settlement lock without committing",
  { tag: "@critical" },
  async ({ page }) => {
    const initialReceiptCount = await page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("house-finance-tracker-local");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      try {
        return await new Promise<number>((resolve, reject) => {
          const request = database
            .transaction("receiptMetadata", "readonly")
            .objectStore("receiptMetadata")
            .count();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });
      } finally {
        database.close();
      }
    });
    await page.goto("/expenses/expense-groceries/edit");
    await expect(
      page.getByRole("heading", { name: "Edit Expense" }),
    ).toBeVisible();

    await page.getByLabel("Expense Name").fill("Preserved stale draft");
    await page.getByLabel("Amount (BDT)").fill("301");
    await page.locator('input[type="file"]').setInputFiles({
      name: "draft.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await expect(page.getByText("draft.png", { exact: true })).toBeVisible();

    await insertConfirmedSettlement(page, "settlement-stale-edit");
    await page.getByRole("button", { name: "Save Changes" }).click();

    await expect(
      page.getByText(/Financial details are now locked/u),
    ).toBeVisible();
    await expect(
      page.getByText("Financial details are locked", { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Expense Name")).toHaveValue(
      "Preserved stale draft",
    );
    await expect(page.getByLabel("Amount (BDT)")).toHaveValue("300.00");
    await expect(page.getByLabel("Amount (BDT)")).toBeDisabled();
    await expect(page.getByText("draft.png", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/expenses\/expense-groceries\/edit$/u);

    const persisted = await page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("house-finance-tracker-local");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      const transaction = database.transaction(
        ["expenses", "receiptMetadata", "auditEvents"],
        "readonly",
      );
      const expense = await new Promise<Record<string, unknown>>(
        (resolve, reject) => {
          const request = transaction
            .objectStore("expenses")
            .get("expense-groceries");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        },
      );
      const receipts = await new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore("receiptMetadata").getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      const audits = await new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore("auditEvents").getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      database.close();
      return {
        expense,
        receiptCount: receipts.length,
        auditCount: audits.length,
      };
    });

    expect(persisted.expense.name).toBe("Groceries");
    expect(persisted.expense.amountPoisha).toBe(30000);
    expect(persisted.receiptCount).toBe(initialReceiptCount);
    expect(persisted.auditCount).toBe(3);
  },
);

test("the leader alone can delete another member's Household Expense", { tag: "@critical" }, async ({ page }) => {
  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-john").click();
  await page.goto("/expenses/expense-internet");
  await expect(page.getByRole("heading", { name: "Internet", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "More expense actions" })).toHaveCount(0);

  await page.getByTestId("development-tools-trigger").click();
  await page.getByTestId("development-identity-user-raiyan").click();
  await page.getByRole("button", { name: "More expense actions" }).click();
  await page.getByRole("menuitem", { name: "Delete Expense" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete Expense" }).click();
  await expect(page).toHaveURL(/\/expenses$/);
  await page.goto("/expenses/expense-internet");
  await expect(page.getByRole("status").filter({ hasText: /^Deleted$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "More expense actions" })).toHaveCount(0);
});

test("a stale Expense Delete reloads the lock and leaves the Expense active", { tag: "@critical" }, async ({ page }) => {
  await page.goto("/expenses/expense-groceries");
  await expect(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
  await page.getByRole("button", { name: "More expense actions" }).click();
  await page.getByRole("menuitem", { name: "Delete Expense" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();

  await insertConfirmedSettlement(page, "settlement-stale-delete");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete Expense" })
    .click();

  await expect(page.getByText("Financial details are locked", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "This expense is part of settled financial history and can no longer be deleted.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "More expense actions" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/expenses\/expense-groceries$/u);

  const persisted = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("house-finance-tracker-local");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const transaction = database.transaction(
      ["expenses", "auditEvents"],
      "readonly",
    );
    const expense = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = transaction.objectStore("expenses").get("expense-groceries");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const audits = await new Promise<unknown[]>((resolve, reject) => {
      const request = transaction.objectStore("auditEvents").getAll();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    database.close();
    return { expense, auditCount: audits.length };
  });

  expect(persisted.expense.deletedAt).toBeUndefined();
  expect(persisted.auditCount).toBe(3);
});
