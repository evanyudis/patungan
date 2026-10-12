const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "/tmp/pw/node_modules/playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const outDir = path.join(__dirname);
const base = process.env.PATUNGAN_URL || "http://127.0.0.1:3100";
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

function shot(page, name) {
  return page.screenshot({ path: path.join(outDir, name) });
}

function blur(page) {
  return page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
}

async function fillPrice(page, selector, digits) {
  const input = page.locator(selector);
  await input.click();
  await input.fill("");
  await input.pressSequentially(digits);
  return input.inputValue();
}

async function manualBill(page, width) {
  await page.goto(base);
  await page.getByRole("heading", { name: "Patungan" }).waitFor();
  const files = await page.locator("input[type=file]").evaluateAll((els) => els.map((el) => ({
    label: el.parentElement?.innerText?.replace(/\s+/g, " ").trim(),
    capture: el.getAttribute("capture"),
  })));
  assert.deepEqual(files.find((file) => file.label?.includes("Ambil Foto"))?.capture, "environment");
  assert.equal(files.find((file) => file.label?.includes("Pilih Foto"))?.capture, null);
  await shot(page, `01-mulai-${width}.png`);

  await page.getByRole("button", { name: "Isi manual" }).click();
  await page.getByRole("heading", { name: "Item di bon" }).waitFor();
  await page.getByRole("button", { name: "Tambah minimal 1 item" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Tambah minimal 1 item" }).isDisabled(), true);
  await page.getByRole("button", { name: /Item baru/ }).click();
  await page.getByLabel("Nama", { exact: true }).fill("Nasi goreng");
  assert.equal(await fillPrice(page, "#line-price", "35000"), "35.000");
  await page.getByRole("button", { name: "Tutup" }).click();
  await page.getByRole("button", { name: "Tambah item" }).click();
  await page.getByRole("button", { name: /Item baru/ }).click();
  await page.getByLabel("Nama", { exact: true }).fill("Es teh");
  assert.equal(await fillPrice(page, "#line-price", "15000"), "15.000");
  await page.getByRole("button", { name: "Tutup" }).click();
  await page.getByLabel("Tempat", { exact: true }).fill("Windy's");
  await shot(page, `02-pindai-${width}.png`);
  await blur(page);
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();

  await page.getByRole("heading", { name: "Teman" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Tambah minimal 2 orang" }).isDisabled(), true);
  for (const name of ["Fara", "Dimas", "Sari"]) {
    await page.getByLabel("Nama teman", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Tambah teman" }).click();
  }
  await page.getByRole("button", { name: "Fara yang bayar" }).waitFor();
  await page.getByRole("button", { name: "Jadikan Dimas yang bayar" }).click();
  await page.getByRole("button", { name: "Dimas yang bayar" }).waitFor();
  assert.equal(await page.getByText("Yang bayar", { exact: true }).count(), 1);
  await page.getByRole("button", { name: "Hapus Sari" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByText("Sari", { exact: true }).first().waitFor();
  await shot(page, `03-teman-${width}.png`);
  await blur(page);
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();

  await page.getByRole("heading", { name: "Siapa makan apa" }).waitFor();
  await page.getByRole("button", { name: "2 item belum ada orangnya" }).waitFor();
  await page.getByRole("button", { name: /Nasi goreng/ }).click();
  await page.getByRole("button", { name: /Es teh/ }).click();
  await page.getByRole("button", { name: "Bagi ke Fara" }).click();
  const before = await page.locator("[data-step='3'] [data-slot=card]").allTextContents();
  assert(before.every((text) => text.includes("FA") && !text.includes("Semua")));
  await page.getByRole("button", { name: "Bagi Rata" }).click();
  await page.getByText("Matikan Bagi Rata untuk atur per item").waitFor();
  const even = await page.locator("[data-step='3'] [data-slot=card]").allTextContents();
  assert(even.every((text) => text.includes("Semua")));
  assert.equal(await page.getByRole("button", { name: "Bagi ke Fara" }).isDisabled(), true);
  await page.getByRole("button", { name: "Bagi Rata" }).click();
  const restored = await page.locator("[data-step='3'] [data-slot=card]").allTextContents();
  assert(restored.every((text) => text.includes("FA") && !text.includes("Semua") && !text.includes("DI")));
  await page.getByRole("button", { name: /Nasi goreng/ }).click();
  await page.getByRole("button", { name: /Es teh/ }).click();
  await page.getByRole("button", { name: "Bagi ke Dimas" }).click();
  await page.getByRole("button", { name: "Bagi ke Sari" }).click();
  await shot(page, `04-assign-${width}.png`);
  await blur(page);
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();

  await page.getByRole("heading", { name: "Pajak & service" }).waitFor();
  await page.getByRole("switch", { name: "Pajak / PB1" }).click();
  await page.getByRole("switch", { name: "Service" }).click();
  await shot(page, `05-biaya-${width}.png`);
  return page.getByRole("button", { name: "Cetak struk" });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const errors = [];
  const notes = {};

  for (const [width, height] of [[390, 844], [360, 740]]) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: "block",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(`${width}: ${error.message}`));
    const print = await manualBill(page, width);
    if (width === 390) {
      await print.click();
      await page.locator(".printer[data-printing=true]").waitFor();
      await page.evaluate(() => window.dispatchEvent(new Event("scroll")));
      assert.equal(await page.locator(".printer").getAttribute("data-printing"), "true");
      const dir = path.join(outDir, "frames-normal");
      fs.mkdirSync(dir, { recursive: true });
      for (let index = 0; index < 16; index += 1) {
        await page.screenshot({ path: path.join(dir, `f${String(index).padStart(2, "0")}.png`) });
        await page.waitForTimeout(100);
      }
      if (await page.getByRole("button", { name: "Lewati cetak" }).count()) {
        await page.getByRole("button", { name: "Lewati cetak" }).click();
      }
      await page.getByRole("button", { name: "Bagikan struk" }).waitFor();
    } else {
      await print.click();
      await page.locator(".printer[data-printing=true]").waitFor();
      await page.locator(".thermal-paper").click({ position: { x: 20, y: 80 } });
      await page.getByRole("button", { name: "Bagikan struk" }).waitFor();
    }
    await page.waitForTimeout(250);
    await shot(page, `06-struk-${width}.png`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflow <= 1, `horizontal overflow ${overflow} at ${width}`);
    const inputs = await page.locator("input").evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    if (inputs.length) assert(inputs.every((size) => size >= 16), `input sizes ${inputs}`);
    const geom = await page.locator(".thermal-paper").evaluate((el) => ({
      slot: document.querySelector(".printer-slot").clientWidth,
      paper: el.clientWidth,
      scroll: el.scrollWidth,
    }));
    assert.equal(geom.slot - geom.paper, 16);
    assert(geom.scroll <= geom.paper + 1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const clearance = await page.locator(".thermal-thanks").evaluate((el) => el.getBoundingClientRect().bottom < document.querySelector(".app-bottom-bar").getBoundingClientRect().top);
    assert.equal(clearance, true);
    await page.getByRole("button", { name: "Bagikan struk", exact: true }).click();
    await page.getByRole("button", { name: "Link tersalin", exact: true }).waitFor();
    const href = await page.evaluate(() => navigator.clipboard.readText());
    assert(href.includes("step=5"));
    assert(href.includes("v4."));
    const fresh = await browser.newContext({ viewport: { width, height }, isMobile: true, serviceWorkers: "block" });
    const shared = await fresh.newPage();
    await shared.goto(href);
    await shared.getByRole("button", { name: "Bagikan struk" }).waitFor();
    await fresh.close();
    if (width === 390) {
      await page.goto(base);
      await page.getByText("Lanjutkan tagihan terakhir").waitFor();
      await shot(page, "07-resume-390.png");
    }
    await context.close();
  }

  const scan = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: "block" });
  const scanPage = await scan.newPage();
  scanPage.on("pageerror", (error) => errors.push(`scan: ${error.message}`));
  scanPage.on("console", (msg) => { if (msg.type() === "error") errors.push(`scan console: ${msg.text()}`); });
  const cafe = await scanPage.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 900, 1100);
    ctx.fillStyle = "#111111";
    ctx.font = "46px Courier New";
    const lines = ["Windy's Cafe", "10/01/2020", "", "Paru Goreng        21.000", "Sambal Ijo          8.000", "Es Teh             15.000", "Subtotal           44.000", "Service 5%          2.200", "PB1 10%             4.620", "Total              50.820"];
    lines.forEach((line, index) => ctx.fillText(line, 48, 90 + index * 78));
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return Array.from(bytes);
  });
  const cafePath = path.join("/workspace/test/fixtures/receipts/01-cafe.jpg");
  fs.writeFileSync(cafePath, Buffer.from(cafe));
  await scanPage.goto(`${base}/?start=scan`);
  await scanPage.getByRole("heading", { name: "Item di bon" }).waitFor();
  await scanPage.locator("input[type=file]").first().setInputFiles(cafePath);
  await scanPage.getByText(/Membaca bon/).waitFor();
  await scanPage.getByRole("button", { name: "Batal" }).click();
  await scanPage.getByText(/Membaca bon/).waitFor({ state: "hidden" });
  await scanPage.locator("input[type=file]").last().setInputFiles(cafePath);
  await scanPage.getByRole("button", { name: /Paru Goreng|Sambal|Es Teh/ }).first().waitFor({ timeout: 180000 });
  const labels = await scanPage.locator("[data-step='1'] [data-slot=card] button").allTextContents();
  const wanted = ["Paru", "Sambal", "Teh"];
  const hits = wanted.filter((name) => labels.some((label) => label.toLowerCase().includes(name.toLowerCase())));
  notes.ocr = { hits, labels };
  assert(hits.length / wanted.length >= 0.8, `ocr labels ${labels.join(" | ")}`);
  await shot(scanPage, "08-ocr-390.png");
  const blank = path.join(outDir, "blank.png");
  const blankBytes = await scanPage.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 40, 40);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  fs.writeFileSync(blank, Buffer.from(blankBytes));
  await scanPage.locator("input[type=file]").last().setInputFiles(blank);
  await scanPage.getByText("Bonnya belum kebaca. Isi manual aja, atau coba foto lagi dengan cahaya terang.").waitFor({ timeout: 180000 });
  await shot(scanPage, "09-ocr-failed-390.png");
  await scan.close();

  const offline = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const offlinePage = await offline.newPage();
  offlinePage.on("pageerror", (error) => errors.push(`offline: ${error.message}`));
  await offlinePage.goto(base);
  await offlinePage.getByRole("heading", { name: "Patungan" }).waitFor();
  await offlinePage.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active);
  });
  await offline.setOffline(true);
  await offlinePage.reload();
  await offlinePage.getByRole("heading", { name: "Patungan" }).waitFor();
  await offlinePage.getByRole("button", { name: "Isi manual" }).click();
  await offlinePage.getByRole("button", { name: /Item baru/ }).click();
  await offlinePage.getByLabel("Nama", { exact: true }).fill("Kopi");
  await fillPrice(offlinePage, "#line-price", "20000");
  await offlinePage.getByRole("button", { name: "Tutup" }).click();
  await blur(offlinePage);
  await offlinePage.getByRole("button", { name: "Lanjut", exact: true }).click();
  for (const name of ["Adi", "Bima"]) {
    await offlinePage.getByLabel("Nama teman", { exact: true }).fill(name);
    await offlinePage.getByRole("button", { name: "Tambah teman" }).click();
  }
  await blur(offlinePage);
  await offlinePage.getByRole("button", { name: "Lanjut", exact: true }).click();
  await offlinePage.getByRole("button", { name: /Kopi/ }).click();
  await offlinePage.getByRole("button", { name: "Bagi ke Adi" }).click();
  await offlinePage.getByRole("button", { name: "Bagi ke Bima" }).click();
  await blur(offlinePage);
  await offlinePage.getByRole("button", { name: "Lanjut", exact: true }).click();
  await offlinePage.getByRole("button", { name: "Cetak struk" }).click();
  await offlinePage.locator(".printer[data-printing=true]").waitFor();
  await offlinePage.getByRole("button", { name: "Lewati cetak" }).click();
  await offlinePage.getByRole("button", { name: "Bagikan struk" }).waitFor();
  await shot(offlinePage, "10-offline-struk-390.png");
  await offline.close();

  const reduced = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  const reducedPage = await reduced.newPage();
  const print = await manualBill(reducedPage, "reduced");
  await print.click();
  await reducedPage.locator(".printer").waitFor();
  const motion = await reducedPage.locator(".thermal-paper").evaluate((el) => ({
    transform: getComputedStyle(el).transform,
    animations: el.getAnimations().map((animation) => animation.effect.getKeyframes().map((frame) => frame.transform || frame.opacity)),
  }));
  notes.reduced = motion;
  const dir = path.join(outDir, "frames-reduced");
  fs.mkdirSync(dir, { recursive: true });
  for (let index = 0; index < 6; index += 1) {
    await reducedPage.screenshot({ path: path.join(dir, `f${String(index).padStart(2, "0")}.png`) });
    await reducedPage.waitForTimeout(80);
  }
  await reducedPage.getByRole("button", { name: "Bagikan struk" }).waitFor();
  await reduced.close();

  const craft = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const craftPage = await craft.newPage();
  for (const route of ["/craft/receipt-printer", "/craft/rolling-number", "/craft/assigning-chips", "/craft/add-person-flow"]) {
    const response = await craftPage.goto(base + route);
    assert.equal(response.status(), 200);
  }
  await craft.close();

  fs.writeFileSync(path.join(outDir, "browser-report.json"), JSON.stringify({ errors, notes }, null, 2));
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(JSON.stringify({ errors, notes }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
