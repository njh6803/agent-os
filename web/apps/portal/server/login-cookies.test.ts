// 로그인 쿠키 셋(로그인 상태, 로그인 도중, 거절 표시)을 쓰고 읽고 지우는 모듈(portal-login 명세 "로그인 상태 쿠키와 로그인 도중
// 쿠키"). 시계는 인자로 고정한다. 바깥에서 보이는 것(속성, 읽은 결과, 크기)을 본다. 서명이나 꼴이 틀린 값을 지을 때만 값을
// `.` 로 나눈 조각을 바꾼다.

import { createPrivateKey } from "node:crypto";
import { expect, test } from "vitest";
import { rsaKey } from "../testing/fixtures.ts";
import type { Cookie } from "./cookies.ts";
import { parseCookieHeader } from "./cookies.ts";
import {
  DENIAL_REASONS,
  loginCookies,
  type LoginServerIdentity,
  operatorMarkOf,
  serverMarkOf,
} from "./login-cookies.ts";

const ORIGIN = "http://portal.localhost:8080";
const SECURE_ORIGIN = "https://portal.example";
const NOW = 1_800_000_000;
const HOUR = 3600;
const DAY = 86_400;

const SERVER: LoginServerIdentity = {
  name: "corp",
  issuer: "https://idp.example",
  clientId: "portal",
  subjectClaim: "sub",
};
const OPERATOR = "operator-kim";

function cookies(origin = ORIGIN) {
  return loginCookies(createPrivateKey(rsaKey().pkcs8), origin);
}

/** `Set-Cookie` 한 줄을 다음 요청이 싣는 쿠키 목록으로 바꾼다. */
function sent(line: string): readonly Cookie[] {
  return parseCookieHeader(line.split("; ")[0]);
}

function attributesOf(line: string): readonly string[] {
  return line.split("; ").slice(1);
}

function nameOf(line: string): string {
  return line.slice(0, line.indexOf("="));
}

function valueOf(line: string): string {
  return sent(line)[0]?.value ?? "";
}

function stateLine(
  overrides: { server?: LoginServerIdentity; endsAtSeconds?: number; origin?: string } = {},
): string {
  return cookies(overrides.origin).stateCookie({
    server: overrides.server ?? SERVER,
    operatorMark: operatorMarkOf(OPERATOR),
    subject: "user-1",
    name: "김하나",
    endsAtSeconds: overrides.endsAtSeconds ?? NOW + HOUR,
    nowSeconds: NOW,
  });
}

function readState(
  jar: readonly Cookie[],
  overrides: { server?: LoginServerIdentity; operatorName?: string; nowSeconds?: number } = {},
) {
  return cookies().readState(jar, {
    server: overrides.server ?? SERVER,
    operatorName: overrides.operatorName ?? OPERATOR,
    nowSeconds: overrides.nowSeconds ?? NOW,
  });
}

function txLine(origin = ORIGIN): string {
  return cookies(origin).transactionCookie({
    server: SERVER,
    operatorName: OPERATOR,
    state: "state-1",
    nonce: "nonce-1",
    codeVerifier: "verifier-1",
    nowSeconds: NOW,
  });
}

test("로그인 상태 쿠키의 이름, 경로, SameSite, 브라우저가 드는 시간은 끝나는 시각에서 7일 뒤까지다", () => {
  const line = stateLine();

  expect(nameOf(line)).toBe("portal_login_corp");
  expect(attributesOf(line)).toEqual([
    "HttpOnly",
    "SameSite=Strict",
    "Path=/portal/",
    `Max-Age=${String(HOUR + 7 * DAY)}`,
  ]);
});

test("로그인 도중 쿠키는 그 항목의 로그인 경로에만 걸리고 Lax 이며 10분을 산다", () => {
  const line = txLine();

  expect(nameOf(line)).toBe("portal_login_tx_corp");
  expect(attributesOf(line)).toEqual([
    "HttpOnly",
    "SameSite=Lax",
    "Path=/portal/login/corp",
    "Max-Age=600",
  ]);
});

test("거절 표시 쿠키는 사이트 끝점의 경로에 걸리고 Strict 이며 5분을 산다", () => {
  const line = cookies().denialCookie("corp", "subject-missing");

  expect(nameOf(line)).toBe("portal_login_denied_corp");
  expect(attributesOf(line)).toEqual([
    "HttpOnly",
    "SameSite=Strict",
    "Path=/portal/sites/",
    "Max-Age=300",
  ]);
});

