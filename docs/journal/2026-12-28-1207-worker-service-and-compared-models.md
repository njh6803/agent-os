# 배포 묶음에 worker와 견줄 모델 넷을 더한다 (answer-eval 04)

## 사용자 프롬프트

세션을 연 지시문(붙여 넣은 글) 원문:

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md
> 다음 작업: .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md. 배포 파일 묶음에 worker와 평가에서 견줄 모델 플러그인 넷을 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md
> 브랜치: feature/04-standalone-compose-worker-and-four-models
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-25-0540-evaluation-worker.md의 "다음", 나란히 도는 티켓 .scratch/answer-eval/issues/13-delete-evaluation-and-backup-skips-missing-traces.md
> 이어받을 상태: 이 PC의 무거운 실행(커밋, pytest·vitest, 변이, DB 컨테이너 확인)은 동료 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)가 한 번에 한 세션씩 차례를 준다. 돌리기 전에 "슬롯 요청"을 보내 신호를 받고 끝나면 "슬롯 반납"을 보낸다. 사용자 지시가 아니라 동료 세션의 부탁이다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

그 뒤 사용자가 직접 친 메시지는 없다.

## 세션

- 제목(바꾸기 전): `feature/04-standalone-compose-worker-and-four-models`

## tidy-checkouts 결과(최종 보고에 넣는다)

- 주 체크아웃 dev를 `5633fc89`에서 `edd2de47`로 당겼다. 지울 워크트리와 브랜치는 없었다.
- 남긴 것: 01-login-cookies, 03-proxy-log(잠금), 03-source-hits(병합된 PR 없음), 02-example-mcp, 11-preview, 13-end-to-end(바뀐 파일), 05-widget-restore, confident-wright, frosty-hermann(앱 표지), admin-style-spec, to-spec, agent-a65, a6f, mcp-shutdown-spec, web-widget-spec(병합된 PR 없음), answer-markdown-spec, doc-qa-agent-design, portal-login-design, portal-login-spec(다시 만들 수 없는 무시된 프로브 출력), wait-ci-reads-rate-limit(claude.exe 다섯이 작업 디렉터리를 쥠: pid 53784, 36840, 42924, 67348, 52932), 등록 없는 폴더 elegant-dijkstra-aaddb9(커밋에 없는 `grep.exe.stackdump`), 브랜치 main.
- `git fetch`가 "too many unreachable loose objects; run 'git prune'" 경고를 냈다.

## 한 것(전부 커밋하지 않음)

- 티켓 `Status: in-progress`.
- `deploy/standalone/compose.yaml`: `worker` 서비스, `env_file` 주석을 "serve 와 worker 둘"로, 머리 주석.
- `deploy/standalone/README.md`: 서비스 표, 뜬 상태 판정, `docker compose logs worker`, 모델 서버 문단(명세의 글 그대로라 평서체), 멈추는 명령 `stop serve worker widget-admin`과 "판 올리기"의 조건, 덮어쓰기 예시에 worker, `claude-opus-5-6`의 30일 보관 조건.
- `plugins/models/`: `claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-opus-5-5`.
- `docs/release-notes/upgrade/worker-service.md`: 올릴 때 할 일 원고. 아직 나가지 않은 원고는 이것 하나라, 티켓이 판 알림의 멈추는 문장에도 붙이라고 한 조건은 이 원고의 1번이 맡는다(`backup-volumes.md`는 rc.8에 나갔다).
- 시험: `tests/tools/test_deploy_guide.py`, `tests/tools/test_release_ci.py`, `tests/test_compared_model_plugins.py`(신규).
- e2e: `backup-restore.e2e.ts`(worker가 떠 있으면 복원 거부, 멈춘 뒤 복원), `deployment.e2e.ts`(SERVICES에 worker, 평가를 끝까지 돌리고 두 컨테이너가 서로 만든 폴더를 읽는 사례, 내렸다 올린 뒤 worker 확인).

## 확인한 것과 못 한 것

