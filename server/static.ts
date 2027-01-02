import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import { gzip } from "zlib";
import { getProjectRoot } from "./utils/project-paths";
import { isDemoInstanceEnabled } from "./utils/demo-mode";

export function renderIndexHtmlForBasePath(rawHtml: string, basePath = "/", demoMode = false): string {
  const normalizedBase = basePath === "/" ? "" : basePath.replace(/\/$/, "");
  // CSP satır içi betiği engeller; değerler istemciye <meta> ile aktarılır (client/src/lib/demo-mode.ts okur).
  const runtimeMeta = `<meta name="app-base-path" content="${normalizedBase}"><meta name="app-demo-mode" content="${demoMode}">`;
  let html = rawHtml.includes("</head>")
    ? rawHtml.replace("</head>", `  ${runtimeMeta}\n  </head>`)
    : `${runtimeMeta}\n${rawHtml}`;

  if (normalizedBase) {
    html = html
      .replace(/(href|src)="\/assets\//g, `$1="${normalizedBase}/assets/`)
      .replace(/(href|src)='\/assets\//g, `$1='${normalizedBase}/assets/`);
  }
  return html;
}

const gzipAsync = promisify(gzip);
// Vite dosya adına içerik özeti yazar: içerik değişince ad da değişir, bu yüzden süresiz saklanabilir.
const IMMUTABLE = "public, max-age=31536000, immutable";

// Yalnız herkese açık JS/CSS sıkıştırılır; gizli veri taşıyabilen API yanıtları bilerek sıkıştırılmaz.
function gzipAssets(assetsPath: string): express.RequestHandler {
  const compressed = new Map<string, Promise<Buffer>>();
  return (req, res, next) => {
    const name = req.path.slice(1);
    if (!/^[\w.-]+\.(?:js|css)$/.test(name)) return next();
    res.vary("Accept-Encoding");
    if (!["GET", "HEAD"].includes(req.method) || !req.acceptsEncodings("gzip")) return next();
    let body = compressed.get(name);
    if (!body) {
      body = fs.promises.readFile(path.join(assetsPath, name)).then((file) => gzipAsync(file));
      compressed.set(name, body);
    }
    body.then(
      (buffer) => res.type(path.extname(name)).set({ "Content-Encoding": "gzip", "Cache-Control": IMMUTABLE }).send(buffer),
      () => { compressed.delete(name); next(); },
    );
  };
}

export function serveStatic(app: Express, basePath = "/") {
  const distPath = path.resolve(getProjectRoot(), "client/dist");
  
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  const mountPath = basePath === "/" ? "/" : basePath;
  const assetsPath = path.join(distPath, "assets");
  app.use(path.posix.join(mountPath, "assets"), gzipAssets(assetsPath));
  app.use(mountPath, express.static(distPath, {
    index: false,
    setHeaders: (res, filePath) => {
      if (path.dirname(filePath) === assetsPath) res.setHeader("Cache-Control", IMMUTABLE);
      else if (["index.html", "sw.js"].includes(path.basename(filePath))) res.setHeader("Cache-Control", "no-cache");
    },
  }));

  const indexPath = path.resolve(distPath, "index.html");
  const sendIndex = (_req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "no-cache");
    const demoMode = isDemoInstanceEnabled();
    if (basePath === "/" && !demoMode) {
      return res.sendFile(indexPath);
    }
    const rawHtml = fs.readFileSync(indexPath, "utf8");
    res.type("html").send(renderIndexHtmlForBasePath(rawHtml, basePath, demoMode));
  };

  if (basePath !== "/") {
    app.get(basePath, sendIndex);
  }
  // fall through to index.html if the file doesn't exist
  app.get(basePath === "/" ? "*" : `${basePath}/*`, sendIndex);
}
