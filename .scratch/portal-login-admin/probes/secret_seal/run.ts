// 비밀 값을 암호화하고 푸는 시제품(`seal.ts`)을 잰다. 재는 것과 판정 기준은 같은 폴더의 상위 `README.md` 에 있다.
//
// 돌리기: node run.ts [개인 키의 수]   (기본 10. Node 24 가 타입을 벗기고 그대로 돌린다)
// 산출물: 표준 출력의 요약과 마지막 줄의 JSON 한 줄
//
// 측정이 아닌 회차(.claude/rules/probes.md): 거부를 기대하는 회차는 같은 회차에서 같은 저장 값이 올바른 짝과 열쇠로 풀리는지를
// 먼저 본다. 그 양성 대조가 서지 않거나, 거부의 까닭이 기대한 글이 아니면 측정이 아니다. 측정이 아닌 회차가 하나라도 있으면
// 종료 코드 1 이고, 기대와 다른 결과가 하나라도 있어도 1 이다.
import { spawnSync } from "node:child_process";
import { createPrivateKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Binding, boundary, joined, type Opened, open, seal, sealKey } from "./seal.ts";

const SELF = fileURLToPath(import.meta.url);
/** Node 가 확인 값이 맞지 않을 때 던지는 글. 다른 까닭(짧은 값, 모르는 판, 형 오류)에서는 나지 않는다. */
const NOT_AUTHENTIC = "Unsupported state or unable to authenticate data";
const HOME: Binding = { issuer: "https://login.example.test/realms/corp", clientId: "portal" };
const SECRETS = ["s", "Zt9~x_-.A".repeat(8), "비밀 값 🔑", "x".repeat(2000)] as const;

interface Entry {
  readonly label: string;
  readonly measured: boolean;
  readonly expected: boolean;
  readonly result: string;
}
const entries: Entry[] = [];

function record(label: string, measured: boolean, expected: boolean, result: string): void {
  entries.push({ label, measured, expected, result });
}

function opens(answer: Opened, secret: string): boolean {
  return "secret" in answer && answer.secret === secret;
}

function told(answer: Opened): string {
  return "secret" in answer ? "풀렸다" : answer.problem;
}

/** 다른 프로세스 갈래. 개인 키의 파일과 저장 값만 받아 열쇠를 스스로 끌어내 푼다. 푼 값을 그대로 찍는다(이 스크립트가 지은 시험 값이다). */
if (process.argv[2] === "open") {
  const [, , , keyPath, sealed] = process.argv;
  if (keyPath === undefined || sealed === undefined) {
    throw new Error("인자: open <개인 키 PEM 의 경로> <저장 값>");
  }
  const { readFileSync } = await import("node:fs");
  const answer = open(sealed, boundary(HOME), sealKey(createPrivateKey(readFileSync(keyPath))));
  process.stdout.write("secret" in answer ? `열림 ${answer.secret}` : `거부 ${answer.problem}`);
  process.exit(0);
}

/** 저장 값의 바이트 하나를 바꾼다. */
function flipped(sealed: string, at: (length: number) => number): string {
  const bytes = Buffer.from(sealed.slice(3), "base64url");
  const index = at(bytes.length);
  bytes.writeUInt8(bytes.readUInt8(index) ^ 1, index);
  return `v1.${bytes.toString("base64url")}`;
}

/** 거부 회차. 같은 저장 값이 올바른 짝과 열쇠로 풀리는 것을 먼저 보고, 하나만 바꾼 쪽이 확인 실패로 끝나는지 본다. */
function refusal(label: string, secret: string, right: Opened, wrong: Opened): void {
  const control = opens(right, secret);
  record(label, control, told(wrong) === NOT_AUTHENTIC, control ? told(wrong) : "양성 대조가 풀리지 않았다");
}

