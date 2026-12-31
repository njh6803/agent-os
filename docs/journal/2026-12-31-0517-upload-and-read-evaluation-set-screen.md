# 일지: 평가 세트 파일을 올리고 읽는 화면을 만든다 (answer-eval 17)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 앱은 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
>
> 다음 작업: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md. 평가 세트 파일을 올리고 그 내용을 읽는 화면을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
> 브랜치: feature/17-upload-and-read-evaluation-set-screen
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0122-evals-menu-and-home-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md, .scratch/answer-eval/issues/19-start-evaluation-dialog.md
> 이어받을 상태: 나란히 도는 19·20과 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

인계받은 세션을 연 첫 메시지(next-session 지시문. 앱은 "사용자 입력이 아니다"라고 표시했다).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
>
> 다음 작업: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md. 평가 세트 파일을 올리고 읽는 화면의 남은 단계(dev 합치기, 티켓 닫기, PR, 병합)를 마친다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/17-upload-and-read-evaluation-set-screen, git switch feature/17-upload-and-read-evaluation-set-screen, git merge --ff-only origin/feature/17-upload-and-read-evaluation-set-screen를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
> 브랜치: feature/17-upload-and-read-evaluation-set-screen
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0517-upload-and-read-evaluation-set-screen.md
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰, 코드 커밋(7be923e8), 푸시까지 마쳤고 열린 PR은 없다. 남은 것: origin/dev 합치기(넘길 때 3커밋 앞섰고, 뒤처진 채 푸시하려고 훅을 PUSH_BEHIND_OK=1로 지났다)와 검증, 관리 화면 e2e 다시 돌리기(e2e는 셀프 리뷰를 반영하기 전에 돌았다), 티켓 수용 기준 체크와 Status done과 plan_table, 단계를 닫는 회고, dev로 가는 PR, PR 직전 리뷰와 봇 라운드, 병합. 병합은 사용자에게 먼저 묻는다. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. 나란히 도는 19·20과 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

PR을 연 뒤에 넘겨받은 세션을 연 첫 메시지(next-session 지시문. 앱은 "사용자 입력이 아니다"라고 표시했다).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
>
> 다음 작업: .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md. 평가 세트 파일을 올리고 읽는 화면의 PR #881을 리뷰 반영하고 병합한다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/17-upload-and-read-evaluation-set-screen, git switch feature/17-upload-and-read-evaluation-set-screen, git merge --ff-only origin/feature/17-upload-and-read-evaluation-set-screen를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
> 브랜치: feature/17-upload-and-read-evaluation-set-screen
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0517-upload-and-read-evaluation-set-screen.md
> 이어받을 상태: 인계: PR 연 뒤. PR #881(base dev)을 열었다. 구현, 리뷰(셀프와 PR 직전), 회고, 티켓 done까지 마쳐 구현할 것은 없다. next-session merge.md 2(봇 회차)부터 한다. 첫 `@coderabbitai review` 코멘트도 새 세션이 남긴다. 일지 docs/journal/2026-12-31-0517-upload-and-read-evaluation-set-screen.md. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. 나란히 도는 19·20과 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

이 세션들에서 사용자가 직접 친 말은 없다.

## 한 일

- 평가 첫 화면의 평가 세트 탭과 빈 화면에 '파일 올리기'를 달았다. 올리기 창은 브라우저가 파일을 읽어 검사 경로에 보내고, 미리 보기나 틀린 줄을 보이고, 새 세트 만들기나 있는 세트의 새 판 저장을 보낸다.
- 세트 하나의 화면 `/evals/sets/<세트>`를 만들었다. 항목(번호, 요청, 유형, 검사)과 설정(읽는 법, 판정 지시문)을 읽고, 옛 판을 골라 읽는다. 첫 화면의 세트 이름이 이 화면으로 가는 링크다.
- 서버와 `openapi.json`은 고치지 않았다. 필요한 경로가 이미 있었다.
- 티켓이 정하지 않아 여기서 정한 것:
  - '어디에 넣을까'의 처음 값은 '새 평가 세트'다. 그림은 있는 세트가 고른 채지만, 세트가 여럿일 때 아무거나 고른 채로 두면 새로 올리려던 파일이 남의 세트의 새 판이 될 수 있어서다.
  - 항목은 50개씩 보이고 '더 보기'로 마저 본다(판 하나는 1,000개까지다).
  - 설정 읽기는 질의 `?view=settings`로 두었다. 고치는 화면(티켓 18)이 그 자리를 잇는다.
  - 요청은 꺾어 모두 보인다. 그림은 한 줄로 줄이고 누르면 항목 창이 뜨는데, 항목 창은 티켓 18의 몫이라 지금은 읽을 길이 그 칸뿐이다.
  - 409 뒤에는 다시 읽은 판을 바탕으로 잡고 파일을 다시 검사한다. 고른 파일은 남는다.
