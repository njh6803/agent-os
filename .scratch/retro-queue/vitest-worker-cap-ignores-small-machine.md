# vitest-worker-cap-ignores-small-machine: 웹 시험의 동시 실행 상한 8은 논리 CPU 16개인 PC에서 고른 값인데, CPU 4개인 클라우드 컨테이너도 그대로 써서 시험 브라우저가 메모리 부족으로 꺼진다

**상태:** 열림
**어디로:** `web/vitest.config.ts`의 `MAX_WORKERS`: 기계의 논리 CPU 수나 명령에 주어진 메모리를 보고 상한을 낮춘다. 낮출 값은 클라우드 컨테이너에서 재어 고르고, PC의 8은 그대로 둔다. 시험은 빼지 않는다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md. ADR 불필요 2회차 2026-12-31, 일지 2026-12-31-1221-reveal-and-hide-unfinished-markdown.md(CPU 4개인 컨테이너의 첫 커밋 pre-commit에서 커널이 메모리 부족으로 프로세스를 적어도 하나 껐다는 안내가 명령 출력에 붙었다. 어느 프로세스인지는 가르지 않았다). 3회차 2026-12-31, 일지 2026-12-31-1546-compare-screen-and-download-dialog.md(CPU 4개 컨테이너의 커밋에서 크롬 셋이 메모리 부족으로 꺼진 뒤 vitest가 끝나지 않고 멈췄다. `VITEST_MAX_WORKERS=2`를 붙인 커밋은 지나갔다).

도는 세션이 하나뿐인 컨테이너에서 `pnpm -C web verify`를 손으로 돌리던 중에 커널이 크롬 프로세스 하나를 껐다(`dmesg`를 손으로 봤다). 같은 날 다른 클라우드 세션의 커밋에서는 셋이 꺼졌다(일지 2026-12-31-0133-web-tests-fail-only-when-busy.md). 두 세션 모두 명령 앞에 `VITEST_MAX_WORKERS=2`를 붙인 다음 실행은 지나갔다. 반영하기 전에는 클라우드 세션이 화면 시험을 돌릴 때 그것을 붙인다.

`run-checks-out-of-memory-with-parallel-sessions`는 PC에서 여러 세션이 겹칠 때의 일이고 `tools/run_checks.py`를 고친다. 러너를 거치지 않고 손으로 친 `pnpm -C web verify`에는 그 고침이 닿지 않는다. PR 881이 더한 `vitest-chromium-page-crashes-in-run-checks`는 클라우드 컨테이너에서 난 같은 증상을 세고 원인을 재지 않았다고 적었다. 반영할 때 셋을 함께 본다.
