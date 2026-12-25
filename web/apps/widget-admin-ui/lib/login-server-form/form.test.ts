// 로그인 서버 양식의 값을 요청 본문과 화면의 글로 옮기는 규칙(portal-login-admin 티켓 07).

import { describe, expect, test } from "vitest";
import { createOf, FIELD_KEYS, NEW_LOGIN_SERVER_FORM, type LoginServerForm } from "./form";
import { durationText, moreSummary } from "./summary";

const form = (patch: Partial<LoginServerForm> = {}): LoginServerForm => ({
  ...NEW_LOGIN_SERVER_FORM,
  ...patch,
});

test("바뀐 칸을 가르는 칸 목록은 처음 값의 칸을 빠짐없이 든다", () => {
  expect([...FIELD_KEYS].sort()).toEqual(Object.keys(NEW_LOGIN_SERVER_FORM).sort());
});

describe("요청 본문", () => {
  test("유지하는 시간이 수가 아니면 비워 보낸다", () => {
    expect(createOf(form({ session_minutes: "" })).session_minutes).toBeNull();
    expect(createOf(form({ session_minutes: "8시간" })).session_minutes).toBeNull();
    expect(createOf(form({ session_minutes: "-1" })).session_minutes).toBeNull();
    expect(createOf(form({ session_minutes: " 60 " })).session_minutes).toBe(60);
    expect(createOf(form({ session_minutes: "0" })).session_minutes).toBe(0);
  });

  test("로그인 서버에 요청할 정보는 빈칸으로 갈라 빈 것 없이 보낸다", () => {
    expect(createOf(form({ scopes: "  openid\n profile " })).scopes).toEqual(["openid", "profile"]);
    expect(createOf(form({ scopes: "   " })).scopes).toEqual([]);
  });
});

describe("접힌 나머지 설정의 한 문장", () => {
  test("유지 시간을 바꾸면 그 묶음 하나로 센다", () => {
    expect(moreSummary(form({ session_minutes: "60" }))).toBe(
      "기본값과 다른 칸이 1개다: 로그인을 유지하는 시간.",
    );
    expect(moreSummary(form({ session: "id_token" }))).toBe(
      "기본값과 다른 칸이 1개다: 로그인을 유지하는 시간.",
    );
  });

  test("다른 칸이 여럿이면 화면의 차례로 이름을 적는다", () => {
    expect(
      moreSummary(form({ scopes: "openid email", subject_claim: "email", client_auth: "post" })),
    ).toBe(
      "기본값과 다른 칸이 3개다: 사람을 구별하는 값의 이름, 로그인 서버에 요청할 정보, 비밀 값을 보내는 방법.",
    );
  });

  test("빈칸만 다른 값은 기본값과 같다", () => {
    expect(moreSummary(form({ scopes: "openid   profile " }))).toContain("모두 기본값이다.");
  });
});

describe("유지하는 시간을 사람이 읽는 말로", () => {
  test("날, 시간, 분으로 떨어지는 값을 읽는다", () => {
    expect(durationText("480")).toBe("8시간이다. ");
    expect(durationText("43200")).toBe("30일이다. ");
    expect(durationText("90")).toBe("1시간 30분이다. ");
    expect(durationText("45")).toBe("45분이다. ");
    expect(durationText("1440")).toBe("1일이다. ");
  });

  test("범위 밖이거나 수가 아니면 아무 말도 하지 않는다", () => {
    expect(durationText("0")).toBe("");
    expect(durationText("43201")).toBe("");
    expect(durationText("")).toBe("");
  });
});
