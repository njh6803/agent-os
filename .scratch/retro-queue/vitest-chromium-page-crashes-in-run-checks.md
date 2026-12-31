# vitest-chromium-page-crashes-in-run-checks: `tools/run_checks.py`의 web-verify가 `The chromium page crashed while running tests`로 실패했고(시험 파일 311개 중 310개만 결과), 뒤의 커밋에서는 지나갔다

**상태:** 열림
**어디로:** 다섯 번째에 `diagnosing-bugs`로 원인을 먼저 가른 뒤 고칠 자리를 정한다. 후보는 `web/vitest.config.ts`, `tools/run_checks.py`
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md. ADR 불필요 2회차 2026-12-31, 일지 2026-12-31-1156-link-search-token.md(chromium이 죽었고 메모리 부족일 수 있다는 오류 글. 정확한 문구는 적어 두지 않았다).

`storybook-browser-connection-drops-precommit`은 같은 검사의 실패지만 찍힌 오류가 달라 따로 센다. 클라우드 컨테이너(메모리 15GiB, swap 0)에서 pytest와 함께, 서브에이전트가 읽기 전용 리뷰를 하는 동안 났다. 메모리 부족이 원인인지는 재지 않았다. 같은 컨테이너에서 커널이 크롬을 메모리 부족으로 끈 일은 `vitest-worker-cap-ignores-small-machine`이 센다. 반영할 때 함께 본다.
