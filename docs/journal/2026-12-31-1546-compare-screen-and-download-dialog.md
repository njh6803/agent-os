# 일지: 견주기 화면과 내려받기 창 (answer-eval 23)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 기록 때까지 이 세션에서 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/23-compare-screen-and-download-dialog.md
>
> 다음 작업: .scratch/answer-eval/issues/23-compare-screen-and-download-dialog.md. 견주기 화면과 내려받기 창을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/23-compare-screen-and-download-dialog.md
> 브랜치: feature/23-compare-screen-and-download-dialog
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0552-evaluation-result-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/21-items-tab-and-run-panel.md, .scratch/answer-eval/issues/22-verdict-screen.md
> 이어받을 상태: 나란히 도는 21·22가 같은 결과 화면 파일을 고칠 수 있어 나중에 병합하는 쪽이 dev를 합친다. 티켓 27(빈 평가 세트 단추)은 다른 세션이 돌고 있다. "클라우드 세션 중재" 세션의 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션의 몫이라 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

PR #902를 연 뒤 사용자가 채팅에서 한 말(이 말이 위 지시문의 "병합은 사용자에게 먼저 묻는다"를 대신한다).

> 병합은 묻지 말고 진행해줘.

## 한 일

- `/evals/compare?base=…&other=…` 화면을 만들었다. 고르는 칸 둘("견줄 평가", "기준"), "둘을 바꾸기", 알림 다섯, 숫자 표, 유형별 막대, 항목 거르기(모두, 나빠짐, 나아짐, 같음, 견줄 수 없음)와 항목 표(50개씩 더 보기)다.
- 내려받기 창(HTML, 마크다운, JSON과 글 싣기)을 만들어 견주기 화면과 결과 화면의 머리에 달았다. 결과 화면의 머리에는 "견주기"도 달았다.
- 첫 화면의 그림에는 둘을 고르는 조작이 없다. 줄 끝 ⋯ 메뉴에 "견주기"를 두고, 견주기 화면에서 기준을 고르는 길로 정했다(이 세션이 골랐고 사용자에게 묻지 않았다). 명세 "그린 화면과 달라지는 것"에 줄 넷을 더했다.
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, `continue`. 서브에이전트에게 맡겼고 `read_shared_artifact`로 읽었다(아티팩트가 다른 조직 소유라 `read_file`이 거절했다).

## 검사 (커밋 전)

- 관리 화면 페이지 시험 653개, 평가 스토리 76개(두 폭), `pnpm -C web typecheck`·`lint`, `prettier --check apps/admin` 통과.
- 변이 `compare_screen_mutations.toml` 13개가 모두 기대대로였다. 첫 실행은 표지가 시험 원문에 있는 글이거나 출력에 없어 거절되거나 어긋났고, 실패 출력을 보고 표지를 고쳤다.
- `pnpm -C web visual:admin:update` 332개 통과. 새 정답은 `organisms-evaluationcomparison--*`와 `organisms-evaluationresult--report-dialog-open-*`, 바뀐 정답은 `organisms-evaluationhome--menu-open-*`(메뉴에 "견주기")과 `organisms-evaluationresult--*`(머리 단추)다.
- 관리 화면 e2e 26개 통과(새 흐름: 결과 화면과 견주기 화면에서 보고서를 내려받고 파일에 질문의 글이 없는지 본다).

## 셀프 리뷰

고정점 `acb6456a`, 커밋 0개. 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 두 축 모두 Critical·Major는 없었다.

- 고친 것
  - 돌지 않은 자리가 있는 중단 평가도 내려받기 창이 판정 없는 수를 알린다(명세 축, 표준 축). 서버 보고서가 그 평가에도 "판정 없음" 수를 적는 것을 `report_layout.py`에서 읽고 같은 셈을 썼다.
  - 다른 칸에서 고른 평가는 고를 수 없게 했다(명세 축).
  - 견주기 창의 알림에 두 평가의 수를 따로 적었다(명세 축).
  - 목록의 뒤쪽 응답에 온 "도는 평가"를 버리지 않는다(표준 축의 "첫 쪽에 함께 온다" 지적).
  - 목록을 읽지 못하면 "평가 목록을 읽지 못했다"로 알리고, 그 시험을 더했다(표준 축의 빠진 시험).
  - 변이 표의 표지 `expected <button` 둘을 그 시험에서만 나오는 머리 줄로 바꿨다(표준 축).
  - 비율이 없는 쪽을 그리는 부품을 하나로 합쳤고, 안 쓰는 `data.rows`와 가짜 라우터의 안 쓰는 칸을 지웠다.
  - 주석 셋(`ReadSection`의 `actionsWrap`, `evaluationText` 머리, `EvaluationHome` 머리)과 명세 표의 문장 둘을 고쳤다. '보기'만 있는 계정의 견주기 화면 스토리를 더했다.
