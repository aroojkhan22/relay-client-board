import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, copyFile } from "node:fs/promises";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packages =
  process.env.RELAY_BUILD_MODULES || resolve(root, "hosted/node_modules");
const require = createRequire(resolve(packages, "../package.json"));
const esbuild = require("esbuild");
process.chdir(root);
const browserOptions = {
  bundle: true,
  minify: true,
  jsx: "automatic",
  alias: {
    react: resolve(packages, "react"),
    "react-dom": resolve(packages, "react-dom"),
  },
  nodePaths: [packages],
  define: { "process.env.NODE_ENV": '"production"' },
};
await esbuild.build({
  ...browserOptions,
  entryPoints: ["hosted/client.tsx"],
  outfile: "hosted/assets/board.js",
  plugins: [
    {
      name: "hosted-transport",
      setup(build) {
        build.onResolve({ filter: /^socket\.io-client$/ }, () => ({
          path: "socket",
          namespace: "hosted",
        }));
        build.onLoad({ filter: /.*/, namespace: "hosted" }, () => ({
          contents:
            'export function io(){throw new Error("Use the board polling transport for the hosted edition.");}',
        }));
      },
    },
  ],
});
await esbuild.build({
  entryPoints: ["app/globals.css"],
  bundle: true,
  minify: true,
  outfile: "hosted/assets/board.css",
});
await esbuild.build({
  entryPoints: ["hosted/worker.mjs"],
  bundle: true,
  format: "esm",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "dist/server/index.js",
  plugins: [
    {
      name: "worker-runtime",
      setup(build) {
        build.onResolve({ filter: /^node:crypto$/ }, () => ({
          path: "crypto",
          namespace: "runtime",
        }));
        build.onLoad({ filter: /.*/, namespace: "runtime" }, () => ({
          contents: "export const randomUUID=()=>crypto.randomUUID()",
        }));
        build.onLoad(
          { filter: /hosted\/assets\/board\.(css|js)$/ },
          async ({ path }) => ({
            contents: await (
              await import("node:fs/promises")
            ).readFile(path, "utf8"),
            loader: "text",
          }),
        );
      },
    },
  ],
});
await mkdir("dist/.openai", { recursive: true });
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
