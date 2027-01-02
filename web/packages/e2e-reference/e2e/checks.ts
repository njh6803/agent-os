// 통합 배포 e2e 의 운영 사례(operations)가 쓰는 순수한 도우미. docker 와 파일을 부르지 않는다.

/** 환경 변수 파일의 글에서 `name` 의 값. Compose 처럼 마지막 줄이 이기고 양끝의 따옴표를 벗긴다. 없으면 빈 글이다. */
export function envValue(text: string, name: string): string {
  let value = "";
  for (const line of text.split("\n")) {
    const at = line.indexOf("=");
    if (at > 0 && line.slice(0, at) === name) {
      value = line.slice(at + 1).replace(/\r$/u, "");
    }
  }
  const quoted = /^"(.*)"$/u.exec(value) ?? /^'(.*)'$/u.exec(value);
  return quoted?.[1] ?? value;
}

export interface TextFile {
  readonly name: string;
  readonly text: string;
}

/** JSON 안의 글자 값과 키. */
function strings(value: unknown): readonly string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).flatMap(([key, field]: [string, unknown]) => [
    key,
    ...strings(field),
  ]);
}

/**
 * `needles` 가운데 파일들에 든 것. `.json` 파일은 글자 그대로에 더해 풀어 낸 글자 값도 본다. 따옴표가 든 로그 줄은 JSON 안에서
 * 이스케이프되어 글자 그대로는 찾지 못한다.
 */
export function textsContaining(
  files: readonly TextFile[],
  needles: readonly string[],
): readonly string[] {
  const haystacks = files.flatMap((file) =>
    file.name.endsWith(".json") ? [file.text, ...strings(JSON.parse(file.text))] : [file.text],
  );
  return needles.filter((needle) => haystacks.some((text) => text.includes(needle)));
}

export interface PublishedPorts {
  /** 서버 밖에서 닿는 주소에 연 호스트 번호. */
  readonly outward: readonly number[];
  /** 서버 자신(127.0.0.1, ::1)에서만 연 호스트 번호. */
  readonly local: readonly number[];
}

const LOOPBACK = ["127.0.0.1", "::1"];

export function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const found: unknown = Reflect.get(value, key);
  return found;
}

/** `docker inspect` 의 `.NetworkSettings.Ports` 여럿을 밖으로 연 것과 안에서만 연 것으로 가른다. */
export function publishedPorts(containers: readonly unknown[]): PublishedPorts {
  const outward = new Set<number>();
  const local = new Set<number>();
  for (const ports of containers) {
    if (typeof ports !== "object" || ports === null) {
      throw new Error("컨테이너의 포트가 객체가 아니다");
    }
    for (const bindings of Object.values(ports)) {
      if (bindings === null) {
        continue;
      }
      if (!Array.isArray(bindings)) {
        throw new Error("포트의 바인딩이 목록이 아니다");
      }
      for (const binding of bindings) {
        const address = field(binding, "HostIp");
        const port = Number(field(binding, "HostPort"));
        if (typeof address !== "string" || !Number.isInteger(port) || port <= 0) {
          throw new Error("포트의 바인딩을 읽지 못했다");
        }
        (LOOPBACK.includes(address) ? local : outward).add(port);
      }
    }
  }
  const sorted = (found: ReadonlySet<number>) => [...found].toSorted((a, b) => a - b);
  return { outward: sorted(outward), local: sorted(local) };
}