- 남긴 것
  - '평가 관리' 권한이 없는 계정은 첫 화면의 줄에서 "견주기"로 갈 수 없다(결과 화면에서는 간다). 그림 `viewer`에 동작 열이 없고 지금은 그런 계정이 없다. 명세 표에 적었다.
  - `ReportDialog`의 입력 클래스가 `StartToolsField`와 같다(Nit). 첫 화면의 줄 합치기와 `listAll`의 중복 지우기가 비슷하다(Nit, 층이 달라 함께 둘 자리가 마땅치 않다).
- 다시 돌린 것: 관리 화면 시험 1398개, `typecheck`, `lint`, 변이 16개가 모두 기대대로였다. 커밋의 pre-commit 결과는 아래에 적는다.

## 커밋

- 첫 시도는 `web-verify`만 빨갰다(pytest와 나머지는 통과). 출력에 `lucide-react/dist/esm/icons/square`를 새로 준비하며 시험을 다시 불러온다는 Vite의 알림이 있었고, 실패는 파일을 불러오지 못한 것이었다. `square`는 따라간 `dev`의 #896이 들인 아이콘이다. 이름이 찍힌 스토리 파일 둘을 손으로 돌리니 통과해, 코드를 고치지 않고 다시 커밋했다. 새 의존성의 첫 준비가 원인이라는 것은 그 알림에서 읽은 어림이다.
- 둘째 시도는 `vitest`가 멈췄다. `dmesg`에 `chrome-headless` 셋이 메모리 부족으로 꺼졌다는 줄이 있었고, `ps`로 잰 시험 프로세스의 CPU 시간 합이 1분 사이에 374초 그대로였다(손으로 봤다). 커밋 작업을 끄고, 대기열 `vitest-worker-cap-ignores-small-machine`의 임시 대처대로 `VITEST_MAX_WORKERS=2`를 붙여 다시 커밋했다.
- 셋째 시도가 통과했다(코드 커밋 `5aa8559e`. `web-verify` 598초, `pytest` 1189초). `ruff` 둘은 `.py`가 없어 건너뛰어 손으로 쳤고 통과했다.
- 커밋 뒤 `origin/dev`(#898, 문서와 디자인 시스템 올리기 목록)를 합쳤다(`fed48f2e`). `tools/sibling_overlap.py`는 종료 0, `pytest -m repo_docs` 54개 통과다. #896은 커밋 전에 fast-forward로 따라갔다.
- 인계 계기(`커밋 뒤`)가 왔으나 `lineage`가 `depth` 8, `limit` 8이라 넘기지 않았다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit cr`의 결과가 비었다) 대체 둘을 서브에이전트에게 나란히 맡겼다.

- `/security-review`: 높음·중간 지적 없음. 코드 읽기와 검색만 했고 앱과 시험은 돌리지 않았다.
- `bug-perf-review`: Minor 3건, 모두 유효. 코드 읽기 판정이다. 셋 다 고치는 값이 작아 PR 전에 고쳤다. 시험 셋을 먼저 더해 빨강 셋을 본 뒤 고쳤다.
  - 평가 목록을 읽는 중에 견주기가 먼저 거절되면 "평가 목록을 읽지 못했다"가 섰다.
  - 판정을 받기 전에 끊긴 답이 있으면 결과 화면의 창이 보고서보다 적게 알렸다.
  - 평가 목록을 50개씩 읽어 요청이 많았다. 200개씩 읽고 중복 걷기를 `Map`으로 바꿨다.
- 반영 뒤: 페이지 시험 659개, `typecheck`, `lint`, 변이 17개, 관리 화면 e2e 26개가 통과했다.

## PR #902의 봇 회차

- claude-review: "지적 없음"(코멘트를 `gh api`로 읽었다).
- CodeRabbit: 무료 리뷰 한도로 리뷰하지 않았다(`Review limit reached`). `docs/constitution/operations.md` 리뷰 파이프라인의 대체인 PR 직전 리뷰 둘이 PR 체크리스트에 있다.
- 로컬 모델 시험: 이 PR의 변경은 `web/`과 문서뿐이라 병합 조건의 범위에 들지 않아 돌리지 않았다.

## #900(티켓 21)을 합침

- `53b728d0`을 합쳤다. 충돌은 `EvaluationResult.tsx`, `EvaluationResultPage.tsx`, `EvaluationResult.stories.tsx`, 대기열 두 파일, 결과 화면 사진 22장이었다. 코드는 항목 탭과 머리 단추를 모두 살렸고 사진은 합친 코드로 다시 찍었다.
- 합친 상태에서 `typecheck`, `lint`, `format`, 관리 화면 페이지 시험 1194개, 스토리 시험 348개, 사진 342개, e2e 27개, `mutate.py --staged`가 통과했다(각 명령의 종료 코드 0).
- 그 전의 head(`260480c0`)의 CI는 `verify`까지 모두 초록이었다. CodeRabbit은 두 번째 요청도 한도에 걸렸다.

## 회고

후보 여섯: 승인 다섯, 기각 하나 묶음, 넘김 없음. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력).

| 후보 | 판정 | 근거가 된 조건과 간 자리 |
|---|---|---|
| dev를 따라간 뒤 첫 커밋의 web-verify가 Vite의 재최적화로 빨감 | 승인(회차) | `vite-reoptimizes-new-dependency-after-merge` 7회차 |
| CPU 4개 컨테이너의 커밋에서 크롬 셋이 메모리 부족으로 꺼지고 vitest가 멈춤 | 승인(회차) | `vitest-worker-cap-ignores-small-machine` 3회차. 고침이지만 낮출 값을 재야 해 이 PR에 싣지 않았다 |
| 넘길 깊이가 없는 세션에 인계 계기가 거듭 옴 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 19회차(dev를 합치며 다시 셈) |
| 클라우드의 디자인 시스템 확인이 `read_shared_artifact`로만 읽혀 허락을 물음 | 승인(회차) | `sync-skill-lacks-cloud-artifact-tools` 18회차(dev를 합치며 다시 셈) |
| 티켓은 "그림대로"인데 그 조작이 그림에 없어 구현 세션이 정함 | 승인 | 새 항목 `ticket-says-as-drawn-but-mockup-lacks-control` 1회차 |
| 훅이 막거나 알린 것(맨 `python`, `cd`, 큰 heredoc, 게이트의 파이프, `.env`를 안 뺀 grep), 리뷰가 잡은 결함, 상위 세션에 보낸 메시지의 거절, 작업 중에 뜬 환경의 Stop 훅 | 기각 | 그 자리에서 막거나 알렸고, 리뷰는 제 몫을 했고, 뒤의 둘은 저장소 밖의 것이다 |

## 다음

1. PR #902를 병합한다. 사용자가 묻지 말고 병합하라고 했다.
2. answer-eval의 남은 티켓: 22(판정 화면)는 나란히 도는 세션, 27(빈 평가 세트 단추)은 다른 세션의 몫이다. 22가 `EvaluationResult.tsx`를 함께 고칠 수 있어 그쪽이 dev를 합친다. 21은 #900으로 병합됐다.
3. 이 PR에서 남긴 것: '평가 관리' 권한이 없는 계정은 첫 화면의 줄에서 견주기로 갈 수 없다. 견주기의 질문 글을 눌러 실행 기록을 여는 길은 정하지 않았다(티켓 21의 실행 패널은 #900으로 dev에 들어왔다. 주소는 `/evals/<평가>?tab=items&item=<항목>`이다). 좁은 폭의 고르는 칸은 모델 이름이 잘린다. `ReportDialog`의 입력 클래스가 `StartToolsField`와 같다.
4. "클라우드 세션 중재" 세션의 안내(지시문 원문): 대기열 `run-checks-out-of-memory-with-parallel-sessions`는 PC 세션의 몫이라 열지 않는다. 그 PR이 dev에 병합되면 끝난다.


## dev를 다시 합침

- `a2838173`(#899)을 합쳤다. 충돌은 대기열 `handoff-trigger-repeats-at-depth-limit`의 승인 줄 하나였고, dev의 17회차를 남기고 이 PR의 것을 18회차로 뒤에 붙였다.
- 합치기 커밋의 첫 시도는 `tests/tools/test_hook_push_behind_main.py`의 시간 제한 시험 하나만 빨갰다(11961개 통과). 그 파일만 돌리면 80개가 통과해 코드를 고치지 않고 다시 커밋했다. 부하 때문이라는 것은 어림이다. 시간 시험의 부하 빨강은 대기열 306이 다룬 종류라 일지에만 적는다.
- 둘째 시도도 같은 시험 하나만 빨갰다(`assert 'dev' is None`). `diagnosing-bugs`로 원인을 갈랐다. 그 시험은 `GIT_TIMEOUT`을 0.0001초로 줄이면 `git rev-parse`가 반드시 시간을 넘긴다고 가정한다. 스크래치 스크립트로 같은 제한의 호출을 반복하니 부하가 없으면 1000번 모두 시간 초과였고, 바쁜 루프 8개를 CPU 4개에 건 상태에서는 2000번 중 571번이 시간 초과 없이 끝났다(스크립트가 센 값이다. 프로브로 커밋하지 않았다). 닫힌 대기열 306이 받아들인 종류라 시험을 고치지 않고 다시 커밋한다.