- 디자인 시스템 확인(`/sync-design-system 확인`, 웹 편집 훅의 알림): `clean`, 결정은 `continue`. `read_file`이 거절해 `read_shared_artifact`로 읽었고, 받은 파일 19개는 세션 기록에서 뽑았다. 문서 16개의 해시는 동기화 기록의 것과 같았고, 나머지 셋은 도구가 알려 준 크기와 같았다(뽑는 스크립트의 출력).

## 셀프 리뷰

기준 `19023059`, 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical은 없었다.

- **Major(두 축이 같이 냈다):** `evidence.0.documnet`처럼 묶음 안의 칸 이름을 잘못 적으면 틀린 줄의 '칸'이 "문서 근거 1"이 되어 오타가 사라졌다. `setFile.test.ts`를 먼저 써 두 건의 빨강을 보고 고쳤다.
- **Minor(명세 축):** 저장 중에 넣을 곳을 바꾼 뒤 409를 받으면 앞 세트의 검사 결과가 새로 고른 세트의 화면에 섞일 수 있었다. 저장하는 동안 고르는 칸을 막았다. 시험을 먼저 더해 빨강을 봤다.
- 고친 것(Minor·Nit): `FileText`를 `kind` 문자열 유니온으로, 넣을 곳을 바꾸면 바탕 판을 비우게, 읽는 법 칸과 검사 이름의 말을 한 자리(`setFile.ts`)로, 늦게 온 답의 시험을 실시간 대기 대신 손으로 여는 문으로, 다시 읽기가 실패해도 창이 남는 시험을 더했다. 틀린 줄 표의 '칸' 열이 낱말마다 꺾이던 것도 고쳤다.
- 남긴 것:
  - 원칙 II(구현 전에 실패하는 시험): 페이지 시험을 구현 뒤에 처음 돌렸다. 되돌릴 수 없어 변이 13개로 빨강을 확인했다. 그 과정에서 "틀린 줄이 있으면 저장할 수 없다"는 시험이 새 세트의 빈 이름 때문에 늘 초록인 것을 찾아 고쳤다.
  - `SelectField`의 `hideLabel`: 디자인 시스템 `TextField`의 같은 이름 칸을 따랐다.
  - 첫 화면이 평가 세트를 다시 읽다 실패하면 올리기 창은 앞서 읽은 목록을 든다. 판이 옛것이면 서버가 409로 막아 덮어쓰지 않는다(코드 읽기).

## 검사

