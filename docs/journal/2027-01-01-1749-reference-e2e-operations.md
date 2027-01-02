# 통합 배포 시험의 운영 사례 (deploy-package 티켓 14)

브랜치 `feature/14-reference-e2e-operations`, 클라우드 세션. 티켓은 `.scratch/deploy-package/issues/14-reference-e2e-operations.md`.

## 세션을 연 지시문

앞 세션이 next-session 지시문으로 연 세션이다. 첫 메시지(사람이 친 것이 아니라 세션이 보낸 것):

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/14-reference-e2e-operations.md
>
> 다음 작업: .scratch/deploy-package/issues/14-reference-e2e-operations.md. 통합 배포 시험이 백업, 진단, 토큰 거부, 끄기까지 밟는다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/deploy-package/issues/14-reference-e2e-operations.md
> 브랜치: feature/14-reference-e2e-operations
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2027-01-01-0957-reference-e2e.md의 "봇 회차 2"와 마지막 "다음"
> 이어받을 상태: dev를 main에 올리는 출시 PR은 결정표의 조건이 맞지만 사용자가 보류했다("출시는 보류하고 티켓 14"). 이 세션은 출시를 하지 않는다. 답이 조금씩 나가는 변경을 dev에서 합친 뒤의 코드로는 통합 배포 e2e를 아직 아무도 돌리지 않았다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

작업 중에 사용자가 직접 친 말(글자 그대로): "병합은 묻지 말고 진행해줘". 이 티켓의 PR은 검사를 통과하면 다시 묻지 않고 병합한다.

## 한 것

- `web/packages/e2e-reference/`의 사례를 3개에서 12개로 늘렸다. 운영 사례 일곱(백업, 진단, 열린 포트, 읽기 토큰의 삭제 거절,
  `serve`를 직접 다시 만든 뒤의 `status`, 토큰 거부와 `--replace`, 끄기)은 기존 배치 위에서 차례로 돌고, 고정한 판에서만
  보이는 둘(digest 이미지와 이름표, 통합 안내가 가리키는 문서 검색 서버 안내의 절)은 `bundle.e2e.ts`에 있다.
- 순수 함수(`checks.ts`, `guide.ts`)는 시험을 먼저 써 빨강(모듈 없음)을 본 뒤 구현했다(9개. 패키지 전체는 17개).
- 진단 사례가 "모델 서버의 키"를 보도록, 준비의 `setup`에 지어낸 키를 환경 변수 `MODEL_SERVER_API_KEY`로 준다. 두 `.env`의
  값은 시험 프로세스 안에서 견주기만 하고 출력하지 않는다. 이 세션은 어떤 `.env`도 열지 않았다.

## 검사

- 통합 배포 e2e(`AGENT_OS_REFERENCE_NAMESPACE=agent-os-e2e`, `VERSION=0.1.0-rc.1`, `CA_BUNDLE` 지정): 12개 통과(5.5분).
  `origin/dev` 5528c0a(답이 조금씩 나가는 변경이 든 판)에서 돌렸다.

## 셀프 리뷰

고정점 `5528c0a`, 커밋 0개, 미추적 7개와 일지. 표준 축은 sonnet·high, 명세 축은 본 세션의 모델. 두 축 모두
Critical·Major는 0건이었다.

- 표준 축(Minor 5, Nit 6): 까닭 없는 `toThrow`, 옵션 객체로 옮긴 불리언 플래그, 프로브 README의 표 줄 누락, 일지의 시험 수
  17(두 파일은 9), 폴더 목록의 중복, 변이 표 머리 인용의 빠진 낱말, "셋 다"(soft는 넷), 독스트링 자리, `ci.yml`의 60분
  근거가 새 상한을 세지 않는 것, 같은 함수 둘, 이어 붙인 글을 열쇠로 쓰는 것, `diag.ts`라는 이름.
- 명세 축(Minor 2, Nit 4): 시험 수(같음), 루트 `README.md`의 패키지 설명이 답을 받는 데서 끝남, 늘 참인 컨테이너 수
  단언, 볼륨 목록에 `qdrant`·`diag` 없음, 숨은 폴더 안의 파일을 세는 것, 삭제 거절의 403만으로는 주소·키가 맞는지 못
  가름.
- 고친 것: 전부. 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장)은 다음과 같다.
  - `reference.e2e.ts`: "대조: 같은 요청을 관리용 토큰으로 보내면 지워진다. 위의 403 이 주소나 키가 아니라 토큰의 권한에서
    난 것이다."
  - `ci.yml`: "준비 뒤의 사례(티켓 14 의 운영 사례 포함)는 사례마다 상한이 있고, 이 셈에는 넣지 않았다."