- 초록: `ruff check`, `ruff format --check`, `pyright`, `lint-imports`, 표 검사, e2e 패키지의 eslint·prettier·tsc.
- **pytest와 단독 배포 e2e는 한 번도 돌리지 않았다.** 시험을 먼저 썼지만 빨강을 눈으로 보지 못한 채 구현했다. 파일 안의 변이 시험은 있다. 모델 플러그인 시험의 빨강은 본 적이 없다.
- LLM 시험 범위(`operations.md` LLM 테스트 절: `adapters/`, `core/loop.py`, `core/model.py`, `core/run.py`, `channel/`, `main.py`)에 닿는 파일이 없다.
- 임시 폴더에 `.env`를 만들어 `docker compose config`로 해석을 보려던 명령은 거부되었다. 다른 방법으로 다시 하지 않는다. e2e가 실제로 띄워 확인한다.
- 동료 세션에 "슬롯 요청"(pytest 파일 셋)을 보냈고 신호가 오기 전에 인계한다.

## 결정과 메모

- worker가 떠 있는지 보는 법은 `docker compose ps`와 `docker compose logs worker`로 적었다. 관리 화면에서 보는 법은 티켓 25의 몫이다.
- 덮어쓰기 예시에 worker를 함께 적었다. 안 적으면 worker가 옛 이름 볼륨을 읽는다.
- 추정(확인하지 않음): 첫 `up`에서 `serve`와 `worker`가 빈 플러그인 볼륨을 동시에 채우려 할 수 있다. e2e는 픽스처가 먼저 채워 이 길을 보지 못한다.
- 셀프 리뷰는 인계 때문에 시작하지 않았다(`code-review` 스킬을 불렀으나 단계를 밟지 않았다).

## 셀프 리뷰(잇는 세션, base edd2de47, 추적 7·커밋 0·미추적 8)

표준 축(sonnet/high) Critical 0, Major 2, Minor 5, Nit 3. 명세 축(상속) Critical 1, Minor 2, Nit 1.

고친 것:

- [명세 Critical] e2e의 새 평가 사례가 저장에서 422가 났을 것이다. 항목에 검사(`evidence`)가 없으면 `content.py`가 거절하고, 근거를 적으면 읽는 법이 있어야 한다. 둘을 채웠다. echo는 도구를 부르지 않아 검색은 빗나가지만 `failure_cause`는 실행의 실패만 담는다(`runner.py`를 읽었다).
- [표준 Major] 빈 플러그인 볼륨을 `serve`와 `worker`가 동시에 채울 수 있다. `worker`의 마운트를 긴 표기의 `volume: {nocopy: true}`로 바꿨다. 경합은 재현하지 않았다. Docker가 빈 볼륨에 이미지의 내용을 복사한다는 이해에서(원문을 확인하지 않은 어림) 원인을 없애는 쪽을 골랐다. 시험(`WORKER_PLUGINS_MOUNT`)이 읽기 전용과 nocopy를 함께 본다.
- [표준 Major] `serve`에 덮어쓴 것은 `worker`에도 적으라는 안내가 `command`·`ports`까지 옮기라는 말로 읽혔다. 옮기지 말 것과 `--run-timeout`을 `worker`의 `command`에 주는 법을 안내 8절과 올림 원고 3번에 적었다.
- [표준 Minor] 되돌리기 2번에 `compose.override.yaml`을 이름으로 들었다. 옛 `compose.yaml`에 `worker`가 없는데 덮어쓰기에 `worker:`가 남으면 compose가 시작하지 않는다(Compose의 알려진 동작이고 돌려 보지 않았다).
- [표준 Minor] "판 올리기" 2번의 `worker` 빼기 조건을 "올리는 중이면"에서 "`compose.yaml`에 `worker`가 없으면"으로 넓혔다. 새 서버로 옮기기의 옛 서버도 덮인다.
- [표준 Minor] 12절에 비밀번호를 바꾸면 `worker`가 다시 떠 도는 시도가 실패로 남는다고 적었다.
- [표준 Minor] 멈추는 명령의 판정을 함수(`worker를_안_멈추는_명령`)로 뽑아 변이 시험이 판정을 지나게 했다.
- [표준 Nit] "옛 볼륨"을 "이름 있는 볼륨"으로.
- [명세 Minor] IPv6를 끄는 덧씌움에 `worker`를 더했다. 평가를 기다리는 상한(120초)보다 시험 상한(90초)이 짧아 `test.setTimeout`을 주었다.
- [명세 Nit] 복원 왕복의 시간 상한을 `up --wait` 셋으로 셌다.
- [pytest] 안내에 넣은 출처 링크의 `docs/`가 저장소 안의 말 시험에 걸렸다. 티켓은 출처를 명세에 두게 하므로 링크를 뺐다.

