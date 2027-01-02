import { createHash } from "node:crypto";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./api-routes/routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { configureHTTPTransport } from "./utils/http-transport";
import session from "express-session";
import { createSessionStore } from "./utils/session-store";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { httpSecurity } from "./utils/http-security";
import path from "path";
import fs from "fs";
import { getProjectRoot } from "./utils/project-paths";
import * as dotenv from "dotenv";
import pinoHttp from "pino-http";
import { getIO, setupSocket } from "./socket";
import { generateToken, csrfSynchronisedProtection } from "./middleware/csrf";
import { secureJsonReplacer } from "./utils/json-security";
import { logger } from "./utils/logger";
import { setupDnsFallback } from "./utils/dns-fallback";
import { startEmailWorker, stopEmailWorker } from "./utils/email";
import { uploadsDirectory } from "./utils/upload-paths";
import { getEffectiveDeploymentConfig } from "./utils/deployment-config";
import { getSelfRegistrationWarnings } from "./utils/registration";
import { startDataRetentionWorker } from "./services/data-retention";
import { startExpiredResultWorker } from "./services/expired-results";
import { startAutoBackupWorker, stopAutoBackupWorker } from "./services/auto-backup";
import { createArchiveWorker } from './services/archive-worker';
import { archiveDb } from './services/archive-db';
import { closeStorage, initializeStorage } from './storage';
import { getArchiveBackupRoot } from './api-routes/archive';
import { createAnnualCaptureGuard } from './middleware/annual-capture-guard';
import { apiErrorHandler } from './middleware/error-handler';
import { createAcademicContextGuard } from './middleware/academic-context';
import { createDemoModeGuard } from './middleware/demo-guard';
import { getSessionCookieName, isDemoInstanceEnabled } from './utils/demo-mode';
import { captureTrustedRequestReceipt } from './utils/request-receipt';
import { createRegisterLimiter } from './middleware/register-limiter';
import { jsonBody } from './middleware/json-body';

// DNS Fallback: Windows/MEB ağında getaddrinfo ENOTFOUND hatalarını önler
setupDnsFallback();

const projectRoot = getProjectRoot();
const serverDirectory = path.join(projectRoot, "server");

// Çevresel değişkenleri yükle
dotenv.config({ path: path.resolve(serverDirectory, ".env") });
dotenv.config({ path: path.resolve(projectRoot, ".env") });

const deploymentConfig = getEffectiveDeploymentConfig();
const frontendUrl = process.env.FRONTEND_URL || deploymentConfig.publicUrl || "";
const isHttpsDeploy =
  process.env.NODE_ENV === "production" &&
  (String(frontendUrl).startsWith("https://") || process.env.FORCE_SECURE_COOKIES === "1");
const archiveWorker = createArchiveWorker({ db: archiveDb, backupRoot: getArchiveBackupRoot(), onError: error => logger.error({ err: error }, '[Archive] Persistent job failed') });
process.once('exit', () => archiveWorker.stop());
process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'Unhandled rejection'));

export { logger };

const httpLogger = pinoHttp({
  logger,
  customLogLevel: function (req, res, err) {
    if (res.statusCode >= 400 && res.statusCode < 500) {
      return "warn";
    } else if (res.statusCode >= 500 || err) {
      return "error";
    } else if (res.statusCode >= 300 && res.statusCode < 400) {
      return "silent";
    }
    return "info";
  },
  autoLogging: {
    ignore: (req) => {
      if (req.url && (req.url.startsWith('/assets') || req.url.startsWith('/uploads'))) {
        return true;
      }
      return false;
    }
  }
});

// ==================== SESSION_SECRET KONTROLÜ ====================
// SESSION_SECRET olmadan session güvenliği sağlanamaz. Güvensiz fallback engellendi.
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  logger.fatal(
    "SESSION_SECRET env değişkeni tanımlanmamış. " +
    "Güvenli bir session secret olmadan uygulama başlatılamaz. (Fail-fast koruması) " +
    ".env dosyanıza SESSION_SECRET=<güçlü-rastgele-değer> satırını ekleyin."
  );
  process.exit(1);
}

const app = express();
const httpServer = createServer(app);
configureHTTPTransport(httpServer);

// Prevent nested Prisma relations from serializing credentials or recovery
// secrets if a route accidentally includes a complete User record.
app.set("json replacer", secureJsonReplacer);

// Security Headers
app.use(httpSecurity(isHttpsDeploy));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  keyGenerator: (req) => req.session?.userId || req.ip || "unknown",
  max: 1000, // authenticated user; IP fallback before login
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Çok fazla istek gönderildi. Lütfen daha sonra yeniden deneyin." },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  keyGenerator: (req) => (req.ip || "unknown") + ":" + createHash("sha256").update(String(req.body?.email || req.body?.token || "").trim().toLowerCase()).digest("hex"),
  max: 20, // per IP and login/reset identifier
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Çok fazla giriş denemesi yapıldı. Lütfen daha sonra yeniden deneyin." },
});




app.use(jsonBody);
app.use(express.urlencoded({ extended: false }));
if (deploymentConfig.basePath !== "/") {
  const basePrefix = deploymentConfig.basePath;
  app.use((req, _res, next) => {
    if (
      req.url.startsWith(`${basePrefix}/api/`) ||
      req.url === `${basePrefix}/api` ||
      req.url.startsWith(`${basePrefix}/uploads/`)
    ) {
      req.url = req.url.slice(basePrefix.length) || "/";
    }
    next();
  });
}
app.use(captureTrustedRequestReceipt);
app.use("/api/auth/register", createRegisterLimiter());
app.use(["/api/auth/login", "/api/auth/demo-login", "/api/auth/register", "/api/auth/forgot-password", "/api/auth/reset-password"], authLimiter);

