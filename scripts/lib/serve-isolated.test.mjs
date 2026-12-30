// @vitest-environment node
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

// Swap only Vite for a disposable child: the real launcher performs port
// selection, spawns the child, installs signal handlers and reports its status.
function runWithChild(source) {
  const dir = mkdtempSync(join(tmpdir(), "serve-isolated-"));
  try {
    const scripts = join(dir, "scripts");
    const bin = join(dir, "node_modules", "vite", "bin");
    mkdirSync(scripts);
    mkdirSync(bin, { recursive: true });
    const cli = join(scripts, "serve-isolated.mjs");
    copyFileSync(new URL("../serve-isolated.mjs", import.meta.url), cli);
    writeFileSync(join(bin, "vite.js"), source);
    const result = spawnSync(process.execPath, [cli, "--port", "0"], {
      encoding: "utf8",
      timeout: 5000,
    });
    if (result.error) throw result.error;
    expect(result.signal).toBeNull();
    expect(JSON.parse(result.stdout.trim()).event).toBe("server-starting");
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it.each([0, 7])("preserves child exit code %i", (code) => {
  expect(runWithChild(`process.exit(${code})`).status).toBe(code);
});

it.skipIf(process.platform === "win32")("reports an unexpected SIGKILL as failure", () => {
  const result = runWithChild('process.kill(process.pid, "SIGKILL")');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("SIGKILL");
});

it.skipIf(process.platform === "win32").each(["SIGINT", "SIGTERM"])(
  "treats a parent %s as requested teardown",
  (signal) => {
    const result = runWithChild(`setTimeout(() => process.exit(8), 3000);
      process.kill(process.ppid, "${signal}");`);
    expect(result.status).toBe(0);
  },
);