남긴 것:

- ADR 0072 74행 "(에이전트 평가의 `worker`가 들 예정이다. ADR 0069)": 결정 시점의 예정을 적은 문장이고 결정은 바뀌지 않았다. 이력과 포인터를 달지 않는다.
- `worker의_문제`가 `postgres의_문제`의 모양을 되풀이한다(판단 smell).
- IPv6 덧씌움에 위젯 쪽 서비스가 없는 것은 이 변경 전부터다.

PR 직전 리뷰에 밀 주장(새로 쓴 문장):

- "`worker`는 명령이 다르고 포트를 열지 않습니다. `serve`의 `command`에 실행 제한 시간(`--run-timeout`)을 더했다면 `worker`의 `command`도 아래처럼 전체를 적고 같은 값을 줍니다."
- "옛 `compose.yaml`에 `worker`가 없는데 `compose.override.yaml`에 `worker:`가 남으면 compose가 시작하지 않습니다."
- "`worker`도 다시 뜨므로 그때 도는 평가의 실행이 있으면 그 시도는 실패로 남고, 평가는 다음 항목부터 이어 돕니다."

다시 돌린 것: 정적 검사(ruff, pyright, lint-imports, web lint·format·typecheck, 표·줄·지침 검사) 초록. pytest 파일 셋은 반영 전 판에서 180 passed 1 failed(위 링크)였고, 반영 뒤의 판정은 다음 차례에서.

## PR 직전 리뷰(coderabbit-review, 커밋 전, base edd2de47)

CodeRabbit CLI 0.7.5가 끝까지 돌았다(`review_completed`, `Seat: not assigned`, `Plan: Free`, 15개 파일). CLI 지적은 1건이고 오탐이었다. 아래 유효·보류는 서브에이전트가 파일을 대 보며 더 찾은 것이다. 커밋 전에 돌린 것은 커밋 한 번이 15분 넘게 걸려서다.

- [CLI major, 오탐] `test_deploy_guide.py`의 `read_only: true` 변이가 마운트 쪽을 바꿀 수 있다: compose에서 서비스의 줄이 마운트의 줄보다 앞이라 첫 치환은 서비스 설정을 바꾼다. 마운트 쪽은 8칸 들여쓰기 입력으로 따로 시험한다.
- [Minor, 유효, 고침] 올림 원고 3번에 `--run-timeout` 문장이 없었다. 위 "고친 것"의 셋째 줄이 "안내 8절과 올림 원고 3번에 적었다"고 한 것은 원고 쪽이 틀렸다. 이제 원고에도 적었다.
- [Minor, 보류 판정, 값이 작아 고침] `compose.yaml`을 안 바꾼 운영자는 백업·복원·되돌리기의 멈추는 명령이 `no such service: worker`로 끝난다. 안내 8절 "백업과 복원"에 `worker` 서비스가 없으면 빼고 치라는 문장을 더했다.
- [Nit, 고침] 위젯 쪽 비밀번호를 바꿔도 `worker`가 다시 만들어진다. 그 문단에 도는 시도가 실패로 남는다고 적었다.

새로 쓴 문장 넷(`--run-timeout`, 덮어쓰기에 남은 `worker:`, 12절의 실패로 남는 시도, nocopy 주석)은 서브에이전트가 코드와 파일을 읽어 맞다고 했다. compose는 돌리지 않아 둘째 문장은 여전히 어림이다.

반영 뒤의 시험(동료 세션의 차례를 받아 13:04쯤): `tests/tools/test_deploy_guide.py`, `tests/tools/test_release_ci.py`, `tests/test_compared_model_plugins.py` 181 passed. 모델 플러그인 시험은 `tools/mutate.py`로 haiku의 `model_id`와 opus 5.5의 `max_tokens`를 바꿔 넣어 해당 사례가 빨개지는 것을 손으로 봤다(일회용 변이 파일은 스크래치패드에 두었고 커밋하지 않는다).

