# 일지: 새 사이트를 등록하면 AI 안내가 미리 채워지게 하기 (pilot-release 04)

## 사용자 프롬프트 원문

이 세션은 다른 세션이 열었고, 첫 메시지는 아래와 같다(자동 알림 머리와 함께 왔다).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/04-ai-notice-prefilled-for-new-site.md
>
> 다음 작업: .scratch/pilot-release/issues/04-ai-notice-prefilled-for-new-site.md. 새 사이트를 등록하면 AI 안내가 미리 채워지게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 2.
> 시작 프롬프트: /implement .scratch/pilot-release/issues/04-ai-notice-prefilled-for-new-site.md
> 브랜치: feature/04-ai-notice-prefilled-for-new-site
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/pilot-release/issues/02-license-file-in-repo-and-standalone-bundle.md, .scratch/pilot-release/issues/05-release-steps-check-record-and-approval.md, .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 디자인 시스템 웹 편집 확인

화면 코드를 처음 고친 뒤 `/sync-design-system 확인`을 불렀다. 아티팩트가 다른 조직의 것(초대받은 편집자)이라 `read_file`과 `list_files`가 "read it with read_shared_artifact, which asks the user first"로 거절했고, 판정은 `undecidable`(`readFailed`)이었다. 도구의 `claude auth status`는 계정 이름을 내지 않았다. 선택 화면으로 물었고 아래가 답이다.

> 사용자: "확인 없이 계속한다" — "확인 없이 화면 작업을 잇는다. 올리기의 확인이 다시 돌아 웹 편집이 말없이 덮이지 않는다"

이 티켓은 `web/packages/ui`(디자인 시스템)를 고치지 않는다. 같은 세션의 화면 작업에서는 다시 묻지 않고, 올리기도 부르지 않는다.

## 한 것

- 원천 패키지 `web/packages/portal-policy`가 고지 전문의 처음 값 다섯 문단과 짧은 줄(`INITIAL_NOTICE_SUMMARY`)을 든다.
- 위젯 관리 화면의 새 사이트 등록 화면이 두 칸을 그 글로 채우고, 두 칸의 도움말이 등록 화면에서만 명세의 두 글이 된다. 등록한 사이트의 화면은 그대로다.
- 단독 배포 안내의 짧은 줄과 전문 대목, 올리기 원고의 "기본 고지 세 문단"을 고쳤다. 단독 배포 시험과 위젯 테스트 페이지 e2e가 따로 들던 기본 고지 상수 둘을 없애고 원천에서 받는다. `e2e-standalone`이 `portal-policy`를 의존한다(잠금 파일에 세 줄).
- 배포 안내의 두 기본 글을 원천과 대 보는 시험을 두었다. 안내를 한 글자 고친 변이 둘이 그 시험을 빨갛게 한 것을 변이 도구로 봤다(`.scratch/pilot-release/probes/ai_notice_mutations.toml`, 커밋 전 작업 트리).
- 위젯 관리 화면의 끝까지 가는 e2e에서 "등록할 때 짧은 줄이 비어 있었다"는 단언을 처음 값에 맞게 고쳤다.

## 커밋 전 셀프 리뷰 (`/code-review`)

범위는 base `70131ec`, 커밋 0, 미커밋 파일 20개, 미추적 2개다. 두 축 모두 Critical과 Major는 없었다.