- `pnpm -C web run lint`, `typecheck`: 종료 코드 0.
- `pnpm -C web exec vitest run Evaluation EvalsPage setFile`: 파일 11개, 시험 133개 통과(리뷰 반영 뒤).
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test --trace off`): 23개 통과. 리뷰를 반영하기 전의 코드다.
- 관리 화면 사진 정답 갱신(`pnpm -C web visual:admin:update`): 284개 통과(리뷰 반영 뒤). 새 정답은 `organisms-evaluationsetdetail--*`와 `organisms-evaluationuploaddialog--*`이고, 올리기 단추와 세트 링크가 생겨 `organisms-evaluationhome--empty-*`와 `--sets-*`가 바뀌었다. 몇 장을 열어 눈으로 봤다.
- 변이 `.scratch/answer-eval/probes/evaluation_set_screens_mutations.toml`: 13개 모두 기대대로(리뷰 반영 뒤, 커밋 전의 작업 트리).

## 커밋 (2026-12-31)

- 코드 커밋 `7be923e8` 이 pre-commit 전체를 지났다. `web-verify` 와 `pytest`(932초)가 `Passed` 였고 종료 코드 0 이었다(커밋 로그를 읽었다).
- 커밋하기 전 `origin/dev` 는 3커밋 앞서 있었다. 아직 합치지 않았다.

## 인계받은 세션의 dev 합치기 (2026-12-31)

- `origin/dev`를 두 번 합쳤다. 첫 합치기 `91060f05`(3커밋), 둘째 `0c5a6961`(worker 종료 처리 1커밋). 충돌은 없었다.
- 둘째 합치기 전에 `PUSH_BEHIND_OK=1`로 한 번 푸시했다. Stop 훅이 푸시 안 된 커밋을 알렸고, PR이 없는 브랜치라 CI 비용이 없었다(`ci.yml`은 `main`·`dev` 푸시와 PR에서만 돈다).
- 첫 합치기 뒤의 `uv run python tools/run_checks.py`: pytest와 pyright, `lint-imports` 등은 `Passed`, `web-verify`는 `Failed`였다. chromium 페이지가 죽어(`The chromium page crashed while running tests`) 시험 파일 311개 중 310개만 결과를 냈다(5813/5815 통과, 오류 1). 단언 실패는 없었다. 원인은 확인하지 못했다. pytest와 함께 돌던 중이라 자원 부족을 의심한다(어림).
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, 결정은 `continue`. `read_file`이 거절해 `read_shared_artifact`로 읽었고, 받은 파일 19개는 세션 기록에서 뽑았다. 19개 모두 크기가 도구가 알려 준 값과 같았다.

## PR 직전 리뷰 (2026-12-31)

CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다(`docs/constitution/operations.md` 리뷰 파이프라인 2). 범위는 `origin/dev...HEAD`.

- **보안(`/security-review`):** 확신도 높은 HIGH·MEDIUM 취약점 없음. 지적이 없어 오탐 거르기는 돌리지 않았다. 서버와 `openapi.json`은 바뀌지 않아 서버의 권한 검사는 다시 검증하지 않았다.
- **버그·성능(`bug-perf-review`):** Critical·Major 없음, 유효 Minor 3, 오탐 3. 유효 셋을 모두 고쳤다.
  - 고른 평가 세트를 다른 사람이 지우면 고르는 칸이 "새 평가 세트"로 보이고 저장이 계속 404였다. 고른 값을 남기고 "지워진 평가 세트" 선택지와 "고른 평가 세트가 없다" 알림을 보이며 저장을 막았다. 시험을 먼저 더해 빨강을 봤다.
  - 파일을 읽지 못한 실패(`arrayBuffer` 거절)를 UTF-8 탓으로 알렸다. 읽기와 해독의 `try`를 나눴다. 시험을 먼저 더해 빨강을 봤다.
  - 올리기 e2e가 앞 시험이 남긴 평가 세트에 기댔다. 혼자 돌려 빨강(평가 세트 탭을 30초 동안 찾지 못함)을 본 뒤 자기 세트를 먼저 만들게 고쳤다.

### 반영분의 셀프 리뷰

고정점 `0c5a6961`, 미커밋 5파일. 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical·Major는 없었다.

- 고친 것(Minor, 두 축이 같이 냈다): 지워진 세트를 고른 채로 앞선 검사의 미리 보기가 남아 "앞 판의 것을 그대로 쓴다"고 적었다. 지워졌으면 미리 보기를 숨긴다. 시험에 단언을 먼저 더해 빨강을 봤다.
- 고친 것(Minor·Nit): "보내지 않은 까닭(크기, UTF-8)" 두 주석에 읽기 실패를 더했다.
- 남긴 것(Nit): e2e 주석 "평가 세트가 하나도 없으면 탭 대신 빈 화면이 선다"의 화면 조건은 평가도 0건이어야 한다. 서버가 평가가 남은 세트의 삭제를 막아 실제 서버에서는 성립한다(두 축이 코드를 읽었다).

## 반영 뒤 검사

- `pnpm -C web lint`, `format`, `typecheck`: 종료 코드 0(셀프 리뷰 반영 뒤).
- `pnpm -C web exec vitest run EvalsPage setFile.test EvaluationHome Evaluation`: 파일 11개, 시험 136개 통과(셀프 리뷰 반영 뒤).
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test --trace off`): 23개 통과. 올리기 시험만 혼자 돌려도 통과(1개). 셀프 리뷰를 반영하기 전의 코드다.
- 변이 원문 확인(`tools/mutate.py --check`): 13개 모두 원문이 한 번씩 있다.
- 관리 화면 사진 비교(`pnpm -C web visual:admin`): 284개 통과. 셀프 리뷰를 반영하기 전의 코드로 띄웠고, 그 반영은 지워진 세트의 상태와 주석만 바꿔 그 상태의 스토리는 없다(코드 읽기).
- 반영분 커밋 `0ad6a0a5`가 pre-commit 전체를 지났다. `web-verify`와 `pytest`가 `Passed`였고 `ruff` 둘은 `Skipped`(py 파일 없음)였다. `ruff check`와 `ruff format --check`는 dev를 처음 합친 뒤 손으로 돌려 통과했고, 그 뒤 이 브랜치가 고친 py 파일은 없다.
- 그 커밋의 코드로 다시 돌린 관리 화면 e2e: 23개 통과.

