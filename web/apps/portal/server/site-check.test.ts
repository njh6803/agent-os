// 사이트 하나를 사이트 파일과 개인 키에 대 보는 순수 함수의 시험. 파일도 소켓도 쓰지 않는다.

import { expect, expectTypeOf, test } from "vitest";
import { fileSite, ISSUER, judgeBasis as basis, KID, rsaKey } from "../testing/fixtures.ts";
import { judgeSite, type Reason, REASONS } from "./site-check.ts";
import type { PortalSiteSettings } from "./widget-admin.ts";

function portalSite(overrides: Partial<PortalSiteSettings> = {}): PortalSiteSettings {
  return {
    name: "demo",
    issuer: ISSUER,
    assurance: "anonymous",
    reportUrl: undefined,
    widgetName: "데모 위젯",
    loginServer: undefined,
    ...overrides,
  };
}

test("까닭 이름은 계약의 넷이고 로그인 서버가 없는 까닭이 맨 뒤다", () => {
  expect(REASONS).toEqual([
    "issuer_not_in_site_file",
    "origin_not_allowed",
    "key_mismatch",
    "login_server_missing",
  ]);
});

test("까닭 목록은 위젯 관리 서버의 계약에 있는 이름을 모두 든다", () => {
  // 계약에만 있는 이름이 목록에 없으면 이 타입 단언이 컴파일되지 않는다(타입 검사가 판정한다).
  expectTypeOf<Exclude<Reason, (typeof REASONS)[number]>>().toEqualTypeOf<never>();
});

test("사이트 파일과 개인 키에 모두 맞으면 열리고 그 사이트의 audience 를 낸다", () => {
  const verdict = judgeSite(portalSite(), basis([fileSite({ audience: "demo-audience" })]));

  expect(verdict).toEqual({ kind: "open", audience: "demo-audience" });
});

test("발급자가 사이트 파일에 없으면 닫히고 까닭은 그것 하나다", () => {
  const verdict = judgeSite(portalSite({ issuer: "https://other.example" }), basis());

  expect(verdict).toEqual({ kind: "closed", reasons: ["issuer_not_in_site_file"] });
});

test("공개 출처가 그 사이트의 허용 출처에 없으면 닫힌다", () => {
  const verdict = judgeSite(
    portalSite(),
    basis([fileSite({ allowedOrigins: ["https://elsewhere.example"] })]),
  );

  expect(verdict).toEqual({ kind: "closed", reasons: ["origin_not_allowed"] });
});

test("kid 가 그 사이트의 공개 키에 없으면 닫힌다", () => {
  const verdict = judgeSite(
    portalSite(),
    basis([fileSite({ publicKeys: [{ kid: "other-kid", pem: rsaKey().spki }] })]),
  );

  expect(verdict).toEqual({ kind: "closed", reasons: ["key_mismatch"] });
});

test("kid 로 고른 공개 키가 개인 키와 짝이 아니면 닫힌다", () => {
  const verdict = judgeSite(
    portalSite(),
    basis([fileSite({ publicKeys: [{ kid: KID, pem: rsaKey(1).spki }] })]),
  );

  expect(verdict).toEqual({ kind: "closed", reasons: ["key_mismatch"] });
});

test("kid 로 고른 공개 키가 읽히지 않거나 개인 키 글이면 닫힌다", () => {
  for (const pem of ["not a pem", rsaKey().pkcs8]) {
    const verdict = judgeSite(portalSite(), basis([fileSite({ publicKeys: [{ kid: KID, pem }] })]));

    expect(verdict, pem.slice(0, 12)).toEqual({ kind: "closed", reasons: ["key_mismatch"] });
  }
});

test("까닭이 둘이면 둘을 모두 낸다", () => {
  const verdict = judgeSite(
    portalSite(),
    basis([
      fileSite({
        allowedOrigins: ["https://elsewhere.example"],
        publicKeys: [{ kid: "other-kid", pem: rsaKey().spki }],
      }),
    ]),
  );

  expect(verdict).toEqual({ kind: "closed", reasons: ["origin_not_allowed", "key_mismatch"] });
});

test("로그인을 받는 사이트가 로그인 서버를 고르지 않았으면 닫힌다", () => {
  for (const assurance of ["login", "both"] as const) {
    const verdict = judgeSite(portalSite({ assurance, loginServer: undefined }), basis());

    expect(verdict, assurance).toEqual({ kind: "closed", reasons: ["login_server_missing"] });
  }
});

test("로그인을 받는 사이트가 로그인 서버를 골랐으면 열린다", () => {
  for (const assurance of ["login", "both"] as const) {
    const verdict = judgeSite(portalSite({ assurance, loginServer: "corp" }), basis());

    expect(verdict, assurance).toEqual({ kind: "open", audience: "agent-os" });
  }
});

test("익명 사이트는 로그인 서버가 없어도 열린다", () => {
  const verdict = judgeSite(
    portalSite({ assurance: "anonymous", loginServer: undefined }),
    basis(),
  );

  expect(verdict).toEqual({ kind: "open", audience: "agent-os" });
});

test("로그인 서버가 없는 까닭은 다른 까닭과 함께 맨 뒤에 낸다", () => {
  const verdict = judgeSite(
    portalSite({ assurance: "login" }),
    basis([
      fileSite({
        allowedOrigins: ["https://elsewhere.example"],
        publicKeys: [{ kid: "other-kid", pem: rsaKey().spki }],
      }),
    ]),
  );

  expect(verdict).toEqual({
    kind: "closed",
    reasons: ["origin_not_allowed", "key_mismatch", "login_server_missing"],
  });
});

test("발급자가 사이트 파일에 없는 사이트에서도 로그인 서버가 없는 까닭이 함께 온다", () => {
  const verdict = judgeSite(
    portalSite({ assurance: "both", issuer: "https://other.example" }),
    basis(),
  );

  expect(verdict).toEqual({
    kind: "closed",
    reasons: ["issuer_not_in_site_file", "login_server_missing"],
  });
});

test("발급자가 같은 사이트 파일의 사이트를 골라 견주고 다른 사이트의 허용 출처는 보지 않는다", () => {
  const other = fileSite({ issuer: "https://other.example", allowedOrigins: [] });
  const verdict = judgeSite(portalSite(), basis([other, fileSite()]));

  expect(verdict).toEqual({ kind: "open", audience: "agent-os" });
});

test("같은 입력은 같은 판정을 낸다", () => {
  const site = portalSite();
  const given = basis();

  expect(judgeSite(site, given)).toEqual(judgeSite(site, given));
});