test("셋 다 공개 주소가 https 일 때만 Secure 를 붙인다", () => {
  const secure = cookies(SECURE_ORIGIN);

  for (const line of [
    stateLine({ origin: SECURE_ORIGIN }),
    txLine(SECURE_ORIGIN),
    secure.denialCookie("corp", "subject-invalid"),
    secure.clearedStateCookie("corp"),
    secure.clearedTransactionCookie("corp"),
    secure.clearedDenialCookie("corp"),
  ]) {
    expect(attributesOf(line), line).toContain("Secure");
  }
  for (const line of [stateLine(), txLine(), cookies().denialCookie("corp", "subject-invalid")]) {
    expect(attributesOf(line), line).not.toContain("Secure");
  }
});

test("지우는 줄은 같은 이름과 경로로 값을 비우고 Max-Age=0 이다", () => {
  const made = [stateLine(), txLine(), cookies().denialCookie("corp", "subject-missing")];
  const cleared = [
    cookies().clearedStateCookie("corp"),
    cookies().clearedTransactionCookie("corp"),
    cookies().clearedDenialCookie("corp"),
  ];

  for (const [index, line] of cleared.entries()) {
    const original = made[index] ?? "";
    expect(nameOf(line)).toBe(nameOf(original));
    expect(line.split("; ")[0]).toBe(`${nameOf(original)}=`);
    expect(attributesOf(line)).toEqual(
      attributesOf(original).map((attribute) =>
        attribute.startsWith("Max-Age=") ? "Max-Age=0" : attribute,
      ),
    );
  }
});

test("낸 로그인 상태 쿠키를 그대로 보내면 있음이고 식별자와 이름과 끝나는 시각을 돌려준다", () => {
  expect(readState(sent(stateLine()))).toEqual({
    kind: "present",
    subject: "user-1",
    name: "김하나",
    endsAtSeconds: NOW + HOUR,
  });
});

test("끝나는 시각이 되면 끝남이고 그 전까지는 있음이다", () => {
  const jar = sent(stateLine());

  expect(readState(jar, { nowSeconds: NOW + HOUR - 1 }).kind).toBe("present");
  expect(readState(jar, { nowSeconds: NOW + HOUR })).toEqual({ kind: "expired" });
  expect(readState(jar, { nowSeconds: NOW + HOUR + 6 * DAY })).toEqual({ kind: "expired" });
});

test("쿠키가 없으면 없음이다", () => {
  expect(readState([])).toEqual({ kind: "none" });
});

test("서명이 틀린 값은 없음이다", () => {
  const line = stateLine();
  const [version, payload, signature] = valueOf(line).split(".");
  const other = valueOf(stateLine({ endsAtSeconds: NOW + 2 * HOUR })).split(".");
  const flipped = `${signature?.startsWith("A") === true ? "B" : "A"}${signature?.slice(1) ?? ""}`;

  for (const value of [
    `${version ?? ""}.${payload ?? ""}.${flipped}`,
    `${version ?? ""}.${other[1] ?? ""}.${signature ?? ""}`,
    `${version ?? ""}.${payload ?? ""}.`,
  ]) {
    expect(readState([{ name: "portal_login_corp", value }]), value).toEqual({ kind: "none" });
  }
});

test("꼴이 틀린 값은 없음이다", () => {
  const [, payload, signature] = valueOf(stateLine()).split(".");

  for (const value of [
    "",
    "abc",
    "v1.abc",
    `v2.${payload ?? ""}.${signature ?? ""}`,
    `v1.${payload ?? ""}.${signature ?? ""}.extra`,
  ]) {
    expect(readState([{ name: "portal_login_corp", value }]), value).toEqual({ kind: "none" });
  }
});

test("같은 이름의 쿠키가 둘이면 첫 것만 본다", () => {
  const good = sent(stateLine());

  expect(readState([{ name: "portal_login_corp", value: "broken" }, ...good])).toEqual({
    kind: "none",
  });
});

test("항목의 발급자나 클라이언트 식별자나 식별자 주장이 다르면 없음이고, 끝난 쿠키여도 없음이다", () => {
  const jar = sent(stateLine());
  const changed: LoginServerIdentity[] = [
    { ...SERVER, issuer: "https://other.example" },
    { ...SERVER, clientId: "other" },
    { ...SERVER, subjectClaim: "employee_id" },
  ];

  for (const server of changed) {
    expect(readState(jar, { server }), JSON.stringify(server)).toEqual({ kind: "none" });
    expect(readState(jar, { server, nowSeconds: NOW + HOUR })).toEqual({ kind: "none" });
  }
});

test("세 값을 이어 붙인 글은 같고 경계만 다른 항목은 지문이 다르다", () => {
  const first = { name: "corp", issuer: "https://a", clientId: "bc", subjectClaim: "d" };
  const second = { name: "corp", issuer: "https://ab", clientId: "c", subjectClaim: "d" };

  expect(serverMarkOf(first)).not.toBe(serverMarkOf(second));
  expect(readState(sent(stateLine({ server: first })), { server: second })).toEqual({
    kind: "none",
  });
});