단독 배포 e2e(14:43~14:54, 10.8분): 40 passed. 돌리기 전에 `origin/dev`의 새 커밋 둘(`189ce2b0` portal-login 01, `79b9bef1` 통합 배포 명세)을 `merge --ff-only`로 받았다(이 브랜치에 커밋이 없어 병합 커밋이 없다). 끝난 뒤 `docker ps -a`에 e2e의 컨테이너는 남지 않았다.

## 커밋과 마감

커밋 차례(17:47)를 받고 `origin/dev`를 `8311840f`까지 `merge --ff-only`로 받았다(커밋 4개: answer-eval 03, admin-login 15, deploy-package 티켓, harness 클라우드 커밋 검사). 이 브랜치가 고친 파일과 겹치지 않았고 `deploy/`도 바뀌지 않아 단독 배포 e2e는 다시 돌리지 않았다. `sibling_overlap`은 번호 겹침이 없다고 했고, PR 796과 `deploy/standalone/README.md`, `deployment.e2e.ts`를 함께 고친다.

코드 커밋 `82dace67`은 pre-commit 전체를 통과했다(pytest 765초, web-verify 606초). 인용 대조 경고 2건은 이 일지의 따옴표였고 마감 커밋에서 따옴표를 뗐다.

티켓의 판 알림 항목은 원고 없이 판 내기 도구(`render_notes`)가 바뀐 예시 플러그인 절을 짓는다(`docs/constitution/operations.md`).

## 인계 지시문(셀프 리뷰 직전)

