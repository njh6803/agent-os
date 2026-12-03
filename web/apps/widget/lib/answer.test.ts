// 사이트가 토큰을 물은 위젯에 준 답을 위젯 안의 모형으로 옮기는 함수(widget-login-state 명세 "토큰 답의 꼴"). 토큰 글자만,
// `{ token, signedIn?, name? }`, 상태 답 넷(`signed-out`, `expired`, `denied`, `notice-required`)이 여섯 꼴이고, 그 밖의
// 답은 읽지 못한 답이다. 콘솔 기록의 글에는 받은 답의 꼴만 들고 토큰 글자와 이름과 거절 문장은 들지 않는다.

import { afterEach, describe, expect, test, vi } from "vitest";
import { describeShape, readTokenAnswer, receiveMessageAnswer, receiveTokenAnswer } from "./answer";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("여섯 꼴을 모형으로 옮긴다", () => {
  test("토큰 글자만 주면 로그인하지 않은 것으로 모른 채 토큰만 든다", () => {
    expect(readTokenAnswer("signed.token.value")).toEqual({
      kind: "token",
      token: "signed.token.value",
      signedIn: false,
      name: null,
    });
  });

  test("토큰 객체는 토큰과 로그인 여부와 이름을 담는다", () => {
    expect(
      readTokenAnswer({ token: "signed.token.value", signedIn: true, name: "김하나" }),
    ).toEqual({
      kind: "token",
      token: "signed.token.value",
      signedIn: true,
      name: "김하나",
    });
  });

  test("이름만 있고 signedIn 이 없는 토큰 객체는 로그인한 것으로 읽힌다", () => {
    expect(readTokenAnswer({ token: "signed.token.value", name: "김하나" })).toMatchObject({
      kind: "token",
      signedIn: true,
      name: "김하나",
    });
  });

  test("값이 undefined 인 status 칸은 칸이 없는 것과 같아 토큰으로 읽힌다", () => {
    expect(readTokenAnswer({ token: "signed.token.value", status: undefined })).toMatchObject({
      kind: "token",
      token: "signed.token.value",
    });
  });

  test("이름이 빈 글이면 이름이 없는 것이고 signedIn 이 없으면 로그인하지 않은 것이다", () => {
    expect(readTokenAnswer({ token: "signed.token.value", name: "" })).toMatchObject({
      kind: "token",
      signedIn: false,
      name: null,
    });
  });

  test("signedIn 이 참인데 이름이 없으면 로그인한 것이고 이름은 비어 있다", () => {
    expect(readTokenAnswer({ token: "signed.token.value", signedIn: true })).toMatchObject({
      signedIn: true,
      name: null,
    });
  });

  test("참 거짓이 아닌 signedIn 과 글자가 아닌 name 은 없는 것으로 담는다", () => {
    expect(
      readTokenAnswer({ token: "signed.token.value", signedIn: "yes", name: 7 }),
    ).toMatchObject({ kind: "token", signedIn: false, name: null });
  });

  test("status 가 signed-out 이면 로그인하지 않음이다", () => {
    expect(readTokenAnswer({ status: "signed-out" })).toEqual({ kind: "signed-out" });
  });

  test("status 가 expired 이면 만료이고 anonymous 가 참일 때만 익명으로 계속할 수 있다", () => {
    expect(readTokenAnswer({ status: "expired" })).toEqual({ kind: "expired", anonymous: false });
    expect(readTokenAnswer({ status: "expired", anonymous: true })).toEqual({
      kind: "expired",
      anonymous: true,
    });
    expect(readTokenAnswer({ status: "expired", anonymous: "true" })).toEqual({
      kind: "expired",
      anonymous: false,
    });
  });

  test("status 가 denied 이면 거절이고 문장과 anonymous 를 담는다", () => {
    expect(
      readTokenAnswer({ status: "denied", message: "이 계정은 쓸 수 없습니다.", anonymous: true }),
    ).toEqual({ kind: "denied", message: "이 계정은 쓸 수 없습니다.", anonymous: true });
  });

  test("denied 의 message 가 비었거나 글자가 아니거나 없어도 읽은 denied 이고 문장이 없는 것이다", () => {
    for (const message of ["", 7, null, undefined]) {
      expect(readTokenAnswer({ status: "denied", message })).toEqual({
        kind: "denied",
        message: null,
        anonymous: false,
      });
    }
    expect(readTokenAnswer({ status: "denied" })).toEqual({
      kind: "denied",
      message: null,
      anonymous: false,
    });
  });

  test("status 가 notice-required 이면 고지 확인 전이고 이름 줄에 쓸 signedIn 과 name 을 담는다", () => {
    expect(readTokenAnswer({ status: "notice-required" })).toEqual({
      kind: "notice-required",
      signedIn: false,
      name: null,
    });
    expect(readTokenAnswer({ status: "notice-required", signedIn: true, name: "김하나" })).toEqual({
      kind: "notice-required",
      signedIn: true,
      name: "김하나",
    });
    expect(readTokenAnswer({ status: "notice-required", name: "김하나" })).toMatchObject({
      signedIn: true,
    });
  });
});