## 회고

후보 9개. 승인 4(모두 대기열, 이 PR에서 반영한 것 없음), 기각 5, 넘김 0.

- **승인: 디자인 시스템 확인이 클라우드에서 공유 읽기로만 되고 받은 글이 컨텍스트에 실린다.** 사건: 이 브랜치의 두 세션이 모두 겪었다. 조건: 사건 있음, 층은 스킬 문장, PR 하나로 되돌림. 대기열 `sync-skill-lacks-cloud-artifact-tools`에 9·10회차.
- **승인: 원칙 II, 구현 전에 빨강을 보지 않음.** 사건: 앞 세션이 페이지 시험을 구현 뒤에 처음 돌렸다(셀프 리뷰가 적었다). 대기열 `web-test-red-not-seen-before-impl`에 5회차. 다섯째라 훅을 더하는 조건이 찼고 chore 배치가 반영한다. `tools/hook_report.py`는 기록이 2026-12-31 하루치라 "뺄 후보"를 판정하지 않았다.
- **승인: web-verify의 chromium 페이지 크래시.** 사건: 첫 dev 합치기 뒤의 `run_checks.py`. 새 항목 `vitest-chromium-page-crashes-in-run-checks`(1회차).
- **승인: e2e 시험이 앞 시험의 데이터에 기댐.** 사건: PR 직전 `bug-perf-review`가 잡았다. 새 항목 `e2e-test-depends-on-earlier-test`(1회차).
- 기각: Stop 훅이 pre-commit 도는 중과 dev보다 뒤처진 때에도 "커밋하고 푸시하라"고 세 번 알렸다(환경의 훅이고 손상 없음).
- 기각: 게이트 명령을 파이프로 두 번 쳤다. `hook_bash_gate_pipe` 훅이 그 자리에서 알렸다.
- 기각: 큰 heredoc과 하위 폴더 `cd`는 훅이 막았다.
- 기각: 주석의 "까닭 둘" 목록이 셋째 까닭을 더하며 낡았다. 셀프 리뷰가 잡아 제 몫을 했다.
- 기각: 지워진 세트 처리와 읽기 실패 문구의 결함은 리뷰가 잡아 고쳤다.


## 인계 (`커밋 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 새 세션에 넘긴다. 이 세션의 제목은 `feature/17-upload-and-read-evaluation-set-screen` 이었다. **병합은 사용자에게 먼저 묻는다.**

- 이 세션에서 사용자가 직접 친 말은 없다. 답을 기다리는 질문도 없다. 사용자의 PC에 붙어 있지 않았고, 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 남은 단계는 새 세션의 지시문에 있다.

## 인계 (`PR 연 뒤`, 2026-12-31)

PR #881을 `dev`로 열었고, 세션 컨텍스트가 인계 문턱을 넘어 새 세션에 넘긴다. 넘기기 전 이 세션의 제목은 `feature/17-upload-and-read-evaluation-set-screen`이었다.

- **병합은 사용자에게 먼저 묻는다.**
- 이 세션에서 사용자가 직접 친 말은 없고, 답을 기다리는 질문도 없다. 사용자의 PC에 붙어 있지 않았고, 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 이 세션은 PR 알림을 구독하지 않았고, 남긴 백그라운드 작업도 없다.
- 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 짧은 메시지 하나를 보낸다(지시문의 요청).

## 봇 회차 1 (2026-12-31)

