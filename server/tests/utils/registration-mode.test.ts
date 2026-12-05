import { describe, it, expect } from 'vitest';
import {
  getAllowedRegistrationDomains,
  isRegistrationApprovalRequired,
  isEmailDomainAllowed,
  isSelfRegistrationEnabled,
} from '../../utils/registration';

describe('REGISTRATION_MODE', () => {
  it('open açık, closed kapalıdır (büyük/küçük harf ve boşluk fark etmez)', () => {
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: 'open' })).toBe(true);
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: ' Closed ' })).toBe(false);
  });

  it('tanımsızken eski ALLOW_SELF_REGISTRATION davranışı korunur', () => {
    expect(isSelfRegistrationEnabled({})).toBe(true);
    expect(isSelfRegistrationEnabled({ ALLOW_SELF_REGISTRATION: 'false' })).toBe(false);
  });

  it('tanımlıysa REGISTRATION_MODE, ALLOW_SELF_REGISTRATION\'a üstün gelir', () => {
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: 'closed', ALLOW_SELF_REGISTRATION: 'true' })).toBe(false);
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: 'open', ALLOW_SELF_REGISTRATION: 'false' })).toBe(true);
  });

  it('tanınmayan değer güvenli tarafta kalır: kayıt kapanır', () => {
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: 'kapali' })).toBe(false);
  });
});

describe('REGISTRATION_ALLOWED_DOMAINS', () => {
  it('virgülle ayrılmış alan adlarını temizleyip küçük harfe çevirir', () => {
    expect(getAllowedRegistrationDomains({ REGISTRATION_ALLOWED_DOMAINS: ' @Okul.k12.tr, ogr.okul.k12.tr ,, okul.k12.tr ' }))
      .toEqual(['okul.k12.tr', 'ogr.okul.k12.tr']);
  });

  it('tanımsız ya da boşsa kısıt yoktur', () => {
    expect(getAllowedRegistrationDomains({})).toEqual([]);
    expect(isEmailDomainAllowed('herkes@example.com', [])).toBe(true);
  });

  it('yalnız listedeki alan adının tam eşleşmesini kabul eder', () => {
    const domains = ['okul.k12.tr'];
    expect(isEmailDomainAllowed('Ali@OKUL.k12.tr', domains)).toBe(true);
    expect(isEmailDomainAllowed('ali@example.com', domains)).toBe(false);
    expect(isEmailDomainAllowed('ali@okul.k12.tr.example.com', domains)).toBe(false);
    expect(isEmailDomainAllowed('ali@alt.okul.k12.tr', domains)).toBe(false);
    expect(isEmailDomainAllowed('ali@okul.k12.tr@example.com', domains)).toBe(false);
  });
});

describe('REGISTRATION_MODE=approval', () => {
  it('kayıt açıktır ama yönetici onayı gerekir', () => {
    expect(isSelfRegistrationEnabled({ REGISTRATION_MODE: 'approval' })).toBe(true);
    expect(isRegistrationApprovalRequired({ REGISTRATION_MODE: ' Approval ' })).toBe(true);
  });

  it('open, closed ve tanımsız modda onay gerekmez', () => {
    expect(isRegistrationApprovalRequired({ REGISTRATION_MODE: 'open' })).toBe(false);
    expect(isRegistrationApprovalRequired({ REGISTRATION_MODE: 'closed' })).toBe(false);
    expect(isRegistrationApprovalRequired({})).toBe(false);
  });
});
