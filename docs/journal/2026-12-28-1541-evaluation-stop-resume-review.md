# 2026-12-28 평가의 중지와 이어 돌리기와 다시 돌리기(answer-eval 08): 셀프 리뷰부터 병합까지

앞 세션 일지는 `2026-12-28-1533-evaluation-stop-resume-retry.md`다.

## 사용자 프롬프트 원문

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
>
> 다음 작업: .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md. 평가의 중지와 이어 돌리기와 실패한 항목 다시 돌리기의 검증과 셀프 리뷰와 병합
> 다음 단계: 구현
> 어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
> 브랜치: feature/08-stop-resume-and-retry-failed-items
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-28-1533-evaluation-stop-resume-retry.md
> 이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다(docs/journal/2026-12-28-1533-evaluation-stop-resume-retry.md). 새 시험과 변이는 아직 한 번도 돌리지 않았다. 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험, pytest를 안에서 부르는 명령)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 셀프 리뷰

base `870d23f6`, 고친 파일 19개, 커밋 0개, 미추적 3개. 표준 축은 sonnet·high, 명세 축은 세션 모델이다. 두 축 모두 무거운 실행 없이 코드를 읽었다.

### 표준 축(확정 위반 5, 판단 4)

1. Major. 변이 표 14개에 `expect_output`이 없어 pre-commit의 `--staged`가 막는다(`tools/mutate.py`의 `_quality_problems`를 읽어 확인). **고친다.** 표지는 변이를 돌려 실패 출력을 본 뒤 고른다.
2. Minor. 409 사례 여럿이 까닭 글을 보지 않아, 가드를 지워도 다른 409로 초록일 수 있다. **고친다.**
3. Minor. `summary.py` 모듈 독스트링의 "마지막으로 끝난 시도에서 센다"가 `first_failed_count`·`rerun_count`·`remaining_seconds`에는 맞지 않는다. **고친다.**
4. Minor. stop·resume·retry의 409 설명에 "그사이 상태가 바뀌었다"가 빠졌다. **고친다**(이 티켓이 새로 더하는 경로의 설명 글이라 계약 변경의 판단을 따로 받지 않는다).
5. Nit. 변이 표 머리말의 "가드마다 하나씩"이 사실이 아니다. **고친다**(빠진 가드의 변이를 더한다).

판단 항목: `_left`와 `worker/runner.py`의 남은 자리 셈이 겹친다(Minor, **고친다**. 화면과 worker가 같아야 한다). 남긴 것 셋: `_check_usable`과 `start`의 모델 해석이 닮았으나 실패의 뜻이 달라(본문 422와 404) 합치지 않는다(Minor). `start_evaluation`의 except는 `StartRejected` 갈래가 있어 `_refusals()`와 따로 둔다(Nit). `_changed`라는 이름은 둔다(Nit).

### 명세 축(Major 3, Minor 1, Nit 2, 범위 넘침 0)

1. Major. `tests/test_operator_accounts_on_runs.py`의 `_GATED`에 새 오퍼레이션 셋이 없다(파일을 grep해 확인). **고친다.**
2. Major. `tests/channel/http/test_router.py`의 `EVALUATION_CONFLICTS`에 새 경로 셋이 없다. **고친다.**
3. Major. `tests/test_evaluation_results_http.py`가 `numbers`를 통째로 견주는데 새 칸 둘이 없다. **고친다.**
4. Minor. 이어 돌리기가 끝나지 않은 시도의 자리를 남은 자리로 세어, worker가 실행하지 않을 자리 때문에 꺼진 것을 409로 막는다(명세 "worker"의 "먼저 적고 나서 한다"와 대조). **고친다.** 남은 때는 도는 자리를 세는 것이 의도라 그대로 둔다.
5. Nit. 변이 표에 빠진 가드가 있다. **고친다.**
6. Nit. `worker.md`가 `paths`만 늘었다. **고친다**(서버가 잠금을 쥐는 한 줄).

### 반영

