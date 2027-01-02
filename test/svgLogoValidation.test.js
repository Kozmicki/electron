const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateSvgLogo } = require("../middleware/upload");

test("accepts the app logo's static SVG content", () => {
  const logo = fs.readFileSync(path.join(__dirname, "../public/images/einstall-logo.svg"), "utf8");

  assert.doesNotThrow(() => validateSvgLogo(logo));
});

test("rejects SVG scripts, event handlers, external references, and malformed XML", () => {
  const unsafe = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><path d="M0 0"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/image.png"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" fill="url(https://example.com/logo.svg#shape)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY external SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&external;</svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg',
  ];

  for (const source of unsafe) {
    assert.throws(() => validateSvgLogo(source), { status: 400 });
  }
});

test("settings logo input accepts SVG uploads", () => {
  const html = fs.readFileSync(path.join(__dirname, "../public/pages/settings.html"), "utf8");
  const routes = fs.readFileSync(path.join(__dirname, "../routes/settingsRoutes.js"), "utf8");

  assert.match(html, /Logo obrta \(PNG\/JPEG\/SVG\)/);
  assert.match(html, /accept="[^"]*image\/svg\+xml/);
  assert.match(routes, /logoUpload\.single\("logo"\)/);
  assert.match(routes, /logoMimeType: req\.file\.mimetype/);
});
