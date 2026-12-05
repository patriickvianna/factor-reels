// Renderiza as amostras de personagem (GUT #136): node render-amostra.mjs <PersonagemA|PersonagemB> <saida> [--still=segundos]
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const [id, out] = args.filter((a) => !a.startsWith("--"));
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const cache = process.env.REMOTION_BUNDLE || "/tmp/remotion-bundle-historinha";
if (!fs.existsSync(path.join(cache, "index.html"))) {
  await bundle({ entryPoint: path.resolve("src/historinha-index.ts"), outDir: cache, publicDir: path.resolve("public") });
}
const browserExecutable = process.env.REMOTION_BROWSER || null;
const chromiumOptions = { gl: process.env.REMOTION_GL || "angle" };
const composition = await selectComposition({ serveUrl: cache, id, browserExecutable, chromiumOptions });
const common = { serveUrl: cache, composition, browserExecutable, chromiumOptions, licenseKey: "free-license" };
if (opt.still) {
  await renderStill({ ...common, output: out, frame: Math.round(Number(opt.still) * 30), imageFormat: "jpeg", jpegQuality: 88 });
} else {
  await renderMedia({ ...common, codec: "h264", outputLocation: out, concurrency: Number(process.env.REMOTION_CONCURRENCY || 2), crf: 20, x264Preset: "veryfast" });
}
console.log("ok", out);
