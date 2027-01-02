const test = require("node:test");
const assert = require("node:assert/strict");
const PDFDocument = require("pdfkit");
const { createBusinessDocument } = require("../services/pdfService");

test("offer dates and PDF standard-text spacing follow the document layout", () => {
  const fs = require("node:fs");
  const offerSource = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");
  const invoiceSource = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const pdfSource = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");
  assert.match(offerSource, /name:\s*"issueDate".*name:\s*"validUntil"/s);
  assert.match(offerSource, /name:\s*"client".*full:\s*true/s);
  assert.match(invoiceSource, /name:\s*"issueDate".*name:\s*"dueDate"/s);
  assert.match(pdfSource, /totalsY \+ 118/);
});

test("business PDFs embed a Unicode font for Croatian characters", async () => {
  const document = await createBusinessDocument(
    "Ponuda čžšćđ",
    "PON-TEST",
    { name: "Željko Čavčić", city: "Šibenik" },
    [{ name: "Čišćenje žarulje", quantity: "1", unitPrice: "25.00", lineTotal: "25.00" }],
    { subtotal: "25.00", taxRate: "0", taxAmount: "0", total: "25.00" },
    { businessSnapshot: { name: "Elektro čžšćđ", ownerName: "Željko Čavčić", city: "Šibenik" } }
  );
  const chunks = [];
  const pdf = await new Promise((resolve, reject) => {
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
  });
  const content = pdf.toString("latin1");

  assert.ok(content.startsWith("%PDF-"));
  assert.ok(content.includes("/FontFile2"));
  assert.ok(content.includes("/ToUnicode"));
});

test("business PDFs render uploaded SVG logos as vector content", async () => {
  const document = await createBusinessDocument(
    "Ponuda",
    "PON-SVG",
    { name: "Klijent" },
    [],
    { subtotal: "0", taxRate: "0", taxAmount: "0", total: "0" },
    {
      businessSnapshot: {
        name: "Electron",
        logoPath: "public/images/einstall-logo.svg",
        logoMimeType: "image/svg+xml",
      },
    }
  );
  const chunks = [];
  const pdf = await new Promise((resolve, reject) => {
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
  });
  const content = pdf.toString("latin1");

  assert.ok(content.startsWith("%PDF-"));
  assert.doesNotMatch(content, /\/Subtype \/Image/);
});

test("business PDF header includes OIB and banking details", () => {
  const fs = require("node:fs");
  const source = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");
  assert.match(source, /OIB: \$\{settings\.oib\}/);
  assert.match(source, /Vlasnik: \$\{settings\.ownerName\}/);
  assert.match(source, /IBAN: \$\{settings\.iban\}/);
  assert.match(source, /Telefon: \$\{client\.phone\}/);
  assert.match(source, /E-mail: \$\{client\.email\}/);
  assert.match(source, /Napomena: \$\{client\.notes\}/);
  assert.doesNotMatch(source, /Vrsta:/);
  assert.doesNotMatch(source, /standardTextBottom\)/);
});

test("invoice PDF route passes invoice notes to the PDF details", () => {
  const fs = require("node:fs");
  const source = fs.readFileSync(require.resolve("../routes/pdfRoutes.js"), "utf8");
  const pdfSource = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");
  assert.match(source, /createBusinessDocument\("Račun"/);
  assert.match(source, /offerDetails:\s*\{\s*notes:\s*item\.notes/);
  assert.match(source, /Plaćanje po ponudi/);
  assert.match(source, /standardTextType:\s*"invoiceText"/);
  assert.match(source, /Način plaćanja/);
  assert.match(source, /Ponuda je važeća do/);
  assert.match(pdfSource, /fontSize\(7\)/);
});

test("PDF table includes quantity unit", () => {
  const fs = require("node:fs");
  const source = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");
  assert.match(source, /\[String\(quantity \|\| 0\), unit\]\.filter\(Boolean\)\.join\(" "\)/);
  assert.match(source, /\["Jed\. cijena", "Iznos"\]\.includes\(column\.label\)/);
  assert.match(source, /width:\s*250/);
  assert.match(source, /label:\s*"Kol\.", x:\s*300, width:\s*70/);
  assert.match(source, /width:\s*85, align:\s*"right"/);
});

test("offer PDF omits the work description heading when only an item has a description", async () => {
  const text = [];
  const original = PDFDocument.prototype.text;
  PDFDocument.prototype.text = function (value, ...args) {
    text.push(value);
    return original.call(this, value, ...args);
  };
  try {
    const document = await createBusinessDocument(
      "Ponuda", "PON-TEST", { name: "Klijent" },
      [{ name: "Ormar", description: "Opis usluge", quantity: "1", unitPrice: "25", lineTotal: "25" }],
      { subtotal: "25", taxRate: "0", taxAmount: "0", total: "25" },
      { businessSnapshot: { name: "Electron" }, offerDetails: { description: "", notes: "Napomena" } }
    );
    document.resume();
    assert.ok(text.includes("Opis usluge"));
    assert.ok(text.includes("Napomene"));
    assert.ok(!text.includes("Opis radova"));
  } finally {
    PDFDocument.prototype.text = original;
  }
});
