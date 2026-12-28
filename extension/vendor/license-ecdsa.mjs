/**
 * license-ecdsa.mjs — Offline Zero-Server ECDSA P-256 License Verifier (WebCrypto API).
 *
 * Works identically in Chrome/Firefox MV3 Service Workers/Popups (`globalThis.crypto.subtle`)
 * and Node 18+ (`globalThis.crypto.subtle`).
 *
 * Token format: `GEO1.<base64url(payloadJson)>.<base64url(rawR||rawS_64bytes)>`
 */

// Public verification JWK (P-256) for Any1Tan GEO Auditor Pro ($19 Agency Pack).
// Private signing key is held exclusively by the Waffo/PayPal fulfillment worker; never shipped in client code.
export const DEFAULT_PUBLIC_JWK = {
  kty: "EC",
  crv: "P-256",
  x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU",
  y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0",
  ext: true,
};

function base64UrlToBytes(b64u) {
  const padded = String(b64u).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(b64u).length + 3) % 4);
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(padded, "base64"));
  }
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function verifyProLicenseToken(token, { publicJwk = DEFAULT_PUBLIC_JWK, nowMs = Date.now() } = {}) {
  const raw = String(token || "").trim();
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "GEO1") {
    return { valid: false, reason: "invalid_token_format" };
  }
  try {
    const payloadBytes = base64UrlToBytes(parts[1]);
    const sigBytes = base64UrlToBytes(parts[2]);
    if (sigBytes.length !== 64) {
      return { valid: false, reason: "invalid_signature_length" };
    }
    const key = await globalThis.crypto.subtle.importKey(
      "jwk",
      publicJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const signedData = new TextEncoder().encode(`GEO1.${parts[1]}`);
    const ok = await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      sigBytes,
      signedData
    );
    if (!ok) {
      return { valid: false, reason: "signature_mismatch" };
    }
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));
    if (payload.sku !== "geo-auditor-pro") {
      return { valid: false, reason: "wrong_product_sku" };
    }
    if (payload.exp && Number(payload.exp) * 1000 < nowMs) {
      return { valid: false, reason: "license_expired" };
    }
    return {
      valid: true,
      tier: payload.tier || "agency_pro",
      licensed_to: payload.sub || "pro_customer",
      expires_at: payload.exp ? new Date(Number(payload.exp) * 1000).toISOString() : "lifetime",
    };
  } catch {
    return { valid: false, reason: "crypto_verification_failed" };
  }
}