const count = Number(process.argv[2] ?? "10");
if (!Number.isInteger(count) || count < 2) {
  throw new Error("개인 키의 수는 2 이상의 정수다");
}
const pems = Array.from({ length: count }, () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    pkcs8: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    pkcs1: privateKey.export({ type: "pkcs1", format: "pem" }).toString(),
  };
});
const keys: KeyObject[] = pems.map(({ pkcs8 }) => createPrivateKey(pkcs8));
const folder = mkdtempSync(join(tmpdir(), "secret-seal-"));

try {
  for (const [index, pem] of pems.entries()) {
    const own = keys[index];
    const other = keys[(index + 1) % count];
    if (own === undefined || other === undefined) {
      throw new Error("키가 없다");
    }
    const key = sealKey(own);

    // 1. 같은 키의 두 꼴과 줄바꿈이 다른 글에서 같은 열쇠가 난다. 대조: 글은 서로 다르고, 다른 개인 키의 열쇠는 다르다.
    const crlf = pem.pkcs8.replaceAll("\n", "\r\n");
    const texts = new Set([pem.pkcs8, pem.pkcs1, crlf]);
    const derived = [pem.pkcs8, pem.pkcs1, crlf].map((text) => sealKey(createPrivateKey(text)));
    const separate = !sealKey(other).equals(key) && texts.size === 3;
    record(
      "같은 개인 키의 세 글",
      separate,
      derived.every((each) => each.equals(key)),
      derived.every((each) => each.equals(key)) ? "같은 열쇠" : "다른 열쇠",
    );
    // 쓰임이 다르면 열쇠가 다르다. 대조: 같은 쓰임으로 다시 끌어내면 같다.
    const elsewhere = sealKey(own, "agent-os/portal/login-cookie/v1");
    record(
      "쓰임이 다른 열쇠",
      sealKey(own).equals(key),
      !elsewhere.equals(key),
      elsewhere.equals(key) ? "같은 열쇠" : "다른 열쇠",
    );

    for (const secret of SECRETS) {
      const sealed = seal(secret, boundary(HOME), key);
      const right = open(sealed, boundary(HOME), key);
      record("암호화하고 푼다", true, opens(right, secret), told(right));
      // 저장 값에 원래 값이 그대로나 base64url 로 들어 있지 않다. 한 글자 값은 우연히 들 수 있어 뺀다. 대조: 암호화하지 않고 같은
      // 자리에 둔 값에서는 같은 찾기가 원래 값을 찾아낸다(끝의 네 글자는 뒤에 오는 확인 값과 섞여 달라지므로 떼고 찾는다).
      if (secret.length > 1) {
        const bare = Buffer.from(secret, "utf8").toString("base64url").slice(0, -4);
        const shows = (text: string): boolean => text.includes(secret) || text.includes(bare);
        const plain = Buffer.concat([Buffer.alloc(12), Buffer.from(secret, "utf8"), Buffer.alloc(16)]);
        const leaked = shows(sealed);
        record(
          "저장 값에 원래 값이 없다",
          bare.length > 8 && shows(`v1.${plain.toString("base64url")}`),
          !leaked,
          leaked ? "들어 있다" : "없다",
        );
      }
      const again = seal(secret, boundary(HOME), key);
      record("같은 값을 두 번 암호화한다", opens(open(again, boundary(HOME), key), secret), again !== sealed, again === sealed ? "같은 저장 값" : "다른 저장 값");

      const issuerMoved = boundary({ ...HOME, issuer: "https://evil.example.test/realms/corp" });
      const issuerSlash = boundary({ ...HOME, issuer: `${HOME.issuer}/` });
      const clientMoved = boundary({ ...HOME, clientId: "portal2" });
      refusal("발급자가 다르다", secret, right, open(sealed, issuerMoved, key));
      refusal("발급자 끝에 / 하나가 더 있다", secret, right, open(sealed, issuerSlash, key));
      refusal("클라이언트 식별자가 다르다", secret, right, open(sealed, clientMoved, key));
      refusal("서명 개인 키가 다르다", secret, right, open(sealed, boundary(HOME), sealKey(other)));
      refusal("쓰임이 다른 열쇠로 푼다", secret, right, open(sealed, boundary(HOME), elsewhere));
      refusal("nonce 한 비트가 다르다", secret, right, open(flipped(sealed, () => 0), boundary(HOME), key));
      refusal("암호문 한 비트가 다르다", secret, right, open(flipped(sealed, () => 12), boundary(HOME), key));
      refusal("확인 값 한 비트가 다르다", secret, right, open(flipped(sealed, (length) => length - 1), boundary(HOME), key));
      if (secret.length > 8) {
        const cut = `v1.${Buffer.from(sealed.slice(3), "base64url").subarray(0, -4).toString("base64url")}`;
        refusal("끝의 네 바이트가 잘렸다", secret, right, open(cut, boundary(HOME), key));
      }

      // 음성 대조. 두 값을 그냥 이어 붙여 묶으면 경계가 다른 짝으로도 풀린다. 같은 두 짝이 JSON 묶음에서는 갈린다.
      const near: Binding = { issuer: "https://a.test/x", clientId: "yz" };
      const far: Binding = { issuer: "https://a.test/xy", clientId: "z" };
      const loose = open(seal(secret, joined(near), key), joined(far), key);
      record("이어 붙인 묶음(대조)", true, opens(loose, secret), told(loose));
      const strict = seal(secret, boundary(near), key);
      refusal("경계만 다른 짝", secret, open(strict, boundary(near), key), open(strict, boundary(far), key));
    }

    // 다른 프로세스가 같은 키 파일(PKCS#1 로 적은 것)만으로 푼다. 대조: 다른 키 파일로는 풀지 못한다.
    const secret = "다시 뜬 서버 Zt9~x_-.A";
    const sealed = seal(secret, boundary(HOME), key);
    const ownPath = join(folder, `${String(index)}.pem`);
    const otherPath = join(folder, `${String(index)}-other.pem`);
    writeFileSync(ownPath, pem.pkcs1);
    writeFileSync(otherPath, other.export({ type: "pkcs8", format: "pem" }));
    const child = spawnSync(process.execPath, [SELF, "open", ownPath, sealed], { encoding: "utf8", timeout: 30_000 });
    const stranger = spawnSync(process.execPath, [SELF, "open", otherPath, sealed], { encoding: "utf8", timeout: 30_000 });
    record(
      "다른 프로세스가 푼다",
      child.status === 0 && stranger.status === 0 && stranger.stdout === `거부 ${NOT_AUTHENTIC}`,
      child.stdout === `열림 ${secret}` && child.stderr === "",
      child.stderr === "" ? child.stdout.split(" ")[0] ?? "" : `표준 오류: ${child.stderr.trim()}`,
    );
  }
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}