// CORS configuration
const allowedOrigins = deploymentConfig.allowedOrigins;
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
}));

// Session configuration
// sessionMiddleware değişken olarak tanımlanıyor — Socket.IO ile paylaşmak için gerekli (bkz. socket.ts)
app.set("trust proxy", deploymentConfig.trustProxyHops);

// HTTP (geliştirme sunucusu / localhost) üzerinde Secure çerez yazılmaz → CSRF/login kırılır.
// Yalnızca gerçek HTTPS üretiminde secure kullan; uygulama tek origin'den sunulduğu için sameSite her zaman lax.

const demoInstance = isDemoInstanceEnabled();
const sessionDirectory = demoInstance
  ? path.join(serverDirectory, "data", "demo-sessions")
  : path.join(serverDirectory, "data");
fs.mkdirSync(sessionDirectory, { recursive: true });
const sessionMiddleware = session({
  store: createSessionStore(sessionDirectory, { touchIntervalMs: 60000 }),
  secret: sessionSecret,
  resave: false,
  rolling: false,
  saveUninitialized: false,
  name: getSessionCookieName(), // Custom cookie name for better security & demo isolation
  cookie: {
    secure: isHttpsDeploy,
    sameSite: "lax",
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
});
app.use(sessionMiddleware);
app.use("/api/", limiter);

// Ensure uploads directory exists
if (!fs.existsSync(uploadsDirectory)) {
  fs.mkdirSync(uploadsDirectory, { recursive: true });
}

// Serve uploads as static
app.use("/uploads", express.static(uploadsDirectory));

app.use(httpLogger);

(async () => {
  try {
    logger.info("Starting server...");
    // Verify both patched database connections before accepting any request.
    await initializeStorage();
    await archiveDb.$connect();

    // Initialize Socket.io — sessionMiddleware paylaşılıyor, oda auth için gerekli
    setupSocket(httpServer, sessionMiddleware);

    // CSRF Protection - CSRF token endpoint'i CSRF korumasından muaf olmalı
    app.get("/api/csrf-token", (req, res) => {
      res.json({ csrfToken: generateToken(req) });
    });
    
    // Protect every state-changing request, including auth and PATCH routes.
    app.use((req, res, next) => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
        return csrfSynchronisedProtection(req, res, next);
      }

      next();
    });

    // Initialize application routes
    app.use(createAnnualCaptureGuard());
    app.use(createAcademicContextGuard());
    app.use(createDemoModeGuard());
    await registerRoutes(httpServer, app);

    // API 404 Handler - If it starts with /api and reaches here, it's a 404
    app.use("/api/*", (req, res) => {
      res.status(404).json({ message: `API rotası bulunamadı: ${req.originalUrl}` });
    });

    // Global error handler for API
    app.use(apiErrorHandler);

    // In production, serve static files from the built client
    if (process.env.NODE_ENV === "production") {
      serveStatic(app, deploymentConfig.basePath);
    }

    const port = parseInt(process.env.PORT || "5000", 10);
    const host = process.env.HOST || "127.0.0.1";
    httpServer.listen(
      {
        port,
        host,
      },
      () => {
        logger.info({ host, port, basePath: deploymentConfig.basePath, demoMode: demoInstance }, "Server serving");
        if (!demoInstance) {
          for (const warning of getSelfRegistrationWarnings(process.env, deploymentConfig)) {
            logger.warn(warning);
          }
          startEmailWorker();
          startDataRetentionWorker();
          startExpiredResultWorker();
          startAutoBackupWorker();
          archiveWorker.start();
        }
      },
    );
  } catch (error) {
    logger.fatal({ err: error }, "FATAL ERROR DURING STARTUP");
    process.exit(1);
  }
})();

// ==================== DÜZGÜN KAPANIŞ ====================
// systemd/app:stop sinyal gönderdiğinde devam eden istekler (ör. sınav teslimi) bitirilir,
// işçiler durdurulur ve veritabanı bağlantıları kapatılır.
let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Kapanış sinyali alındı; sunucu düzgün kapatılıyor");
  setTimeout(() => {
    logger.error("Düzgün kapanış 10 sn içinde bitmedi; süreç zorla sonlandırılıyor");
    process.exit(1);
  }, 10_000).unref();

  const step = async (name: string, action: () => unknown) => {
    try { await action(); } catch (error) { logger.error({ err: error, step: name }, "Kapanış adımı başarısız"); }
  };
  const httpClosed = new Promise<void>(resolve => httpServer.close(() => resolve()));
  await step("e-posta işçisi", () => stopEmailWorker());
  await step("arşiv işçisi", () => archiveWorker.stop());
  await step("otomatik yedek işçisi", () => stopAutoBackupWorker());
  await step("socket.io", () => getIO().close());
  await step("http sunucusu", () => httpClosed);
  await step("veritabanı", () => closeStorage());
  await step("arşiv veritabanı", () => archiveDb.$disconnect());
  process.exit(0);
}
process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
process.once("SIGINT", () => { void shutdown("SIGINT"); });
