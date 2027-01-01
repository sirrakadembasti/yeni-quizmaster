import pino from "pino";
import pretty from "pino-pretty";

const isProduction = process.env.NODE_ENV === "production";
const developmentLogStream = isProduction
  ? undefined
  : pretty({
      colorize: true,
      translateTime: "SYS:standard",
      ignore: "pid,hostname",
      sync: true,
    });

// İstek günlüğünde oturumu ya da hesabı ele geçirmeye yarayan değerler tutulmaz.
const SECRET_PATHS = [
  "req.headers.cookie",
  "req.headers.authorization",
  'req.headers["x-csrf-token"]',
  "req.headers.referer",
  "req.url",
  "req.query.token",
  'res.headers["set-cookie"]',
];

// Adreslerde yalnız tek kullanımlık anahtar gizlenir; yol ve diğer parametreler tanılama için kalır.
function censorSecret(value: unknown, path: string[]): unknown {
  const key = path[path.length - 1];
  if ((key === "url" || key === "referer") && typeof value === "string") {
    return value.replace(/([?&]token=)[^&#]*/gi, "$1[gizli]");
  }
  return "[gizli]";
}

export const logger = pino(
  {
    level: isProduction ? "info" : "debug",
    redact: { paths: SECRET_PATHS, censor: censorSecret },
  },
  developmentLogStream,
);
