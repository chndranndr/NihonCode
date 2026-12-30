// @vitest-environment node
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

// Swap only Vite for a disposable child: the real launcher performs port
// selection, spawns the child, installs signal handlers and reports its status.
function runWithChild(source, inspectFixture) {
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
    expect(JSON.parse(result.stdout.split("\n", 1)[0]).event).toBe("server-starting");
    inspectFixture?.(dir);
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it.each([0, 7])("preserves child exit code %i", (code) => {
  const result = runWithChild(`process.stdout.write("o".repeat(128 * 1024));
    process.stderr.write("e".repeat(128 * 1024));
    process.exitCode = ${code};`);
  expect(result.status).toBe(code);
  expect(result.stdout.slice(result.stdout.indexOf("\n") + 1)).toBe("o".repeat(128 * 1024));
  expect(result.stderr).toBe("e".repeat(128 * 1024));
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

it.skipIf(process.platform === "win32")("exits while a grandchild still holds the pipes", () => {
  const holder = `
    const fs = require("node:fs");
    fs.writeFileSync("holding-pipes", "");
    fs.watch("holding-pipes", () => process.exit(0));
    setTimeout(() => {
      fs.rmSync("holding-pipes", { force: true });
      process.exit(0);
    }, 3000);
    process.kill(process.ppid, "SIGKILL");
  `;
  const result = runWithChild(
    `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(holder)}], {
      stdio: "inherit",
    });`,
    // Checked after the actual launcher exited, before fixture cleanup releases the holder.
    (dir) => expect(existsSync(join(dir, "holding-pipes"))).toBe(true),
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Vite terminated by SIGKILL");
});
