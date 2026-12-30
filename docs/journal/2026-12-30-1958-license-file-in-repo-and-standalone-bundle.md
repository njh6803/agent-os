# 일지: 저장소와 단독 배포의 묶음에 라이선스 파일을 둔다 (pilot-release 02)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/02-license-file-in-repo-and-standalone-bundle.md
>
> 다음 작업: .scratch/pilot-release/issues/02-license-file-in-repo-and-standalone-bundle.md. 저장소와 단독 배포의 묶음에 라이선스 파일을 둔다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 1.
> 시작 프롬프트: /implement .scratch/pilot-release/issues/02-license-file-in-repo-and-standalone-bundle.md
> 브랜치: feature/02-license-file-in-repo-and-standalone-bundle
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/pilot-release/issues/04-ai-notice-prefilled-for-new-site.md, .scratch/pilot-release/issues/05-release-steps-check-record-and-approval.md, .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

이 세션의 제목은 `feature/02-license-file-in-repo-and-standalone-bundle`이다.

PR을 연 뒤에 다른 세션(사용자의 PC에서 rag-engine과 agent-os의 클라우드 세션을 중재하는 세션)이 사용자의 말을 옮겨 보냈다. 사용자가 이 세션에 직접 친 말은 아니다. 옮겨진 말은 아래와 같다.

> "rag-engine, agent-os 전체 클라우드 세션을 중재해줘. 병합을 묻지 말고 진행하도록 하라고 하고 새로 열리는 세션도 마찬가지로. 병합 후에는 다음 작업할 작업을 새 세션으로 열도록 해줘."
> "로컬 모델이나 llm을 돌리거나 GPU 서버도 모두 승인할게."

병합 조건은 그대로 두었다. 조건이 차면 묻지 않고 병합하는 것은 `next-session` `merge.md`의 규칙과 같다. 이 세션은 `lineage` 깊이 한도라 새 세션을 열 수 없고, 중재 세션에 답을 보내는 길도 막혔다(`SendMessage`는 HTTP 401, `send_message`는 사용자의 승인이 필요하다는 거절). 그 승인은 청하지 않았다.

## 한 일

- `LICENSE`와 `deploy/standalone/LICENSE`를 만들었다. 글은 명세 "라이선스 파일"의 코드 블록을 스크립트로 뽑아 썼다.
- `.claude/skills/LICENSE-mattpocock-skills.txt`에 원본 저장소 커밋 `558baad362af1352fb24c7998d758ba15ed8d581`의 `LICENSE`와 옮겨 온 스킬 열셋의 이름을 적었다. 열둘은 `skills-lock.json`이고 `grill-me`는 원본의 `skills/productivity/grill-me/SKILL.md`와 글이 같아 넣었다.
- 루트 `README.md`와 단독 배포 안내 2절에 한 줄씩 더했다.
- `tests/tools/test_license_files.py`를 더하고 `tests/tools/test_release.py`에 묶음 시험 하나를 더했다. 파일을 만들기 전에 다섯 시험이 빨간 것을 봤다.

## 본 것

