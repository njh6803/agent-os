// 위젯 관리 화면의 루프백 판정. 시작 래퍼의 바인딩 호스트와 설정의 상류 호스트가 같은 거부 표를 지난다.
// 규칙은 관리 화면(`web/apps/admin/tools/loopback.test.ts`)과 같다. 바인딩은 공용 사례 표를 읽어 맞대고, 상류는 이 앱의
// 상류가 위젯 관리 서버(`widget-admin`)라 표의 상류 칸(`serve`)을 쓰지 못해 아래에 따로 든다. 두 판정이 래퍼와 설정 파일에
// 이어져 있는지는 start.test.ts 와 ../next.config.test.ts 가 잰다.

import { describe, expect, test } from "vitest";
import { CASES, expectSignals, nameOf } from "../testing/container-network.ts";
import {
  bindingProblem,
  CONTAINER_NETWORK_ENV,
  type ContainerNetwork,
  IMAGE_MARKER,
  UPSTREAM_ENV,
  upstreamOf,
  upstreamProblem,
} from "./loopback.ts";

// 예외가 꺼진 입력. 표지 파일도 환경 변수도 없다.
const OUTSIDE: ContainerNetwork = { imageMarker: false, env: undefined };
// 예외가 켜진 입력. 이미지 안이고 환경 변수가 1이다.
const INSIDE: ContainerNetwork = { imageMarker: true, env: "1" };

// 허용되는 것과 거부되는 것. 기댓값을 리터럴로 적는다. 허용 목록을 도는 단언은 그 목록이 비는 날 조용히 통과한다.
const ALLOWED = ["127.0.0.1", "::1"];
const REFUSED = [
  "0.0.0.0",
  "::",
  // 이름은 ::1 로도 풀릴 수 있어 루프백이라는 보장이 없다(tests/test_main.py 의 선례)
  "localhost",
  "192.168.0.10",
  "admin.example",
];

/** URL 에 호스트를 넣는다. IPv6 는 대괄호로 싼다. */
function origin(host: string): string {
  return host.includes(":") ? `http://[${host}]:8200` : `http://${host}:8200`;
}

function problem(found: string | null): string {
  if (found === null) {
    throw new Error("거부되지 않았다");
  }
  return found;
}

describe("위젯 관리 화면이 설 호스트", () => {
  for (const host of ALLOWED) {
    test(`${host} 는 받는다`, () => {
      expect(bindingProblem(host, "3200", OUTSIDE)).toBeNull();
    });
  }

  for (const host of REFUSED) {
    test(`${host} 는 구성 오류이고 진단이 허용되는 두 주소와 SSH 포트 포워딩을 말한다`, () => {
      const found = problem(bindingProblem(host, "3200", OUTSIDE));

      expect(found).toContain(host);
      expect(found).toContain("127.0.0.1");
      expect(found).toContain("::1");
      expect(found.toLowerCase()).toContain("ssh -l");
    });
  }

  test("SSH 포트 포워딩 안내는 위젯 관리 화면이 설 포트를 싣는다", () => {
    expect(bindingProblem("0.0.0.0", "3300", OUTSIDE)).toContain("ssh -L 3300:127.0.0.1:3300");
  });
});

