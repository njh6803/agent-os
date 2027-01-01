// 배포 e2e 가 띄우는 Agent OS 이미지 여섯을 고르거나 짓는 길. 단독 배포 e2e(stack.ts)와 통합 배포 e2e
// (`@agent-os/e2e-reference`)가 함께 쓴다.
//
// 이름공간과 태그를 환경 변수로 받으면 그 이미지로 띄운다. 없으면 저장소에서 여섯(serve, 관리 화면, 위젯, 위젯 테스트 페이지,
// 위젯 관리 서버, 위젯 관리 화면)을 지어 `LOCAL_NAMESPACE`/`LOCAL_VERSION` 으로 띄운다.

import { REPO } from "@agent-os/e2e-stack";
import { repositoryName, succeed } from "./docker.ts";

export const LOCAL_NAMESPACE = "agent-os-e2e";
export const LOCAL_VERSION = "0.1.0-rc.1";

const SOURCE_LABEL = "agent-os-e2e";
const MINUTE_MS = 60_000;
const BUILD_MS = 15 * MINUTE_MS;

export interface Images {
  readonly namespace: string;
  readonly version: string;
}

/**
 * 이름공간과 태그를 고른다. `namespaceEnv` 와 `versionEnv` 의 환경 변수를 둘 다 받았으면 그대로 쓰고, 둘 다 없으면 저장소에서
 * 여섯을 짓는다. 하나만 받으면 던진다.
 */
export async function imagesToRun(namespaceEnv: string, versionEnv: string): Promise<Images> {
  const given = process.env[namespaceEnv];
  const tag = process.env[versionEnv];
  if (given !== undefined && tag !== undefined) {
    return { namespace: given, version: tag };
  }
  if (given !== undefined || tag !== undefined) {
    throw new Error(`${namespaceEnv} 와 ${versionEnv} 는 둘 다 주거나 둘 다 주지 않는다`);
  }
  const revision = (
    await succeed("git", ["rev-parse", "HEAD"], { cwd: REPO, timeoutMs: MINUTE_MS })
  ).trim();
  const [
    serveRepository,
    adminRepository,
    widgetRepository,
    portalRepository,
    widgetAdminRepository,
    widgetAdminUiRepository,
  ] = await Promise.all([
    repositoryName("serve"),
    repositoryName("admin"),
    repositoryName("widget"),
    repositoryName("portal"),
    repositoryName("widget-admin"),
    repositoryName("widget-admin-ui"),
  ]);
  const name = (repository: string): string => `${LOCAL_NAMESPACE}/${repository}:${LOCAL_VERSION}`;
  const label = [
    ["--build-arg", `IMAGE_VERSION=${LOCAL_VERSION}`],
    ["--build-arg", `IMAGE_REVISION=${revision}`],
    ["--build-arg", `IMAGE_SOURCE=${SOURCE_LABEL}`],
  ].flat();
  const web = (image: string, repository: string): Promise<string> =>
    succeed(
      "docker",
      [
        "build",
        "--file",
        `deploy/images/${image}.Dockerfile`,
        ...label,
        // 라이선스 글은 저장소 맨 위에서 가져온다. 판 내기의 bake 목록(docker-bake.hcl)과 같은 둘째 맥락이다.
        "--build-context",
        "repo=.",
        "--tag",
        name(repository),
        "web",
      ],
      { cwd: REPO, timeoutMs: BUILD_MS },
    );
  // 파이썬 이미지 둘(serve, 위젯 관리 서버)은 같은 꼴로 짓는다. 컨텍스트는 저장소 루트다.
  const python = (image: string, repository: string): Promise<string> =>
    succeed(
      "docker",
      [
        "build",
        "--file",
        `deploy/images/${image}.Dockerfile`,
        "--build-arg",
        `APP_VERSION=${LOCAL_VERSION}`,
        "--build-arg",
        `REVISION=${revision}`,
        "--build-arg",
        `SOURCE=${SOURCE_LABEL}`,
        "--tag",
        name(repository),
        ".",
      ],
      { cwd: REPO, timeoutMs: BUILD_MS },
    );
  await Promise.all([
    python("serve", serveRepository),
    web("admin", adminRepository),
    web("widget", widgetRepository),
    web("portal", portalRepository),
    python("widget-admin", widgetAdminRepository),
    web("widget-admin-ui", widgetAdminUiRepository),
  ]);
  return { namespace: LOCAL_NAMESPACE, version: LOCAL_VERSION };
}
