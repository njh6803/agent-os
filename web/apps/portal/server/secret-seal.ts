// 로그인 서버의 비밀 값(로그인 서버가 위젯 테스트 페이지에 내준 클라이언트 비밀)을 암호화하고 푼다(ADR 0070, portal-login-admin
// 명세 "비밀 값의 암호화"). 데이터베이스에는 암호화한 글만 남고 푸는 것은 이 앱뿐이다. 푼 값을 돌려주는 길은 두지 않는다. 푸는
// 함수는 항목의 상태를 답하는 안쪽 길과 로그인의 "시작"과 "돌아온 요청"(portal-login)이 쓴다.
//
// - 열쇠는 사이트 토큰을 서명하는 개인 키에서 끌어낸다. 재료는 개인 키를 PKCS#8 DER 로 적은 바이트이고 HKDF-SHA-256 에 쓰임의
//   이름을 넣어 32바이트를 얻는다. 파일의 글이 아니라 키에서 얻으므로 같은 키를 다른 형식이나 다른 줄 끝으로 적은 파일에서도
//   같은 열쇠가 난다.
// - AES-256-GCM 이고 값마다 12바이트 임의 값을 새로 만들며 확인 값은 16바이트다. 발급자와 클라이언트 식별자를 JSON 배열
//   `["v1", 발급자, 클라이언트 식별자]` 로 적어 함께 묶는다. 두 글을 그냥 이어 붙이면 경계만 다른 짝으로도 풀린다.
// - 저장하는 글은 `v1.` 뒤에 임의 값, 암호문, 확인 값을 이어 base64url 로 적은 것이다. 모르는 머리는 풀리지 않는 값이다.

import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  type KeyObject,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";
const HEAD = `${VERSION}.`;
/** 열쇠의 쓰임. 같은 개인 키에서 끌어내는 다른 열쇠(`login-cookies.ts` 의 쿠키 서명)는 다른 이름을 쓴다. */
const PURPOSE = "agent-os/portal/login-server-secret/v1";

/** 암호화한 글이 묶이는 값. 둘 가운데 하나라도 다르면 풀리지 않는다. */
export interface SecretBinding {
  readonly issuer: string;
  readonly clientId: string;
}

export interface SecretSeal {
  readonly seal: (secret: string, binding: SecretBinding) => string;
  /** 풀지 못하면 undefined 다. 까닭(잘린 글, 모르는 머리, 어긋난 확인 값)은 가르지 않는다. */
  readonly open: (sealed: string, binding: SecretBinding) => string | undefined;
}

function boundaryOf({ issuer, clientId }: SecretBinding): Buffer {
  return Buffer.from(JSON.stringify([VERSION, issuer, clientId]), "utf8");
}

/** 개인 키에서 열쇠를 한 번 끌어내 암호화와 풀기를 만든다. */
export function secretSeal(privateKey: KeyObject): SecretSeal {
  const material = privateKey.export({ type: "pkcs8", format: "der" });
  const key = Buffer.from(hkdfSync("sha256", material, new Uint8Array(0), PURPOSE, KEY_BYTES));
  return {
    seal: (secret, binding) => {
      const nonce = randomBytes(NONCE_BYTES);
      const cipher = createCipheriv(ALGORITHM, key, nonce, { authTagLength: TAG_BYTES });
      cipher.setAAD(boundaryOf(binding));
      const sealed = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
      return `${HEAD}${Buffer.concat([nonce, sealed, cipher.getAuthTag()]).toString("base64url")}`;
    },
    open: (sealed, binding) => {
      if (!sealed.startsWith(HEAD)) {
        return undefined;
      }
      const bytes = Buffer.from(sealed.slice(HEAD.length), "base64url");
      if (bytes.length < NONCE_BYTES + TAG_BYTES) {
        return undefined;
      }
      const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, NONCE_BYTES), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(boundaryOf(binding));
      decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
      try {
        const opened = decipher.update(bytes.subarray(NONCE_BYTES, bytes.length - TAG_BYTES));
        return Buffer.concat([opened, decipher.final()]).toString("utf8");
      } catch {
        // 확인 값이 맞지 않는다. 까닭을 싣지 않는다(값이 섞일 길을 두지 않는다).
        return undefined;
      }
    },
  };
}