describe("위젯 관리 화면이 넘기는 상류", () => {
  test("127.0.0.1 은 받는다", () => {
    expect(upstreamProblem("http://127.0.0.1:8200", OUTSIDE)).toBeNull();
  });

  for (const host of REFUSED) {
    test(`${host} 는 구성 오류이고 진단이 127.0.0.1 과 SSH 포트 포워딩을 말한다`, () => {
      const found = problem(upstreamProblem(origin(host), OUTSIDE));

      expect(found).toContain(host);
      expect(found).toContain("127.0.0.1");
      expect(found.toLowerCase()).toContain("ssh -l");
    });
  }

  test("진단은 환경 변수 이름을 말한다", () => {
    expect(problem(upstreamProblem(origin("admin.example"), OUTSIDE))).toContain(UPSTREAM_ENV);
  });

  test("::1 은 루프백이어도 구성 오류이고 위젯 관리 서버를 127.0.0.1 에 세우라고 안내한다", () => {
    // Next 16.3.6 의 rewrites 는 목적지 호스트를 경로 틀로 컴파일해 [::1] 에서 요청마다 500 이었다(ADR 0011 의
    // 2026-09-30 이력). 요청 때 드러날 것을 설정을 읽을 때 막는다.
    const found = problem(upstreamProblem("http://[::1]:8200", OUTSIDE));

    expect(found).toContain("::1");
    expect(found).toContain("--host 127.0.0.1");
  });

  test("줄여 쓴 IPv4 는 URL 이 127.0.0.1 로 정규화해 받는다", () => {
    // 판정은 URL 파서가 정규화한 호스트를 본다. 127.1 은 127.0.0.1 과 같은 주소다.
    expect(upstreamProblem("http://127.1:8200", OUTSIDE)).toBeNull();
  });

  for (const value of [
    "127.0.0.1:8200",
    "https://127.0.0.1:8200",
    "http://127.0.0.1:8200/api",
    "http://127.0.0.1:8200/?a=1",
    "http://user:secret@127.0.0.1:8200",
    "http://127.0.0.1:8200#x",
  ]) {
    test(`http 출처 하나가 아닌 ${value} 는 구성 오류다`, () => {
      expect(upstreamProblem(value, OUTSIDE)).toContain(UPSTREAM_ENV);
    });
  }

  test("계정을 실은 상류의 진단은 그 비밀번호를 싣지 않는다", () => {
    // 원칙 V: 로그에 비밀번호를 싣지 않는다. 구성 오류는 터미널과 CI 로그에 남는다.
    expect(problem(upstreamProblem("http://user:secret@127.0.0.1:8200", OUTSIDE))).not.toContain(
      "secret",
    );
  });
});

// 환경에서 읽은 상류 값을 출처로 만든다. 설정 파일과 시작 래퍼가 같은 읽기를 지난다.
describe("상류 읽기", () => {
  test("받은 출처를 끝의 빗금 없이 돌려준다", () => {
    expect(upstreamOf("http://127.0.0.1:8200/", OUTSIDE)).toEqual({
      origin: "http://127.0.0.1:8200",
    });
  });

  test("정규화한 주소를 돌려준다", () => {
    expect(upstreamOf("http://127.1:8200", OUTSIDE)).toEqual({ origin: "http://127.0.0.1:8200" });
  });

  for (const value of [undefined, ""]) {
    test(`${JSON.stringify(value)} 는 없는 값이라 구성 오류이고 환경 변수의 이름과 예를 말한다`, () => {
      const found = upstreamOf(value, OUTSIDE);

      if (!("problem" in found)) {
        throw new Error("구성 오류가 아니다");
      }
      expect(found.problem).toContain(UPSTREAM_ENV);
      expect(found.problem).toContain("http://127.0.0.1:8200");
    });
  }

  test("판정에 걸린 값은 그 진단을 그대로 돌려준다", () => {
    expect(upstreamOf("http://0.0.0.0:8200", OUTSIDE)).toEqual({
      problem: problem(upstreamProblem("http://0.0.0.0:8200", OUTSIDE)),
    });
  });
});

