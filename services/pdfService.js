const PDFDocument = require("pdfkit");
const SVGtoPDF = require("svg-to-pdfkit");
const BusinessSettings = require("../models/BusinessSettings");
const fs = require("fs");
const path = require("path");
const { registerPdfFonts } = require("./pdfFonts");

function formatEuro(value) {
  const number = value?.toString ? Number(value.toString()) : Number(value || 0);
  return new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(number);
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("hr-HR").format(new Date(value));
}

function normalizeBusinessName(name) {
  const normalized = String(name || "").trim();
  if (!normalized) return "Electron";
  return normalized
    .replace(/\beohm\s+instalacije\b/gi, "Electron")
    .replace(/\beohm\b/gi, "Electron");
}

async function addDocumentHeader(doc, title, number, businessSnapshot, documentWarning) {
  const settings = businessSnapshot || await BusinessSettings.findOne();
  const logo = settings?.logoPath ? path.join(__dirname, "..", settings.logoPath) : null;
  const hasLogo = logo && fs.existsSync(logo);
  if (hasLogo) {
    if (settings.logoMimeType === "image/svg+xml" || path.extname(logo).toLowerCase() === ".svg") {
      SVGtoPDF(doc, fs.readFileSync(logo, "utf8"), 50, 42, { width: 140, height: 70 });
    } else {
      doc.image(logo, 50, 42, { fit: [140, 70] });
    }
  }
  const left = hasLogo ? 205 : 50;
  doc.font("ErpSans-Bold").fontSize(20).text(normalizeBusinessName(settings?.name), left, 45, { width: 175 });
  doc.font("ErpSans").fontSize(9).fillColor("#4b5563")
    .text(settings?.ownerName ? `Vlasnik: ${settings.ownerName}` : "", left, 80, { width: 175 })
    .text([settings?.address, settings?.postalCode, settings?.city].filter(Boolean).join(", "), left, 94, { width: 175 })
    .text([settings?.phone, settings?.email].filter(Boolean).join(" | "), left, 108, { width: 175 })
    .text(settings?.oib ? `OIB: ${settings.oib}` : "", left, 122, { width: 175 })
    .text(settings?.iban ? `IBAN: ${settings.iban}${settings.bank ? ` | ${settings.bank}` : ""}` : "", left, 136, { width: 175 });
  doc.fillColor("#111827").font("ErpSans-Bold").fontSize(16).text(title, 380, 45, { width: 160, align: "right" });
  doc.font("ErpSans").fontSize(10).text(number, 380, 68, { width: 160, align: "right" });
  doc.moveTo(50, 150).lineTo(545, 150).strokeColor("#d1d5db").stroke();
  doc.fillColor("#111827");
  if (documentWarning) {
    doc.roundedRect(50, 149, 495, 22, 4).fill("#fee2e2");
    doc.font("ErpSans-Bold").fontSize(10).fillColor("#991b1b")
      .text(documentWarning, 58, 155, { width: 479, align: "center" });
    doc.fillColor("#111827");
  }
}

function addTable(doc, items, y) {
  const columns = [
    { label: "Opis", x: 50, width: 250 },
    { label: "Kol.", x: 300, width: 70 },
    { label: "Jed. cijena", x: 370, width: 90 },
    { label: "Iznos", x: 460, width: 85 },
  ];
  doc.font("ErpSans-Bold").fontSize(9);
  columns.forEach((column) => {
    const align = ["Jed. cijena", "Iznos"].includes(column.label) ? "right" : "left";
    doc.text(column.label, column.x, y, { width: column.width, align });
  });
  doc.moveTo(50, y + 14).lineTo(545, y + 14).strokeColor("#d1d5db").stroke();

  let rowY = y + 22;
  doc.font("ErpSans").fontSize(9);
  for (const item of items) {
    const quantity = item.quantity?.toString ? item.quantity.toString() : item.quantity;
    const unit = String(item.unit || "").trim();
    const price = item.unitPrice?.toString ? item.unitPrice.toString() : item.unitPrice;
    const total = item.lineTotal?.toString ? item.lineTotal.toString() : item.lineTotal;
    const description = String(item.description || "").trim();
    doc.text(item.name || "-", 50, rowY, { width: 250 });
    if (description && description !== item.name) {
      doc.fillColor("#4b5563").text(description, 50, rowY + 11, { width: 250 });
      doc.fillColor("#111827");
    }
    doc.text([String(quantity || 0), unit].filter(Boolean).join(" "), 300, rowY, { width: 70 });
    doc.text(formatEuro(price), 370, rowY, { width: 90, align: "right" });
    doc.text(formatEuro(total), 460, rowY, { width: 85, align: "right" });
    rowY += description && description !== item.name ? 36 : 24;
  }
  return rowY;
}

