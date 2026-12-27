// 비밀 값을 암호화하고 푸는 시제품. ADR 0070 이 재지 않았다고 적은 둘(서명 개인 키에서 대칭 열쇠를 끌어내 Node 내장 `crypto`
// 만으로 암호화하고 푸는 것, 발급자와 클라이언트 식별자가 달라지면 풀리지 않는 것)을 재려고 지었다. 제품 코드가 아니다. 이름과 값의
// 꼴은 명세 portal-login-admin 의 "비밀 값의 암호화" 절이 정하고, 재는 쪽은 `run.ts` 다.
//
// - 열쇠는 HKDF-SHA-256 으로 끌어낸다. 재료는 개인 키의 PKCS#8 DER 바이트다. PEM 의 글을 재료로 쓰면 같은 키를 PKCS#1 로 적은
//   파일이나 줄바꿈이 다른 파일이 다른 열쇠가 된다.
// - 암호는 AES-256-GCM 이고 값마다 새 난수(nonce 12바이트)를 쓴다. 확인 값(tag)은 16바이트이고 길이를 못 박는다.
// - 발급자와 클라이언트 식별자는 암호문에 넣지 않고 함께 확인하는 글(AAD)로 묶는다. 두 값의 경계가 흐려지지 않게 JSON 목록으로 적는다.
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  type KeyObject,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";
/** 열쇠의 쓰임. 같은 개인 키에서 끌어내는 다른 열쇠(portal-login 의 쿠키 서명)와 갈리게 한다. */
export const PURPOSE = "agent-os/portal/login-server-secret/v1";

export interface Binding {
  readonly issuer: string;
  readonly clientId: string;
}

export type Opened = { readonly secret: string } | { readonly problem: string };

export function sealKey(privateKey: KeyObject, purpose: string = PURPOSE): Buffer {
  const material = privateKey.export({ type: "pkcs8", format: "der" });
  return Buffer.from(hkdfSync("sha256", material, new Uint8Array(0), purpose, 32));
}

/** 두 값의 경계가 하나로 정해지는 묶음. */
export function boundary({ issuer, clientId }: Binding): Buffer {
  return Buffer.from(JSON.stringify([VERSION, issuer, clientId]), "utf8");
}

/** 음성 대조에만 쓰는 묶음. 두 값을 그냥 이어 붙여 경계가 사라진다. */
export function joined({ issuer, clientId }: Binding): Buffer {
  return Buffer.from(`${VERSION}${issuer}${clientId}`, "utf8");
}

export function seal(secret: string, bound: Buffer, key: Buffer): string {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(bound);
  const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `${VERSION}.${Buffer.concat([nonce, body, cipher.getAuthTag()]).toString("base64url")}`;
}

/** 풀지 못한 까닭에는 값을 싣지 않는다. */
export function open(sealed: string, bound: Buffer, key: Buffer): Opened {
  const prefix = `${VERSION}.`;
  if (!sealed.startsWith(prefix)) {
    return { problem: "모르는 판" };
  }
  const bytes = Buffer.from(sealed.slice(prefix.length), "base64url");
  if (bytes.length <= NONCE_BYTES + TAG_BYTES) {
    return { problem: "짧다" };
  }
  const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, NONCE_BYTES), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(bound);
  decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
  try {
    const body = bytes.subarray(NONCE_BYTES, bytes.length - TAG_BYTES);
    return {
      secret: Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"),
    };
  } catch (error) {
    return { problem: error instanceof Error ? error.message : "모르는 오류" };
  }
}