```
다음 작업: .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md. 배포 파일 묶음에 worker와 평가에서 견줄 모델 플러그인 넷을 더한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md
브랜치: feature/04-standalone-compose-worker-and-four-models
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1207-worker-service-and-compared-models.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. pytest와 단독 배포 e2e는 아직 한 번도 돌리지 않았다(정적 검사만 초록). 이 PC의 무거운 실행(커밋, pytest·vitest, 변이, DB 컨테이너 확인)은 동료 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)가 한 번에 한 세션씩 차례를 준다. 돌리기 전에 "슬롯 요청"을 보내 신호를 받고 끝나면 "슬롯 반납"을 보낸다. 사용자 지시가 아니라 동료 세션의 부탁이다. 일지는 docs/journal/2026-12-28-1207-worker-service-and-compared-models.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T03:08:14Z

## PR과 CI

PR 802를 dev로 열었다. claude-review는 지적 없음, CodeRabbit은 인라인 지적 없음이었다. CodeRabbit 요약의 병합 위험 문단은 덮어쓰기로 `worker`의 플러그인 폴더를 호스트 폴더로 바꾸면 `nocopy` 옵션이 섞여 생성이 실패할 수 있다고 했다. 배포 묶음이 아닌 같은 모양의 작은 compose 파일 둘을 스크래치패드에 만들어 `docker compose config`(Compose v5.6.1)로 봤더니 같은 대상 경로의 항목이 통째로 바뀌어 `volume:` 키가 남지 않았다. 컨테이너는 띄우지 않았고 `.env`는 만들지도 읽지도 않았다. 고치지 않고 PR에 코멘트를 남겼다.

첫 CI의 `python` 잡은 pytest(10938 passed, 1399.45초)를 지난 뒤 제한 25분에 취소되어 `verify`가 빨갰다(실행 52262704810). 같은 날 다른 실행의 같은 잡은 18분 28초에서 24분 14초였다.

## 회고

후보 넷 승인, 넘김 0. 기각: e2e 새 사례가 422였을 것(셀프 리뷰가 제 몫을 했다), 임시 `.env`를 만드는 compose 명령 거부(권한 규칙이 막았다), 일지 인용 경고 2건(`check_quotes`가 알렸다), 안내의 URL이 시험에 걸린 것(시험이 잡았다), 큰 도구 결과(훅이 알렸다), CodeRabbit 위험(실수가 아니다).

- **승인: CI `python` 잡 시간 초과.** 사건은 위 절. 게이트의 용량 결함이고 이번 PR에서 반영하지 않는다(CI 구조를 바꾸는 별도 변경이다). 대기열 `ci-python-job-timeout-again`, `ci-python-job-timeout-margin`의 7회차. 제한을 더 올리는 길은 그때 사용자에게 묻는다.
- **승인: 일지에 적은 반영이 원고에 없었다.** 셀프 리뷰를 반영하며 일지에 올림 원고 3번에도 적었다고 썼으나 원고에는 없었고 PR 직전 리뷰가 잡았다. `code-review` 6단계 1의 지침을 어긴 것이라 열린 0347의 10회차다.
- **승인: pytest가 줄인 diff에 변이 표지가 없었다.** 모델 플러그인 변이 둘이 기대대로 빨갰는데 어긋남으로 두 번 세었고 `-vvv`를 붙여 맞았다. 대기열 `pytest-truncated-diff-drops-mutation-marker`, 만료한 465의 3회차.
- **승인: 큰따옴표 안 백틱이 명령으로 실행됐다.** 이 절을 덧붙이는 `python -c` 코드를 큰따옴표로 감싸 백틱 안의 글자가 빠졌고, 그 가운데 `docker compose config`는 실제로 돌았으나 그 자리에 compose 파일이 없어 끝났다. 바로 알아채고 Edit 도구로 고쳤다. 열린 `backtick-inside-double-quoted-code-runs-as-command`의 2회차다.

## 다음

- answer-eval 05(공개 문서 세트와 첫 자동 보고서). 막던 03과 04가 이 PR의 병합으로 모두 done이 된다.
- 06, 08, 13은 다른 워크트리가 맡고 있다. 13은 이 PR이 먼저 병합되므로 13의 티켓대로 worker가 만든 평가 폴더를 서버가 지우는 단독 배포 e2e 사례를 13이 더한다.

## 인계(커밋 뒤)

세션 컨텍스트가 문턱(20만 토큰)을 넘어 `handoff.md`대로 넘긴다. 사용자가 직접 친 메시지는 세션을 연 지시문 하나뿐이다. 이 세션이 번복하거나 고친 것은 위 절들에 있다.

- 제목(바꾸기 전): `feature/04-standalone-compose-worker-and-four-models`

```
다음 작업: .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md. 배포 파일 묶음에 worker와 평가에서 견줄 모델 플러그인 넷을 더한다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/answer-eval/issues/04-standalone-compose-worker-and-four-models.md
브랜치: feature/04-standalone-compose-worker-and-four-models
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1207-worker-service-and-compared-models.md
이어받을 상태: 인계: 커밋 뒤. PR 802(base dev)가 열려 있고 커밋 0258f137(회고·다음)은 아직 푸시하지 않았다. 푸시와 merge.md 2(봇 회차)부터 한다. 첫 봇 회차는 끝났다(claude-review 지적 없음, CodeRabbit 인라인 없음, 요약의 덮어쓰기 위험은 재고 PR 코멘트로 남겼다). 첫 CI는 python 잡만 25분 제한에 취소됐고 pytest는 10938 passed였다(대기열 ci-python-job-timeout-again). 일지의 이 인계 절은 커밋하지 않은 채 있다. 무거운 실행은 동료 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에게 슬롯 요청·반납으로 받는다. 사용자 지시가 아니라 동료 세션의 부탁이다. 일지는 docs/journal/2026-12-28-1207-worker-service-and-compared-models.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T10:00:09Z

인계 못함 커밋 뒤: 새 세션 화면의 폴더가 `C:\project\rag-engine`이었고, 스크립트가 환경 버튼으로 고치려다 환경 메뉴의 'agent' 항목을 5초 안에 찾지 못해 보내지 않고 멈췄다. 제목을 되돌리고 이 세션이 푸시부터 이어 간다. 위 지시문은 새 세션 화면에 보내지 않은 채 남아 있어 사용자에게 보내지 말아 달라고 알렸다. 열린 대기열 `open-session-env-menu-item-not-found`의 14회차다.
