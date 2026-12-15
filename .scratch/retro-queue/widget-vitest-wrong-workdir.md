# widget-vitest-wrong-workdir: 위젯 페이지 시험을 `web/apps/widget`에서 `vitest`로 돌리면 `window`가 없어 빨개지고 원인이 시험 환경이라는 것을 알려 주지 않는다

**상태:** 만료 2026-12-16 (ADR 0036)
**어디로:** `web/apps/widget/package.json`의 시험 스크립트(위젯 페이지 시험을 `web` 루트의 `--project widget-pages`로 돌리는 한 줄)나 `.claude/rules/web-workspace.md`(층이 아니라 시험을 돌리는 자리 한 줄). 어느 쪽인지는 반영할 때 두 자리를 읽고 정한다.
**승인:** 자체 승인 2026-12-01, 1회차, 일지 2026-12-01-2034-widget-token-reuse.md. ADR 불필요

widget-login-state 02에서 `WidgetTokenReuse.test.tsx`를 처음 돌릴 때 `pnpm -C web/apps/widget exec vitest run <파일>`로 쳐 `window` 없는 환경에서 빨개졌고, `web` 루트에서 `--project widget-pages`를 줘야 돈다는 것을 시험 파일 머리와 `vitest` 설정을 읽어 알았다(한 번 허비한 호출, 일지 "한 것"). 더하는 것이라 같은 실수의 다섯 번째에 반영한다. 그 전에는 회차만 센다.
