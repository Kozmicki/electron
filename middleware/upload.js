const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { DOMParser } = require("@xmldom/xmldom");

const destination = path.join(__dirname, "..", "storage", "documents");
fs.mkdirSync(destination, { recursive: true });

const upload = multer({
  dest: destination,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter(req, file, cb) {
    const extensions = new Map([
      ["image/jpeg", [".jpg", ".jpeg"]],
      ["image/png", [".png"]],
      ["application/pdf", [".pdf"]],
    ]);
    const allowedExtensions = extensions.get(file.mimetype) || [];
    const valid = allowedExtensions.includes(path.extname(file.originalname).toLowerCase());
    cb(valid ? null : new Error("Dopušteni su samo JPG, PNG i PDF datoteke."), valid);
  },
});

const logoUpload = multer({
  dest: destination,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const extensions = new Map([
      ["image/jpeg", [".jpg", ".jpeg"]],
      ["image/png", [".png"]],
      ["image/svg+xml", [".svg"]],
    ]);
    const allowedExtensions = extensions.get(file.mimetype) || [];
    const valid = allowedExtensions.includes(path.extname(file.originalname).toLowerCase());
    cb(valid ? null : Object.assign(new Error("Dopušteni su PNG, JPEG ili SVG logotipi."), { status: 400 }), valid);
  },
});

function verifyFileSignature(file) {
  const buffer = Buffer.alloc(8);
  const descriptor = fs.openSync(file.path, "r");
  try {
    fs.readSync(descriptor, buffer, 0, buffer.length, 0);
  } finally {
    fs.closeSync(descriptor);
  }
  const typeMatches = file.mimetype === "application/pdf"
    ? buffer.subarray(0, 5).toString() === "%PDF-"
    : file.mimetype === "image/png"
      ? buffer.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (!typeMatches) {
    fs.unlinkSync(file.path);
    throw Object.assign(new Error("Sadržaj datoteke ne odgovara deklariranoj vrsti."), { status: 400 });
  }
}

function validateSvgLogo(source) {
  const invalidSvg = () => Object.assign(
    new Error("SVG logo nije valjan ili sadrži nedopuštene elemente."),
    { status: 400 }
  );
  if (typeof source !== "string" || source.length > 5 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw invalidSvg();
  }

  const errors = [];
  let document;
  try {
    document = new DOMParser({
      onError(level, message) {
        errors.push(`${level}: ${message}`);
      },
    }).parseFromString(source, "image/svg+xml");
  } catch {
    throw invalidSvg();
  }
  if (errors.length || document.doctype) throw invalidSvg();

  const svgNamespace = "http://www.w3.org/2000/svg";
  const allowedElements = new Set([
    "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
    "title", "desc", "text", "tspan",
  ]);
  const allowedAttributes = new Set([
    "xmlns", "id", "role", "aria-label", "aria-labelledby", "viewBox", "width", "height",
    "preserveAspectRatio", "x", "y", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2",
    "y2", "d", "points", "fill", "fill-rule", "fill-opacity", "stroke", "stroke-width",
    "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
    "stroke-dashoffset", "stroke-opacity", "opacity", "transform", "font-family",
    "font-size", "font-style", "font-weight", "text-anchor", "dominant-baseline",
    "alignment-baseline", "letter-spacing", "dx", "dy",
  ]);
  const root = document.documentElement;
  if (!root || root.localName !== "svg" || root.namespaceURI !== svgNamespace) throw invalidSvg();

  const pending = [{ node: root, depth: 0 }];
  let elementCount = 0;
  while (pending.length) {
    const { node, depth } = pending.pop();
    if (node.nodeType === 1) {
      if (node.namespaceURI !== svgNamespace || !allowedElements.has(node.localName)
        || depth > 64 || ++elementCount > 10000) {
        throw invalidSvg();
      }
      for (let index = 0; index < node.attributes.length; index += 1) {
        const attribute = node.attributes.item(index);
        if (!allowedAttributes.has(attribute.name)
          || (attribute.name === "xmlns" && attribute.value !== svgNamespace)
          || /url\s*\(|javascript:/i.test(attribute.value)) {
          throw invalidSvg();
        }
      }
    } else if (node.nodeType === 7 || node.nodeType === 10 || node.nodeType === 5) {
      throw invalidSvg();
    }
    for (let index = 0; index < node.childNodes.length; index += 1) {
      pending.push({ node: node.childNodes.item(index), depth: depth + 1 });
    }
  }
}

module.exports = { logoUpload, upload, validateSvgLogo, verifyFileSignature };
