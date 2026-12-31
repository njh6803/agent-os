# 일지: 통합 배포의 묶음을 명령 하나로 짓는다 (deploy-package 11)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 이 일지를 쓰는 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/11-build-reference-bundle.md
>
> 다음 작업: .scratch/deploy-package/issues/11-build-reference-bundle.md. 통합 배포의 묶음을 명령 하나로 짓는다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/11-build-reference-bundle.md
> 브랜치: feature/11-build-reference-bundle
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/deploy-package/issues/03-start-both-bundles-joined.md
> 이어받을 상태: 없음. 참고로 dev를 main에 올리는 출시 PR은 이 지시문을 낸 세션이 사용자에게 열지 묻는 중이다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

인계로 연 세션의 첫 메시지(앞 세션이 `create_session`으로 보낸 지시문이고, 앱은 사용자 입력이 아니라고 표시했다). 이 때까지 사용자가 직접 친 말은 없다.

> 다음 작업: .scratch/deploy-package/issues/11-build-reference-bundle.md. 통합 배포의 묶음을 명령 하나로 짓는다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/11-build-reference-bundle, git switch feature/11-build-reference-bundle, git merge --ff-only origin/feature/11-build-reference-bundle를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/11-build-reference-bundle.md
> 브랜치: feature/11-build-reference-bundle
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0130-build-reference-bundle.md의 "인계" 절과 "다른 세션이 알려 온 것" 절
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰 반영, 커밋, 푸시까지 했고 PR은 없다. 남은 것은 티켓 done 처리, origin/dev 합치기, PR, CI와 봇 리뷰, 병합 전 질문, 회고다. 병합은 사용자에게 먼저 묻는다. 사용자의 PC 세션이 맡는다고 알려 와 다음 작업으로 열지 않는 것 둘(두 PR이 dev에 병합되면 끝): pilot-release 티켓 01(feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py), 대기열 run-checks-out-of-memory-with-parallel-sessions(chore/run-checks-share-memory, tools/run_checks.py와 "어디로"가 그 파일인 다른 항목). 새 세션을 열거나 넘길 때는 이 내용을 지시문에 옮긴다. 일지는 docs/journal/2026-12-31-0130-build-reference-bundle.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

PR을 연 뒤의 인계로 연 셋째 세션의 첫 메시지(역시 앱이 사용자 입력이 아니라고 표시했다).

