# 일지: 빈 평가 세트를 화면에서 만든다 (answer-eval 27)

이 세션은 앞 세션의 open-session이 연 것이 아니라 사람이 next-session 지시문을 손으로 붙여 넣어 연 것이다(대기열 72). 까닭은 모른다.

## 사용자 프롬프트 (원문)

> 다음 작업: .scratch/answer-eval/issues/27-create-empty-evaluation-set.md. 빈 평가 세트를 화면에서 만든다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/answer-eval/issues/27-create-empty-evaluation-set.md
> 브랜치: feature/27-create-empty-evaluation-set
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1105-edit-evaluation-set-screen.md의 "다음" 절
> 이어받을 상태: answer-eval 20(PR #886)이 다른 세션에서 열려 있고 지금 dev와 충돌해 같은 파일을 고칠 수 있다. 나중에 병합하는 쪽이 dev를 합친다. "클라우드 세션 중재" 세션이 보낸 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지.

세션은 `claude/funny-cori-mrldod`에서 시작하라고 안내됐지만, 지시문이 브랜치를 `feature/27-create-empty-evaluation-set`으로 정해 그 브랜치를 `origin/dev`(38ecbde6)에서 땄다.

## 화면 작업 전의 디자인 시스템 확인

계기 훅의 안내대로 `/sync-design-system 확인`을 돌렸다. `build`가 낸 디자인 토큰 해시가 기록과 같았고 `decide --caller screen`이 `{"kind":"act","act":"continue","notes":[]}`를 냈다(명령 출력). 웹 편집이 없어 그대로 화면 작업을 이었다.

## 한 일

- 테스트를 먼저 썼다. `EvalsPage.create.test.tsx` 13개를 쓰고 구현 전에 돌려 12개가 실패하는 것을 봤다("평가 세트 생성" 단추를 찾지 못함). 나머지 1개는 단추가 없어야 하는 권한 거짓 사례다.
- 화면 이동은 Next의 `useRouter().push`로 했다. `goTo`(전체 이동)는 SWR 캐시를 버린다. jsdom에는 앱 라우터가 없어 `testing/setup.ts`가 `next/navigation`의 `useRouter`를 가짜로 바꾼다(`testing/router.ts`).
- 새 창 `CreateEvaluationSetDialog`, 훅 `useCreateEvaluationSet`, `createEvaluationSet`이 만든 판을 돌려주게 고침, `EvaluationHome`의 단추 두 곳, 주석의 "맡은 티켓은 아직 없다" 문장 삭제.
- 티켓은 "이름만 보내"라고 적었지만 생성 타입(`NewEvaluationSet`)이 `items`와 `settings`를 꼭 요구해, 서버의 기본값과 같은 빈 값을 함께 보낸다(코드 읽기: `web/packages/api-client/src/generated/openapi.ts`의 `NewEvaluationSet`). 서버는 고치지 않았다.
- 이름 칸은 `maxLength`를 두지 않고 코드 포인트로 센다(이모지 100개는 보내고 101개는 막는 시험이 있다).

## 셀프 리뷰 (`/code-review`)

범위는 base `38ecbde6`, 커밋 0개, 고친 파일 10개, 미추적 5개(임시 확인 파일은 제외)다. 두 축 모두 Critical·Major와 문서화된 표준의 명백한 위반이 없었다.

고친 것:
- 표준 축 Minor: 상한 100이 상수와 글 두 곳에 따로 적혀 있었다. 글을 `MAX_NAME_LENGTH`에서 만든다.
- 표준 축 Nit: 일지의 인용 "맡은 티켓은 없다"를 원문 "맡은 티켓은 아직 없다"로 고쳤다.
- 표준 축 Nit: `testing/setup.ts` 주석에, 시험 파일이 `next/navigation`을 다시 바꾸면 그 파일의 가짜가 대신 받는다는 문장을 더했다.
- 명세 축 Minor: `hooks/queries/evaluations/sets.ts` 머리 주석에 저장과 빈 세트 만들기를 더했다.

남긴 것과 이유:
- 명세 축 Minor(이름만 보낸다는 티켓과 달리 빈 항목과 설정도 보냄): 생성 타입이 두 칸을 요구하고 서버 기본값과 같다(명세 축이 서버 모델에 대 봤다). 티켓을 닫을 때 적는다.
- 표준 축 Nit(만든 뒤의 이동이 던지면 "만들지 못했다"): `router.push`는 던지지 않고, `CreateAccountDialog`가 같은 모양이다.
- 표준 축 Nit(세트 화면 주소를 `EvalsPage`와 `EvaluationSetList`가 각각 적음): 링크와 이동이 다른 길이라 두 자리뿐이다.
- 리뷰가 diff 밖에서 낸 것: 올리기 창(`EvaluationUploadDialog`)과 설정 화면(`EvaluationSetSettings`)의 이름 칸은 `maxLength={100}`이라 이모지가 든 이름이 잘린다. 이 티켓의 범위가 아니어서 작업 제안으로 띄운다.

다시 돌린 명령: dev를 합친 뒤 아래 "검증"에 적는다.

## dev 합치기

구현 도중에 answer-eval 20(PR #886)이 dev에 병합돼 `EvaluationHome.tsx`와 평가 훅 색인이 겹쳤다. 커밋 전이라 `git stash`, `git merge --ff-only origin/dev`, `git stash pop`으로 합쳤다. 충돌은 `EvaluationHome.tsx` 한 곳이었다(#886이 `retryWork`를 `evaluationText.ts`로 옮겨 그 함수를 지우고 주석만 남겼다).

## 검증

dev를 합친 뒤의 결과다(모두 명령 출력).
- `pnpm -C web typecheck`, `lint`, `format` 통과.
- `pnpm -C web exec vitest run --project pages --project admin-storybook-wide --project admin-storybook-narrow`: 990개 통과.
- `pnpm -C web visual:admin:update`: 326개 통과. 바뀐 사진은 평가 첫 화면의 빈 화면과 평가 세트 탭 8장, 새 사진은 만들기 창 8장(열린 모양과 이름 없음이 같은 그림이다. 사진은 play가 첫 `userEvent`를 부르기 전의 그림이다)과 항목 없는 세트 4장. 눈으로 확인했다.
- 관리 화면 e2e: 25개 통과. 함께 넣은 임시 확인(빈 세트 만들기 → 첫 항목 저장 → 뒤로 가서 목록 보기)은 처음에 실패했다. 저장한 지 2초 안에 뒤로 가면 세트 목록이 "판 1, 0개"로 남았고, 2.5초 기다리게 하면 통과했다. SWR이 같은 열쇠를 2초 안에 다시 읽지 않기 때문으로 읽었다(코드 읽기와 어림이다. SWR의 기본값을 따로 재지는 않았다). 세트 화면의 저장이 세트 목록을 다시 읽게 하지 않는 것은 18번 티켓부터의 동작이라 이 티켓에서 고치지 않았다. 확인 파일은 지웠다.
- 변이: `.scratch/answer-eval/probes/create_set_mutations.toml` 5개가 모두 기대대로 빨강. 같은 코드를 겨누던 `evaluation_set_screens_mutations.toml`의 원문 3곳이 어긋나 고쳤고, 그 3개를 `--since HEAD`로 다시 돌려 모두 빨강.
- 첫 커밋 시도는 `web-verify`가 실패해 커밋되지 않았다. 시험 6163개는 통과했고, `TextLink.stories.tsx`를 돌리던 브라우저의 연결이 끊겼다. 커널 기록(`dmesg`)에 같은 무렵 컨테이너 메모리 한도를 넘어 `chrome-headless`를 죽인 줄이 있다. 대기열 `run-checks-out-of-memory-with-parallel-sessions`는 PC 세션이 맡아 여기서 고치지 않았고, 커밋을 다시 시도했다.
- 두 번째 시도에서 커밋이 됐다(`a5c07dad`, pre-commit 통과).
- `origin/dev`(PR #896)를 합친 뒤 `uv run python tools/run_checks.py`를 돌렸다. `pytest`를 비롯한 나머지는 통과했고 `web-verify`는 스토리 파일 47개가 불러오기에 실패했다(돌아간 시험 5499개는 통과). 로그에 Vite가 `lucide-react`의 `square` 아이콘을 시험 도중에 최적화하고 새로 고친 줄이 있고, 그 때문으로 읽었다. 같은 나무에서 `pnpm -C web verify`를 다시 돌리자 329개 파일 6244개가 통과했다.

- 커밋 `b450684c`는 일지만 담았는데 메시지가 첫 커밋의 `feat:` 메시지다. 메시지 파일을 다시 쓰는 Write가 "먼저 읽어야 한다"로 거부된 것을 보지 못하고 같은 응답에서 커밋했다. 고치려고 친 `git commit --amend`는 스테이지가 빈 채라 전체 검사를 띄워 10분을 넘겼고, 그 사이에 고치기 전 커밋을 푸시했다. 강제 푸시를 피하려고 amend를 멈춰 메시지는 그대로 두었다(squash 병합에서 사라진다).

## 인계 (커밋 뒤)

세션 컨텍스트가 인계 문턱을 넘어 첫 커밋(`a5c07dad`) 뒤에 새 클라우드 세션으로 넘긴다. 넘기는 세션의 제목은 `feature/27-create-empty-evaluation-set`이었다. 사용자가 아직 답하지 않은 질문은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다. 이어 쓸 스크래치패드 파일도 없다.

`origin/dev`가 answer-streaming 05(PR #896)로 1커밋 앞서 푸시 훅이 막아, 합친 뒤 푸시했다. 병합은 사용자에게 먼저 묻는다.

남은 것: 티켓의 마지막 체크 칸과 `done`, `uv run python tools/plan_table.py`, PR 직전 리뷰(CodeRabbit CLI가 이 컨테이너에 없어 `/security-review`와 `bug-perf-review`), `dev`로 가는 PR, CI, 병합, 회고.

## PR 직전 리뷰 (이어받은 세션)

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit`가 아무것도 내지 않았다) 대체 둘을 `origin/dev`(ba2f5b99) 대비로 돌렸다.

- `/security-review`: HIGH·MEDIUM 지적 0건. 만들기 요청의 권한은 서버가 보고, 적은 이름은 JSON 본문에만 실리며, 이동 주소에는 서버가 만든 세트 ID 만 든다(식별을 맡은 서브에이전트의 코드 읽기다. 지적이 없어 오탐 거르기 단계는 돌지 않았다).
- `bug-perf-review`: Critical·Major 0건, Minor 1건(유효), 오탐 2건, 보류 0건.
  - 고친다(Minor): 만드는 요청이 가는 중에 뒤로 가기로 화면을 떠나도, 응답이 오면 `router.push` 가 새 세트의 화면으로 다시 옮긴다(리뷰의 코드 읽기이고 브라우저에서는 재현하지 않았다). 창이 내려간 뒤에는 `onCreated` 를 부르지 않게 한다.
  - 오탐: 목록을 다시 읽은 뒤에 옮기는 것(티켓은 만든 뒤 다시 읽기를 요구하고, 같은 화면의 다른 쓰기도 다시 읽고 나서 잇는다).
  - 고친다(처음 판정을 뒤집었다): 409 뒤 빈 이름으로 다시 누르면 앞 거절의 알림과 "이름을 적는다"가 함께 보였다. 처음에는 `CreateAccountDialog` 와 같은 모양이라 오탐으로 뒀는데, 그 창은 409 를 칸 오류로 받아 다음 검사가 덮는다(코드 읽기, 셀프 리뷰 두 축이 냈다). 누를 때마다 앞 알림을 걷게 했다.

## 화면을 고치기 전의 디자인 시스템 확인 (이어받은 세션)

Minor 를 고치며 화면 코드를 처음 건드려 `/sync-design-system 확인`을 다시 돌렸다. `decide --caller screen` 이 `{"kind":"act","act":"continue","notes":[]}` 를, `check judge` 가 `"result":"clean"` 을 냈다(명령 출력).

이 세션에서는 `read_file` 이 아티팩트를 거절했다. 문구는 `this artifact may hold writing that is not from people in the user's organization: read it with read_shared_artifact, which asks the user first` 였고(도구 결과), `get_artifact` 는 `outside_organization: true` 를 냈다. `read_shared_artifact` 로는 파일 20개를 읽었다. 스킬의 "받기"는 파일을 복사하라고 적지만 그 도구는 본문을 답에만 실어, 세션 기록에서 스크립트로 옮기고 파일 크기가 아티팩트의 목록과 같은지 대 봤다. 앞 세션이 어떤 길로 읽었는지는 보지 않았다.

## 수정분의 셀프 리뷰 (`/code-review`, 이어받은 세션)

범위는 base `fca3c24d`, 커밋 0개, 고친 파일 3개, 미추적 0개다. 명세 축은 Critical·Major 0건, 표준 축은 Major 2건이었다.

고친 것:
- 표준 축 Major, 명세 축 Minor: 창만 그리는 시험의 주석이 "화면으로는 응답이 오는 때를 고를 수 없다"고 적었는데, 저장소에는 응답을 붙잡는 화면 시험이 이미 있다. 화면 시험으로 바꿨다. `unmount` 로는 SWR 캐시까지 내려가 다시 읽기가 던지므로(명세 축이 탐침으로 봤다) 화면만 뺀다.
- 표준 축 Major: 위의 409 알림 오탐 판정.
- 표준 축 Nit: 가드 이름을 `NewSitePage` 처럼 `left` 로, 가드를 지우는 변이를 `create_set_mutations.toml` 에 더했다.

남긴 것:
- 표준 축 Minor(이 세션의 사용자 프롬프트가 일지에 없다): 아래 "이어받은 세션의 첫 메시지"에 적는다.

다시 돌린 명령: `EvalsPage.create.test.tsx` 15개 통과, `pnpm -C web lint`·`format`·`typecheck` 종료 0, `tools/mutate.py` 로 `create_set_mutations.toml` 변이 6개가 모두 기대대로 빨강(명령 출력). 전체는 커밋의 pre-commit 에 맡긴다. 그 앞의 관리 화면 e2e 25개와 사진 비교 326개는 가드를 더하기 전의 나무(dev 를 합친 `fca3c24d`)에서 통과했고, 그 뒤 고친 것은 창의 이동 가드와 알림 걷기다.

## 이어받은 세션의 첫 메시지 (원문, 연 세션이 보냈다)

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/27-create-empty-evaluation-set.md
>
> 다음 작업: .scratch/answer-eval/issues/27-create-empty-evaluation-set.md. 빈 평가 세트를 화면에서 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/27-create-empty-evaluation-set, git switch feature/27-create-empty-evaluation-set, git merge --ff-only origin/feature/27-create-empty-evaluation-set를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/27-create-empty-evaluation-set.md
> 브랜치: feature/27-create-empty-evaluation-set
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1457-create-empty-evaluation-set.md의 "인계 (커밋 뒤)" 절
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰, 검증, 커밋, 푸시까지 끝났고 PR은 아직 없다. 남은 것은 티켓 마지막 체크 칸과 done, plan_table, PR 직전 리뷰, dev로 가는 PR, CI, 병합, 회고다. 일지: docs/journal/2026-12-31-1457-create-empty-evaluation-set.md. "클라우드 세션 중재" 세션이 보낸 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 병합 허락과 마무리 (이어받은 세션)

> 사용자: 병합은 묻지 말고 진행해줘.

지시문의 "병합은 사용자에게 먼저 묻는다"는 이 말로 풀렸다.

- 수정분의 첫 커밋 시도는 `web-verify` 가 실패해 커밋되지 않았다. 헤드리스 Chrome 이 메모리 한도로 죽었다(`dmesg` 의 줄과 로그의 `Browser connection was closed`). 손으로 돌린 `pnpm -C web verify` 는 329개 파일 6246개가 통과했고, 코드를 고치지 않고 다시 커밋해 통과했다(`a993696c`).
- 푸시 훅이 `dev` 보다 1커밋 뒤처졌다고 막아 PR #898 을 합쳤다(`cc548070`, 충돌 없음). 합친 뒤 `tools/run_checks.py` 의 검사가 모두 통과했다(명령 출력).
- 커밋 뒤에 인계 계기가 두 번 왔지만 넘기지 않았다. 이 세션을 연 지시문이 `인계: 커밋 뒤`로 시작해 `handoff.md` 1의 셋째 조항에 든다.
- 범위 밖 결함(올리기 창과 설정 화면의 이름 칸이 `maxLength={100}` 이라 이모지가 든 이름이 잘릴 것이다. 코드 읽기)은 `spawn_task` 로 띄웠는데, 데스크톱 앱이 답하지 않아 카드는 사용자가 이 세션을 다음에 열 때 보인다(도구 결과).

## PR 과 CI (이어받은 세션)

- PR #903 을 `dev` 로 열었다(`gh api`). `claude-review` 는 "지적 없음"이었다(PR 코멘트). CodeRabbit 은 무료 한도에 걸려 리뷰하지 않았다(PR 의 요약 코멘트). 그 PR 의 보안·버그 축은 위의 PR 직전 리뷰 둘이다.
- PR 을 열기 전 `tools/run_checks.py` 에서 올리기 창의 409 시험 1개가 실패했다. 홀로 돌린 그 파일 26개와 `pnpm -C web verify` 6246개는 통과했다. 시험은 "평가 세트를 읽지 못했다"를 기다린 뒤 창의 409 글을 기다리지 않고 봤는데, 저장은 목록을 다시 읽은 뒤에야 거절을 창에 넘긴다(코드 읽기. 실패를 다시 만들지는 않았다). 만들기 시험에도 같은 모양이 있어 둘 다 `findByText` 로 기다리게 했다. 두 파일 41개가 통과했다.

## 회고

후보 11개를 냈다. 승인 9개(회차 더하기 8, 이 세션 반영 1), 기각 2개, 넘김 0개다.

**대기열 파일에는 싣지 않았다.** 아래 "간 자리"의 회차 여덟은 처음에 `.scratch/retro-queue/` 에 적었는데, CI 를 기다리는 동안 형제 PR 이 같은 승인 줄을 고쳐 병합마다 충돌했다. 합칠 때마다 전체 검사와 CI 로 40분 넘게 걸려 이 PR 에서는 대기열 8개 파일을 `dev` 의 것으로 되돌렸다. 회차 수는 되돌리기 전의 값이라, 옮겨 적는 세션이 그때의 항목에서 다음 번호로 센다.

| 후보 | 판정과 근거 | 간 자리 |
|---|---|---|
| 클라우드 인계가 병합 승인을 잃는다 | 승인, 회차로 세기(열린 항목이 처방) | `handoff-drops-merge-approval` 8회차 |
| 합친 뒤 전체 검사를 도는 사이 `dev` 가 또 앞선다 | 승인, 회차로 세기 | `merge-reverify-loops-while-dev-moves` 7회차 |
| web-verify 의 브라우저 연결이 메모리 부족으로 끊긴다 | 승인, 회차로 세기 | `storybook-browser-connection-drops-precommit` 9회차 |
| 시험 도중 Vite 최적화로 스토리를 불러오지 못한다(앞 세션) | 승인, 회차로 세기 | `storybook-module-fetch-fails-precommit` 6회차 |
| 클라우드에서 디자인 시스템 확인이 승인 창 셋과 큰 컨텍스트를 쓴다 | 승인, 회차로 세기 | `sync-skill-lacks-cloud-artifact-tools` 19회차 |
| 스킬의 `gh pr` 명령이 클라우드에서 막힌다 | 승인, 회차로 세기 | `skills-call-gh-pr-blocked-in-cloud` 24회차 |
| 메시지 파일 쓰기가 거절된 채 커밋한다(앞 세션) | 승인, 회차로 세기 | `commit-message-file-older-than-head` 2회차 |
| 대 보지 않은 사실 문장을 일지와 주석에 썼다 | 승인, 회차로 세기(지침을 어겨 리뷰가 잡음) | `0347` 18회차 |
| 409 글을 기다리지 않는 화면 시험 둘 | 승인, 고침(사건 하나) | 이 PR. 티켓 27 의 `회고 반영` 줄 |
| `cd`·`python3`·긴 heredoc 을 훅이 막았다 | 기각(이미 있는 훅이 그 자리에서 막음) | 없음 |
| 저장 뒤 2초 안에 뒤로 가면 목록이 옛 값이다(앞 세션의 관찰) | 기각(하네스가 아니라 제품 동작) | PR #903 의 "남긴 위험" |

일지에만 남긴다: `spawn_task` 는 데스크톱 앱이 답하지 않아 카드가 사용자가 세션을 다음에 열 때 보인다.

## 다음

PR #903 을 병합한 뒤, answer-eval 의 21, 22, 23 번 티켓은 막는 티켓이 모두 done 이다(각 티켓의 `Blocked by` 줄). 결정표의 "구현(나란히)" 줄이 맞는지는 병합 뒤에 이미 도는 세션을 빼고 정한다. 회차 5 이상인 대기열 항목은 기능의 마지막 티켓 뒤의 chore 가 가져간다.

## 봇 회차와 둘째 dev 합치기 (이어받은 세션)

- claude-review 둘째 회차(PR 코멘트): Minor 1건, Nit 1건. 둘째 회차부터는 Critical·Major 만 고쳐(`merge.md` 2) 고치지 않고 보류 이유를 PR 코멘트에 남겼다.
- CI 를 기다리는 동안 `dev` 에 PR #900(answer-eval 21)이 병합돼 PR 이 충돌 상태가 됐다. 충돌은 대기열 항목 넷의 승인 줄이었고, `dev` 쪽 줄 뒤에 이 세션의 회차를 다음 번호로 이었다. 위 회고 표의 회차 수도 그 번호로 고쳤다.

## 다음 (보류한 일)

PR #903 의 claude-review 가 낸 것 가운데 뒤로 넘긴 둘이다.

- `useCreateEvaluationSet` 이 서버 기본값과 같은 빈 설정을 리터럴로 다시 적는다. 상수로 이름 붙이고 서버와 어긋남을 잡는 단언을 둔다.
- 평가 세트 이름 검증(`MAX_NAME_LENGTH`, 코드 포인트로 세기)이 만들기 창에만 있다. 올리기 창과 설정 화면의 `maxLength={100}` 을 고치는 일(`spawn_task` 로 띄운 것)에서 한 자리로 모은다.

- 둘째 합치기 커밋의 첫 시도는 `web-verify` 의 위젯 관리 화면 스토리 시험 2개(`LoginServersScreen`·`SitesScreen` 의 `Filled`, 좁은 폭)가 60000ms 시간 초과로 실패해 커밋되지 않았다. 이 티켓과 PR #900 이 손대지 않은 앱이다. 두 파일만 돌리면 12개가 통과했다(명령 출력). 부하 때문으로 읽었다(어림). 코드는 고치지 않고 다시 커밋했다.
- CI 를 기다리는 동안 `dev` 에 PR #902(answer-eval 23)가 병합돼 다시 충돌했다. 그쪽도 `testing/router.ts` 를 새로 만들고 `setup.ts` 와 `EvaluationHome.tsx` 를 고쳤다. 가짜 라우터는 `dev` 의 것에 `pushed()` 를 더하고, `setup.ts` 는 `dev` 의 가짜를 쓰고, `EvaluationHome.tsx` 는 머리 주석 둘을 합쳤다.
- 자동 병합이 `EvalsPage.tsx` 에 `const router = useRouter();` 를 두 줄 남겼다(충돌 표시 없음). 타입체크가 잡아 하나를 지웠고, 그 뒤 타입체크·린트와 평가 화면 시험 11개 파일 292개가 통과했다(명령 출력).
- 헤드 `510a228a` 의 CI 에서 `e2e` 가 실패했다. `evals.e2e.ts` 의 견주기 시험(PR #902 가 더한 것)이 "기준" 을 고른 뒤 주소에 `base=` 가 붙지 않았다(잡 로그). `dev` 의 `7dcaba7c` 에서는 같은 잡이 통과했다(`gh api` 의 체크 런). 시험이 선택지가 채워지기를 기다리지 않고 `evaluateAll` 로 읽어 빈 값을 고른 것으로 읽었다(코드 읽기. 실패를 다시 만들지는 않았다). 선택지 둘이 뜨기를 기다리게 고쳤고, `evals.e2e.ts` 6개와 `pnpm -C web lint`·`format`·`typecheck` 가 통과했다(명령 출력).
