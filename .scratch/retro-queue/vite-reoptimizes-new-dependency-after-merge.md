# vite-reoptimizes-new-dependency-after-merge: dev를 합친 뒤의 web-verify가, 도중에 의존성을 다시 최적화해 "Vite unexpectedly reloaded a test"를 찍고 스토리 파일 47개의 import 실패로 빨갰다

**상태:** 열림
**어디로:** 다섯 번째에 150의 처방(`0150.md`, `0504.md`의 `어디로`)대로 `optimizeDeps.include`나 그 경고를 실패로 다루는 검사 가운데 고른다
**승인:** 자체 승인 2026-12-31, 504의 3회차, 일지 2026-12-31-1149-worker-closes-connections-cleanly-on-stop.md. ADR 불필요 4회차 2026-12-31, 일지 2026-12-31-1206-login-notice-resends-the-question.md(step-up-login 07. dev를 합친 직후의 `web verify`에서 스토리 파일 47개가 같은 문구로 실패했고 다시 치자 지나갔다. 출력을 잘라 받아 reload 경고 줄은 확인하지 못했다. 합친 dev에 `lucide-react`의 새 아이콘 import가 있어 같은 일로 보았다). 5회차 2026-12-31, 일지 2026-12-31-0205-answer-streaming-spec.md(dev를 합친 뒤 스토리 파일 47개가 같은 문구로 실패했고 `pnpm -C web verify`만 다시 치자 5754개가 모두 통과했다. reload 경고 줄이 찍혔는지는 기록에 없어, 실패한 파일 수와 통과 수가 앞 회차와 같은 것으로 같은 일이라 어림했다). 6회차 2026-12-31, 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md. 7회차 2026-12-31, 일지 2026-12-31-1546-compare-screen-and-download-dialog.md(dev(#896의 새 아이콘 `square`)를 따라간 뒤 첫 커밋의 web-verify가 `optimized dependencies changed. reloading`을 찍고 스위트 31개를 못 불러왔다).

`origin/dev`를 합친 직후의 `tools/run_checks.py`였고, 코드를 고치지 않고 `pnpm -C web verify`만 다시 치니 5754개가 모두 통과했다. 찍힌 오류는 `Failed to fetch dynamically imported module`이라, 그 문구만 보면 `storybook-module-fetch-fails-precommit`으로 읽힌다. 그 항목의 본문대로 여기로 이어 센다.
