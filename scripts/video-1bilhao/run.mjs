// Renders REAL engine frames of the "Um bilhão" short (Chromium + SwiftShader, no API, no network).
//   node scripts/video-1bilhao/run.mjs stills <speechJson> <outDir> t1,t2,...   (360x640 by default; SIZE=720x1280)
//   node scripts/video-1bilhao/run.mjs video  <speechJson> <outDir> [fps]        (every frame as JPEG, 720x1280)
import { build } from "vite";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [mode, speechPath, outDir, arg] = process.argv.slice(2);
const root = process.cwd(), qa = path.join(root, "scripts/video-1bilhao"), dist = path.join(root, "tmp/video-1bilhao/dist");
await build({ configFile: false, root: qa, logLevel: "error", build: { outDir: dist, emptyOutDir: true }, resolve: { alias: { "@": path.join(root, "src") } } });
const types = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const file = url.startsWith("/models/") ? path.join(root, "public", url) : path.join(dist, url === "/" ? "index.html" : url);
  try { const b = await readFile(file); res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 760, height: 1300 } });
page.on("console", (m) => console.log("[page]", m.text()));
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const speech = JSON.parse(await readFile(speechPath, "utf8")).map((l) => l.seconds);
const [w, h] = mode === "video" ? [720, 1280] : (process.env.SIZE || "360x640").split("x").map(Number);
const info = await page.evaluate(([s, w, h]) => window.__v.load(s, w, h), [speech, w, h]);
console.log(JSON.stringify({ total: info.total, starts: info.starts, nodes: info.nodes, report: info.report }));
await mkdir(outDir, { recursive: true });
if (mode === "stills") {
  for (const t of arg.split(",").map(Number)) {
    const b64 = await page.evaluate((t) => window.__v.frame(t), t);
    await writeFile(path.join(outDir, `t${t.toFixed(2).replace(".", "_")}.jpg`), Buffer.from(b64, "base64"));
  }
} else {
  const fps = Number(arg) || 24, n = Math.ceil(info.total * fps);
  for (let i = 0; i < n; i++) {
    const b64 = await page.evaluate((t) => window.__v.frame(t), i / fps);
    await writeFile(path.join(outDir, `f${String(i).padStart(5, "0")}.jpg`), Buffer.from(b64, "base64"));
    if (i % 60 === 0) console.log("frame", i, "/", n);
  }
}
await browser.close(); server.close();