test("다른 운영자 계정이 남긴 로그인 상태는 없음이다", () => {
  expect(readState(sent(stateLine()), { operatorName: "operator-lee" })).toEqual({ kind: "none" });
});

test("다른 개인 키로 서명한 쿠키는 없음이다", () => {
  const stranger = loginCookies(createPrivateKey(rsaKey(1).pkcs8), ORIGIN);
  const line = stranger.stateCookie({
    server: SERVER,
    operatorMark: operatorMarkOf(OPERATOR),
    subject: "user-1",
    name: "김하나",
    endsAtSeconds: NOW + HOUR,
    nowSeconds: NOW,
  });

  expect(readState(sent(line))).toEqual({ kind: "none" });
});

test("로그인 도중 쿠키는 담은 값을 돌려주고 10분이 지나면 없는 것이다", () => {
  const jar = sent(txLine());
  const read = (nowSeconds: number) => cookies().readTransaction(jar, "corp", nowSeconds);

  expect(read(NOW + 599)).toEqual({
    state: "state-1",
    nonce: "nonce-1",
    codeVerifier: "verifier-1",
    serverMark: serverMarkOf(SERVER),
    operatorMark: operatorMarkOf(OPERATOR),
  });
  expect(read(NOW + 600)).toBeUndefined();
});

test("한 쿠키의 값을 다른 쿠키의 이름으로 보내면 없는 것으로 읽힌다", () => {
  const state = valueOf(stateLine());
  const transaction = valueOf(txLine());
  const otherServer = { ...SERVER, name: "second" };

  expect(readState([{ name: "portal_login_corp", value: transaction }])).toEqual({ kind: "none" });
  expect(
    cookies().readTransaction([{ name: "portal_login_tx_corp", value: state }], "corp", NOW),
  ).toBeUndefined();
  expect(
    cookies().readTransaction(
      [{ name: "portal_login_tx_second", value: transaction }],
      "second",
      NOW,
    ),
  ).toBeUndefined();
  expect(
    readState([{ name: "portal_login_second", value: state }], { server: otherServer }),
  ).toEqual({ kind: "none" });
});

test("거절 표시 쿠키는 적은 까닭을 돌려주고 모르는 이름은 모른다고 답한다", () => {
  for (const reason of DENIAL_REASONS) {
    expect(cookies().readDenial(sent(cookies().denialCookie("corp", reason)), "corp")).toEqual({
      kind: "known",
      reason,
    });
  }
  expect(
    cookies().readDenial([{ name: "portal_login_denied_corp", value: "whatever" }], "corp"),
  ).toEqual({ kind: "unknown" });
  expect(cookies().readDenial([], "corp")).toEqual({ kind: "none" });
  expect(
    cookies().readDenial([{ name: "portal_login_denied_other", value: "subject-missing" }], "corp"),
  ).toEqual({ kind: "none" });
});

test("거절의 까닭은 명세의 셋이다", () => {
  expect(DENIAL_REASONS).toEqual(["subject-missing", "subject-anonymous", "subject-invalid"]);
});

test("네 바이트 글자의 식별자 255자와 이름 64자, 63자 항목 이름의 로그인 상태 쿠키가 4096바이트 안에 든다", () => {
  const server = { ...SERVER, name: `a${"b".repeat(62)}` };
  const line = cookies(SECURE_ORIGIN).stateCookie({
    server,
    operatorMark: operatorMarkOf(OPERATOR),
    subject: "𠮷".repeat(255),
    name: "😀".repeat(64),
    endsAtSeconds: NOW + 30 * DAY,
    nowSeconds: NOW,
  });

  expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(4096);
  expect(readState(sent(line), { server })).toMatchObject({
    kind: "present",
    subject: "𠮷".repeat(255),
    name: "😀".repeat(64),
  });
});

test("서명이 맞는 로그인 상태 쿠키는 운영자 계정과 끝나는 시각을 보지 않고 항목의 지문을 낸다", () => {
  const jar = sent(stateLine({ endsAtSeconds: NOW - 1 }));

  expect(cookies().signedStateMark(jar, "corp")).toBe(serverMarkOf(SERVER));
});

test("쿠키가 없거나 서명이 틀리거나 다른 항목의 값을 옮겨 실으면 지문을 내지 않는다", () => {
  const [good] = sent(stateLine());
  const value = good?.value ?? "";

  expect(cookies().signedStateMark([], "corp")).toBeUndefined();
  expect(
    cookies().signedStateMark([{ name: "portal_login_corp", value: `${value}x` }], "corp"),
  ).toBeUndefined();
  expect(
    cookies().signedStateMark([{ name: "portal_login_second", value }], "second"),
  ).toBeUndefined();
});