> 다음 작업: .scratch/deploy-package/issues/11-build-reference-bundle.md. 통합 배포의 묶음을 명령 하나로 짓는다(PR #867의 반영과 병합)
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/11-build-reference-bundle, git switch feature/11-build-reference-bundle, git merge --ff-only origin/feature/11-build-reference-bundle를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/11-build-reference-bundle.md
> 브랜치: feature/11-build-reference-bundle
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0130-build-reference-bundle.md의 "둘째 인계 (PR 연 뒤)" 절과 "다른 세션이 알려 온 것" 절
> 이어받을 상태: 인계: PR 연 뒤. 구현, 커밋, PR #867(base dev)까지 끝났고 티켓은 done이다. 구현을 다시 하지 않는다. next-session merge.md를 Read로 열어 2(봇 회차)부터 한다. 첫 @coderabbitai review 코멘트도 아직 남기지 않았다. 병합 전에 회고와 일지 "다음"을 싣고, 병합은 사용자에게 먼저 묻는다. 사용자의 PC 세션이 맡는다고 알려 와 다음 작업으로 열지 않는 것 둘(두 PR이 dev에 병합되면 끝): pilot-release 티켓 01(feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py), 대기열 run-checks-out-of-memory-with-parallel-sessions(chore/run-checks-share-memory, tools/run_checks.py와 "어디로"가 그 파일인 다른 항목). 새 세션을 열거나 넘길 때는 이 내용을 지시문에 옮긴다. 일지는 docs/journal/2026-12-31-0130-build-reference-bundle.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `tools/release.py`에 하위 명령 `reference-bundle`을 더했다. 시험은 새 파일 `tests/tools/test_release_reference.py`다.
- 잇는 파일의 이름은 명세에 없어 `join/agent-os.yaml`과 `join/rag-engine.yaml`로 정했다(`join_shape` 프로브가 쓴 꼴이다). 명세 "묶음의 배치" 표와 티켓 03 끝의 메모에 적었다. 티켓 03을 맡은 세션에는 `send_message`로 알리려 했으나 `elevated_session_untrusted_device`로 거부됐다. 그 세션이 PC의 폴더를 붙이려던 세션이라서다. 최종 보고에서 사용자에게 전할 글을 적는다.
- 단독 배포의 묶음이 달라지지 않은 것은 `origin/dev`의 `tools/release.py`와 지금 것으로 같은 번호의 묶음을 지어 sha256이 같은 것(`0d48e8b3…`)으로 봤다.
- 잠금 파일의 진짜 주소에서 받는 길은 빠진 파일을 차린 사본에서 쳤다. 나온 `rag-engine/`의 이름과 내용이 받은 묶음과 같았다. 이 컨테이너는 프록시가 GitHub 요청에 인증을 넣으므로 로그인 없이 받아진다는 증거는 아니다.
- 저장소 그대로에서 명령을 치면 빠진 파일 넷(`manage.sh`, `join/agent-os.yaml`, `join/rag-engine.yaml`, `README.md`)의 이름을 찍고 1로 끝난다.

## 셀프 리뷰

`code-review`를 커밋 전 작업 트리(기점 `ad14b4da`, 수정 다섯과 미추적 둘)에 두 서브에이전트로 돌렸다. Critical과 Major는 없었다.

표준 축에서 고친 것:

- (Minor) 거절 시험이 오류의 머리만 봐, 해시 조건을 늘 거부로 바꿔도 초록이었다. 사례마다 거절의 까닭을 단언한다.
- (Minor) 변이 표의 머리가 안전장치마다 변이가 있는 것처럼 적었다. 표에 든 것만이라고 고치고, 시험도 없던 "담을 파일의 폴더가 링크" 갈래에 시험과 변이를 더했다.
- (Minor) 변이 여섯의 표지 `Captured stdout call`을, 묶음이 지어졌을 때만 찍히는 `/out/agent-os-reference-`로 바꿨다.
- (Minor) 상위 폴더 이름을 모으는 세 모양을 `_parents` 하나로 모으고, 통합 배포의 파일 모으기를 `_reference_files`로 뺐다.
- (Nit) `main`의 `OSError` 주석, `read_lock`의 "`#` 주석", 잠금 파일에도 자리 표지를 채우던 것(이제 사본 그대로 담는다. 명세 표가 "사본"이라고 적는다. 명세 축도 같은 곳을 짚었다), 티켓에서 변이 표를 가리키는 줄.

명세 축(Nit 둘)은 위 두 줄(잠금 파일의 채우기, 변이 표의 머리)에 들었다. 통합 배포의 파일에 자리 표지를 채우는 것 자체는 `bundle`과 같은 규칙이라 두었다.

남긴 것: (Nit) 폴더 이름과 파일 내용의 쌍을 타입으로 묶는 것. `_collect`와 `_pack`이 이미 쓰는 꼴이라 이 티켓에서 바꾸지 않는다.

PR 직전 리뷰에 밀 주장(반영하며 새로 쓴 문장):

- "잠금 파일은 사본이라 그대로 담고, 나머지는 자리 표지를 채운다."
- "표에 든 안전장치의 코드를 빼고 빨강을 본다. 잠금 파일의 판·해시 꼴, 읽기와 받기 오류를 감싸는 곳처럼 표에 없는 것은 시험만 있고 변이로 재지 않았다."

## PR 직전 리뷰

인계로 연 세션이 돌았다. CodeRabbit CLI가 이 컨테이너에 없어 대체 둘(내장 `/security-review`, `bug-perf-review` 서브에이전트)로 갈음한다. `/security-review` 전에 이 클론의 `origin/HEAD`가 없어 `git remote set-head origin dev`를 쳤다.

- `/security-review`(범위 `origin/dev...`): High·Medium 지적이 없다. 확인 서브태스크 하나의 정적 리뷰이고 공격 입력은 돌리지 않았다.
- `bug-perf-review`(기점 `2f638092`): Critical·Major는 없고 Minor 셋이 모두 유효였다. 셋 다 값이 작아 PR 전에 고친다. 아래 "보고"는 리뷰가 함수를 불러 본 것이다.
  1. 변이 표 머리와 위 "밀 주장" 둘째의 "시험만 있고 변이로 재지 않았다"가 틀렸다. 감싸는 예외 일부(`UnicodeDecodeError`, `http.client.HTTPException`, 잘린 압축의 갈래)는 시험도 없었다(보고).
  2. "잠금 파일은 사본을 담는다" 시험의 잠금 파일에 자리 표지가 없어 사본과 채운 것을 가르지 못했다(보고).
  3. 꼴이 깨진 잠금 주소는 `release:` 오류 대신 트레이스백이 났다(보고: `https://[x`는 `ValueError`, 한글 경로는 `UnicodeEncodeError`).

셋 다 고쳤고 남긴 것은 없다. 1은 세 입력의 시험(cp949 잠금 파일, `IncompleteRead`, 앞 20바이트만 남은 압축)을 더하고 변이 표 머리를 고쳤다. 2는 시험의 잠금 파일 주석에 자리 표지를 넣었다. 3은 `_download`가 `ValueError`도 감싼다. 3의 시험은 고치기 전에 `ValueError: Invalid IPv6 URL`로 빨갰다(`uv run pytest -q tests/tools/test_release_reference.py`, 1 failed 39 passed). 변이 다섯을 더한 표 열다섯은 `tools/mutate.py`에서 모두 기대대로였다.

## 검사

- 반영 뒤 ruff 둘, 고친 두 파일의 pyright, `lint-imports`(반영 전), 판 내기 시험(`test_release_reference.py`, `test_release.py`, `test_release_ci.py`) 205개가 지났다.
- 변이 표 열 개가 모두 기대대로였다.
- 단독 배포 e2e는 42개가 모두 통과했다(3.6분). 첫 실행은 이미지 안의 `uv sync`가 `invalid peer certificate: UnknownIssuer`로 실패했다(대기열 `standalone-e2e-cloud-build-needs-proxy-ca`에 적힌 일이 한 번 더 났다. 회고에서 셀 것). 둘째 실행은 `PATH` 앞에 스크래치패드의 `docker` 대리 스크립트를 두었다. 그 스크립트는 `build`일 때만 각 `FROM` 뒤에 프록시 인증서를 더한 임시 Dockerfile로 짓는다. 저장소의 Dockerfile은 고치지 않았다. 그래서 이 통과는 커밋한 Dockerfile 그대로의 이미지가 아니다. 그 실행은 셀프 리뷰를 반영하기 전에 시작했고, 반영 뒤에 단독 배포의 묶음이 바이트까지 같은 것을 다시 봤다.
- 커밋 `fc738698`의 pre-commit이 모두 지났다. `canary specs`와 `constitution version`은 볼 파일이 없어 `Skipped`였다.
- `origin/dev`(`a1e17611`, pilot-release 03)를 합친 `10733de5`에서 `ruff check`, `ruff format --check`, `tools/run_checks.py`(열 항목)가 지났고 `tools/sibling_overlap.py`는 번호 겹침 없음이었다(명령의 출력).
- 인계로 연 세션: 티켓을 done으로 닫은 `a822f740` 뒤, 리뷰 반영 커밋 `eef574b5`의 pre-commit이 모두 지났다(pytest와 web-verify 포함. `canary specs`, `constitution version`, `probe citations`는 볼 파일이 없어 `Skipped`였다).
- `origin/dev`(`02fefee4`)를 합친 `9ef6461e`에서 `ruff check`, `ruff format --check`, `pyright`, `lint-imports`, 판 내기·시작 훅·기준 브랜치 시험 306개가 지났다(명령의 출력). 이 합친 판의 전체 pytest와 web 검사는 손으로 돌리지 않았고 PR의 CI가 본다. 그 전에 `dev`(`2f638092`)를 합친 판에 띄운 `tools/run_checks.py`는 리뷰 지적을 고치려고 pytest가 끝나기 전에 멈췄다.
- 이 세션은 단계 경계 `커밋 뒤`에서 인계 계기를 다시 받았으나, 같은 경계를 넘겨받은 세션이라 넘기지 않았다(`handoff.md` 1).

## 둘째 인계 (PR 연 뒤)

PR #867(base `dev`)을 연 직후 세션 컨텍스트가 문턱을 넘어 넘긴다. 이 세션의 제목은 넘기기 전까지 `feature/11-build-reference-bundle`이었다.

남은 단계:

1. `next-session` `merge.md` 2(봇 회차). 첫 `@coderabbitai review` 코멘트는 아직 남기지 않았다.
2. 단계를 닫는 회고(`retro`)와 일지 "다음". 셀 것은 대기열 `standalone-e2e-cloud-build-needs-proxy-ca`의 회차다.
3. 병합은 사용자에게 먼저 묻는다.

사용자에게 물어 둔 질문은 없다. 아래 "다른 세션이 알려 온 것"의 두 작업은 다음 작업으로 열지 않는다. 첫 인계 절에 적힌 세션 ID(`session_01HXNnb7nkfCrpfbryGKCf9H`)에, 일이 끝나거나 막히면 `send_message`로 결과를 한 번 짧게 알린다. 티켓 03 세션에 전하지 못한 글(첫 인계 절 끝)은 티켓 03의 메모에 같은 이름이 적혀 있고, 사용자에게도 마지막 보고에서 전한다.

## 다른 세션이 알려 온 것

작업 도중 클라우드의 중재 세션이 보낸 글이다(사용자가 친 말이 아니다). 사용자의 PC 세션이 두 작업을 하고 있으니 다음 작업으로 열지 말라는 것이다. 두 PR이 dev에 병합되면 끝난다.

- `.scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md`(브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`, `tools/llm_local.py`)
- 대기열 `run-checks-out-of-memory-with-parallel-sessions`(브랜치 `chore/run-checks-share-memory`, `tools/run_checks.py`. "어디로"가 이 파일인 다른 대기열 항목도 뺀다)

## 인계

`커밋 뒤` 경계에서 세션 컨텍스트가 문턱을 넘어 넘긴다. 이 세션의 제목은 넘기기 전까지 `feature/11-build-reference-bundle`이었다. 열린 PR은 아직 없다.

남은 단계:

1. 티켓 11의 "검증 명령이 모두 초록이다" 칸을 표시하고 `Status:`를 `done`으로 바꾼 뒤 `uv run python tools/plan_table.py`를 돌려 커밋한다. 이 기능에는 열린 티켓이 남으므로 끝 줄과 기능 단락은 없다.
2. `origin/dev`를 다시 합쳐 검증한 뒤 PR을 연다(base는 `dev`). 고친 것은 `tools/`, `tests/`, `.scratch/`, `docs/`뿐이라 제품 변경이 아니고, 제목에 느낌표를 붙이지 않는다.
3. CI와 봇 리뷰를 본다(`next-session` `merge.md` 2).
4. 병합은 사용자에게 먼저 묻는다.
5. 단계를 닫을 때 회고(`retro`)를 돈다. 셀 것 하나는 대기열 `standalone-e2e-cloud-build-needs-proxy-ca`의 회차다.

사용자에게 물어 둔 질문은 없다. 이 세션은 사용자의 PC에 붙어 있지 않았다. 단독 배포 e2e에 쓴 `docker` 대리 스크립트는 이 컨테이너의 스크래치패드에만 있고, 하는 일은 위 "검사"에 적었다.

티켓 03 세션에 보내려다 거부된 글(사용자에게 전할 것): 잇는 파일의 이름은 `deploy/reference/join/agent-os.yaml`과 `deploy/reference/join/rag-engine.yaml`, 관리 명령은 `deploy/reference/manage.sh`다. `tools/release.py`의 `REFERENCE_FILES`가 이 이름을 찾는다.

이 세션을 연 세션의 ID는 `session_01HXNnb7nkfCrpfbryGKCf9H`다. 일이 끝나거나 막히면 그 세션에 `send_message`로 결과를 한 번 짧게 알린다.

푸시할 때 `origin/dev`가 answer-eval 14(#863)로 1커밋 더 앞서 있었다. PR이 없는 브랜치 푸시는 CI를 돌리지 않으므로(`ci.yml`의 `on:`을 읽었다) `PUSH_BEHIND_OK=1`로 뒤처진 채 푸시했다. 그 커밋과 겹치는 파일은 없다(`git diff --stat HEAD...origin/dev`를 손으로 봤다).

## 봇 회차

셋째 세션이 돌았다. 아래의 리뷰 내용은 `gh api`로 PR #867의 코멘트를 읽은 것이다.

- claude-review는 코멘트 둘을 남겼고 둘 다 Critical·Major가 없었다. 첫 코멘트는 Nit 둘이고 둘째 코멘트는 첫 Nit을 되풀이했다.
  1. `_run_command`의 마지막 갈래가 이름 없이 `reference-bundle`로 흘러간다는 지적은 고쳤다. 갈래를 이름으로 가르고, 갈래가 없는 하위 명령은 `AssertionError`를 낸다. argparse가 모르는 명령을 먼저 거르므로 이 줄에 닿는 시험은 두지 않았다(코드를 읽었다).
  2. `build_reference_bundle`이 길다는 지적은 보류했다. 리뷰도 지금은 읽힌다고 적었다. 보류 이유는 PR 코멘트에 남긴다.
- 고친 뒤 판 내기 시험 셋(209개)이 통과했고, ruff 둘과 `tools/release.py`의 pyright가 지났다. 변이 표는 `tools/mutate.py --check`가 15개의 원문을 찾았다(명령의 출력).
- CodeRabbit의 요약 코멘트는 별 10개 미만 저장소라 자동 리뷰를 하지 않는다고 적었다. 이 절을 실은 커밋을 푸시한 뒤에 `@coderabbitai review`로 요청한다. 그 결과는 지적이 있으면 반영 커밋에, 없으면 PR에 남는다.
- 푸시 뒤의 `@coderabbitai review`는 CodeRabbit의 무료 리뷰 한도에 걸려 리뷰가 없었다(요약 코멘트를 `gh api`로 읽었다). claude-review의 셋째 코멘트는 "지적 없음"이었다.
- 기다리는 동안 `dev`에 #865가 병합되어 대기열 파일 하나가 충돌했고, 두 회차를 모두 남겨 풀었다.
- 로컬 모델 시험은 돌리지 않는다. 바꾼 경로가 `docs/constitution/operations.md`의 병합 조건 범위에 들지 않는다(그 문서를 읽었다).

## 회고

후보 여섯을 냈다. 승인(회차) 넷, 기각 둘, 넘김 없음이다. 이 세션에서 반영하는 것은 없다.

| 후보 | 판정 | 근거 | 간 자리 |
|---|---|---|---|
| 클라우드에서 `gh pr checks`가 HTTP 403으로 막혀 `gh api` 명령을 새로 지었다(명령의 출력) | 승인(회차) | 열린 항목이 이미 처방한 사건이다 | 대기열 `skills-call-gh-pr-blocked-in-cloud` 19회차 |
| 단독 배포 e2e의 첫 실행이 이미지 안의 `uv sync`에서 인증서 오류로 실패했다(위 "검사" 절) | 승인(회차) | 열린 항목이 이미 처방한 사건이다 | 대기열 `standalone-e2e-cloud-build-needs-proxy-ca` 9회차 |
| 셀프 리뷰를 반영하며 새로 쓴 "표에 없는 것은 시험만 있다"는 닫힌 문장이 틀려 PR 직전 리뷰가 반례를 냈다(위 "PR 직전 리뷰" 절) | 승인(회차) | 열린 항목이 이미 처방한 꼴이다 | 대기열 `review-fix-writes-new-closed-claim` 4회차 |
| 클론에 `origin/HEAD`가 없어 `/security-review` 앞에 손으로 세웠다(위 "PR 직전 리뷰" 절) | 기각 | 시작 훅이 이미 고쳤고(#861) 두 항목은 닫혀 있다 | 일지에만 |
| 티켓 03 세션에 보낸 `send_message`가 거부됐다(위 "한 일" 절) | 기각 | 상대 세션이 PC의 폴더를 붙이려던 세션이라 앱이 막은 것이고, 전할 이름은 티켓 03의 메모에 있다 | 일지에만 |
| 새 세션을 열 깊이가 모자란 세션(`get_session`의 `depth` 7, `limit` 8)에 커밋 자리에서 인계 계기가 왔다. `handoff.md`의 클라우드 갈래대로 넘기지 않았다 | 승인(회차) | 열린 항목이 이미 처방한 사건이다 | 대기열 `handoff-trigger-repeats-at-depth-limit` 7회차 |

만료할 항목은 없었다(`tools/queue_open_rows.py`의 출력).

## 다음

- PR #867은 CI와 봇 리뷰가 초록이면 사용자에게 물은 뒤 병합한다.
- deploy-package에서 이 병합으로 새로 풀리는 티켓은 없다. 티켓 12는 05·06·08·09·10을 기다리고, 03이 병합되면 04·07·10이 풀린다(티켓의 `Blocked by` 줄을 읽었다). 원격에 `feature/03-start-both-bundles-joined` 브랜치가 있어 다른 세션이 하는 중으로 본다(어림).
- 열지 않는 작업 둘은 위 "다른 세션이 알려 온 것"에 있다.