- 고친 것: 위의 "고친다" 전부. `remaining_slots`가 평가의 줄을 받게 바꿔 worker와 화면의 셈을 한 곳으로 모았다. 이어 돌리기는 끝나지 않은 시도의 자리를 뺀 남은 자리가 있을 때만 쓸 것을 본다(새 시험 `끊긴_시도만_남은_평가는…`). 빠졌던 기존 시험 셋을 맞췄다. 409 시험이 까닭 글을 본다. 변이를 7개 더해 21개가 됐고 `--check`가 원문을 확인했다(표지는 아직 없다).
- PR 직전 리뷰에 밀 주장: `worker.md`의 "서버도 worker의 잠금을 잠깐 잡는다 … worker는 뜰 때 잠금을 못 잡아도 잠시 거듭 잡아 본 뒤에 포기한다", `summary.py` 모듈 독스트링의 "시도를 따로 보는 것이 있다. …", `run_admin.py`의 "끝난 때가 없는 시도의 자리는 worker가 집을 때 실패로 닫고 이번 바퀴에 실행하지 않는다".
- 남긴 것: 위 판단 항목의 셋.
- 다시 돌린 명령: `ruff check`, `ruff format --check`, `pyright`(0 errors), `lint-imports`(12 kept)는 초록. `openapi.json`과 api-client를 다시 만들었다. pytest, 변이, web 검증은 슬롯을 받은 뒤에 돌린다.
- 첫 몫(슬롯): `tests/test_evaluation_controls_http.py`와 `tests/worker/test_worker_process.py`가 20 passed(264.86초).
- 둘째 몫 앞에 `origin/dev`(`8311840f`)를 fast-forward로 가져왔다. 새 커밋 셋(admin-login 15, deploy-package 티켓, cloud-session 커밋 전 검사)이 고친 파일은 이 브랜치의 파일과 겹치지 않았다.
- 둘째 몫: 변이 21개가 모두 기대대로 빨강이었다. 변이마다 실패 출력을 스크래치패드에 받아 표지(`expect_output`)를 골랐고, `--check`와 표지를 넣은 다시 실행(21개 모두 기대대로)이 지났다. 빈 도구 실패 시험은 `assert … == 0` 한 줄이라 표지로 고를 문구가 없어 `(retry_runs, state) == (0, "finished")`로 바꿨다. 고친 기존 시험 셋의 파일은 170 passed였다. 그 뒤 `ruff check`, `ruff format --check`, `pyright`가 초록이었다.
- 커밋 전 겹침 검사(`sibling_overlap.py`)가 고친 규칙 파일 다섯의 카나리아 명세를 손대지 않았다고 알렸다. 옛 명세의 기대 구절 가운데 이 브랜치가 바꾼 문장은 없었다. 파일마다 answer-eval의 기존 명세 하나에 새 문장의 물음을 더하고(`admin_rule_evaluation_run_routes`, `evaluation_rule_layer`, `worker_rule`, `http_rule_evaluation_permission`, `adapters_rule_evaluation_store`) 다섯 모두 돌려 통과 4였다(claude 2.1.325). 같은 규칙을 원천으로 든 다른 명세는 고치지 않은 문장을 물어 돌리지 않았다. 06번과 13번 워크트리가 `run_admin.py`와 규칙 파일들을 함께 고치고 있어 나중에 병합하는 쪽이 충돌을 푼다.
- 커밋 `a59b71b4`가 pre-commit을 모두 지났다(web-verify와 pytest 포함, 검사 묶음 735초 안팎). 이어서 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`)가 21개 통과였다(1.7분).

## PR 직전 리뷰

`coderabbit-review`(CodeRabbit CLI 0.7.5, `--committed --base origin/dev`, 커밋 `a59b71b4`, `Seat: not assigned`)가 끝까지 돌아 지적 둘을 냈다.

- 고친 것(Minor): `tests/worker/test_worker_process.py`의 `test_도는_중에_죽인_worker를_다시_띄운_뒤_중지하고_이어_돌린다`가 둘째 모델 응답을 5초 늦춰 그 사이에 중지 요청을 넣었다. 요청이 5초 안에 처리되지 않으면 둘째 자리가 끝나 간헐적으로 빨개질 수 있었다. 둘째 응답을 `threading.Event`를 기다리는 함수로 바꾸고 `stopping`을 확인한 뒤 연다. 고친 뒤 `tests/worker/test_worker_process.py`가 4 passed(175.98초)였고, 고친 파일의 `ruff check`, `ruff format --check`, `pyright`는 초록이었다.
- 오탐(Major로 냄): `slots.py`가 `pass_number`가 빈 실패 시도를 다시 돌리기에서 빠뜨릴 수 있다는 지적이다. 시작은 1을, 이어 돌리기와 다시 돌리기는 정수를 적고 시도는 평가의 값을 복사한다. 시작과 시도 생성이 이 값을 적기 시작한 것은 티켓 02의 커밋부터라 빈 값을 쓰는 길이 없다(서브에이전트가 코드와 커밋을 읽었다).
- 둘째 커밋 앞에 `origin/dev`(`f57c0424`)를 병합했다. 이 브랜치에 이미 커밋이 있어 fast-forward는 되지 않았다. 새 커밋 셋(portal-login 02, answer-eval 05, standalone-llm-widget-check)이 고친 파일은 이 브랜치의 파일과 겹치지 않았다.
- 둘째 커밋 `d07057d6`이 pre-commit을 모두 지났다(11:11부터 11:23까지).

## PR 봇 리뷰(#812, `d07057d6`)

CodeRabbit(첫 회차)이 Minor 셋, claude-review(첫 회차)가 Minor 둘과 Nit 하나를 냈다.

- 고친 것(CodeRabbit Minor): `test_마지막_자리를_도는_동안의_중지는_끝남이_된다`가 모델 콜백 안에서 중지 응답을 단언했다. 요청이 409여도 worker가 실패한 시도로 삼켜 초록이 된다. 상태를 목록에 담아 콜백 밖에서 본다.
- 고치지 않은 것(CodeRabbit Minor, 다음 자리와 중지의 경합): worker가 상태를 읽은 뒤 시도를 적기 전에 온 중지는 그 자리 하나를 돌린 뒤에 듣는다. 틈은 데이터베이스 읽기와 쓰기 사이이고, 결과는 그 자리가 시작한 직후에 누른 것과 같다.
- 고치지 않은 것(CodeRabbit Minor, 다시 돌리기의 조건부 쓰기에 바퀴 번호가 없음): 한 요청의 읽기와 쓰기 사이에 다른 다시 돌리기의 바퀴 전체가 끝나야 나는 경합이고, 결과는 새 실행 없이 바로 끝나는 바퀴 하나다.
- 고치지 않은 것(claude-review): `pass_number or 1`과 `rounds or 1`이 흩어진 것(변이 표가 그 줄을 원문으로 쓰고, 얻는 것은 모양 정리뿐이다), `_changed`의 이름과 `_check_usable`의 닮음(셀프 리뷰에서 남긴 것과 같다).
- CI의 `web`(`widget-admin-ui`의 `LoginServerPage.save.test.tsx` 포커스 단언)과 `visual`(관리 화면 `organisms-backuplist--loading`, 폭 320px, 543픽셀)이 빨갰다. 이 브랜치의 `web/` 변경은 `api-client`의 생성 타입과 타입 시험뿐이다. 다음 푸시의 실행으로 다시 본다.

## 13(평가 지우기) 병합 반영

`a079ac23`을 올린 뒤 CI를 보니 #804(answer-eval 13)가 dev에 들어가 PR이 충돌 상태였다. `origin/dev`를 병합해 12개 파일의 충돌을 풀었다.

- 13이 세운 규칙은 "끝났거나 중단된 평가를 지우거나 바꾸는 길은 평가의 줄을 잠근 뒤에 상태를 본다"이다(`.claude/rules/evaluation.md`). 그래서 `resume`과 `retry`가 `find_evaluation` 대신 `lock_evaluation`을 쓴다. 첫 회차에 고치지 않기로 한 "다시 돌리기의 조건부 쓰기에 바퀴 번호가 없음"도 이 잠금으로 닫힌다. 요청 둘이 같은 줄을 차례로 읽기 때문이다.
- 티켓 34행과 명세의 겹침 사례를 시험 넷으로 더했다(`tests/test_evaluation_controls_http.py`). 지우는 사이에 온 이어 돌리기와 다시 돌리기는 404이고, 그 둘이 먼저면 지우기는 409다. 잠금을 빼는 변이 둘을 변이 표에 더했다.
- 평가 경로 수처럼 양쪽이 따로 센 문장은 합친 값(아홉)으로 다시 썼고, 그 문장을 묻는 카나리아 명세 넷도 합쳐 다시 돌렸다(각각 실험군 셋과 대조군 하나, 모두 통과). 평가 규칙 명세의 질문은 항목이 여섯인데 "다섯 가지"로 적혀 있어 고친 뒤 한 번 더 돌렸다.
- 커밋 전 확인: `tests/test_evaluation_controls_http.py` 20개 통과, 새 잠금 변이 둘은 기대대로 빨강.
