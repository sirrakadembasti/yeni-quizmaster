import { useSyncExternalStore } from "react";
import { toast } from "sonner";

export type DemoRoleKey = "demo-admin" | "demo-ogretmen" | "demo-ogrenci" | "demo-veli";

export interface DemoShowcaseAccount {
  key: DemoRoleKey;
  role: "admin" | "teacher" | "student" | "parent";
  label: string;
  name: string;
  email: string;
  demoPassword: string;
  password?: string;
  description: string;
}

export const DEMO_READ_ONLY_CODE = "DEMO_MODE_READ_ONLY";
export const DEMO_READ_ONLY_MESSAGE =
  "Demo modundasınız: Bu işlem örnek amaçlıdır, veritabanında değişiklik yapılmaz.";

export const DEFAULT_DEMO_SHOWCASE_ACCOUNTS: readonly DemoShowcaseAccount[] = [
  {
    key: "demo-admin",
    role: "admin",
    label: "Demo Yönetici",
    name: "Demo Yönetici (Okul Müdürü)",
    email: "demo-admin@quizmaster.com",
    demoPassword: "demo123456",
    description: "Okul geneli sınıflar, öğretmenler, sınavlar, analizler, AI ve arşiv yönetimi ekranlarını inceleyin.",
  },
  {
    key: "demo-ogretmen",
    role: "teacher",
    label: "Demo Öğretmen",
    name: "Demo Öğretmen (Matematik Zümresi)",
    email: "demo-ogretmen@quizmaster.com",
    demoPassword: "demo123456",
    description: "Atanmış sınıflar, sınav oluşturma, sınıf istatistikleri, öğrenci analizleri ve anket sonuçlarını inceleyin.",
  },
  {
    key: "demo-ogrenci",
    role: "student",
    label: "Demo Öğrenci",
    name: "Demo Öğrenci (9-A Sınıfı)",
    email: "demo-ogrenci@quizmaster.com",
    demoPassword: "demo123456",
    description: "Öğrenci dashboard'u, atanmış sınavlar, tamamlanan sınav karneleri ve konu istatistiklerini inceleyin.",
  },
  {
    key: "demo-veli",
    role: "parent",
    label: "Demo Veli",
    name: "Demo Veli (Öğrenci Velisi)",
    email: "demo-veli@quizmaster.com",
    demoPassword: "demo123456",
    description: "Bağlı öğrencilerin başarı durumu, tamamlanan sınav sonuçları ve soru/cevap detaylarını inceleyin.",
  },
] as const;

// Sunucu çalışma zamanı değerlerini index.html'e <meta> olarak yazar (server/static.ts).
function readRuntimeMeta(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;
}

export function getAccountDemoPassword(account: Partial<DemoShowcaseAccount>): string {
  return account.demoPassword || account.password || "demo123456";
}

export function getAppBasePath(): string {
  const runtimeBase = readRuntimeMeta("app-base-path");
  if (runtimeBase !== undefined) return runtimeBase.replace(/\/$/, "");
  const envBase = import.meta.env.BASE_URL || "/";
  return envBase === "/" ? "" : envBase.replace(/\/$/, "");
}

export function isBrowserOnDemoPath(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location?.pathname || "";
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

export function enterDemoNamespace(subpath = ""): void {
  if (typeof window === "undefined") return;
  const cleanSubpath =
    subpath === "/demo" || subpath.startsWith("/demo/")
      ? subpath.slice("/demo".length)
      : subpath;
  const normalized = `/demo${
    !cleanSubpath || cleanSubpath === "/"
      ? ""
      : cleanSubpath.startsWith("/")
        ? cleanSubpath
        : `/${cleanSubpath}`
  }`;
  if (window.location.pathname !== normalized) {
    window.history.pushState(null, "", normalized + (window.location.search || ""));
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
}

export function exitDemoNamespace(): void {
  if (typeof window === "undefined") return;
  window.history.pushState(null, "", "/");
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function subscribeBrowserLocation(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("popstate", handler);
  window.addEventListener("pushState", handler);
  window.addEventListener("replaceState", handler);
  return () => {
    window.removeEventListener("popstate", handler);
    window.removeEventListener("pushState", handler);
    window.removeEventListener("replaceState", handler);
  };
}

export function useIsBrowserOnDemoPath(): boolean {
  return useSyncExternalStore(
    subscribeBrowserLocation,
    () => isBrowserOnDemoPath(),
    () => false,
  );
}

export function withAppBasePath(url: string): string {
  const basePath = getAppBasePath();
  if (!basePath) return url;
  if (url.startsWith(`${basePath}/`)) return url;
  if (url === "/api" || url.startsWith("/api/") || url.startsWith("/uploads/")) {
    return `${basePath}${url}`;
  }
  return url;
}

export function isClientDemoMode(): boolean {
  if (readRuntimeMeta("app-demo-mode") === "true") {
    return true;
  }
  if (getAppBasePath() === "/demo") {
    return true;
  }
  return isBrowserOnDemoPath();
}

export function isDemoShowcaseUserEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return DEFAULT_DEMO_SHOWCASE_ACCOUNTS.some((item) => item.email.toLowerCase() === normalized);
}

let lastToastTimestamp = 0;

export function notifyDemoReadOnly(message?: string): void {
  const now = Date.now();
  if (now - lastToastTimestamp < 800) return;
  lastToastTimestamp = now;
  toast.info("Demo Modu (Salt Okunur)", {
    description: message || DEMO_READ_ONLY_MESSAGE,
  });
}
