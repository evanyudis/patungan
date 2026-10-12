const { webkit, devices } = require("/tmp/pw/node_modules/playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const out = path.join(__dirname);
const base = process.env.PATUNGAN_URL || "http://127.0.0.1:3100";
const iphone = devices["iPhone 15"];

(async () => {
  const browser = await webkit.launch();
  const context = await browser.newContext({ ...iphone });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.getByRole("heading", { name: "Patungan" }).waitFor();
  await page.getByRole("button", { name: "Isi manual" }).click();
  await page.getByRole("button", { name: /Item baru/ }).click();
  await page.locator("[data-slot=sheet-content]").waitFor();

  const open = await page.evaluate(() => {
    const sheet = document.querySelector("[data-slot=sheet-content]").getBoundingClientRect();
    const overlay = document.querySelector("[data-slot=sheet-overlay]").getBoundingClientRect();
    const title = document.querySelector("[data-slot=sheet-title]").getBoundingClientRect();
    const close = document.querySelector("[data-slot=sheet-close]").getBoundingClientRect();
    const bar = document.querySelector(".app-bottom-bar");
    const input = document.querySelector("#line-label");
    const view = { width: window.innerWidth, height: window.innerHeight };
    return {
      view,
      sheet: { x: sheet.x, y: sheet.y, w: sheet.width, h: sheet.height, bottom: sheet.bottom },
      overlay: { y: overlay.y, h: overlay.height, bottom: overlay.bottom },
      overlap: !(title.right <= close.left + 1 || title.bottom <= close.top + 1),
      titleRight: title.right,
      closeLeft: close.left,
      parked: bar?.getAttribute("data-parked"),
      barVisibility: getComputedStyle(bar).visibility,
      name: input.getAttribute("name"),
      auto: input.getAttribute("autocomplete"),
      font: parseFloat(getComputedStyle(input).fontSize),
      active: document.activeElement?.id || document.activeElement?.getAttribute("data-slot") || document.activeElement?.tagName,
    };
  });
  assert.equal(open.parked, "true");
  assert.equal(open.barVisibility, "hidden");
  assert.equal(open.name, "line-label");
  assert.equal(open.auto, "off");
  assert.ok(open.font >= 16);
  assert.equal(open.overlap, false, JSON.stringify(open));
  assert.ok(open.sheet.bottom <= open.view.height + 1, JSON.stringify(open.sheet));
  assert.ok(open.overlay.bottom >= open.view.height - 1, JSON.stringify(open.overlay));
  assert.notEqual(open.active, "line-label");
  await page.screenshot({ path: path.join(out, "ios-sheet-393.png") });

  await page.locator("#line-label").tap();
  const focused = await page.locator("#line-label").evaluate((el) => {
    const style = getComputedStyle(el);
    return { outline: style.outlineStyle, shadow: style.boxShadow, active: document.activeElement === el };
  });
  assert.equal(focused.active, true);
  assert.equal(focused.outline, "none");
  assert.ok(!/rgb\(0,\s*0,\s*0\)/.test(focused.shadow) || focused.shadow === "none", focused.shadow);

  await page.setViewportSize({ width: iphone.viewport.width, height: 360 });
  await page.waitForTimeout(200);
  const keyboard = await page.evaluate(() => {
    const sheetEl = document.querySelector("[data-slot=sheet-content]");
    const sheet = sheetEl.getBoundingClientRect();
    const overlay = document.querySelector("[data-slot=sheet-overlay]").getBoundingClientRect();
    const input = document.querySelector("#line-label").getBoundingClientRect();
    const vars = {
      top: getComputedStyle(document.documentElement).getPropertyValue("--vv-top").trim(),
      height: getComputedStyle(document.documentElement).getPropertyValue("--vv-height").trim(),
      bottom: getComputedStyle(document.documentElement).getPropertyValue("--vv-bottom").trim(),
    };
    return {
      viewHeight: window.innerHeight,
      sheetBottom: sheet.bottom,
      sheetTop: sheet.top,
      inputTop: input.top,
      inputBottom: input.bottom,
      sheetHeight: sheet.height,
      overlayTop: overlay.top,
      overlayBottom: overlay.bottom,
      transitionProperty: getComputedStyle(sheetEl).transitionProperty,
      maxHeight: getComputedStyle(sheetEl).maxHeight,
      vars,
    };
  });
  assert.ok(keyboard.sheetBottom <= keyboard.viewHeight + 1, JSON.stringify(keyboard));
  assert.ok(keyboard.sheetTop >= -1, JSON.stringify(keyboard));
  assert.ok(keyboard.sheetHeight <= keyboard.viewHeight + 1, JSON.stringify(keyboard));
  assert.ok(keyboard.overlayTop <= 1 && keyboard.overlayBottom >= keyboard.viewHeight - 1, JSON.stringify(keyboard));
  assert.equal(keyboard.transitionProperty, "none");
  assert.ok(keyboard.inputTop >= keyboard.sheetTop - 1 && keyboard.inputBottom <= keyboard.sheetBottom + 1, JSON.stringify(keyboard));
  await page.screenshot({ path: path.join(out, "ios-sheet-keyboard-393.png") });

  await page.setViewportSize({ width: iphone.viewport.width, height: iphone.viewport.height });
  await page.locator("#line-label").fill("Nasi goreng");
  await page.locator("#line-price").fill("35000");
  await page.getByRole("button", { name: "Tutup" }).click();
  await page.locator("[data-slot=sheet-content]").waitFor({ state: "hidden" });
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page.getByLabel("Nama teman").fill("Anak Agung Gede Darma");
  await page.getByRole("button", { name: "Tambah teman" }).click();
  await page.getByLabel("Nama teman").fill("Dimas");
  await page.getByRole("button", { name: "Tambah teman" }).click();
  await page.getByText("Yang bayar", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Jadikan Dimas yang bayar" }).tap();
  const payer = page.getByRole("button", { name: "Dimas yang bayar" });
  const teman = await page.evaluate(() => {
    const header = document.querySelector("header")?.innerText || "";
    const heading = document.querySelector("[data-step-heading]")?.innerText || "";
    const row = [...document.querySelectorAll("li")].map((li) => li.innerText);
    const payerButton = [...document.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "Dimas yang bayar");
    const style = payerButton ? getComputedStyle(payerButton) : null;
    const box = payerButton ? payerButton.getBoundingClientRect() : null;
    const fixed = [...document.querySelectorAll("body *")].filter((node) => getComputedStyle(node).position === "fixed").map((node) => node.className?.toString?.().slice(0, 80) || node.tagName);
    return {
      header,
      heading,
      headings: document.querySelectorAll("h1").length,
      cashier: document.body.innerText.includes("Siapa yang bayar ke kasir?"),
      payers: [...document.body.innerText.matchAll(/Yang bayar/g)].length,
      row,
      outline: style?.outlineStyle,
      shadow: style?.boxShadow,
      box: box && { w: box.width, h: box.height },
      fixed,
    };
  });
  assert.equal(teman.heading, "Teman");
  assert.equal(teman.headings, 1);
  assert.equal(teman.header.includes("Teman"), false);
  assert.equal(teman.cashier, false);
  assert.equal(teman.payers, 1);
  assert.ok(teman.row.some((text) => text.includes("Anak Agung Gede Darma")));
  assert.equal(teman.outline, "none");
  assert.ok(teman.box.h >= 44 && teman.box.w >= 44, JSON.stringify(teman.box));
  await payer.waitFor();
  await page.screenshot({ path: path.join(out, "ios-teman-393.png") });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ open, focused, keyboard, teman }, null, 2));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