const labels = [...new Set(entries.map(({ label }) => label))];
const rows = labels.map((label) => {
  const own = entries.filter((entry) => entry.label === label);
  return {
    label,
    measured: own.filter(({ measured }) => measured).length,
    unmeasured: own.filter(({ measured }) => !measured).length,
    asExpected: own.filter(({ measured, expected }) => measured && expected).length,
    results: [...new Set(own.map(({ result }) => result))],
  };
});
for (const row of rows) {
  console.log(
    `${row.label}: 측정 ${String(row.measured)}, 측정 아님 ${String(row.unmeasured)}, 기대대로 ${String(row.asExpected)} (${row.results.join(" / ")})`,
  );
}
const lengths = SECRETS.map((secret) => {
  const [key] = keys;
  if (key === undefined) {
    throw new Error("키가 없다");
  }
  return [Buffer.byteLength(secret), seal(secret, boundary(HOME), sealKey(key)).length] as const;
});
const unmeasured = entries.filter(({ measured }) => !measured).length;
const unexpected = entries.filter(({ measured, expected }) => measured && !expected).length;
console.log(
  JSON.stringify({ probe: "secret_seal", node: process.version, openssl: process.versions.openssl, keys: count, rounds: entries.length, unmeasured, unexpected, secretBytesToStoredLength: lengths }),
);
process.exitCode = unmeasured === 0 && unexpected === 0 && entries.length > 0 ? 0 : 1;
