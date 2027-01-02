# 판을 낼 때 통합 배포의 묶음도 함께 나간다 (deploy-package 티켓 15)

브랜치 `feature/15-release-ships-reference-bundle`(기준 `origin/dev` c535c06), 클라우드 세션. 티켓은 `.scratch/deploy-package/issues/15-release-ships-reference-bundle.md`.

클라우드 세션의 머리말은 `claude/happy-wozniak-wgi9q6` 브랜치를 지정하고 다른 브랜치에는 허락 없이 푸시하지 말라고 한다. 사용자의 지시문이 이 티켓의 브랜치 이름을 직접 들고 PR과 병합까지를 청했으므로, 그것을 이 브랜치에 푸시해도 된다는 허락으로 읽었다.

## 세션을 연 지시문

open-session이 연 꼴이 아니라 사람이 붙여 넣어 연 세션이다(첫 줄이 `다음 작업:`). 앞 세션의 open-session이 이 세션을 열지 않은 까닭은 확인하지 않았다(앞 일지 2027-01-01-1749는 세션을 잇달아 여는 깊이의 상한 8에 닿았다고 적는다. 그 때문일 것으로 짐작한다).

> 다음 작업: .scratch/deploy-package/issues/15-release-ships-reference-bundle.md. 판을 낼 때 통합 배포의 묶음도 함께 나간다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/deploy-package/issues/15-release-ships-reference-bundle.md
> 브랜치: feature/15-release-ships-reference-bundle
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2027-01-01-1749-reference-e2e-operations.md의 "다음"
> 이어받을 상태: PR #921은 dev에 병합됐다(일지의 "다음" 첫 줄은 병합 전에 쓴 것이다). dev를 main에 올리는 출시 PR은 결정표의 조건이 맞지만 사용자가 보류했다("출시는 보류하고 티켓 14"). 출시하지 않았다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지.

## 한 것

- `release.yml`의 `노트와 배포 파일 묶음` 단계가 `tools/release.py reference-bundle`로 통합 배포의 묶음도 짓는다. 이 단계는 Docker Hub 로그인보다 앞이라, 문서 검색 서버의 묶음을 받지 못하거나 해시가 다르면 이미지도 태그도 릴리스도 나가기 전에 멈춘다. 통합 배포 시험은 이 워크플로에서 다시 돌리지 않는다.
- `tools/release_ci.py`의 `required_files`가 `agent-os-reference-<번호>.tar.gz`를 든다. 올리는 단계의 무늬가 두 묶음에 모두 맞으므로, 빠진 것은 이 검사에서만 드러난다.
- `tools/release.py`의 받기 실패 오류 글이 다시 칠 것(같은 명령, 워크플로면 `gh run rerun <실행 번호> --failed`)을 적는다.
- 시험: `test_release_ci.py`(두 묶음 가운데 하나만 빠져도 실패), `test_release_workflow.py`(묶음을 밖에 내기 전에 짓기, 검사가 드는 파일을 모두 올리기, 그 둘을 깨는 사례 셋), `test_release_reference.py`(오류 글). 구현 전에 5개가 빨강인 것을 봤다.
- 문서: `operations.md`의 판 차례·실패 표·남긴 초안 절, 헌법 판 3.4.16(문구 수정이라 patch), `CONTEXT.md`의 **제품 판** 정의, 릴리스 노트의 소개 절과 `features/release-image.md`.
- 티켓 밖의 작은 고침 둘: `operations.md`의 "번호 태그 넷"을 "여섯"으로, `release-image.md`의 "이미지 넷"·"네 컨테이너"를 지금 구성에 맞게 바로잡았다.

## 검사

