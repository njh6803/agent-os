# vite-reoptimizes-new-dependency-after-merge: dev를 합친 뒤의 web-verify가, 도중에 의존성을 다시 최적화해 "Vite unexpectedly reloaded a test"를 찍고 스토리 파일 47개의 import 실패로 빨갰다

**상태:** 열림
**어디로:** 다섯 번째에 150의 처방(`0150.md`, `0504.md`의 `어디로`)대로 `optimizeDeps.include`나 그 경고를 실패로 다루는 검사 가운데 고른다
**승인:** 자체 승인 2026-12-31, 504의 3회차, 일지 2026-12-31-1149-worker-closes-connections-cleanly-on-stop.md. ADR 불필요

`origin/dev`를 합친 직후의 `tools/run_checks.py`였고, 코드를 고치지 않고 `pnpm -C web verify`만 다시 치니 5754개가 모두 통과했다. 찍힌 오류는 `Failed to fetch dynamically imported module`이라, 그 문구만 보면 `storybook-module-fetch-fails-precommit`으로 읽힌다. 그 항목의 본문대로 여기로 이어 센다.