- **고친 것.** (1) 루트 `README.md`의 `portal-policy` 설명이 전문의 처음 문장만 적어, 새 사이트의 고지 처음 값(짧은 줄과 전문)으로 고쳤다(명세 축). (2) 변이 표 머리와 프로브 `README.md`가 다섯을 모두 "구현 전부터 초록인 가드"라고 적었으나 안내를 원천과 대는 시험 둘은 새로 쓴 것이라 갈라 적었다(두 축). (3) 프로브 `README.md` 머리말에 변이 표도 둔다는 문장을 더했다(표준 축). (4) `policy.ts` 주석의 "늘 서며"에 로그인 전 화면이 반례라 "늘"을 뺐다(표준 축). (5) 배포 안내의 "고치거나 지울 수 있습니다"에, 위젯 테스트 페이지에 담는 사이트는 전문을 비우면 저장되지 않는다는 조건을 붙였다. 위젯 관리 서버의 `site_rules.py`가 `required=portal`로 거절하는 것을 읽었다(표준 축). (6) `files.test.ts` 주석의 "아래 두 시험"을 "이 안내를 읽는 두 시험"으로 고쳤다(표준 축 Nit).
- **남긴 것.** `docs/constitution/tech.md`의 "새 사이트의 고지 전문 처음 문장은 … 한 곳에서 내"는 여전히 참이라 두었다(명세 축 Minor). 헌법 문서는 고치면 판을 올려야 하고, 문장이 틀린 말이 아니다. `initialNoticeFull(COOKIE_LIFETIME_DAYS)`가 네 자리에서 되풀이되는 것(표준 축, 판단)은 두었다. 올리기 원고 `portal-follows-widget-settings.md`가 가리키는 "위젯 설정 넣기" 절은 지금 안내에 없으나 이 티켓이 만든 것이 아니라 두었다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit`이 찾지 못했다) 대체 둘을 돌렸다.

- **`/security-review`(범위 `origin/dev...HEAD`, 30개 파일).** High/Medium 지적이 없었다. 새로 채우는 값은 공유 패키지의 상수이고 저장 경로의 서버 검증(`site_rules.py`)은 바뀌지 않았으며, 잠금 파일에는 작업공간 연결 세 줄만 더해졌다는 것을 서브에이전트가 읽어 확인했다. 지적이 없어 거르는 서브태스크는 띄우지 않았다.
- **`bug-perf-review`(범위 `origin/dev...HEAD`).** Critical·Major가 없었고 보류 하나였다. 반영으로 새로 쓴 사실 주장 셋은 코드를 읽어 맞다고 했고, `files.test.ts`와 `portal-policy` 시험 15건의 통과와 web 이미지 Dockerfile 넷이 새 의존성에 필요한 `package.json`을 이미 복사한다는 것을 확인했다고 보고했다.
  - **남긴 것(보류, Minor).** `portal-follows-widget-settings.md`의 4단계가 지금 안내에 없는 "위젯 설정 넣기" 절을 가리킨다. 이 티켓 전부터 있던 문장이고 이 티켓은 "기본 고지 세 문단"만 고쳤다. 0.1.0 릴리스 노트의 글을 준비하는 09의 Comments에 넘겼다.

## 검사

- 커밋 전 검사(pre-commit)가 `ca43c45`와 dev를 합친 `14605dd`에서 지났다(pytest 포함). 그 뒤의 병합 `da4bdf9`는 충돌이 없어 pre-commit이 돌지 않아 `uv run python tools/run_checks.py`와 ruff 둘을 직접 돌려 모두 지났다. 마지막 병합 `9aeeed6`(판 내기 절차 문서, #854)은 지침 검사와 `repo_docs` 시험 54개만 돌렸다. 그 병합은 문서와 스킬만 바꿨고 전체는 PR의 CI가 본다.
- 위젯 관리 화면 e2e 13개, 위젯 테스트 페이지 e2e 80개가 통과했다(실행).
- `-m llm_portal` 1개 통과(실행). `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건`. 키는 클라우드 환경 변수 `AGENT_OS_ANTHROPIC_KEY`를 `ANTHROPIC_API_KEY`로 옮겨 담았다.
- 단독 배포 e2e는 42개씩 두 번 돌렸다. 실제 모델 모드(`AGENT_OS_STANDALONE_LLM=1`)에서는 `calc.llm.ts`를 포함해 42개가 통과하고 1개를 건너뛰었다(`deployment.e2e.ts`의 네트워크 없는 MCP 실행 시험은 이 모드에서 `calc.llm.ts`가 같은 길을 지나 건너뛰게 짜여 있다). 그 시험까지 보려고 모델 없이 한 번 더 돌려 42개가 건너뜀 없이 통과했다.
- **단독 배포 e2e의 이미지는 저장소의 Dockerfile 그대로가 아니라 프록시 인증서를 더한 python·node 밑바탕 이미지로 지은 것이다.** 첫 실행은 이미지 안의 `uv sync`가 `invalid peer certificate: UnknownIssuer`로 실패했다(대기열 `cloud-docker-build-lacks-proxy-cert`에 적힌 일). 스크래치패드의 스크립트로 인증서를 더한 밑바탕 이미지를 만들어 여섯 이미지를 짓고, `AGENT_OS_STANDALONE_NAMESPACE`와 `AGENT_OS_STANDALONE_VERSION`으로 넘겼다. 저장소 파일은 고치지 않았다.
- 사진 비교(`visual:widget-admin`)는 기준 사진을 새로 찍은 뒤 148장이 모두 통과했다. 바뀐 사진은 `pages-newsitepage--*` 7장뿐이고, 짧은 줄이 미리보기의 입력창 아래에 서고 두 칸과 도움말이 새 글인 것을 사진 셋을 열어 봤다.
- 변이 표는 커밋한 판(`92c4389`)에서 다섯 모두 기대대로였다.
- 로컬 모델 시험(`-m llm_local`)은 이 PR이 `src/`도 `tools/`도 바꾸지 않아 병합 조건 범위에 들지 않으므로 돌리지 않았다.

## 병합 지시

PR을 연 뒤, 사용자의 PC에서 클라우드 세션을 중재한다고 밝힌 다른 세션이 메시지를 보냈다. 사용자의 말이라며 옮긴 것은 아래이고, 이 세션이 사용자에게 직접 들은 것은 아니다.

> "rag-engine, agent-os 전체 클라우드 세션을 중재해줘. 병합을 묻지 말고 진행하도록 하라고 하고 새로 열리는 세션도 마찬가지로. 병합 후에는 다음 작업할 작업을 새 세션으로 열도록 해줘."
> "로컬 모델이나 llm을 돌리거나 GPU 서버도 모두 승인할게."

병합 여부는 이 세션이 받은 범위("PR과 병합까지")와 `merge.md`가 이미 묻지 않고 병합한다고 정해 두어 달라지는 것이 없다. 로컬 모델 시험은 이 PR의 병합 조건이 아니라 돌리지 않았다.

## 회고

후보 일곱, 승인 여섯, 기각 하나, 넘김 없음.

- **첫 커밋 전에 dev가 앞선 것을 보고도 당기지 않았다(승인, 회차).** 커밋 전 `sibling_overlap`이 `origin/dev`와 겹친 파일 둘을 알렸는데 커밋부터 해, 병합 뒤 전체 검사를 한 번 더 돌았다. `behind-base-found-after-first-commit`이 3회차가 됐다(2회차는 그사이 병합된 #849의 세션이 더했다).
- **클라우드 컨테이너의 `docker build`가 프록시 인증서를 믿지 않는다(승인, 회차).** `cloud-docker-build-lacks-proxy-cert` 2회차. 일지 2026-12-29-2131도 같은 일을 적었으나 그 회차는 항목에 없었다.
- **클라우드 클론에 `origin/HEAD`가 없다(승인, 회차).** `cloud-session-clone-has-no-origin-head` 26회차(24·25회차는 그사이 병합된 #849의 세션이 더했다).
- **디자인 시스템 스킬이 데스크톱의 Artifact 도구만 적는다(승인, 회차).** `read_file`로 옮겨 따랐고 승인이 필요해 막혔다. `sync-skill-lacks-cloud-artifact-tools` 4회차. 아티팩트가 다른 조직의 것인 문제는 사용자가 "그대로 두기"로 정한 닫힌 항목이라 더 세지 않는다.
- **따옴표 heredoc의 `newline="\\n"`이 파일을 비웠다(승인, 새 항목).** `python-write-text-bad-newline-empties-file` 2회차.
- **넘길 수 없는 세션에 인계 계기가 되풀이됐다(승인, 새 항목).** `handoff-trigger-repeats-at-depth-limit` 1회차.
- **`ss`가 없는데 `ports-free`를 찍었다(기각).** 확인 명령의 실패를 통과로 읽을 뻔했으나 이 세션이 곧 알아챘고 그 값에 기대지 않았다. 손상도 없다.
- 일지에만 남는 것: 리뷰가 잡은 "구현 전부터 초록" 문장과 배포 안내의 "지울 수 있습니다"는 리뷰가 제 몫을 한 것이다.

## 다음

`pilot-release` 04는 이 PR(#856)이 병합되면 끝난다. 09에는 올리기 원고가 지금 안내에 없는 절을 가리키는 것을 넘겨 두었다. 나란히 연 세션들이 01, 02를 맡고 있고 05는 병합됐다(#854). 남은 티켓 가운데 무엇을 지금 열 수 있는지는 병합 뒤 next-session이 전체 계획과 열린 PR을 보고 정한다.
