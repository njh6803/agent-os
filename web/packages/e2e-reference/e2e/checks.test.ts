import { describe, expect, test } from "vitest";
import { envValue, publishedPorts, textsContaining } from "./checks.ts";

describe("envValue", () => {
  test("마지막 줄의 값을 읽고 따옴표를 벗긴다", () => {
    const env = ['KEY="first"', "OTHER=x", "KEY=second"].join("\n");
    expect(envValue(env, "KEY")).toBe("second");
    expect(envValue('KEY="quoted"', "KEY")).toBe("quoted");
  });

  test("줄이 없으면 빈 글이다", () => {
    expect(envValue("# KEY=주석\nKEYS=1", "KEY")).toBe("");
  });
});

describe("textsContaining", () => {
  test("글 파일에 그대로 든 값을 찾는다", () => {
    const files = [{ name: "status.txt", text: "앞 needle 뒤" }];
    expect(textsContaining(files, ["needle", "없는 값"])).toEqual(["needle"]);
  });

  test("JSON 파일의 글자 값에 이스케이프되어 든 것도 찾는다", () => {
    const line = '{"event": "request"}';
    const files = [{ name: "bundle.json", text: JSON.stringify({ nested: [{ log: line }] }) }];
    expect(textsContaining(files, [line])).toEqual([line]);
  });
});

describe("publishedPorts", () => {
  test("밖으로 연 번호와 서버 자신에서만 연 번호를 가른다", () => {
    const ports = [
      {
        "8443/tcp": [{ HostIp: "0.0.0.0", HostPort: "443" }],
        "8080/tcp": [{ HostIp: "::", HostPort: "80" }],
        "80/tcp": null,
      },
      { "3000/tcp": [{ HostIp: "127.0.0.1", HostPort: "3000" }] },
    ];
    expect(publishedPorts(ports)).toEqual({ outward: [80, 443], local: [3000] });
  });

  test("알 수 없는 꼴은 던진다", () => {
    expect(() => publishedPorts([{ "1/tcp": [{ HostIp: "0.0.0.0" }] }])).toThrow(
      "포트의 바인딩을 읽지 못했다",
    );
  });
});