// 컨테이너 네트워크 예외의 상류 몫. 상류의 서비스 이름은 단독 compose 의 `widget-admin` 하나다. 표지 파일을 실제로 읽는 길은
// 이미지를 띄우는 시험이 본다(portal-admin 티켓 14).
describe("컨테이너 네트워크 예외의 상류", () => {
  test("이미지 안이고 환경 변수가 1이면 서비스 이름 widget-admin 을 받는다", () => {
    expect(upstreamProblem("http://widget-admin:8200", INSIDE)).toBeNull();
  });

  test("서비스 이름 widget-admin 은 예외가 꺼져 있으면 루프백 규칙으로 거부된다", () => {
    const found = problem(upstreamProblem("http://widget-admin:8200", OUTSIDE));

    expect(found).toContain("widget-admin");
    expect(found).toContain("127.0.0.1");
    expect(found).not.toContain(CONTAINER_NETWORK_ENV);
  });

  test("표지 파일만 있고 환경 변수가 없으면 그 환경 변수를 알린다", () => {
    const found = problem(
      upstreamProblem("http://widget-admin:8200", { imageMarker: true, env: undefined }),
    );

    expect(found).toContain(`${CONTAINER_NETWORK_ENV}=1`);
  });

  test("환경 변수만 있고 표지 파일이 없으면 이미지 밖에서는 켜지지 않는다고 알린다", () => {
    const found = problem(
      upstreamProblem("http://widget-admin:8200", { imageMarker: false, env: "1" }),
    );

    expect(found).toContain("이미지 밖에서는 켜지지 않는다");
  });

  test("예외가 켜져도 다른 서비스 이름은 거부되고 받는 두 호스트를 말한다", () => {
    const found = problem(upstreamProblem("http://serve:8200", INSIDE));

    expect(found).toContain("serve");
    expect(found).toContain("127.0.0.1 과 widget-admin 만 받는다");
  });

  test("환경 변수가 1도 빈 값도 아니면 오타로 보고 거부한다", () => {
    const found = problem(
      upstreamProblem("http://127.0.0.1:8200", { imageMarker: true, env: "true" }),
    );

    expect(found).toContain(CONTAINER_NETWORK_ENV);
    expect(found).toContain("받은 값: true");
  });
});

// 컨테이너 네트워크 예외의 사례 표(tests/fixtures/container_network/cases.json). 파이썬의 tests/test_main.py 와
// tests/widget_admin/test_loopback.py, 관리 화면, 위젯, 위젯 테스트 페이지의 시험이 함께 읽는다. 이 앱은 듣는 주소(`binding`)를
// 그들과 같이 읽고, 상류는 위젯 관리 서버의 서비스 이름(`widget-admin`)이 열리는 호스트인 `widget_admin_upstream` 칸을 읽는다.
describe("컨테이너 네트워크 예외의 사례 표", () => {
  test("표가 판정의 종류를 모두 갖고 있고 이름과 자리가 코드의 것과 같다", () => {
    expect(new Set(CASES.binding.map(({ verdict }) => verdict))).toEqual(
      new Set(["ok", ...Object.keys(CASES.bindingSignals)]),
    );
    expect(new Set(CASES.upstream.map(({ verdict }) => verdict))).toEqual(
      new Set(["ok", ...Object.keys(CASES.upstreamSignals)]),
    );
    expect(CASES.envName).toBe(CONTAINER_NETWORK_ENV);
    expect(CASES.markerPath).toBe(IMAGE_MARKER);
  });

  test("상류 칸의 호스트는 서비스 이름 widget-admin 이고 serve 가 아니다", () => {
    const hosts = new Set(CASES.upstream.map(({ host }) => host));

    expect(hosts.has("widget-admin")).toBe(true);
    expect(hosts.has("serve")).toBe(false);
  });

  for (const item of CASES.upstream) {
    test(`상류: ${nameOf(item)}`, () => {
      const found = upstreamProblem(`http://${item.host}:8100`, {
        imageMarker: item.marker,
        env: item.env,
      });

      if (item.verdict === "ok") {
        expect(found).toBeNull();
      } else {
        expectSignals(problem(found), CASES.upstreamSignals, item);
      }
    });
  }

  for (const item of CASES.binding) {
    test(`듣는 주소: ${nameOf(item)}`, () => {
      const found = bindingProblem(item.host, "3200", {
        imageMarker: item.marker,
        env: item.env,
      });

      if (item.verdict === "ok") {
        expect(found).toBeNull();
      } else {
        expectSignals(problem(found), CASES.bindingSignals, item);
      }
    });
  }
});