claude-review가 Minor 둘을 냈다(첫 회차라 지적마다 판단했고 둘 다 고쳤다). CodeRabbit은 이 반영을 푸시한 뒤에 처음 요청한다.

- 저장이 성공한 뒤 `onSaved()`가 던지면 "평가 세트를 저장하지 못했다"로 알렸다. `onSaved()`를 `try` 밖으로 뺐다. 던지는 처리기를 넣은 창의 시험(`EvaluationUploadDialog.test.tsx`)을 먼저 더했고, 고침을 되돌려 빨강을 다시 봤다.
- 432줄의 창 파일에서 상태를 쓰지 않는 표시 부품(요청 실패 알림, 미리 보기, 틀린 줄 표)을 `EvaluationUploadResult.tsx`로 옮겼다. 변이 표의 413 변이는 새 파일을 겨누게 고쳤고, `tools/mutate.py --check`에서 13개 원문이 모두 한 번씩 있었다.
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, 결정은 `continue`. `read_file`이 거절해 `read_shared_artifact`로 읽었고, 받은 파일 19개는 세션 기록에서 뽑았다. 19개 모두 크기가 도구가 알려 준 값과 같았다.

### 반영분의 셀프 리뷰

고정점 `52692ed4`, 미커밋 2파일과 미추적 2파일. 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical·Major는 없었다.

- 고친 것(Minor, 두 축이 같이 냈다): 새 시험이 시험 러너의 거절 청취자를 떼었다 붙였고 주석이 "함께 받으면 실행 전체가 실패"라고 적었다. vitest 5.0.2는 청취자가 하나 더 있으면 실패로 세지 않는다(설치본 `dist/chunks/init.IsjtLXKe.js`의 그 줄을 열어 확인했다). 자기 청취자만 `process.on`·`process.off`로 달고 떼게 줄였다.
- 고친 것(Nit): `preview`의 독스트링(시험도 쓴다), 새 파일 머리(창의 알림 전부가 아니라 요청 실패 알림), 시험 머리(창의 다른 행동은 스토리도 본다).
- 남긴 것(Nit): 옛 코드에서 시험은 알림 단언이 아니라 거절 단언에서 먼저 빨개진다(판정은 같다). `Preview`, `Problems`라는 이름은 들여오는 파일 이름이 문맥을 준다.

## 봇 회차 2·3 (2026-12-31)

- claude-review의 둘째 회차(`52692ed4`)와 셋째 회차(`f6abf719`)에는 Critical·Major가 없었다(`claude[bot]` 코멘트 둘을 읽었다). Minor·Nit은 고치지 않고 PR 코멘트에 보류 이유를 남겼다. 뒤의 작업으로 넘긴 일은 없다.
- CodeRabbit은 `f6abf719`에 요청했으나 OSS 한도("Review limit reached")라 리뷰가 없었다(요약 코멘트를 읽었다). 이 PR에는 CodeRabbit의 리뷰가 한 번도 없고, 그 사실과 대신한 리뷰를 PR 코멘트에 적었다.
- `f6abf719`의 CI는 `verify`와 `claude-review`를 포함해 실패가 없었다(`tools/wait_ci.py`의 출력).
- 그 커밋의 코드로 관리 화면 사진 비교(`pnpm -C web visual:admin`)를 돌려 284개가 통과했고, 커밋은 pre-commit 전체(`web-verify`, `pytest`)를 지났다. 사진 비교 뒤에 더한 셀프 리뷰 반영은 시험과 주석만 바꿨다.
- 커밋 뒤 인계 계기가 왔으나 `get_session`의 `depth` 7, `limit` 8이라 `handoff.md`대로 넘기지 않고 이어서 했다.
- 그 뒤 `dev`에 #883(deploy-package 07)이 병합되어 PR이 충돌(`mergeable_state` `dirty`)이 됐다. `dev`를 합치며 대기열 항목 하나(`handoff-trigger-repeats-at-depth-limit`)의 승인 줄만 충돌했고, 두 회차를 모두 남겼다.

## 회고 (봇 반영과 병합 세션)

후보 8개. 승인 3(모두 대기열의 기존 항목에 회차를 더함, 이 PR에서 반영한 것 없음), 기각 5, 넘김 0.

