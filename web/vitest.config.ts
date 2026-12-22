import { join } from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { configDefaults, defineConfig } from "vitest/config";
import type { ViewportKey } from "./apps/admin/.storybook/viewports.ts";

// 관리 화면과 위젯의 페이지 테스트(web-admin·web-widget 명세의 주 이음매)는 jsdom 에서 돈다. 그 밖의 테스트(판정자,
// 생성 스크립트, 시작 래퍼와 설정의 단위 테스트)는 node 환경에 남는다. 화면을 그리는 테스트는 components/ 아래의
// .test.tsx 다. 위젯의 커스텀 요소(element/)도 DOM 이 있어야 해 .test.tsx 를 jsdom 에서 돌린다.
const PAGES = "apps/admin/components/**/*.test.tsx";
// 화면 부품은 공유 패키지 `@agent-os/widget-ui` 로 옮겨 갔다(portal-admin 티켓 10). 그 부품의 .test.tsx 도 같은 jsdom 에서 돈다.
const WIDGET_PAGES = [
  "apps/widget/components/**/*.test.tsx",
  "apps/widget/element/**/*.test.tsx",
  "packages/widget-ui/src/**/*.test.tsx",
];
// 위젯 관리 화면 앱(portal-admin 티켓 03)의 화면 시험도 같은 jsdom 에서 돈다. 화면 부품(components/)과 브라우저 쪽 훅(hooks/)의
// .test.tsx 가 그것이다. 시작 래퍼와 설정과 순수 함수의 시험은 .test.ts 라 node 프로젝트에 남는다.
const WIDGET_ADMIN_PAGES = [
  "apps/widget-admin-ui/components/**/*.test.tsx",
  "apps/widget-admin-ui/hooks/**/*.test.tsx",
];
// 디자인 시스템 패키지의 부품 시험(answer-markdown 명세 "부품의 단위 시험")도 jsdom 에서 돈다. DOM 이 필요 없는 순수 함수의
// 시험은 .test.ts 라 node 프로젝트에 남는다.
const UI_PAGES = "packages/ui/src/**/*.test.tsx";
// 디자인 시스템, 위젯, 관리 화면의 스토리 테스트(design-system·web-widget·admin-style 명세의 주 이음매). 스토리마다 실제
// chromium 에서 그리고 play, 미리보기의 afterEach(클래스 판정), axe(addon-a11y)를 돈다. 브라우저는 Playwright 의 브라우저
// 캐시에 깔린 것을 쓴다. 프로젝트의 이름이 겹치면 Vitest 가 거부한다.
const STORYBOOK = join(import.meta.dirname, "packages", "ui", ".storybook");
const WIDGET_STORYBOOK = join(import.meta.dirname, "apps", "widget", ".storybook");
// 관리 화면은 같은 Storybook 을 창 두 벌(apps/admin/.storybook/viewports.ts)로 돈다. 창은 미리보기의 viewport 항목을
// `initialGlobals` 로 고른다. `test.browser.viewport` 는 스토리마다 1200×900 으로 덮였다
// (.scratch/admin-style/probes/storybook_viewport.mjs).
const ADMIN_STORYBOOK = join(import.meta.dirname, "apps", "admin", ".storybook");
const ADMIN_VIEWPORTS = ["wide", "narrow"] as const satisfies readonly ViewportKey[];
// 위젯 관리 화면(portal-admin 티켓 04)도 관리 화면과 같은 두 폭으로 같은 방식의 Storybook 을 돈다.
const WIDGET_ADMIN_STORYBOOK = join(import.meta.dirname, "apps", "widget-admin-ui", ".storybook");
// 관리 화면의 페이지 테스트가 도는 시간대. 대화 목록이 시각을 이 브라우저의 시간대로 적는다(admin-style 명세 "실행
// 목록"). 이 PC 의 시간대(Asia/Seoul)와 다른 것을 골라, 고정이 듣지 않거나 구현이 이 PC 의 시간대를 박았으면 빨개진다.
// 이 값을 박은 구현은 잡지 못해, Asia/Seoul 로 고정한 관리 화면 e2e(apps/admin/e2e/chat.e2e.ts)가 잡는다. 시간대가
// 이 값인 기계에서는 고정이 듣지 않아도 같은 이름이 나와 앞의 둘도 잡지 못한다.
// `env` 는 시험 파일이 도는 프로세스(기본 풀 forks 의 자식)의 `process.env` 에 들어가고 `Date` 와 `Intl` 이 그것을
// 따른다. `worker_threads` 안에서는 따르지 않았다(명세 검토가 손으로 봤다).
const PAGES_TIME_ZONE = "America/New_York";