- 워크플로의 묶음 단계를 이 컨테이너에서 손으로 흉내 냈다(스크래치패드의 스크립트. 노트, 점검 결과, `release.json`은 가짜 파일이다). `bundle`과 `reference-bundle`이 압축 파일 둘을 만들었고(통합 배포의 묶음 166,348바이트, 잠금 파일의 실제 주소에서 받았다), `verify-files`가 종료 0이었으며, 통합 배포의 묶음을 지우면 `release: 받은 아티팩트에 없는 파일: agent-os-reference-0.1.0-rc.99.tar.gz`를 내고 종료 1이었다. 리뷰 반영 전의 코드였고, 워크플로의 명령은 그 뒤로 바뀌지 않았다.
- 이미지 여섯을 `up_real` 프로브의 `build_images(/root/.ccr/ca-bundle.crt)`로 지었다. 이 컨테이너가 나가는 TLS를 가로채기 때문이다.
- 단독 배포 e2e(그 이미지, 이름공간 `agent-os-e2e`, 판 `0.1.0-rc.1`): 42개 통과(2.2분).
- 통합 배포 e2e(`AGENT_OS_REFERENCE_NAMESPACE=agent-os-e2e`, `VERSION=0.1.0-rc.1`, `CA_BUNDLE=/root/.ccr/ca-bundle.crt`): 12개 통과(4.1분). 끝난 뒤 `docker ps -a`와 `docker volume ls -q`가 빈 출력이었다. 두 e2e는 셀프 리뷰를 반영하는 동안 돌았고, 그동안 고친 `tools/release.py`의 글(독스트링과 오류 글)은 두 e2e가 밟는 길의 동작을 바꾸지 않는다.
- 변이 표 `release_reference_mutations.toml`: 리뷰 반영 뒤 "변이 4 모두 기대대로".
- 린트와 타입체크: 리뷰 반영 뒤 `ruff check`, `ruff format --check`, `pyright` 모두 통과.
- 첫 커밋 시도는 pre-commit의 `web-verify`에서 실패했다(pytest와 나머지 여덟 검사는 통과). 실패는 `Conversation.stories.tsx`의 `Scroll Up While Writing` 하나(`expected false to be true`)와 `Composer.stories.tsx`의 브라우저 연결 끊김이었고, 같은 때 커널이 메모리 부족으로 프로세스를 죽였다는 알림이 왔다. 이 변경은 `web/`을 고치지 않았다. 두 파일만 따로 돌리자 30개가 모두 통과했다. 부하에서만 나는 실패로 짐작한다.

## 셀프 리뷰

고정점 `c535c06`, 커밋 0개, 파일 11개와 미추적 2개. 표준 축은 sonnet·high, 명세 축은 본 세션의 모델. 두 축 모두 Critical·Major는 0건이었다.

표준 축(Minor 4, Nit 5)과 판정:

1. 새 저장소 상태 시험에 위반을 잡는 짝이 없다(`.claude/rules/tests.md`). **고쳤다**: 판정을 함수 둘로 뽑고 `…_잡는다` 시험 셋을 더했다.
2. 변이 "이미지를 올린 뒤에 짓는다"가 순서 단언에 닿지 않는다. **고쳤다**: "Docker Hub 로그인 뒤에 짓는다"로 바꿔 단계 순서만 바꾼다.
3. "배포 묶음 둘"은 용어집에 없는 이름이다. **고쳤다**: "배포 파일 묶음"과 "통합 배포의 묶음"으로 썼다.
4. `operations.md`가 404를 저장소 안 원인으로 단정한다. **고쳤다**: 릴리스를 보고 잠금 파일인지 저쪽 릴리스인지 가른다.
5. 오류 글의 `--rag-engine-bundle`은 워크플로에서 쓸 수 없다. **고쳤다**: "손으로 칠 때는"을 붙였다.
6. `release.yml` 머리 주석의 CI 설명이 틀리게 읽힌다. **고쳤다**.
7. `release.py` 독스트링 "진짜 주소는 손으로 친다"가 낡았다. **고쳤다**.
8. 앞 커밋이 남긴 초안을 새 도구로 대면 멈춘다. **고쳤다**: 실패한 실행의 커밋을 체크아웃해 친다고 적었다. 지금 남은 초안은 없다(`gh api`의 릴리스 목록에서 초안 0개).
9. 이름 `agent-os-reference-<번호>`가 짓는 쪽과 검사에 따로 있다. **남겼다**: 검사의 목록이 짓는 쪽의 이름을 가져다 쓰면 이름이 바뀔 때 검사가 따라가 어긋남을 못 본다. 단독 배포의 묶음도 같은 모양이다.