- **승인: `tools/wait_ci.py`가 요청을 못 알아봄.** 사건: `@coderabbitai review`를 남긴 2초 뒤에 그 헤드의 CodeRabbit 체크 런이 생겨 "리뷰가 요청되지 않았다"로 끝났다(도구의 독스트링은 건너뜀이 생긴 때와 같거나 늦은 요청만 센다고 적는다). 조건: 사건 있음, 층은 도구의 고침, PR 하나로 되돌림. 대기열 `wait-ci-request-comment-before-skip-check-run`에 5회차. 고침이지만 도구 수정이 이 화면 PR의 범위 밖이라 대기열에 둔다.
- **승인: 클라우드에서 디자인 시스템 확인이 공유 읽기로만 된다.** 사건: 이 세션도 같았고, 제목을 알려는 첫 호출이 파일 이름 목록을 통째로 실었다. 대기열 `sync-skill-lacks-cloud-artifact-tools`에 11회차.
- **승인: 넘길 수 없는 깊이의 세션에 인계 계기가 온다.** 대기열 `handoff-trigger-repeats-at-depth-limit`에 11회차(`dev`를 두 번 합치며 앞 번호를 먼저 쓴 다른 세션들 뒤로 옮겼다).
- 기각: 새 시험의 주석이 vitest의 동작을 확인하지 않고 적었다. 셀프 리뷰의 주장 검증이 잡아 제 몫을 했다.
- 기각: 새 시험의 첫 판이 `window` 이벤트를 기다려 잘못된 까닭으로 빨갰다. 고친 뒤에도 빨개서 바로 드러났고 손상이 없다.
- 기각: 맨 `python3`, 하위 폴더 `cd`, 게이트의 파이프는 훅이 막거나 알렸다.
- 기각: 커밋의 pre-commit이 도는 동안 Stop 훅이 "커밋하고 푸시하라"고 거듭 알렸다. 앞 회고와 같은 판정이다.
- 기각: CodeRabbit의 OSS 한도. `operations.md`가 이미 다루는 상황이다.

만료할 항목은 없었다(`tools/queue_open_rows.py`의 출력).

## 다음

- 이 PR(#881)의 남은 일: 병합. **병합은 사용자에게 먼저 묻는다.**
- 병합 뒤: answer-eval 18(평가 세트를 화면에서 고치기)이 막힌 것이 없어진다. 15(견주기)는 `dev`에 병합됐다(#878). 19(시작 창), 20(결과 화면)은 다른 세션이 돌고 있었으니 열기 전에 확인한다.
- "클라우드 세션 중재" 세션의 안내는 그대로 옮긴다. 위 "사용자 프롬프트"의 "이어받을 상태"에 원문이 있다.

## CodeRabbit 대신 돌린 로컬 리뷰 (2026-12-31)

사용자의 말(원문, 차례대로. 첫 말 뒤에 요청을 끊고 둘째 말을 했고, "응"은 "CodeRabbit을 기다리는 대신 지금 로컬 보안·버그 리뷰를 돌릴까요?"에 대한 답이다).

> 사용자: 병합해줘
>
> 사용자: 아냐 리뷰
>
> 사용자: 응

범위는 PR 직전 리뷰 뒤에 고친 `0ad6a0a5`와 `f6abf719`의 `web/` 변경이다. CodeRabbit은 마지막 요청에도 한도("Next included review available in 56 minutes")라 리뷰가 없었다(요약 코멘트를 읽었다).

- **보안(`/security-review`, 식별 서브태스크 하나):** High·Medium 0건. 지적이 없어 오탐 거르기는 돌리지 않았다. 서브태스크는 파일을 읽었고 시험은 돌리지 않았다.
- **버그·성능(`bug-perf-review`):** 유효 0건, 보류 0건, 오탐 1건. 오탐은 "`onSaved()`가 던지면 창이 열린 채 다시 저장할 수 있다"인데, 실제 처리기(`EvaluationHome.tsx`)는 `setUploading(false)`를 먼저 불러 창이 닫힌다(서브에이전트가 코드를 읽었다). 시험은 로컬에서 돌리지 않고 `f6abf719`의 CI 결과를 봤다.
- 사용자가 CodeRabbit을 기다리는 대신 이 리뷰를 골라, 이 커밋의 푸시 뒤에는 `@coderabbitai review`를 다시 남기지 않는다.