function addOfferDetails(doc, offerDetails, y) {
  if (!offerDetails) return y;
  const fields = [
    ["Opis radova", offerDetails.description],
    ["Rok izvođenja", offerDetails.executionPeriod],
    ["Uvjeti plaćanja", offerDetails.paymentTerms],
    ["Plaćanje", offerDetails.paymentReference],
    ["", offerDetails.paymentMethod],
    ["Napomene", offerDetails.notes],
  ].filter(([, value]) => String(value || "").trim());
  if (!fields.length) return y;

  let detailsY = y + 18;
  for (const [label, value] of fields) {
    const text = String(value).trim();
    if (label) {
      doc.font("ErpSans-Bold").fontSize(9).text(label, 50, detailsY, { width: 495 });
      detailsY += 13;
    }
    const height = doc.font("ErpSans").fontSize(9).heightOfString(text, { width: 495 });
    doc.text(text, 50, detailsY, { width: 495 });
    detailsY += height + 8;
  }
  return detailsY;
}

async function createBusinessDocument(title, number, client, items, totals, extra = {}) {
  const doc = new PDFDocument({ margin: 50, size: "A4" });
  registerPdfFonts(doc);
  await addDocumentHeader(doc, title, number, extra.businessSnapshot, extra.documentWarning);
  const settings = extra.businessSnapshot || await BusinessSettings.findOne();
  if (extra.offerDetails && extra.standardTextType) {
    extra.offerDetails.standardText = extra.offerDetails.standardText
      || settings?.[extra.standardTextType]
      || "";
  }
  const clientTop = extra.documentWarning ? 181 : 160;
  doc.font("ErpSans").fontSize(10);
  let clientRowY = clientTop + 15;
  const clientLines = [
    client?.name || extra.clientName || "-",
    client?.address ? `Adresa: ${client.address}` : "",
    client?.city ? `Mjesto: ${client.city}` : "",
    client?.postalCode ? `Poštanski broj: ${client.postalCode}` : "",
    client?.oib ? `OIB: ${client.oib}` : "",
    [client?.phone ? `Telefon: ${client.phone}` : "", client?.email ? `E-mail: ${client.email}` : ""].filter(Boolean).join(" | "),
    client?.notes ? `Napomena: ${client.notes}` : "",
  ].filter((line) => String(line).trim());
  for (const line of clientLines) {
    doc.text(line, 50, clientRowY, { width: 495 });
    clientRowY += 14;
  }
  const tableY = addTable(doc, items || [], Math.max(extra.documentWarning ? 330 : 310, clientRowY + 20));
  const offerDetailsBottom = addOfferDetails(doc, extra.offerDetails, tableY);
  const totalsY = offerDetailsBottom + 10;
  doc.moveTo(350, totalsY).lineTo(545, totalsY).strokeColor("#d1d5db").stroke();
  doc.font("ErpSans").fontSize(9)
    .text("Osnovica", 350, totalsY + 12, { width: 80 })
    .text(formatEuro(totals?.subtotal), 430, totalsY + 12, { width: 115, align: "right" })
    .text(`PDV (${totals?.taxRate?.toString ? totals.taxRate.toString() : totals?.taxRate || 0}%)`, 350, totalsY + 26, { width: 80 })
    .text(formatEuro(totals?.taxAmount), 430, totalsY + 26, { width: 115, align: "right" });
  doc.font("ErpSans").fontSize(10).text("Ukupno", 350, totalsY + 40, { width: 80 });
  doc.font("ErpSans-Bold").text(formatEuro(totals?.total), 430, totalsY + 40, { width: 115, align: "right" });
  let standardTextBottom = totalsY + 118;
  if (extra.offerDetails && extra.standardTextType) {
    const standardText = String(settings?.[extra.standardTextType] || extra.offerDetails.standardText || "").trim();
    if (standardText) {
      const height = doc.font("ErpSans").fontSize(7).heightOfString(standardText, { width: 495 });
      doc.text(standardText, 50, standardTextBottom, { width: 495 });
      standardTextBottom += height + 16;
    }
  }
  if (extra.footer) {
    doc.font("ErpSans").fontSize(9).fillColor("#4b5563")
      .text(extra.footer, 50, 740, { width: 495, align: "center" });
  }
  doc.end();
  return doc;
}

module.exports = { createBusinessDocument, formatEuro, formatDate };