명세 축(Minor 3, Nit 1)과 판정:

1. `features/release-image.md`가 단독 배포의 묶음만 든다(같은 글의 "이미지 넷"도 낡았다). **고쳤다**.
2. 남긴 초안 절의 `verify-files`(표준 8과 같다). **고쳤다**.
3. `operations.md`의 "배포 파일 묶음 둘"과 `CONTEXT.md` **제품 판** 정의. **고쳤다**.
4. `release.py` 독스트링(표준 7과 같다). **고쳤다**.

반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장):

- `release.yml`: "통합 배포 시험은 여기서 다시 돌리지 않는다. main 으로 가는 PR 과 main 푸시의 ci.yml 이 돈다(main 푸시의 것은 판 내기와 나란히 돌아 판을 막지 않는다)."
- `release.py`: "진짜 주소에서 받는 것은 이 시험이 아니라 판을 내는 워크플로와 통합 배포 시험과 손으로 친 실행이 본다."
- `operations.md`: "잠금 파일의 주소나 해시가 틀렸으면 안이고, 그 릴리스가 지워졌거나 비공개가 됐거나 자산이 바뀐 것이면 밖이라 되살린 뒤 다시 돌린다"
- `operations.md`: "이 목록과 아래 `verify-files`는 실패한 실행의 커밋 것을 쓴다(그 커밋을 체크아웃해 친다). 그 뒤에 늘어난 자산은 그 실행의 아티팩트에 없기 때문이다."
- `release-image.md`: "프록시와 앱 컨테이너들이 함께 뜬다."

## 인계 시점의 상태 (`커밋 뒤`)

이 세션의 지금 제목은 `feature/15-release-ships-reference-bundle`이다. 컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `커밋 뒤` 경계에 와서 새 세션에 넘긴다. 사용자가 이 세션에서 지시문 말고 따로 친 말은 없고, 답을 기다리는 질문도 없다. 이 세션은 사용자의 PC에 붙어 있지 않았다.

- 첫 코드 커밋은 `60a32e1`이다. 그 커밋의 pre-commit에서 `web-verify`와 `pytest`를 포함한 검사가 통과했다.
- 남은 일:
  1. 티켓 15를 닫는다(`Status: done`, 체크박스). "검증 명령" 칸은 위 pre-commit 결과와 두 배포 e2e 결과로 표시할 수 있다. 실제 릴리스 자산의 올림은 다음 출시 후보에서 보고 티켓 16에 적는다고 남긴다. `uv run python tools/plan_table.py`를 돌려 `.scratch/plan.md`를 같은 커밋에 싣는다.
  2. PR 직전 리뷰(CodeRabbit CLI가 없으면 `bug-perf-review`와 `/security-review`). 셀프 리뷰 절의 "밀 주장"을 브리프에 싣는다.
  3. 리뷰를 반영해 커밋한 뒤 변이 표 `release_reference_mutations.toml`을 한 번 전부 다시 돌린다.
  4. PR(base `dev`), 봇 회차, CI, 병합, 회고. dev를 main에 올리는 출시는 하지 않는다.
