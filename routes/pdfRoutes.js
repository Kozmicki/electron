const express = require("express");
const Offer = require("../models/Offer");
const Invoice = require("../models/Invoice");
const { requireAuth } = require("../middleware/auth");
const { createBusinessDocument, formatDate } = require("../services/pdfService");

const router = express.Router();
router.use(requireAuth);

router.get("/offers/:id", async (req, res, next) => {
  try {
    const item = await Offer.findById(req.params.id).populate("client");
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${item.number}.pdf"`);
    const doc = await createBusinessDocument("Ponuda", item.number, item.snapshot?.client || item.client, item.items, item, {
      businessSnapshot: item.snapshot?.business,
      standardTextType: "offerText",
      offerDetails: {
        description: item.description,
        executionPeriod: item.executionPeriod,
        paymentTerms: item.paymentTerms,
        notes: item.notes,
      },
      footer: `Ponuda je važeća do ${formatDate(item.validUntil)}.`,
    });
    doc.pipe(res);
  } catch (error) { next(error); }
});

router.get("/invoices/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id).populate("client").populate("offer", "number");
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${item.number}.pdf"`);
    const doc = await createBusinessDocument("Račun", item.number, item.snapshot?.client || item.client, item.items, item, {
      businessSnapshot: item.snapshot?.business,
      standardTextType: "invoiceText",
      offerDetails: {
        notes: item.notes,
        paymentMethod: item.paymentMethod
          ? `Način plaćanja: ${item.paymentMethod}.`
          : "",
        paymentReference: item.offer?.number || item.snapshot?.offerNumber
          ? `Plaćanje po ponudi ${item.offer?.number || item.snapshot.offerNumber}.`
          : "",
      },
      footer: "",
    });
    doc.pipe(res);
  } catch (error) { next(error); }
});

module.exports = router;