describe("여섯 꼴 가운데 어느 것도 아닌 답은 읽지 못한 답이다", () => {
  for (const [name, answer] of [
    ["모르는 status", { status: "suspended" }],
    ["글자가 아닌 status", { status: 7 }],
    ["글자가 아닌 token", { token: 42 }],
    ["null 인 token", { token: null }],
    ["token 도 status 도 없는 객체", { name: "김하나" }],
    ["빈 객체", {}],
    ["null", null],
    ["undefined", undefined],
    ["숫자", 42],
    ["참 거짓", true],
    ["배열", ["signed.token.value"]],
  ] as const) {
    test(`${name} 이면 읽지 못한 답이다`, () => {
      expect(readTokenAnswer(answer)).toEqual({ kind: "unreadable" });
    });
  }

  test("모르는 status 면 token 이 글자여도 토큰으로 읽지 않는다", () => {
    expect(readTokenAnswer({ status: "suspended", token: "signed.token.value" })).toEqual({
      kind: "unreadable",
    });
  });
});

describe("받은 답의 꼴을 적는 글", () => {
  test("아는 칸의 이름과 아는 상태 값은 그대로 싣고 값은 싣지 않는다", () => {
    expect(describeShape({ status: "denied", message: "비밀 문장", anonymous: true })).toBe(
      "객체(status: denied, message, anonymous)",
    );
    expect(describeShape({ token: "signed.token.value", signedIn: true, name: "김하나" })).toBe(
      "객체(token, signedIn, name)",
    );
  });

  test("모르는 칸은 이름도 값도 싣지 않고 있다는 것만 적는다", () => {
    expect(describeShape({ status: "signed-out", "signed.token.value": 1 })).toBe(
      "객체(status: signed-out, 모르는 칸 있음)",
    );
  });

  test("모르는 status 는 값을 싣지 않고 모르는 상태라고만 적는다", () => {
    expect(describeShape({ status: "signed.token.value" })).toBe("객체(status: 모르는 상태)");
    expect(describeShape({ status: 7 })).toBe("객체(status: 모르는 상태)");
  });

  test("객체가 아닌 답은 종류만 적는다", () => {
    expect(describeShape(null)).toBe("null");
    expect(describeShape(undefined)).toBe("undefined");
    expect(describeShape(42)).toBe("숫자");
    expect(describeShape(true)).toBe("참 거짓");
    expect(describeShape(["signed.token.value"])).toBe("배열");
    expect(describeShape(() => "signed.token.value")).toBe("함수");
  });

  test("빈 객체는 칸이 없다고 적는다", () => {
    expect(describeShape({})).toBe("객체(칸 없음)");
  });
});

