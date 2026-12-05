// Kayıt modu: REGISTRATION_MODE=open|closed|approval. Tanımlıysa ALLOW_SELF_REGISTRATION'a üstün gelir; tanınmayan
// değer (örn. yazım hatası) güvenli tarafta kalır ve kaydı kapatır. Tanımsızken açıktır; yalnız ALLOW_SELF_REGISTRATION=false kapatır.
// approval: kayıt açıktır ama hesap pasif doğar ve yönetici onaylayana kadar giriş yapılamaz.
export function isSelfRegistrationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const mode = String(env.REGISTRATION_MODE ?? '').trim().toLowerCase();
  if (mode) return mode === 'open' || mode === 'approval';
  return String(env.ALLOW_SELF_REGISTRATION ?? '').trim().toLowerCase() !== 'false';
}

export function isRegistrationApprovalRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.REGISTRATION_MODE ?? '').trim().toLowerCase() === 'approval';
}

// REGISTRATION_ALLOWED_DOMAINS: virgülle ayrılmış e-posta alan adları (örn. okul.k12.tr). Boşsa kısıt yoktur.
export function getAllowedRegistrationDomains(env: NodeJS.ProcessEnv = process.env): string[] {
  const domains = String(env.REGISTRATION_ALLOWED_DOMAINS ?? '')
    .split(',')
    .map((domain) => domain.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean);
  return [...new Set(domains)];
}

// Tam eşleşme: alt alan adları (alt.okul.k12.tr) ayrıca listelenmedikçe kabul edilmez. Alan adı e-postanın sahipliğini doğrulamaz.
export function isEmailDomainAllowed(email: string, domains: string[]): boolean {
  if (domains.length === 0) return true;
  const parts = email.trim().toLowerCase().split('@');
  return parts.length === 2 && domains.includes(parts[1]);
}

// Herkese açık adreste açık kayıt ve IP sınırının doğru çalışması için yöneticiye gösterilecek uyarılar.
export function getSelfRegistrationWarnings(
  env: NodeJS.ProcessEnv,
  config: { publicUrl: string; trustProxyHops: number },
): string[] {
  if (!isSelfRegistrationEnabled(env)) return [];
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(config.publicUrl.trim());
  if (isLocal) return [];

  const warnings = [
    'Öğrenci kendi kendine kaydı açık ve uygulama herkese açık bir adreste. Okul ağı dışından erişilebiliyorsa server/.env içine ALLOW_SELF_REGISTRATION=false yazıp sunucuyu yeniden başlatın.',
  ];
  if (config.trustProxyHops === 0) {
    warnings.push(
      'Güvenilir proxy sayısı (TRUST_PROXY_HOPS) 0. Uygulama bir ters proxy arkasındaysa kayıt IP sınırı tüm kullanıcıları tek IP sayar; proxy yoksa sorun yoktur.',
    );
  }
  return warnings;
}
