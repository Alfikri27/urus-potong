
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { normalizeCookiesInput, saveCookiesFromRaw, getCookiesStatus, deleteCookiesFile } from "../core/cutter.mjs";

const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "up-cookies-")), "youtube-cookies.txt");
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log("ok -", name); };

t("JSON Cookie-Editor -> Netscape", () => {
  const json = JSON.stringify([
    { domain: ".youtube.com", path: "/", secure: true, httpOnly: true, expirationDate: 1893456000.5, name: "TEST_A", value: "dummy1" },
    { domain: "www.youtube.com", hostOnly: true, path: "/", secure: false, session: true, name: "TEST_B", value: "dummy2" },
    { domain: ".google.com", path: "/", secure: true, name: "TEST_C", value: "dummy3", expirationDate: 1900000000 },
  ]);
  const r = normalizeCookiesInput(json);
  assert.equal(r.format, "json");
  assert.equal(r.lines.length, 3);
  assert.equal(r.lines[0], "#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t1893456000\tTEST_A\tdummy1");
  assert.equal(r.lines[1], "www.youtube.com\tFALSE\t/\tFALSE\t0\tTEST_B\tdummy2");
});

t("Netscape langsung", () => {
  const txt = "# Netscape HTTP Cookie File\r\n.youtube.com\tTRUE\t/\tTRUE\t1893456000\tTEST_A\tdummy1\r\n#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t0\tTEST_D\tdummy4\r\n";
  const r = normalizeCookiesInput(txt);
  assert.equal(r.format, "netscape");
  assert.equal(r.lines.length, 2);
});

t("tolak kosong / tanpa domain youtube-google / json rusak", () => {
  assert.throws(() => normalizeCookiesInput(""), /kosong/);
  assert.throws(() => normalizeCookiesInput(".example.com\tTRUE\t/\tFALSE\t0\tX\tY"), /youtube/);
  assert.throws(() => normalizeCookiesInput("[{bad"), /JSON/);
});

t("simpan, status, hapus di file temp", () => {
  assert.deepEqual(getCookiesStatus(tmp), { ok: true, hasCookies: false, cookieCount: 0, updatedAt: null });
  const s = saveCookiesFromRaw('[{"domain":".youtube.com","path":"/","secure":true,"name":"TEST_A","value":"dummy1"}]', tmp);
  assert.equal(s.hasCookies, true); assert.equal(s.cookieCount, 1); assert.ok(s.updatedAt);
  assert.ok(fs.readFileSync(tmp, "utf8").startsWith("# Netscape HTTP Cookie File"));
  const d = deleteCookiesFile(tmp);
  assert.deepEqual(d, { ok: true, hasCookies: false, cookieCount: 0, updatedAt: null });
  assert.equal(fs.existsSync(tmp), false);
});

fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
console.log(pass + "/4 lulus");