describe("받은 답을 읽고 쓰지 못한 답은 콘솔에 남긴다", () => {
  test("토큰 꼴의 답은 기록을 남기지 않는다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    receiveTokenAnswer("signed.token.value");
    receiveTokenAnswer({ token: "signed.token.value", name: "김하나" });

    expect(error).not.toHaveBeenCalled();
  });

  for (const [name, answer] of [
    ["signed-out", { status: "signed-out" }],
    ["expired", { status: "expired", anonymous: true }],
    ["denied", { status: "denied", message: "비밀 문장" }],
    ["읽지 못한 답", { status: "suspended" }],
    ["숫자", 42],
  ] as const) {
    test(`${name} 이면 받은 답의 꼴을 든 기록을 한 줄 남기고 같은 모형을 돌려준다`, () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

      const received = receiveTokenAnswer(answer);

      expect(received).toEqual(readTokenAnswer(answer));
      expect(error).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledWith(expect.stringContaining(describeShape(answer)));
    });
  }

  test("notice-required 는 위젯이 그리는 답이라 기록을 남기지 않고 같은 모형을 돌려준다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const answer = { status: "notice-required", name: "김하나" };

    expect(receiveTokenAnswer(answer)).toEqual(readTokenAnswer(answer));

    expect(error).not.toHaveBeenCalled();
  });

  test("칸을 읽을 때 던지는 답은 던지지 않고 읽지 못한 답으로 읽으며 기록을 한 줄 남긴다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const throwing = {
      get status(): string {
        throw new Error("사이트의 getter");
      },
    };
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();

    expect(receiveTokenAnswer(throwing)).toEqual({ kind: "unreadable" });
    expect(receiveTokenAnswer(revoked.proxy)).toEqual({ kind: "unreadable" });

    expect(error).toHaveBeenCalledTimes(2);
  });

  test("기록에 토큰 글자와 이름과 거절 문장이 없다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    receiveTokenAnswer({
      status: "denied",
      message: "비밀 문장",
      name: "김하나",
      token: "signed.token.value",
    });
    receiveTokenAnswer({ status: "signed.token.value" });
    receiveTokenAnswer({ "signed.token.value": 1, name: "김하나" });

    const written = error.mock.calls.map((call) => call.join(" ")).join("\n");
    expect(error).toHaveBeenCalledTimes(3);
    for (const secret of ["signed.token.value", "김하나", "비밀 문장"]) {
      expect(written).not.toContain(secret);
    }
  });
});

describe("메시지 방식의 답은 type 과 id 옆의 칸만 읽는다", () => {
  const envelope = { type: "agent-os/token", id: "request-1" };

  test("토큰 글자와 이름을 읽는다", () => {
    expect(
      receiveMessageAnswer({ ...envelope, token: "signed.token.value", name: "김하나" }),
    ).toEqual({ kind: "token", token: "signed.token.value", signedIn: true, name: "김하나" });
  });

  test("status 가 없는 token: null 은 토큰을 주지 않는다는 답이라 없음이고 기록을 남기지 않는다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(receiveMessageAnswer({ ...envelope, token: null })).toEqual({ kind: "none" });

    expect(error).not.toHaveBeenCalled();
  });

  test("status 가 있으면 token: null 이어도 그 상태 답이다", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(receiveMessageAnswer({ ...envelope, token: null, status: "expired" })).toEqual({
      kind: "expired",
      anonymous: false,
    });
  });

  test("상태 답은 모형으로 읽고 기록은 type 과 id 를 모르는 칸으로 치지 않는다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(receiveMessageAnswer({ ...envelope, status: "signed-out" })).toEqual({
      kind: "signed-out",
    });

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("객체(status: signed-out)"));
  });

  test("글자가 아닌 token 과 칸이 하나도 없는 답은 읽지 못한 답이고 기록을 남긴다", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(receiveMessageAnswer({ ...envelope, token: 42 })).toEqual({ kind: "unreadable" });
    expect(receiveMessageAnswer(envelope)).toEqual({ kind: "unreadable" });

    expect(error).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining("객체(칸 없음)"));
  });

  test("__proto__ 라는 칸으로 토큰을 끼워 넣어도 읽지 않는다", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const message: unknown = JSON.parse(
      '{"type":"agent-os/token","id":"request-1","__proto__":{"token":"signed.token.value"}}',
    );
    if (typeof message !== "object" || message === null) {
      throw new Error("메시지가 객체가 아니다");
    }

    expect(receiveMessageAnswer(message)).toEqual({ kind: "unreadable" });
  });
});
