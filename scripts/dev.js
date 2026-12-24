/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn } = require("child_process");

const nextBin = require.resolve("next/dist/bin/next");

console.log("Starting Next.js development server on http://localhost:3000...");

const child = spawn(process.execPath, [nextBin, "dev", "-p", "3000"], {
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: "3000",
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
