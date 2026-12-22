// e2e 의 준비가 Agent OS 의 운영자 계정을 만들고 그 계정으로 로그인하는 길(portal-admin 티켓 03). 위젯 관리 서버는 운영자의
// 로그인을 Agent OS 에 물어 확인하므로, 운영자용 경로를 지나는 시험은 Agent OS 에 계정이 있고 브라우저가 그 로그인 쿠키를 들어야
// 한다.
//
// - 계정은 운영자가 서버를 처음 띄운 뒤 치는 명령(`agent-os operator system-admin <이름>`)과 같은 길로 만든다. 비밀번호는 표준
//   입력의 첫 줄로 준다. 오류에는 싣지 않는다(`succeed`).
// - 로그인은 Agent OS 의 `POST /auth/login` 이다. 로그인 쿠키(`__Host-aos_at`, `__Host-aos_rt`)는 `Secure` 라 http 주소의
//   Playwright 요청 객체에는 저장되지 않는다(관리 화면 e2e 의 `channel.ts` 가 같은 이유로 머리를 직접 싣는다). 그래서 응답의
//   `Set-Cookie` 줄에서 이름과 값만 꺼내 돌려주고, 시험이 브라우저 문맥에 직접 더한다.

import { randomBytes } from "node:crypto";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { DATABASE_URL_ENV, succeed } from "./database.ts";

/** Agent OS 가 로그인 응답으로 심는 쿠키 둘. 위젯 관리 서버가 이 둘만 Agent OS 로 싣는다. */
export const LOGIN_COOKIES = ["__Host-aos_at", "__Host-aos_rt"] as const;

export interface LoginCookie {
  readonly name: string;
  readonly value: string;
}

/**
 * 계정의 비밀번호. 규칙(대문자, 숫자, 특수문자 하나씩, 8자 이상)을 채우는 머리에 무작위 꼬리를 붙인다. 시험만 아는 값이라
 * 커밋하지 않는다.
 */
export function operatorPassword(): string {
  return `Aa1!${randomBytes(12).toString("hex")}`;
}

/** 로그인 응답의 `Set-Cookie` 줄에서 로그인 쿠키의 이름과 값만 꺼낸다. 줄의 속성(`Path`, `Secure` …)은 버린다. */
export function cookiesOf(lines: readonly string[]): LoginCookie[] {
  const found: LoginCookie[] = [];
  for (const line of lines) {
    const pair = line.split(";")[0] ?? "";
    const split = pair.indexOf("=");
    if (split === -1) {
      continue;
    }
    const name = pair.slice(0, split).trim();
    if (LOGIN_COOKIES.some((cookie) => cookie === name)) {
      found.push({ name, value: pair.slice(split + 1) });
    }
  }
  return found;
}

/**
 * 그 데이터베이스(Agent OS 의 것)에 시스템 관리자 계정 하나를 만든다. 만든 계정의 비밀번호를 준다. `serve` 를 띄우기 전이든
 * 뒤든 부를 수 있다.
 */
export function createOperatorAccount(python: string, databaseUrl: string, name: string): string {
  const password = operatorPassword();
  succeed(
    python,
    ["-m", "agent_os.main", "operator", "system-admin", name],
    tmpdir(),
    { [DATABASE_URL_ENV]: databaseUrl },
    "써서 운영자 계정을 만들지 못했다",
    `${password}\n`,
  );
  return password;
}

/**
 * `serve` 에 그 계정으로 로그인해 로그인 쿠키 둘을 받는다. 호출마다 새로 로그인한다. 쿠키가 둘이 아니면 던진다. 요청은
 * `Sec-Fetch-Site` 도 `Origin` 도 달지 않아 요청 출처 검사를 지난다(브라우저가 아닌 프로그램의 요청).
 */
export function loginOperator(
  serveUrl: string,
  name: string,
  password: string,
): Promise<LoginCookie[]> {
  const body = JSON.stringify({ name, password });
  return new Promise((resolve, reject) => {
    const call = request(
      new URL("/auth/login", serveUrl),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
      },
      (response) => {
        response.resume();
        response.on("end", () => {
          if (response.statusCode !== 204) {
            reject(new Error(`로그인이 실패했다(${String(response.statusCode)})`));
            return;
          }
          const cookies = cookiesOf(response.headers["set-cookie"] ?? []);
          if (cookies.length !== LOGIN_COOKIES.length) {
            reject(new Error("로그인 응답에 로그인 쿠키 둘이 없다"));
            return;
          }
          resolve(cookies);
        });
      },
    );
    call.once("error", reject);
    call.end(body);
  });
}
