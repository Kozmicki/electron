const mongoose = require("mongoose");

const equipmentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  manufacturer: { type: String, default: "" },
  model: { type: String, default: "" },
  serialNumber: { type: String, default: "" },
  owned: { type: Boolean, default: false, index: true },
  priority: { type: String, enum: ["obavezno", "neobavezno"], default: "neobavezno", required: true },
  purchaseDate: Date,
  purchasePrice: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  warrantyUntil: Date,
  serviceDate: Date,
  serviceNotes: { type: String, default: "" },
  condition: { type: String, enum: ["novo", "ispravno", "za servis", "izvan uporabe"], default: "ispravno" },
  location: { type: String, default: "" },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Equipment", equipmentSchema);
