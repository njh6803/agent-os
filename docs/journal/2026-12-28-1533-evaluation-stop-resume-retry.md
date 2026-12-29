# 2026-12-28 평가의 중지와 이어 돌리기와 다시 돌리기(answer-eval 08): 구현까지, 셀프 리뷰 앞에서 인계

이 세션의 지금 제목: `feature/08-stop-resume-and-retry-failed-items`

## 사용자 프롬프트 원문

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
>
> 다음 작업: .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md. 평가의 멈춤과 이어 돌리기와 실패한 항목 다시 돌리기
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
> 브랜치: feature/08-stop-resume-and-retry-failed-items
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-27-1645-evaluation-source-hits.md 의 "다음". 나란히 여는 나머지 티켓은 .scratch/answer-eval/issues/06-tool-and-phrase-checks-and-rounds.md
> 이어받을 상태: 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험, pytest를 안에서 부르는 명령)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

## 결정

- **어댑터를 고치지 않았다.** `evaluation/ports.py`의 `WorkerLock` 포트에 `try_hold`를 더했고, `adapters/backups.py`의 `WorkerLockFile`은 이미 그 메서드를 갖고 있다. 서버 안에서 잠금을 거는 것은 `EvaluationAdmin`의 `anyio.Lock` 하나로 줄 세운다. 그래서 `-m llm`과 로컬 모델 시험(`llm_local`)의 병합 조건(어댑터, `core/loop|model|run`, `channel/`, `main.py`)에 닿지 않는다.
- worker 코드는 고치지 않았다. `worker/runner.py`가 이미 `stopping`·`interrupted`를 다루고 `last_run_by`로 요청 계정을 정한다(코드를 읽었다. 돌려 보지는 않았다).
- 다시 돌릴지의 판정을 `slots.py`의 `needs_rerun` 하나로 모았다. worker가 도는 자리와 화면의 `retry_runs`가 같은 판정이다.
- 예외 이름 `StartTargetAbsent`·`StartDisabled`를 `TargetAbsent`·`TargetDisabled`로 바꿨다. 이어 돌리기와 다시 돌리기도 던진다.
- 명세 차례의 403(사전 승인 권한)은 아직 없다. 티켓 09가 맡는다.
- 사용자 영향이 없는 변경이라(새 경로, 마이그레이션 없음) 올리기 노트는 필요 없다고 판단했다.

## 지금 상태

- 구현과 시험 작성을 마쳤다. 커밋은 없다.
- 통과: `ruff check .`, `ruff format --check .`, `pyright`(0 errors), `lint-imports`(12 kept), `tools/check_instructions.py`, `pnpm -C web typecheck`·`lint`·`format`·`run check:api-client`. `openapi.json`과 api-client를 다시 만들었고 `web/packages/api-client/src/clients.test-d.ts`의 경로 목록에 셋을 더했다.
- **아직 안 돌렸다**: pytest(새 시험 포함), 변이, `pnpm -C web verify`의 test, 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`. 서버 라우트와 api-client를 고쳤다), 셀프 리뷰.
- 새 시험(`tests/test_evaluation_controls_http.py`, `tests/worker/test_worker_process.py`의 죽였다 띄우는 사례)은 구현보다 먼저 썼지만 한 번도 돌리지 않았다. 그래서 변이 표 `.scratch/answer-eval/probes/stop_resume_retry_mutations.toml`(14개, `--check` 통과)를 지었다. 통과를 본 뒤 `uv run python tools/mutate.py <표>`로 빨강을 확인한다.
- 티켓의 Status는 `in-progress`이고 수용 기준 칸은 아직 안 채웠다.
- `.claude/rules/`의 evaluation, worker, admin, adapters, http를 고쳤다(새 시험 파일을 `paths`에 넣었다).
- 티켓 13(평가 지우기)은 `origin/dev`(`870d23f6`)까지 병합되지 않았다(이 세션이 처음에 손으로 봤고, 마지막 `git log HEAD..origin/dev`는 비어 있었다). PR 전에 다시 본다.
- 티켓 06 세션이 `run_admin.py`, `slots.py`, `admin/evaluations.py`, `openapi.json`, api-client를 같이 고친다. 나중에 병합하는 쪽이 충돌을 푼다.
- 슬롯 요청을 "커밋 실패 중재 처리" 세션에 보냈고 답을 받기 전에 인계한다. 취소 메시지를 보낸다.

## 인계 지시문

티켓 13의 워크트리(`13-delete-evaluation-and-backup-skips-missing-traces`, `git worktree list`로 봤다)가 있다. 13이 먼저 병합되면 티켓 08의 지우기 겹침 사례를 이 티켓이 더한다.

```
다음 작업: .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md. 평가의 중지와 이어 돌리기와 실패한 항목 다시 돌리기의 검증과 셀프 리뷰와 병합
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/08-stop-resume-and-retry-failed-items.md
브랜치: feature/08-stop-resume-and-retry-failed-items
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1533-evaluation-stop-resume-retry.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다(docs/journal/2026-12-28-1533-evaluation-stop-resume-retry.md). 새 시험과 변이는 아직 한 번도 돌리지 않았다. 무거운 실행(커밋, pytest, 변이, e2e, LLM 시험, pytest를 안에서 부르는 명령)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T06:35:16Z

## 이 세션이 고치거나 다시 한 것

- Bash heredoc이 40줄 상한에 두 번 막혔다. 긴 편집 스크립트는 스크래치패드 파일로 써서 돌렸고, 나머지는 Edit로 했다.
- 타입체크가 빠뜨린 자리 둘을 잡았다: `tools/export_openapi.py`의 가짜 worker 잠금에 `try_hold`, `clients.test-d.ts`의 경로 목록.
- 규칙 파일의 frontmatter(`paths`)는 auto 모드 검사 때문에 frontmatter 전체를 `old_string`에 담아 다시 보내야 했다.
- 편집 스크립트를 `--help`로 실수로 다시 쳤다. 첫 확인에서 멈춰 아무것도 바뀌지 않았다.
