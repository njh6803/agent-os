# 2026-12-31 (12:06) 안내에서 로그인하고 돌아오면 같은 질문이 저절로 다시 간다 (step-up-login 07)

브랜치 `feature/07-login-notice-resends-the-question`(기준 `origin/dev`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다. 파일 이름의 시각은 한국 시각이다. next-session 지시문이 연 새 세션이다.

## 사용자 프롬프트

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/07-login-notice-resends-the-question.md
>
> 다음 작업: .scratch/step-up-login/issues/07-login-notice-resends-the-question.md. 로그인 안내에서 로그인하고 돌아오면 같은 질문이 저절로 다시 간다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/step-up-login/issues/07-login-notice-resends-the-question.md
> 브랜치: feature/07-login-notice-resends-the-question
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0925-conversation-survives-login-in-the-widget.md의 "다음"
> 이어받을 상태: 다른 세션들이 step-up-login 09(PC 세션 몫), pilot-release 01, 검사 메모리 작업(run-checks)은 클라우드에서 열지 말라고 알렸다(위 일지 "다음" 2·3). 07은 PC 세션이 맡지 않았다. 앞 세션은 출시 PR(dev를 main에 올리는 것)을 열지 않았다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 디자인 시스템 웹 편집 확인

화면 코드를 처음 고친 뒤 계기 훅이 알려 `/sync-design-system 확인`을 돌렸다. 아티팩트 `read_file`이 "read it with read_shared_artifact, which asks the user first"로 거절해 판정은 `undecidable`(`readFailed`)이었다. 선택 화면으로 물었고 아래가 답이다.

> 사용자: "확인 없이 계속한다" — "확인 없이 화면 작업을 잇는다. 올리기의 확인이 다시 돌아 웹 편집이 말없이 덮이지 않는다"

## 한 일

- 안내의 갈래(`lib/login.ts`의 `loginBranchOf`), 교환의 표시 전이(`lib/conversation.ts`), 넘겨받지 못할 때의 판정(`lib/owner.ts`의 `carriesPending`), 다시 보내는 효과(`useConversation.ts`), 로그인 안내와 흐린 한 줄, 누른 단추 곁의 문장, 안내의 포커스 옮김을 짰다.
- 티켓의 "앞 티켓에서 넘어온 것": 저장 비교(`note`, `changedElsewhere`)를 `useSavedCopy.ts`로 뺐다.
- 티켓의 문서: `EMBED.md`에 "로그인 안내와 걸린 질문" 절과 로그인 단추·고지·만료의 문장을, `plugins/rules.toml`의 머리 주석에 `allow`를 함께 적지 말라는 주의를 적었다.
- 시험을 쓰다가 이 티켓 전부터 있던 버그를 찾아 함께 고쳤다(추적 로그로 본 것이다. 위젯 설정을 처음 받는 화면에서, 거절이나 만료로 답하는 사이트의 되살리기 앞에 저장 효과가 저장한 대화를 지웠다). 저장 효과가 되살리는 중인 일의 신호를 보게 했다(`restoring`).

## 검사

- 구현 전에 새 시험의 빨강을 봤다(`vitest` 출력: 로그인 시험 32개, 저장·넘겨받기 시험 16개).
- `pnpm -C web verify` 종료 코드 0, 시험 파일 300개 통과, 시험 5728개 통과(출력).
- `pnpm -C web/apps/widget exec playwright test --trace off` 58 passed, `web/apps/portal` 81 passed, `web/apps/widget-admin-ui` 13 passed(출력).
- `pnpm -C web visual:widget`은 새 스토리 사진 셋만 없어 실패했고 `:update` 뒤 120 passed였다. 새 사진 둘(라이트, 다크)은 눈으로 봤고, 바뀐 옛 사진은 없었다(`git status --porcelain web/apps/widget/visual`).
- 변이: 새 표 `widget_resend_mutations.toml` 17개 모두 기대대로. 원문을 고친 옛 표 넷의 바뀐 변이도 모두 기대대로였다. `example_contact_mutations.toml` 8번의 표지는 옛 판에 맞춰 적혀 있어 지금 출력으로 고쳤다(변이를 돌린 출력).
- `-m llm_widget`은 돌리지 못했다. 이 컨테이너에 `ANTHROPIC_API_KEY`와 `.env`가 없다. 출시 PR의 CI `llm` 잡이 처음 돌린다.

## 셀프 리뷰(`/code-review origin/dev`)

범위는 base `460ab532`, 커밋 0개, 작업 트리 전체(미추적 포함)다.

표준 축(sonnet·high)은 Critical·Major 없음, Minor 3건(`EMBED.md`의 "답할 수 없는 질문" 문장에 조건 빠짐, 프로브 README의 줄 빠짐, 용어집이 피하는 말 "방문자"·"한도"), Nit 2건, 냄새 4건을 냈다. 반영은 명세 축 보고와 함께 적는다.

명세 축(본 세션 모델)은 Major 2건, Nit 1건을 냈고 요구하지 않은 동작은 없다고 했다. Major 둘 다 그 축이 저장소 사본에서 돌려 재현한 것이고, 여기서도 시험으로 빨강을 본 뒤 고쳤다.

- 고쳤다(Major 1): 고지 확인이나 만료로 되살리지 못한 저장의 걸린 질문이, 넘겨받지 못하는 사람이 로그인하면 지워졌다. `receive`가 되살리지 못했으면 걸린 질문을 저장에서 읽는다(`savedPending`).
- 고쳤다(Major 2): 되살리다가 새 대화로 보낼 때 저장을 다시 읽지 않아, 다른 페이지가 끝낸 대화를 덮고 질문을 또 보냈다. `latestCarry`가 `changedElsewhere`면 저장한 것부터 다시 판정한다.
- 두었다(Nit): 되살린 저장의 표시가 답할 수 없는 질문 안내로 바뀔 때 새 제목을 읽는 것. 명세의 "waiting이 답할 수 없는 질문 안내로 바뀔 때도 새 제목을 한 번 읽는다"를 따랐다.
- 표준 축의 Minor를 고쳤다: `EMBED.md`의 문장에 "`sub`가 그대로면"의 조건을 더했고, 프로브 README에 새 표의 줄을 더했고, 새 시험 이름의 "방문자"·"한도"를 용어집의 말로 바꿨고, `plugins/rules.toml` 주석에 "로그인 주소가 있는 위젯"을 넣었다. 냄새 가운데 `Action.login`은 `branch`로, `updatePending`의 `note`는 `spoken`으로 바꾸고, `useConversation`의 인자 둘을 `LoginSource`로 묶고, 요청 글을 읽는 시험 도우미를 `testing/widget.tsx`로 모았다.
- 두었다(Nit): "걸린 질문"을 `CONTEXT.md`에 올리지 않는 것은 명세 "새로 쓰는 말"이 정했다. `redrawFromSaved`와 `takeOverAndStop`의 겹치는 모양, 질문을 보내는 세 자리의 되풀이, `useConversation`이 큰 것은 이 티켓에서 쪼개지 않았다.

반영 뒤에 다시 돌렸다: `widget-pages` 597 passed, lint·typecheck 종료 코드 0, 새 변이 표 19개와 고친 옛 변이 모두 기대대로. 손으로 치는 파이썬 검사는 커밋의 pre-commit에 맡긴다. 다음 결과(`web verify`, e2e)는 커밋 뒤에 적는다.

코드 커밋 `ee74cdb2`가 pre-commit을 지났다(커밋 출력). 반영 뒤의 `pnpm -C web verify`는 시험 5731개 통과, 위젯 e2e 58, 위젯 테스트 페이지 e2e 81, 위젯 관리 화면 e2e 13 passed였다(출력). `sibling_overlap`은 번호 겹침과 함께 고친 파일이 없다고 냈다. 커밋 뒤 인계 계기가 왔지만 `get_session`의 `lineage`가 depth 8, limit 8이라 넘기지 않았다(`handoff.md`의 클라우드 절 1).

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit` 종료 코드 1) 대체 둘을 돌렸다. PR을 열기 전이다.

보안(`/security-review`): 서브태스크의 발견 0건이라 거짓 양성 확인 서브태스크는 띄우지 않았다. 서브태스크는 코드를 읽어 확인했고 시험이나 재현은 하지 않았다(그 보고). 보고에서 뺀 것 하나는 아래 버그·성능 반영과 함께 판정한다. 다시 보낸 질문의 토큰이 거절돼 새로 받는 사이에 다른 사람의 토큰이 오면 그 사람 이름으로 갈 수 있다는 것이다.

버그·성능(`bug-perf-review`, 도구 호출 41번에서 멈췄다. `useLoginWindow`, `useLogout`, 스토리, 사진, 변이 표, 일지는 따라가지 못했다고 보고했다): Major 2건.

- 고쳤다(Major 1): 다른 페이지가 저장을 지운 뒤 신호가 잇따라 오면 지운 질문이 새 대화로 갔다(그 축이 사본에서 재현, 여기서도 시험으로 빨강). 저장이 남지 않았으면 다시 그리지 않고 비운다.
- 기각(Major 2): "`agent` 속성이 있으면 위젯 설정을 받기 전에 길이 선다"는 전제가 틀렸다. `site`가 있으면 설정이 오는 중에는 `combineReceipts`가 "받는 중"이라 길이 서지 않는다(코드를 읽었다). 설정을 늦게 주는 시험을 방어선으로 더했고 고치기 전에도 초록이었다.
- 보안 보고에서 뺀 경우는 고쳤다: 다시 보낸 질문이 401을 받고 새 토큰이 다른 사람이면 앞 사람의 질문이 그 이름으로 나갔다(시험으로 빨강). 명세의 "앞사람의 질문이 뒷사람의 이름으로 나간다"에 들어, 걸려 있던 질문이면 로그아웃과 같게 비운다(`drivers.run`의 `origin`).

반영 뒤에 다시 돌렸다(종료 코드 0): web typecheck, lint, `widget-pages` 600 passed, 변이 표 21개 모두 기대대로, 옛 표 원문 확인(`--check`).

`origin/dev`(step-up-login 09 `125b3a72` 포함)를 합친 뒤에 다시 확인했다(출력): `pnpm -C web verify` 시험 5812개 통과(첫 실행은 Storybook 브라우저가 `Failed to fetch dynamically imported module`로 시험 파일 47개를 불러오지 못해 실패했고, 불러온 시험 5123개는 모두 통과했다. 다시 돌려 304개 파일이 통과했다. 원인은 확인하지 않았다), 위젯 테스트 페이지 e2e 81 passed.

## PR 리뷰 반영

PR #876. CodeRabbit은 무료 한도에 걸려("Review limit reached") 리뷰가 없었다. claude-review(첫 회차)가 Minor 3건과 Nit 1건을 냈다.

- 고쳤다(Minor, 중복): `latestResend`와 `sendAsNewConversation`의 준비 절차를 `sendPending` 하나로 묶었다. 주인이 없는 다시 보내기에서도 `note()`를 부르게 됐지만, 바로 앞에서 `changedElsewhere()`가 거짓임을 본 동기 구간이라 결과는 같다(코드를 읽었다).
- 고쳤다(Minor, 주석 자리): `hasSaved`와 `savedPending`을 설명 주석 블록 위로 옮겼다.
- 고쳤다(Nit): 파일 머리 주석의 줄 너비를 맞췄다.
- 두었다(Minor, 위치 매개변수와 훅 분리): 다시 보내기를 `useResend` 같은 훅으로 빼는 일은 동작 결함이 아니고, 걸린 질문이 저장, 주인, 일의 자리를 함께 읽어 옮길 범위가 크다. 봇은 매개변수를 일곱으로 적었지만 코드에는 여섯이다.

반영 뒤에 다시 돌렸다(종료 코드 0): web typecheck, lint, `widget-pages` 600 passed, `useConversation.ts`를 가리키는 표 열 개의 원문 확인, 이 티켓의 변이 21개 모두 기대대로. 원문이 옮겨 간 변이 하나의 `old`를 고쳤다. pre-commit 결과는 커밋 뒤의 CI와 함께 본다.

## 회고

후보 6건: 승인 3, 기각 3, 넘김 0.

- 승인(회차): dev를 합친 직후의 `web verify`가 스토리북 모듈을 불러오지 못해 실패했다. `storybook-module-fetch-fails-precommit` 5회차. 근거는 4단계의 "회차로 세는 것"이다. 5회차에 이르러 chore 배치 조건이 된다.
- 승인(회차): 클라우드에서 디자인 시스템 확인의 `read_file`이 거절돼 사용자에게 물었다. `sync-skill-lacks-cloud-artifact-tools` 8회차.
- 승인(새 항목): `bug-perf-review`가 `web/`을 통째로 복사해 약 1.3GB를 남겼다. `bug-perf-review-copies-whole-web` 1회차. 사건이 있었고, 고칠 층은 서브에이전트 정의이며, PR 하나로 되돌릴 수 있다.
- 기각: 변이 실행 중에 Stop 훅이 커밋하라고 했다. 변이한 소스를 커밋에 넣으면 pre-commit의 `tools/mutate.py --staged`가 원문이 깨진 것을 알린다(독스트링을 읽었다).
- 기각: 셀프 리뷰, PR 직전 리뷰, claude-review가 낸 지적. 리뷰가 제 몫을 했다.
- 기각: 판정 명령을 파이프로 친 것, 저장소 밖 `cd`, 맨 `python3`. 훅이 그 자리에서 알리거나 막았다.

만료: `queue_open_rows.py`를 작업 트리와 `origin/dev`로 돌려 만료할 항목이 없었다.

## 다음

1. `.scratch/step-up-login/issues/10-end-to-end-check-and-guides.md`(처음부터 끝까지 실제 모델로 확인, 안내서). 이 기능의 마지막 티켓이고 07이 병합되면 막는 것이 없다. `-m llm`, `-m llm_widget`, `-m llm_portal`을 쳐야 해서 `ANTHROPIC_API_KEY`가 있는 곳(사용자 PC)이 필요하다. 07에서 `-m llm_widget`을 돌리지 못한 것도 거기서 확인된다.
2. 07에서 두고 온 것: `useConversation`의 다시 보내기를 훅으로 빼는 일(위 PR 리뷰 반영). 티켓은 만들지 않았다.
3. 대기열 `storybook-module-fetch-fails-precommit`이 5회차다. chore로 반영하기 전에 `diagnosing-bugs`로 원인을 가른다.
4. 출시 PR(dev를 main에 올리는 것)은 열지 않았다.