- 남긴 것: 없음.
- 반영 뒤 통합 배포 e2e를 다시 돌렸다: 12개 통과(3.3분, `playwright test`의 끝 줄을 읽었다). 변이 표 3개는 리뷰 반영 전
  코드에서 기대대로였다(`tools/mutate.py`의 "변이 3 모두 기대대로"). 시험을 고쳤으므로 커밋 뒤에 다시 돌린다.

## PR 직전 리뷰

CodeRabbit CLI가 없어(`command -v coderabbit`이 빈 출력) 대체 둘(`bug-perf-review` 서브에이전트, `/security-review`)을 쓴다.
범위는 `5528c0a`부터 작업 트리까지다.

- `bug-perf-review`: 유효 2건(Minor), 오탐 0, 보류 0. 둘 다 고쳤다.
  1. 관리용 토큰의 DELETE 뒤에 지워졌는지 보지 않는다. 목록을 다시 읽는 단언을 더했더니 빨갰다: 문서 검색 서버는 지운
     문서를 `status: "deleted"`와 `deleted_at`으로 목록에 남긴다(`playwright test`의 `Received string`). 그래서 앞서의 "403
     뒤에 문서 키가 목록에 남아 있다"는 단언은 지워졌어도 통과하는 것이었다. `deleted_at`을 보게 고쳤고(거절 뒤 `null`,
     관리용 삭제 뒤 `null`이 아님) 12개 통과를 봤다.
  2. 끄기가 중간에 실패하면 거두기의 `saveLogs`가 끄기 앞의 로그를 덮는다. 끄기 앞 로그의 파일 이름에 `-before-down`을
     붙였다(CI 아티팩트의 `compose-*.log`에는 걸린다).
- `/security-review`: 발견 0건(확신도 9/10). 하위 에이전트 하나가 `git diff 5528c0a`의 시험 코드와 `ci.yml`을 읽었다(docker와
  시험은 돌리지 않았다). 후보가 없어 오탐 거르기 하위 작업은 띄우지 않았다.

## 커밋과 dev 합치기

- 첫 커밋 시도는 `web-verify`만 빨갰다(chromium이 메모리 부족으로 죽었다. 대기열
  `vitest-worker-cap-ignores-small-machine`의 종류). `pnpm -C web verify`를 따로 돌려 통과(시험 파일 341개, 6435개)를 본 뒤
  `SKIP=web-verify`로 커밋했다(`2d58779`). 나머지 검사는 pytest를 포함해 통과했다(커밋 로그를 읽었다).
- `origin/dev`(`be5bb49`, answer-streaming 10)를 합쳤다(`c0f7861`). 충돌 없음. 런타임 코드가 바뀌어 이미지 여섯을 다시
  짓고 통합 배포 e2e를 돌렸다: 12개 통과(2.6분). 답을 조금씩 보내는 dev의 변경이 든 코드로 이 시험이 돈 첫 실행이다
  (지시문이 아직 아무도 돌리지 않았다고 적었다).

## 변이(리뷰 반영 뒤)

- `tools/mutate.py`로 `reference_e2e_mutations.toml` 전체를 분리 HEAD 워크트리(리뷰를 반영한 커밋)에서 다시 돌렸다:
  기준선 초록(12 passed), 변이 셋 모두 기대대로 빨강(7·8·2 failed, "변이 3 모두 기대대로"). 운영 변이의 표지 열(이름표,
  안내의 절, 백업, 진단 셋, 포트, 삭제, 거부된 토큰, 볼륨)이 모두 출력에 있었다(도구가 표지가 없으면 실패한다고 읽었다).

## 시험용 PR(CI에서 시간 재기)의 결정

선택 화면의 질문(글자 그대로):

> 티켓 14는 새 통합 배포 시험이 GitHub 검사 기계의 제한 시간(60분) 안에 넉넉히 드는지, main으로 가는 시험용 PR로 확인하라고 합니다. 이 컨테이너에서는 전체가 5.5분이었고 새로 늘어난 몫은 약 1.6분입니다. 시험용 PR을 열까요? (여는 경우: 임시 브랜치를 올리고 초안 PR을 만든 뒤 시간을 재고 닫습니다. 이 세션은 GitHub의 임시 브랜치를 지우지 못해 브랜치는 남습니다.)

고른 답(라벨과 설명 글자 그대로): "유료 시험 끄고 열기 (Recommended)": 임시 브랜치 feature/14-reference-e2e-trial에 실제 AI 모델을 부르는 유료 시험만 끄는 커밋 하나를 올리고 초안 PR을 엽니다. 병합하지 않고 닫습니다. 티켓 13 때와 같은 방법입니다.

### 잰 값

