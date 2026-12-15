// 위젯이 열거나 부르기 전에 보는 주소의 형식(lib/address.ts).

import { expect, test } from "vitest";
import { isAcceptedAddress } from "./address.ts";

const ACCEPTED = [
  "https://shop.example/login",
  "https://shop.example/login?next=%2Fcart#top",
  "HTTPS://shop.example/",
  "http://localhost:3000",
  "http://localhost/login",
  "http://site.localhost:8080/login",
  "http://a.b.localhost",
];

const REFUSED = [
  "http://localhost.example.test",
  "http://example.com",
  "http://notlocalhost",
  "http://xlocalhost.com",
  "javascript:alert(1)",
  "mailto:a@b",
  "data:text/html,hi",
  "ftp://shop.example/",
  "//shop.example/login",
  "/login",
  "login",
  "https://",
  "",
  " https://shop.example/",
];

for (const address of ACCEPTED) {
  test(`${JSON.stringify(address)} 는 받는다`, () => {
    expect(isAcceptedAddress(address)).toBe(true);
  });
}

for (const address of REFUSED) {
  test(`${JSON.stringify(address)} 는 받지 않는다`, () => {
    expect(isAcceptedAddress(address)).toBe(false);
  });
}
