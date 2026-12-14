# vitest-file-parallelism: Vitest가 파일을 겹쳐 돌게 해 커밋 전 검사의 가장 긴 막대 web-verify를 줄인다

**What to build:** 앞 티켓 `precommit-slow-run-breakdown`(병합됨, PR 716)이 `web-verify` 1697.0초 가운데 `test` 단계가 1389.8초(82%)이고, `web/vitest.config.ts`의 `fileParallelism: false` 때문에 파일 211개가 차례로 도는 것을 쟀다. 같은 시험 429개(`pages` 프로젝트)는 직렬 192.0초와 344.1초, 병렬 85.6초와 69.1초였다. 이 티켓은 그 병렬을 실제로 연다. 고치는 파일은 `web/vitest.config.ts`와 `web/package.json`이다.

지킬 것(앞 티켓의 일지 "다음"과 대기열 항목 `docs-only-commit-precommit-slow-again`의 `어디로`가 원천이다):

1. `web/` 아래에 임시 트리를 쓰거나 `web/`를 훑는 시험(`eslint.config.test.ts`, `tools/judge-trees.test.ts`, `tools/check-tsconfig.test.ts`)은 직렬로 남긴다.
2. 서버를 띄우거나 같은 임시 파일을 쓰는 시험(`apps/widget/tools/start.spawn.test.ts`, `apps/portal/tools/start.spawn.test.ts` 등)이 병렬에서 부딪히지 않는지 전체를 여러 번 돌려 본다.
3. `maxWorkers`로 상한을 둔다. 병렬 회차에서 남은 메모리가 0.30~0.38GB까지 내려갔다. 상한은 측정으로 고른다.
4. 검사를 건너뛰거나 범위를 좁히지 않는다. 같은 시험을 같은 수만큼 돈다(닫힌 결정 0309).
5. 끝난 뒤 한 바퀴 전체와 pytest 몫을 잰다(`.scratch/harness/probes/precommit_run_breakdown/run_breakdown.py full`). 파일 병렬을 연 뒤에는 `pytest`가 바닥이 되므로 그 몫을 따로 적는다. 한 바퀴의 안정성(시간에 기댄 시험이 부하로 흔들린 일. 앞 티켓 일지의 "둘째 커밋" 절)도 함께 본다.

**대기열:** docs-only-commit-precommit-slow-again

**Status:** done

## 결과

측정은 앞 티켓의 프로브 폴더(`.scratch/harness/probes/precommit_run_breakdown/`)에 `max-workers` 모드와 `full` 결과로 남았다. 근거의 종류와 못 가른 것은 그 폴더 `README.md`의 "파일 병렬을 연 뒤" 절이 원천이다. 2026-12-14에 같은 PC(논리 CPU 16, 메모리 32GB)에서 나란히 도는 세션이 있는 채로 쟀다.

**고친 것.** `web/vitest.config.ts`의 `fileParallelism: false`를 없애고 `maxWorkers: 8`을 두었다. `web/`를 건드리는 시험 셋(`eslint.config.test.ts`, `tools/judge-trees.test.ts`, `tools/check-tsconfig.test.ts`)은 `serial` 프로젝트로 모았다. 그 프로젝트는 `fileParallelism: false`이고 `sequence.groupOrder: 1`이라 다른 프로젝트가 모두 끝난 뒤 한 파일씩 돈다. `node` 프로젝트는 그 셋을 뺀다. 그래서 돌리는 파일은 211개, 시험은 3985개로 고치기 전과 같다. `web/package.json`은 고치지 않았다(`test` 스크립트의 `vitest run`이 설정을 그대로 읽는다).

**고른 까닭.** 파일 병렬 하나만 연 설정에서 전체 Vitest는 `Duration 178.15s`였다(고치기 전 같은 PC의 1333.76초와 부하가 달라 몇 배라고는 적지 않는다). `maxWorkers`는 2, 4, 8, 15를 두 번씩 번갈아 돌렸다.

| `maxWorkers` | 걸린 시간(초) | 남은 메모리 최소(GB) |
|---|---|---|
| 2 | 281.0, 310.2 | 5.94, 2.74 |
| 4 | 172.5, 167.5 | 2.44, 7.24 |
| 8 | 115.2, 114.1 | 2.89, 4.26 |
| 15 | 124.9, 121.5 | 1.01, 0.79 |

여덟 회차 모두 파일 211개, 시험 3985개, 실패 0, 직렬 묶음 겹침 수 0이다(이 여덟 회차는 약한 표지 `serial_overlaps`로 셌다. 강화한 `serial_ran_last`는 뒤의 한 회차에서 처음 썼다). 8이 가장 빨랐고, 15는 같은 수준이거나 느리면서 남은 메모리가 0.8GB까지 내려가 8로 골랐다. 8과 15의 시간 차이는 이 부하의 흔들림 안일 수 있다. 6과 12는 재지 않았다.