- 임시 커밋 `1086de4`(`llm` 잡의 `if:`를 `github.event_name == 'workflow_dispatch'`로)를 올리고 초안 PR #920(base
  `main`)을 열었다. 푸시 때 dev가 1커밋 앞서 있어 `PUSH_BEHIND_OK=1`로 올렸다(시험용이라 최신일 필요가 없다).
- `ci` 실행 53232474150의 `e2e-reference` 잡: 01:56:08~02:03:02(UTC), **6분 54초**, 성공. 시험 스텝 5분 54초, 12개
  통과(잡 로그의 `12 passed (5.9m)`). 모델 캐시는 비어 있었다(로그의 `Cache not found`). 티켓 13의 실행(7분 2초, 3개)과
  같은 조건이다.
- 제한 60분은 그대로 둔다. `ci.yml` 주석에 두 실행의 값을 적었다.
- #920은 병합 없이 닫았다(`gh api`, `merged: false`). 원격 브랜치 `feature/14-reference-e2e-trial`은 남아 있다(이 세션은
  원격 브랜치를 지우지 못한다고 질문에 알렸고, 지우기를 시도하지 않았다).

## PR과 병합

- dev PR #921을 base `dev`로 열었다(head `46d7141`). 그 전에 최신 dev(`c065883`)를 합친 코드로 이미지를 다시 짓고 통합
  배포 e2e를 돌렸다: 12개 통과(2.5분). 마지막 커밋의 pre-commit은 `web-verify`를 포함해 모두 통과했다.
- 인계 계기가 `커밋 뒤`와 `PR 연 뒤`에 왔지만 `get_session`의 `lineage`가 `depth` 8, `limit` 8이라
  (`handoff.md` "클라우드 세션이 인계할 때"의 1) 넘기지 않고 이 세션이 이었다.
- `handoff.md`는 첫 커밋이 끝나기 전에 Bash의 `cat`으로 열었다. 계기는 끝 알림 뒤에 Read로 열라고 했다. 그 파일의
  순서는 밟지 않고 커밋이 끝난 뒤에 적용했다.

## 봇 회차 1

head `46d7141`: CI는 `verify`까지 모두 통과했다(`tools/wait_ci.py`의 줄. `llm`은 건너뜀, `e2e-reference`는 base가 dev라 시험 없이
성공). claude-review는 지적 0건이다(`gh api`로 코멘트를 읽었다). CodeRabbit은 시간당 한도에 걸려 리뷰가 없었다("Next
included review available in 32 minutes", 02:32:58Z). `tools/wait_ci.py`는 한도를 알아보지 못하고 종료 4로 끝났다. 한도가
풀리는 03:05Z 뒤에 다시 요청한다.

## 회고

후보 5개: 승인 3(회차 1, 새 항목 2), 기각 1, 일지에만 1. 넘긴 것은 없다.

- 승인(회차): pytest와 함께 돈 `web-verify`가 메모리 한도로 죽었다. `vitest-worker-cap-ignores-small-machine`의 회차 파일.
- 승인(새 항목, 359의 5회차): 셀프 리뷰 전에 변이 표 전체를 돌려 리뷰 뒤에 다시 돌았다(약 25분, 어림).
  `mutate-full-run-before-review-warned-not-stopped`. 더하는 것의 다섯 번째라 chore 반영 후보이고 이 PR에는 싣지 않는다.
  `tools/hook_report.py`의 뺄 후보는 없었다(창의 앞 26일에 기록이 없어 판정하지 않는다고 찍었다).
- 승인(새 항목, 1회차): "문서가 남아 있다"를 목록의 키로 단언해 지워졌어도 통과했다.
  `presence-assertion-blind-to-soft-delete`.
- 기각: `heredoc` 상한, 맨 `python3`, 체크아웃 밖 `cd`, 파이프 종료 코드. 모두 훅이 그 자리에서 막거나 알렸다.
- 일지에만: 위의 `handoff.md`를 이르게 연 것(해가 없었다).

만료할 항목은 없다(`tools/queue_open_rows.py`).

## 다음

- PR #921의 봇 회차와 병합(이 세션이 이어서 한다. 사용자가 묻지 말고 병합하라고 했다).
- 병합 뒤: 같은 기능의 15(`.scratch/deploy-package/issues/15-release-ships-reference-bundle.md`)가 14에만 막혀 있었다. 16은
  15 뒤의 출시 후보와 사람의 측정이 필요하다.
- 원격의 임시 브랜치 `feature/14-reference-e2e-trial`은 남아 있다(사람이 닫힌 #920 화면에서 지울 수 있다).
- dev를 main에 올리는 출시 PR은 사용자가 보류한 상태 그대로다.