- 병합은 사용자에게 먼저 묻는다(클라우드 인계 절차의 규칙이다. 사용자의 지시문은 "PR과 병합까지"였다).
- 헌법 문구가 바뀌었다(`operations.md`, 판 3.4.16). PR 본문에 적는다.
- 배포 e2e를 다시 돌려야 하면 이 컨테이너의 이미지가 새 컨테이너에는 없다. `up_real` 프로브의 `build_images(/root/.ccr/ca-bundle.crt)`로 여섯을 짓고 `AGENT_OS_STANDALONE_NAMESPACE`·`VERSION`, `AGENT_OS_REFERENCE_NAMESPACE`·`VERSION`·`CA_BUNDLE`을 준다.
- 회고 후보: `web-verify`의 스토리 시험이 pytest와 함께 도는 부하에서 실패했다(위 검사 절). 메모리 부족 알림이 함께 왔다.
- 인계 때의 푸시는 `PUSH_BEHIND_OK=1`로 했다. 푸시 훅이 `origin/dev`보다 1커밋(`1974609`, #922) 뒤처졌다고 막았고, 열린 PR이 없어 이 푸시는 CI를 돌리지 않는다(`ci.yml`의 `push`는 main과 dev뿐이다). **PR을 열기 전에** `git merge origin/dev`로 합치고 `uv run python tools/run_checks.py`, ruff 둘, `uv run python tools/sibling_overlap.py`를 지난다.
- 위 `web-verify` 실패는 #922가 dev에 남긴 대기열 항목 `storybook-browser-connection-drops-precommit`과 같은 종류로 보인다(파일 이름만 봤다). 회고에서 회차로 센다.

## PR 직전 리뷰 (인계받은 세션)

새 세션이 이어받아 `origin/dev`(`1974609`)를 합치고 티켓 15를 닫았다(`9a14b57`). CodeRabbit CLI는 이 컨테이너에 없어 대체 둘을 돌렸다.

보안(`/security-review`): 탐색 서브에이전트가 코드를 읽고(실행하지 않았다) 보고할 HIGH·MEDIUM 취약점이 없다고 돌려줬다. 지적이 없어 오탐 거르기는 돌리지 않았다. 서브에이전트가 읽었다고 적은 것은 `release.yml`(새 명령이 든 단계의 env에 비밀 값이 없고 Docker Hub 로그인보다 앞이다), `tools/release.py`의 해시 대조와 압축 옮기기, `tools/release_ci.py`의 필수 파일 목록이다.

버그·성능(`bug-perf-review` 서브에이전트, 코드를 읽었고 시험과 Docker는 띄우지 않았다고 적었다): 코드의 Critical·Major 0건, Minor 2건, 셀프 리뷰가 새로 쓴 사실 문장 다섯은 모두 코드와 맞는다고 돌려줬다.

1. `docs/release-notes/intro/0.1.0.md`의 소개가 이미지 넷만 든다(이 브랜치 전부터 있던 문구). 유효. **고쳤다**: 위젯 관리 서버와 위젯 관리 화면을 더했다.
2. `tools/release.py`의 404 안내가 잠금 파일의 주소만 보라고 한다. 릴리스가 지워졌거나 비공개여도 404다. 유효. **고쳤다**: 그 GitHub 릴리스도 보라고 적었다.

이어받은 세션의 검사(리뷰 반영 전의 `9a14b57`, `uv run python tools/run_checks.py`): `pytest`와 여덟 검사는 통과했고 `web-verify`는 chromium 페이지 충돌(`The chromium page crashed`, 같은 때 커널의 메모리 부족 알림)로 실패했다. 바로 뒤에 `pnpm -C web verify`만 돌리자 시험 파일 342개, 시험 6478개가 통과하고 종료 0이었다. 이때도 메모리 부족 알림은 한 번 왔다. 앞 세션의 첫 커밋에 이어 두 번째다.

`9a14b57` 뒤의 반영 커밋 `62ac5a0`은 `VITEST_MAX_WORKERS=2`를 준 pre-commit이 `web-verify`와 `pytest`까지 통과했다(커밋 출력에서 봤다). 반영 뒤 변이 표 `release_reference_mutations.toml`은 "변이 4 모두 기대대로"였다.

## 세션을 연 지시문 (이어받은 세션)

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/15-release-ships-reference-bundle.md
>
> 다음 작업: .scratch/deploy-package/issues/15-release-ships-reference-bundle.md. 판을 낼 때 통합 배포의 묶음도 함께 나간다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/15-release-ships-reference-bundle, git switch feature/15-release-ships-reference-bundle, git merge --ff-only origin/feature/15-release-ships-reference-bundle를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/15-release-ships-reference-bundle.md
> 브랜치: feature/15-release-ships-reference-bundle
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2027-01-02-0322-release-ships-reference-bundle.md의 "인계 시점의 상태"와 "셀프 리뷰"
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰와 그 반영, 배포 e2e 둘, 코드 커밋, 푸시까지 했다. 구현을 다시 하지 않고 일지의 "남은 일"부터 한다. 이 브랜치는 origin/dev보다 1커밋 뒤처진 채 푸시했고 열린 PR은 없다. docs/journal/2027-01-02-0322-release-ships-reference-bundle.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다. dev를 main에 올리는 출시는 하지 않는다(사용자가 보류했다)

## 회고

후보 8개: 승인(회차로 셈) 3, 기각 5, 넘김 0. 이 세션에서 반영한 것은 없다.

승인:

1. pytest와 함께 돈 `web-verify`가 메모리 부족으로 빨간 일 두 번(앞 세션의 첫 커밋, 이어받은 세션의 `run_checks`). 열린 `vitest-worker-cap-ignores-small-machine`에 2회를 더해 8회차. 앞 세션의 실패에는 `storybook-browser-connection-drops-precommit`과 같은 모양도 있었지만 메모리 부족 알림이 함께 와 이 항목 하나로만 셌다.
2. 옛 표현(이미지 넷)이 살아 있는 문서에 남아 리뷰가 잡았다(`CLAUDE.md` 작업 규약 4). `0420`에 1회를 더해 40회차.
3. 입력이 없는 `cat >`이 2분 멈추고 빈 파일 `/x`를 남겼다. 새 항목 `bash-redirect-without-input-hangs`, 1회차. `/x`는 남아 있다(삭제를 안전 검사가 거절했고 우회하지 않았다).

기각: 판정 명령을 파이프로 친 것(훅이 알렸다), 맨 `python3`와 하위 폴더 `cd`(훅이 막았다), 큰 명령 출력(훅이 알렸다), `rm` 거부(안전 검사가 막았다), 404 안내의 빠진 원인(리뷰가 제 몫을 했다).

만료: `uv run python tools/queue_open_rows.py`의 "만료할 항목"은 없음이었다.

## 다음

- 이 브랜치: PR(base `dev`), 봇 회차, CI, 병합. 병합은 사용자에게 먼저 묻는다. 로컬 모델 시험의 범위 경로는 고치지 않았다.
- 병합 뒤: 티켓 16은 15가 든 출시 후보의 릴리스 자산을 재는 일이라, 사용자가 보류한 출시(dev→main)가 먼저다. 다음 작업은 next-session의 결정표로 고른다(회차 5 이상인 열린 대기열 항목이 있다).

## 인계 시점의 상태 (`PR 연 뒤`)

이 세션의 지금 제목은 `feature/15-release-ships-reference-bundle`이다. PR #923(base `dev`)을 연 뒤 컨텍스트가 인계 문턱(20만 토큰)을 넘었다는 계기가 와서 새 세션에 넘긴다. 사용자가 이 세션에서 지시문 말고 따로 친 말은 없고, 답을 기다리는 질문도 없다. 이 세션은 사용자의 PC에 붙어 있지 않았다.

- 남은 일: `next-session` `merge.md` 2(봇 회차)부터. 첫 `@coderabbitai review` 코멘트는 아직 남기지 않았다. PR 구독과 CI 대기도 띄우지 않았다.
- 병합은 사용자에게 먼저 묻는다. 로컬 모델 시험의 범위 경로는 고치지 않았다.
- 회고는 이 일지의 `## 회고`에서 끝났고 "다음"도 적었다. 봇 회차에 고칠 것이 없으면 일지를 따로 푸시하지 않아도 된다.
- dev를 main에 올리는 출시는 하지 않는다(사용자가 보류했다).