**부딪힘.** 전체 Vitest를 열한 번(커밋하지 않은 첫 실행 4로 한 번, 위 여덟 번, 강화한 표지로 다시 돌린 한 회차, 한 바퀴 전체 안의 한 번) 돌려 실패가 없었다. 직렬 보장은 Vitest 소스를 읽어 선다(코드 읽기. `vitest@5.0.2`에서 프로젝트의 `fileParallelism: false`는 그 프로젝트의 `maxWorkers`를 1로 하고 `groupOrder`는 묶음을 차례로 기다린다). JSON 리포트의 시각(시험 본문의 시작과 끝)은 보조 근거다. 그 시각으로 직렬 묶음은 다른 파일과 겹치지 않았다(여덟 회차는 겹침 수 0, 강화한 표지로 다시 돌린 한 회차는 참. 표지의 양성·음성 대조는 프로브 README). 서버를 띄우는 시험의 포트와 임시 파일은 코드를 읽어 보았다. `apps/admin/tools/start.spawn.test.ts`와 `apps/portal/tools/start.spawn.test.ts`는 `freePort()`가 `listen(0)`으로 번호를 얻은 뒤 곧바로 닫고 그 번호를 자식에게 넘긴다. 고정 번호는 없지만 닫고 넘기는 사이에 다른 프로세스가 같은 번호를 가져갈 틈은 남는다(열한 번에서는 나지 않았다). `apps/widget/tools/start.spawn.test.ts`는 서버를 열지 않는다(`listen` 없음. 가짜 불러오기 가로채기로 시작 래퍼만 돌린다). 임시 파일은 시험 파일마다 `tmpdir()` 아래 `mkdtemp`로 만든다. 이 확인은 시험 파일 마흔여 개를 `grep`으로 가려 읽은 것이고 전부를 읽지는 않았다. `judge-trees.test.ts`는 `web/`가 아니라 임시 폴더의 가짜 `web`에서 돈다. 직렬 묶음에 둔 것은 지시문대로 안전 쪽을 고른 것이다.

**한 바퀴 전체.** 한 번은 이 티켓이 편집한 `vitest.config.ts`의 서식 오류로 `web-verify`가 148.4초에 끝나 측정이 아니었다(`pytest`는 808.6초에 통과). 고친 뒤의 한 바퀴는 753.7초에 모두 통과했다: `pytest` 751.9초, `web-verify` 442.8초, `run-hooks` 173.6초, `pyright` 둘 84.4초. 한 바퀴가 `pytest`의 시간과 거의 같으니 `web-verify`는 더는 가장 긴 막대가 아니고 바닥이 `pytest`다. 이 값은 한 점이다.

**안정성과 못 잰 것.**

- 앞 티켓 일지의 "둘째 커밋" 절의 흔들림(CPU가 포화였던 때 시간에 기댄 `pytest` 시험 빨강)은 이번 한 바퀴 둘(CPU 평균 93.4%와 66.2%)에서 나지 않았다. 앞 회차는 `web-verify`가 일찍 끝나 부하의 몫이 달랐고 뒤 회차는 CPU가 더 낮아, 흔들림이 줄었는지는 가르지 못했다.
- 한 바퀴 전체 2의 남은 메모리 최소가 0.36GB였다. 메모리 부족으로 죽은 회차는 없었지만 여유가 크지 않다. 몫을 프로세스별로 가르지 못했다.
- 다른 세션이 없는 PC의 시간, `maxWorkers` 6과 12, 한 바퀴 전체의 흔들림 폭(한 점)은 못 쟀다.
- CI는 재지 않았다. `ci.yml`의 `web` 잡이 `ubuntu-latest`에서 `pnpm -C web verify`를 `timeout-minutes: 15`로 돈다(`verify` 잡은 결과를 모으는 잡이고 제한이 5분이다). `maxWorkers` 8은 논리 CPU 16개인 이 PC에서만 골랐고, 코어가 적은 러너에서 8이 과한지는 모른다.
- 다음 바닥은 `pytest`(약 750~810초)다. 그 몫을 줄이는 일은 이 티켓에 넣지 않았다(대기열 항목에 남긴다).
- 앞 티켓이 "파일 병렬 뒤에 다시 본다"고 남긴 것은 아직 보지 않았다: `lint`·`format`·`typecheck`를 `test`와 겹쳐 돌리기, `lint`·`typecheck`가 길면 그때 재기(`web-verify`는 442.8초로 남았다), 느린 파일(`record-check.test.ts` 99.0초 등)이 병렬 뒤에 숨는지. 대기열 항목의 `어디로`와 일지의 "다음"에 옮겼다.

## 수용 기준

- [x] `web/vitest.config.ts`가 파일을 겹쳐 돌게 하고, 위 1의 시험 셋은 다른 모든 시험이 끝난 뒤 한 파일씩 돈다
- [x] 돌리는 시험 파일 수와 시험 수가 고치기 전과 같다(건너뛰거나 좁히지 않았다)
- [x] `maxWorkers`의 값을 측정으로 골랐고, 고른 까닭과 잰 값이 이 티켓의 결과에 있다
- [x] 전체를 여러 번 돌려 병렬 부딪힘(포트, 같은 임시 파일, `web/` 훑기)이 없다는 것을 본 결과가 있다
- [x] 한 바퀴 전체와 `pytest` 몫을 잰 결과, 한 바퀴 안정성에 대한 관찰이 있다(못 잰 것은 못 쟀다고 적는다)
- [x] 대기열 항목 `docs-only-commit-precommit-slow-again`에 반영한 몫이 더해진다
- [x] 검증 명령이 모두 초록이다(손으로 치는 명령 전부와 `uv run python tools/run_checks.py`. 커밋 직전의 pre-commit이 갈음하는 것은 그 결과로 갈음한다)
