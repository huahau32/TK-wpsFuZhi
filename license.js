const INSTALL_CODE_KEY = 'fmInstallCode';
const LICENSE_KEY = 'fmLicense';
const LICENSE_PATTERN = /^TK2-([a-f0-9]{32})\.([1-9][0-9]{0,10})\.([A-Za-z0-9_-]{86})$/;
const LEGACY_LICENSE_PATTERN = /^TK1-([A-Za-z0-9_-]{86})$/;
const LICENSE_PUBLIC_KEY = {
  kty: 'EC', crv: 'P-256',
  x: 'SaVx2cX5zaj-HG_3Ivj-pe4ByQjm7JeYCQv7m3XsmxI',
  y: 'jdX1jUj8PZk7Yhn8bjCodOmGReJbt_8JZ7qV6J_93pA',
};

let verificationKeyPromise;

async function verifySignature(value, payload) {
  const encoded = value.replaceAll('-', '+').replaceAll('_', '/');
  const signature = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const message = new TextEncoder().encode(payload);
  const algorithm = { name: 'ECDSA', hash: 'SHA-256' };
  verificationKeyPromise ??= crypto.subtle.importKey(
    'jwk', LICENSE_PUBLIC_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'],
  );
  return crypto.subtle.verify(algorithm, await verificationKeyPromise, signature, message);
}

async function getVerifiedExpiry(card) {
  const match = typeof card === 'string' && LICENSE_PATTERN.exec(card);
  if (!match) return null;
  const [, serial, expiry, signature] = match;
  const valid = await verifySignature(signature, `TK-wpsFuZhi:activation:v2:${serial}.${expiry}`);
  return valid ? Number(expiry) * 1000 : null;
}

async function getLicenseStatus() {
  const stored = await chrome.storage.local.get([LICENSE_KEY, INSTALL_CODE_KEY]);
  const card = stored[LICENSE_KEY];
  const expiresAt = await getVerifiedExpiry(card);
  if (expiresAt !== null) return { active: expiresAt > Date.now(), expiresAt };

  // 保留 v4.3.0 已激活的安装。新版输入框只接受带有效期的新卡密。
  const legacy = typeof card === 'string' && LEGACY_LICENSE_PATTERN.exec(card);
  const installCode = stored[INSTALL_CODE_KEY];
  if (legacy && typeof installCode === 'string' && /^[A-F0-9]{32}$/.test(installCode)) {
    return { active: await verifySignature(legacy[1], 'TK-wpsFuZhi:activation:v1:' + installCode), expiresAt: null };
  }
  return { active: false, expiresAt: null };
}

async function activateLicense(input) {
  const card = typeof input === 'string' ? input.trim() : '';
  const expiresAt = await getVerifiedExpiry(card);
  if (expiresAt === null) return { ok: false, error: '卡密无效，请检查是否完整复制。' };
  if (expiresAt <= Date.now()) return { ok: false, error: '卡密已到期，请向发卡人获取新卡密。' };
  await chrome.storage.local.set({ [LICENSE_KEY]: card });
  return { ok: true, expiresAt };
}
