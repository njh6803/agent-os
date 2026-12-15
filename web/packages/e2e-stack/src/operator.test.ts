import { expect, test } from "vitest";
import { cookiesOf, LOGIN_COOKIES, operatorPassword } from "./operator.ts";

const AT = "__Host-aos_at=short.jwt.value; HttpOnly; Path=/; SameSite=Strict; Secure; Max-Age=900";
const RT = "__Host-aos_rt=long-value; HttpOnly; Path=/; SameSite=Strict; Secure; Max-Age=86400";

test("로그인 응답의 Set-Cookie 줄에서 이름과 값만 꺼낸다. 줄의 속성은 버린다", () => {
  expect(cookiesOf([AT, RT])).toEqual([
    { name: "__Host-aos_at", value: "short.jwt.value" },
    { name: "__Host-aos_rt", value: "long-value" },
  ]);
});

test("값에 등호가 들어 있어도 첫 등호에서만 가른다", () => {
  expect(cookiesOf(["__Host-aos_rt=a=b==; Path=/"])).toEqual([
    { name: "__Host-aos_rt", value: "a=b==" },
  ]);
});

test("로그인 쿠키가 아닌 줄은 거른다", () => {
  expect(cookiesOf(["other=1; Path=/", AT])).toEqual([
    { name: "__Host-aos_at", value: "short.jwt.value" },
  ]);
});

test("로그인 쿠키는 둘이다", () => {
  expect(LOGIN_COOKIES).toEqual(["__Host-aos_at", "__Host-aos_rt"]);
});

test("만든 비밀번호는 규칙(대문자, 숫자, 특수문자, 8자 이상)을 채우고 부를 때마다 다르다", () => {
  const first = operatorPassword();
  expect(first).toMatch(/[A-Z]/);
  expect(first).toMatch(/[0-9]/);
  expect(first).toMatch(/[^A-Za-z0-9]/);
  expect(first.length).toBeGreaterThanOrEqual(8);
  expect(operatorPassword()).not.toBe(first);
});
