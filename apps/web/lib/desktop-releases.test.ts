import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { downloadHref, formatFileSize, listReleases } from "../features/download/releases";

describe("desktop releases", () => {
  it("only links to https files or paths on this site", () => {
    assert.equal(downloadHref({ url: "https://files.example.com/a.exe" }), "https://files.example.com/a.exe");
    assert.equal(downloadHref({ url: "/api/desktop/0.3.0" }), "/api/desktop/0.3.0");
    for (const url of [null, "", " ", "http://files.example.com/a.exe", "//evil.example/a.exe", "/\\evil.example", "javascript:alert(1)", "a.exe"]) {
      assert.equal(downloadHref({ url }), null, String(url));
    }
  });

  it("writes file sizes in MB and GB", () => {
    assert.equal(formatFileSize(182 * 1024 * 1024), "182 MB");
    assert.equal(formatFileSize(1.5 * 1024 ** 3), "1.5 GB");
    assert.equal(formatFileSize(10), "1 MB");
  });

  it("never offers an example entry for download", async () => {
    const releases = await listReleases();
    assert.ok(releases.length > 0);
    assert.equal(new Set(releases.map((r) => r.version)).size, releases.length);
    for (const r of releases) if (r.example) assert.equal(r.url, null);
  });
});
