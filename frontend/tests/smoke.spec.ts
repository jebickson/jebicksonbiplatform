import { expect, test } from "@playwright/test";

test("anonymous demo explores real analytics and preserves private route boundaries", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Explore Live Demo" }).click();
  await expect(page.getByText("6,400 matching records", {exact: false})).toBeVisible({timeout: 30000});
  await expect(page.getByRole("heading", {name: "Executive summary"})).toBeVisible();
  await expect(page.getByText("Business health score", {exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect((await page.request.get("/api/datasets")).status()).toBe(401);
  await page.getByRole("button", {name: "Open navigation"}).click();
  await expect(page.getByRole("link", {name: "User Management"})).toHaveCount(0);
  await page.getByRole("link", {name: "What-if Simulator"}).click();
  const forecast = page.getByRole("article").filter({hasText: "Projected revenue"}).locator("strong");
  const baseline = await forecast.textContent();
  await page.getByRole("slider", {name: "Sales volume change"}).press("End");
  await expect(forecast).not.toHaveText(baseline!);
  await page.getByRole("button", {name: "Reset scenario"}).click();
  await expect(forecast).toHaveText(baseline!);
  await page.setViewportSize({width: 820, height: 900});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(820);
  await page.keyboard.press("Control+k");
  await page.getByRole("textbox", {name: "Search pages, datasets, and records"}).fill("JB-10001");
  await page.getByRole("button", {name: /JB-10001/}).click();
  await expect(page.getByRole("cell", {name: "JB-10001", exact: true})).toBeVisible();
  await page.setViewportSize({width: 1440, height: 900});
  await page.getByRole("link", {name: "Executive Dashboard"}).click();
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await page.getByRole("button", {name: "Present", exact: true}).click();
    await expect(page.getByRole("button", {name: "Exit full screen"})).toBeVisible();
    await page.getByRole("button", {name: "Exit full screen"}).click();
  }
  await page.getByRole("link", {name: "Business Insights"}).click();
  await expect(page.getByRole("heading", {name: "Highest profit product"})).toBeVisible();
  await page.getByRole("link", {name: "Sales Forecasting"}).click();
  await page.getByLabel("Forecast metric").selectOption("profit");
  await page.getByRole("button", {name: "Run forecast"}).click();
  await expect(page.getByRole("heading", {name: "Historical and projected profit"})).toBeVisible();
  await page.getByRole("link", {name: "Reports", exact: true}).click();
  const output = page.waitForEvent("download");
  await page.getByRole("button", {name: "Download PDF"}).click();
  expect((await output).suggestedFilename()).toBe("jebickson-bi-report.pdf");
});

test("registers, imports demo, filters a real dashboard, and navigates on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Turn Business Data Into Intelligent Decisions." })).toBeVisible();
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill("Mobile Analyst");
  await page.getByLabel("Email address").fill("mobile-" + Date.now() + "@example.com");
  await page.getByLabel("Password").fill("bi-test-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Executive Dashboard" })).toBeVisible();
  await page.getByRole("button", { name: "Load synthetic demo" }).click();
  await expect(page.getByRole("heading", { name: "Total Revenue" })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("6,400 matching records", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Monthly Revenue Trend chart", { exact: true }).locator("svg.recharts-surface").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByLabel("Region", { exact: true }).selectOption("West");
  await expect(page.getByText("6,400 matching records", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Total Revenue" })).toBeVisible();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Inventory Analytics" }).click();
  await expect(page.getByRole("heading", { name: "Current stock snapshots" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("button", {name: "Switch to dark mode"}).click();
  await expect(page.locator(".workspace")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", {name: "Open navigation"}).click();
  await page.getByRole("link", {name: "Reports", exact: true}).click();
  const output = page.waitForEvent("download");
  await page.getByRole("button", {name: "Download CSV"}).click();
  expect((await output).suggestedFilename()).toBe("jebickson-bi-report.csv");
  await page.getByRole("button", {name: "Sign out"}).click();
  await expect(page.getByRole("heading", {name: "Welcome back"})).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("previews, imports, and explores an uploaded CSV", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Upload Analyst");
  await page.getByLabel("Email address").fill("upload-" + Date.now() + "@example.com");
  await page.getByLabel("Password").fill("bi-test-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("link", { name: "Upload dataset" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "fixture.csv", mimeType: "text/csv",
    buffer: Buffer.from("Date,Revenue,Product,Quantity\n2025-01-01,250,Fixture Laptop,2\n2025-01-02,500,Fixture Monitor,1"),
  });
  await page.getByRole("button", {name: "Preview dataset"}).click();
  await expect(page.getByRole("heading", {name: "Preview and column mapping"})).toBeVisible();
  await page.getByRole("button", {name: "Import dataset"}).click();
  await expect(page.getByRole("article").filter({hasText: "Total Revenue"}).getByText("$750.00", {exact: true})).toBeVisible();
  await page.getByRole("link", {name: "Data Explorer"}).click();
  await page.getByRole("textbox", {name: "Search records"}).fill("Monitor");
  await expect(page.getByRole("cell", {name: "Fixture Monitor"})).toBeVisible();
  await expect(page.getByRole("cell", {name: "Fixture Laptop"})).toHaveCount(0);
  await page.getByRole("link", {name: "Data Quality", exact: true}).click();
  await expect(page.getByRole("heading", {name: "Import quality"})).toBeVisible();
  await expect(page.getByRole("region", {name: "Field diagnostics"})).toBeVisible();
  await page.getByRole("link", {name: "Data Sources", exact: true}).click();
  await page.getByRole("button", {name: "Load synthetic demo"}).click();
  await expect(page.getByRole("row", {name: /Retail operations/})).toBeVisible({timeout: 30000});
  await page.getByRole("link", {name: "Dataset Comparison", exact: true}).click();
  await expect(page.getByRole("region", {name: "Dataset comparison"}).getByRole("cell", {name: "$750.00", exact:true}).first()).toBeVisible();
});

test("desktop navigation reaches the analytics, intelligence, and account workflows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const email = "workflows-" + Date.now() + "@example.com";
  const password = "bi-test-password-2026";
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Desktop Analyst");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", {name: "Create account"}).click();
  await page.getByRole("button", {name: "Load synthetic demo"}).click();
  await expect(page.getByRole("heading", {name: "Total Revenue"})).toBeVisible({timeout: 30000});
  await expect(page.getByLabel("Monthly Revenue Trend chart", { exact: true }).locator("svg.recharts-surface").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  const csrfCheck = await page.request.post("/api/auth/logout", { headers: { Origin: "https://other.example.com" } });
  expect(csrfCheck.status()).toBe(403);
  const navigation = page.getByRole("navigation");
  for (const [link, heading] of [
    ["Sales Analytics", "Top Performing Products"], ["Revenue Analytics", "Monthly Revenue Trend"],
    ["Customer Analytics", "Segment characteristics"], ["Financial Analytics", "Profit Trend"],
    ["ETL Pipeline", "Import history"], ["System Health", "Platform services"],
  ]) {
    await navigation.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await navigation.getByRole("link", {name: "Sales Forecasting"}).click();
  await page.getByRole("button", {name: "Run forecast"}).click();
  await expect(page.getByRole("heading", {name: "Holdout evaluation"})).toBeVisible();
  await navigation.getByRole("link", {name: "Anomaly Detection"}).click();
  await page.getByRole("button", {name: "Run detection"}).click();
  await expect(page.getByRole("region", {name: "Detected anomalies"})).toBeVisible();
  await navigation.getByRole("link", {name: "AI Business Assistant"}).click();
  await page.getByRole("button", {name: "What is the total revenue?"}).click();
  await expect(page.getByRole("log")).toContainText("Revenue for the selected dataset and filters");
  await navigation.getByRole("link", {name: "Notifications"}).click();
  await page.getByRole("button", {name: "Mark as read"}).click();
  await expect(page.getByRole("cell", {name: "Read", exact: true})).toBeVisible();
  await navigation.getByRole("link", {name: "User Profile"}).click();
  await page.getByLabel("Display name").fill("BI Analyst");
  await page.getByRole("button", {name: "Save changes"}).click();
  await expect(page.getByRole("status")).toContainText("Profile saved.");
  await page.getByRole("button", {name: "Sign out"}).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", {name: "Sign in"}).click();
  await expect(page.getByRole("heading", {name: "Executive Dashboard"})).toBeVisible();
});
