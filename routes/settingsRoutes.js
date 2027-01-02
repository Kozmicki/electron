const express = require("express");
const bcrypt = require("bcryptjs");
const BusinessSettings = require("../models/BusinessSettings");
const User = require("../models/User");
const { requireAuth, requireRole } = require("../middleware/auth");
const { logoUpload, upload, validateSvgLogo, verifyFileSignature } = require("../middleware/upload");
const fs = require("fs");
const path = require("path");
const { z } = require("zod");

const router = express.Router();

function getLogoMimeType(settings, file) {
  const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/svg+xml"]);
  if (allowedMimeTypes.has(settings.logoMimeType)) return settings.logoMimeType;
  const extensionTypes = new Map([
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".png", "image/png"],
    [".svg", "image/svg+xml"],
  ]);
  const extensionType = extensionTypes.get(path.extname(file).toLowerCase());
  if (extensionType) return extensionType;

  const signature = Buffer.alloc(8);
  const descriptor = fs.openSync(file, "r");
  try {
    fs.readSync(descriptor, signature, 0, signature.length, 0);
  } finally {
    fs.closeSync(descriptor);
  }
  if (signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff) return "image/jpeg";
  return "application/octet-stream";
}

router.get("/app-name", async (req, res, next) => {
  try {
    const settings = await BusinessSettings.findOne().select("name");
    const name = String(settings?.name || "").trim();
    res.set("Cache-Control", "no-store").json({ success: true, name: name || "Elektro Pec-Pec" });
  } catch (error) { next(error); }
});

router.use(requireAuth, requireRole("administrator", "manager"));

router.get("/", async (req, res, next) => {
  try {
    let settings = await BusinessSettings.findOne();
    if (!settings) settings = await BusinessSettings.create({});
    if (/\beohm\b/i.test(String(settings.name || "").trim())) {
      settings.name = "Electron";
      await settings.save();
    }
    res.json({ success: true, settings });
  } catch (error) { next(error); }
});

router.put("/", requireRole("administrator"), async (req, res, next) => {
  try {
    const { logoPath, logoMimeType, ...editable } = req.body;
    if (/\beohm\b/i.test(String(editable.name || "").trim())) editable.name = "Electron";
    const settings = await BusinessSettings.findOneAndUpdate({}, editable, { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true });
    res.json({ success: true, settings });
  } catch (error) { next(error); }
});

router.post("/logo", requireRole("administrator"), logoUpload.single("logo"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Odaberite PNG, JPEG ili SVG logo." });
    if (!["image/png", "image/jpeg", "image/svg+xml"].includes(req.file.mimetype)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Logo mora biti PNG, JPEG ili SVG." });
    }
    if (req.file.mimetype === "image/svg+xml") {
      validateSvgLogo(fs.readFileSync(req.file.path, "utf8"));
    } else {
      verifyFileSignature(req.file);
    }
    const settings = await BusinessSettings.findOneAndUpdate(
      {},
      {
        logoPath: path.relative(path.join(__dirname, ".."), req.file.path).replace(/\\/g, "/"),
        logoMimeType: req.file.mimetype,
      },
      { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json({ success: true, logoPath: settings.logoPath });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    next(error);
  }
});

router.get("/logo", async (req, res, next) => {
  try {
    const settings = await BusinessSettings.findOne();
    if (!settings?.logoPath) return res.status(404).json({ success: false, message: "Logo nije postavljen." });
    const file = path.join(__dirname, "..", settings.logoPath);
    if (!fs.existsSync(file)) return res.status(404).json({ success: false, message: "Datoteka logotipa nije dostupna." });
    const mimeType = getLogoMimeType(settings, file);
    if (mimeType === "image/svg+xml") {
      res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    }
    res.type(mimeType).sendFile(file);
  } catch (error) { next(error); }
});

router.get("/users", requireRole("administrator"), async (req, res, next) => {
  try {
    const users = await User.find().select("name email role active lastLoginAt createdAt").sort({ name: 1 });
    res.json({ success: true, users });
  } catch (error) { next(error); }
});

router.post("/users", requireRole("administrator"), async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().email(),
      password: z.string().min(8).max(128),
      role: z.enum(["administrator", "manager", "radnik"]).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Ime, e-mail i lozinka od najmanje 8 znakova su obavezni." });
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.create({ name: parsed.data.name, email: parsed.data.email, passwordHash, role: parsed.data.role || "radnik", active: true });
    res.status(201).json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active } });
  } catch (error) { next(error); }
});

router.put("/users/:id", requireRole("administrator"), async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      email: z.string().email().optional(),
      password: z.string().min(8).max(128).optional(),
      role: z.enum(["administrator", "manager", "radnik"]).optional(),
      active: z.boolean().optional(),
    }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Podaci korisnika nisu valjani." });
    const update = {};
    for (const key of ["name", "email", "role", "active"]) {
      if (parsed.data[key] !== undefined) update[key] = parsed.data[key];
    }
    if (req.params.id === req.session.user.id
      && ((update.role !== undefined && update.role !== "administrator") || update.active === false)) {
      return res.status(400).json({ success: false, message: "Ne možete ukloniti administratorska prava ili deaktivirati vlastiti račun." });
    }
    if (parsed.data.password) update.passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.findByIdAndUpdate(req.params.id, update, { returnDocument: "after", runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: "Korisnik nije pronađen." });
    if (req.params.id === req.session.user.id) {
      if (parsed.data.name !== undefined) req.session.user.name = user.name;
      if (parsed.data.email !== undefined) req.session.user.email = user.email;
    }
    res.json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active } });
  } catch (error) { next(error); }
});

router.delete("/users/:id", requireRole("administrator"), async (req, res, next) => {
  try {
    if (req.params.id === req.session.user.id) {
      return res.status(409).json({ success: false, message: "Ne možete obrisati vlastiti korisnički račun." });
    }
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "Korisnik nije pronađen." });
    if (user.role === "administrator") {
      const administratorCount = await User.countDocuments({ role: "administrator", active: true });
      if (administratorCount <= 1) {
        return res.status(409).json({ success: false, message: "Ne možete obrisati posljednji aktivni administratorski račun." });
      }
    }
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Korisnički račun je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