// 동시에 도는 파일의 상한. 값은 측정으로 골랐다(.scratch/harness/issues/vitest-file-parallelism.md). 논리 CPU 16개인
// PC 에서 2·4·8·15 를 두 번씩 돌렸을 때 8 이 가장 빨랐고(114~115초) 15 는 더 빠르지 않으면서 남은 메모리가 0.8GB 까지
// 내려갔다.
const MAX_WORKERS = 8;

function chromium() {
  return {
    enabled: true,
    headless: true,
    provider: playwright(),
    instances: [{ browser: "chromium" as const }],
  };
}

// web/ 아래에 임시 트리를 쓰거나(eslint.config.test.ts 가 판정자의 임시 트리 `judge-*` 를 만들고 시작할 때 앞 실행이 남긴
// 것을 지운다) web/ 를 훑는(check-tsconfig.test.ts 의 저장소 상태 시험) 파일과 그 청소 도구의 시험
// (judge-trees.test.ts 는 임시 폴더의 가짜 web 에서 돌아 안전하지만 같은 청소 길이라 함께 둔다). 다른 파일과 나란히 돌면
// 쓰는 도중의 tsconfig 나 남의 임시 트리를 읽거나 지운다. 그래서 이 셋은 "serial" 프로젝트에 모아 다른 프로젝트가 모두
// 끝난 뒤(groupOrder) 한 파일씩 돈다. web/ 를 건드리는 시험을 더하면 여기에 더하고, 측정 프로브
// (.scratch/harness/probes/precommit_run_breakdown/run_breakdown.py)의 SERIAL_FILES 도 맞춘다.
const SERIAL = [
  "eslint.config.test.ts",
  "tools/judge-trees.test.ts",
  "tools/check-tsconfig.test.ts",
];

export default defineConfig({
  test: {
    // 파일은 나란히 돈다. 앞 측정(precommit-slow-run-breakdown)에서 한 바퀴의 `test` 단계가 가장 길었고 파일이 차례로 돌고
    // 있어, 겹쳐 돌려 줄인다. 같은 시험을 같은 수만큼 돌고 도는 모양만 바뀐다. 작업 프로세스는 상한을 둔다. 상한이 없으면
    // 논리 CPU 수에서 하나를 뺀 수까지 떠, 병렬 회차에서 남은 메모리가 0.3GB 까지 내려갔다.
    maxWorkers: MAX_WORKERS,
    // 타입 기반 린트는 TypeScript 프로그램을 세우느라 첫 호출이 수 초 걸린다.
    testTimeout: 60_000,
    hookTimeout: 120_000,
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          exclude: [
            ...configDefaults.exclude,
            PAGES,
            ...WIDGET_PAGES,
            ...WIDGET_ADMIN_PAGES,
            UI_PAGES,
            ...SERIAL,
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "serial",
          include: SERIAL,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: "ui-pages",
          include: [UI_PAGES],
          environment: "jsdom",
          setupFiles: ["packages/ui/src/testing/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "pages",
          include: [PAGES],
          environment: "jsdom",
          env: { TZ: PAGES_TIME_ZONE },
          setupFiles: ["apps/admin/testing/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "widget-pages",
          include: WIDGET_PAGES,
          environment: "jsdom",
          setupFiles: ["apps/widget/testing/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "widget-admin-pages",
          include: WIDGET_ADMIN_PAGES,
          environment: "jsdom",
          setupFiles: ["apps/widget-admin-ui/testing/setup.ts"],
        },
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir: STORYBOOK })],
        test: { name: "storybook", browser: chromium() },
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir: WIDGET_STORYBOOK })],
        test: { name: "widget-storybook", browser: chromium() },
      },
      ...ADMIN_VIEWPORTS.map((viewport) => ({
        extends: true,
        plugins: [
          storybookTest({
            configDir: ADMIN_STORYBOOK,
            initialGlobals: { viewport: { value: viewport, isRotated: false } },
          }),
        ],
        test: { name: `admin-storybook-${viewport}`, browser: chromium() },
      })),
      ...ADMIN_VIEWPORTS.map((viewport) => ({
        extends: true,
        plugins: [
          storybookTest({
            configDir: WIDGET_ADMIN_STORYBOOK,
            initialGlobals: { viewport: { value: viewport, isRotated: false } },
          }),
        ],
        test: { name: `widget-admin-storybook-${viewport}`, browser: chromium() },
      })),
    ],
  },
});