- 새 `claude -p` 세션(haiku)의 init 이벤트에 든 스킬 53개에 새 파일에서 생긴 항목은 없었다. `tools/check_instructions.py`는 종료 0이었다.
- 이 세션은 `get_session`의 `lineage`가 `depth` 8, `limit` 8이라 새 세션을 열 자리가 없다. `커밋 뒤` 인계 계기가 왔고 `handoff.md`의 클라우드 조건대로 넘기지 않고 이었다.
- 첫 커밋 뒤 푸시를 `hook_push_behind_main`이 막아 `origin/dev`(`6dd7c94`, #853)를 합쳤다.

## 셀프 리뷰

범위는 base `6dd7c94`, 파일 8개, 커밋 2개(첫 커밋과 dev 합치기), 미추적 0개다.

### 표준 축

Critical·Major·Minor는 없고 Nit 둘이다.

- `tests/tools/test_release.py`의 `repo = Path(__file__).resolve().parents[2]`가 같은 파일의 다른 시험과 겹친다. 남긴다. 시험 안의 한 줄이고 그 파일의 기존 관례와 같다.
- 첫 커밋 제목의 꼬리가 `(pilot-release)`다. squash에 남는 PR 제목은 `(pilot-release 02)`로 짓는다.

알림 하나는 티켓 범위 밖이다. 표준 축은 `docs/agents/domain.md`가 원본 스킬 `setup-matt-pocock-skills`의 `domain.md`를 옮겨 고친 글이라고 보고했다. 새 고지 파일은 `.claude/skills/`의 스킬만 다룬다.

### 명세 축

지적이 없었다. 참고로 `docs/agents/domain.md`가 setup 스킬의 틀에서 온 것으로 보인다고 적었다. 이 세션이 그 파일과 원본의 머리를 손으로 대 보니 같은 글을 옮긴 것이었다(`head -20` 둘). 티켓 범위 밖이라 `spawn_task`로 따로 제안했고, 앱이 답하지 않아 카드는 세션을 다음에 열 때 뜬다고 도구가 알렸다.

## 검사

- 첫 커밋 `a3b763a`의 pre-commit은 모두 통과했다(pytest 1061.0s, web-verify 453.5s).
- dev를 합친 트리에서 `uv run python tools/run_checks.py`가 종료 0이었다(pytest 1055.4s, web-verify 459.9s). `uv run ruff check .`와 `uv run ruff format --check .`도 통과했고 `tools/sibling_overlap.py`는 번호 겹침이 없다고 냈다. PR #850이 `deploy/standalone/README.md`를 함께 고친다.
- 단독 배포 e2e(실제 모델 시험 포함)는 `be38a71`에서 42개 통과, 1개 건너뜀이었다. 건너뛴 것은 `deployment.e2e.ts`의 "네트워크 없는 MCP 실행" 사례이고, 실제 모델 모드에서는 `calc.llm.ts`가 같은 길을 지난다고 그 시험이 적는다. 명령은 `AGENT_OS_STANDALONE_LLM=1 ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" pnpm -C web/packages/e2e-standalone exec playwright test`이고 `calc.llm.ts`의 사례 하나도 통과했다.
- 첫 실행은 이미지 안의 `uv sync`가 `invalid peer certificate: UnknownIssuer`로 실패했다(대기열 `standalone-e2e-cloud-build-needs-proxy-ca`와 `cloud-docker-build-lacks-proxy-cert`에 있는 일이 한 번 더 났다). 둘째 실행은 `PATH` 앞에 스크래치패드의 `docker` 앞단을 두어 `build`일 때만 각 `FROM` 뒤에 프록시 인증서를 더한 임시 Dockerfile로 지었다. 저장소의 Dockerfile은 고치지 않았다. 그래서 이 통과는 커밋한 Dockerfile 그대로의 이미지가 아니라 인증서를 더한 이미지의 것이다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없었다(`command -v coderabbit cr`이 아무것도 내지 않았다). 대체 둘을 돌렸다.

- 보안(`/security-review`): HIGH·MEDIUM 지적이 없었다. 처음 호출은 `origin/HEAD`가 없어 실패했고 `git remote set-head origin dev`를 친 뒤 돌았다(대기열 `cloud-session-clone-has-no-origin-head`의 일이 한 번 더 났다).
- 버그·성능(`bug-perf-review` 서브에이전트): 지적 0건이었다. 그 서브에이전트는 `build_bundle`을 실제 폴더에 불러 묶음에 `LICENSE`가 원본과 같은 바이트로 드는 것을 봤고, 윈도에서는 돌려 보지 않았다고 적었다.

## PR #855

- dev의 #835를 합친 병합 커밋의 pre-commit은 첫 시도에서 web-verify의 시험 하나가 실패했다(`apps/widget/components/pages/WidgetFailures.test.tsx`의 초읽기 띠 시험, 기대한 표본 `'1초'`가 하나 모자랐다). 그 파일만 `vitest run`으로 돌리면 55개가 통과했고, 코드를 고치지 않은 둘째 시도는 통과했다. 부하에서만 나는 시간 시험으로 본다(어림). 대기열 0306이 닫으며 정한 대로 일지에만 적는다.
- claude-review는 지적이 없었다. CodeRabbit은 무료 리뷰 한도(`Review limit reached`)로 리뷰하지 않았다. 보안·버그 축은 위 "PR 직전 리뷰"가 대신한다. 첫 헤드 `b1b2cf1`의 CI 검사는 `llm`(dev로 가는 PR이라 건너뜀) 밖이 모두 통과했다.

- 그 뒤 dev의 #849를 합칠 때 같은 승인 줄이 또 충돌했다. `queue-approval-line-conflict-again`에 15회차를 더했다.

- dev의 #849를 합친 병합 커밋도 첫 시도에서 web-verify의 시험 하나가 실패했다(`apps/admin/components/pages/ConversationPage.test.tsx`의 "시각은 브라우저의 시간대로 보인다", 처리기 없는 `GET /api/plugins`). 그 파일만 돌리면 55개가 통과했고, 코드를 고치지 않은 둘째 시도는 통과했다. 앞의 위젯 시험과 다른 시험이고 둘 다 전체 검사의 부하 아래에서만 났다(원인은 가르지 않았다). #849는 `web/`을 바꾸지 않았다.

- dev의 #856을 합칠 때 대기열 항목 둘의 승인 줄이 충돌했다. `queue-approval-line-conflict-again`에 16회차를 더했다. #856의 세션이 `cloud-docker-build-lacks-proxy-cert`에 더한 한 번까지 합치면 프록시 인증서 문제는 5회차라, 아래 회고의 "4회차"와 "다섯 번째가 아니고"는 그때의 값이다. 이 PR에서는 반영하지 않고 열린 항목으로 둔다.

## 회고

후보 셋을 냈다. 승인 1, 기각 2, 넘김 0이다.

- **승인.** 클라우드 컨테이너에서 단독 배포 e2e의 이미지 짓기가 프록시 인증서를 몰라 실패했다. 사건은 위 "검사" 절의 첫 실행이다. 같은 일을 든 열린 항목 둘 가운데 `standalone-e2e-cloud-build-needs-proxy-ca`에서 회차를 센다. 일지 2026-12-29-1820, 2026-12-29-2234, 2026-12-29-2131과 이 세션을 합쳐 4회차다. 2131의 한 번은 두 항목의 회차에 없었다. 다섯 번째가 아니고 손상이 없어 이 PR에서는 반영하지 않는다.
- **기각.** 새 세션을 열 수 없는 세션(깊이 한도)에서도 `커밋 뒤` 인계 계기가 두 번 왔다. `handoff.md`의 "인계하지 않는 때"가 그 자리에서 이미 가른다.
- **기각.** pre-commit과 전체 검사가 백그라운드에서 도는 동안 Stop 훅이 커밋과 푸시를 거듭 요구했다. 그 훅은 이 저장소의 것이 아니라 세션 환경의 것이고, 잘못한 동작은 없었다.

PR 직전 리뷰에서 `origin/HEAD`가 없는 일이 한 번 더 났다. 열린 항목 `cloud-session-clone-has-no-origin-head`에 27회차를 더했다(처음에는 22회차로 적었는데, 그 번호를 dev의 다른 PR들이 먼저 써 병합하며 옮겼다).

dev를 둘째로 합칠 때 `cloud-session-clone-has-no-origin-head`의 승인 줄이 #835와 충돌했다. 열린 항목 `queue-approval-line-conflict-again`에 14회차를 더했다.

## 다음

- 이 PR이 병합되면 티켓 03(이미지에 라이선스 글을 넣는다)이 열린다. 03은 `LICENSE`를 이미지 여섯에 넣고, 단독 배포 안내 2절의 `LICENSE` 줄에 남의 라이선스 글의 자리를 이어 적는다.
- 나란히 연 티켓은 01, 04, 05다. PR #850이 `deploy/standalone/README.md`를 함께 고치므로 늦게 병합하는 쪽에서 글자 충돌이 날 수 있다.
- 09는 통합 배포의 `deploy/reference/LICENSE` 사본을 만들고 `tests/tools/test_license_files.py`의 `COPIES`에 더한다.
- `docs/agents/`의 문서에 원본 저장소(`mattpocock/skills`)의 MIT 고지가 닿는지는 따로 판단할 일로 남았다(위 "셀프 리뷰" 절). 제안 카드가 앱에 뜨는지는 보지 못했다.
