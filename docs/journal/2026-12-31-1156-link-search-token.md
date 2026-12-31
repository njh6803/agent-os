# 일지: 검색 토큰 잇기로 Agent OS가 문서 검색 서버를 부른다 (deploy-package 08)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/08-link-search-token.md
>
> 다음 작업: .scratch/deploy-package/issues/08-link-search-token.md. 검색 토큰 잇기로 Agent OS가 문서 검색 서버를 부른다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/08-link-search-token.md
> 브랜치: feature/08-link-search-token
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1407-setup-env-and-certificates.md 의 "다음". 나란히 도는 티켓 .scratch/deploy-package/issues/05-setup-portal-key-and-site-files.md, .scratch/deploy-package/issues/09-backup-and-diagnostics.md
> 이어받을 상태: deploy-package 05는 함께 연 클라우드 세션이, 09는 사용자의 PC 세션이 맡아 모두 `deploy/reference/manage.sh`와 `tests/tools/test_manage.py`를 고친다. 먼저 병합된 쪽을 뒤의 쪽이 합쳐 맞춘다. 09의 진단 모으기는 이 티켓이 토큰의 상태를 더하는 상태 보기의 글을 그대로 담는다. 다음 작업으로 열지 않는 것: 05, 09(이미 맡은 세션이 있다), 06(05와 `setup`의 같은 함수를 고쳐 05가 병합된 뒤에 연다), 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(앞 세션 deploy-package 04가 전한 사용자 지시. 그 일의 PR이 dev에 병합될 때까지)
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `deploy/reference/manage.sh`에 `link-search [--replace]`를 더하고 상태 보기에 검색 토큰 칸을 더했다. 토큰이 거부됐거나 확인하지 못하면 `status`가 1로 끝난다.
- 확인 프로그램은 `serve` 컨테이너의 python에서 돈다. 프록시 판정은 `serve`의 HTTP 클라이언트(httpx2)가 고르는 전송으로 본다.
- 시험은 `tests/tools/test_manage_search.py`에 새로 두고 `test_manage.py`의 가짜 docker를 넓혔다. 05·09와 함께 고치는 파일의 충돌을 줄이려는 것이다.
- 진짜 Docker 프로브 `.scratch/deploy-package/probes/link_search_real/`. 최종 실행은 27회차 모두 측정이다.

## 프로브가 알려 준 것

- `.env`에 `HTTP_PROXY`가 있고 `NO_PROXY`에 `127.0.0.1`이 없으면 `serve`의 상태 확인(`127.0.0.1:8000/health`)이 프록시로 가 `serve`가 건강해지지 않는다. 단독 배포의 구성 파일에서 오는 동작이다. 안내 글은 `rag-engine`과 `127.0.0.1`을 함께 적게 하고, 안내 티켓(12)에 넘겼다.
- `link-search`는 `up -d`만 치므로 바로 친 `status`는 `serve`가 `starting`이라 1일 수 있다. 통합 시험 티켓(13)에 넘겼다.
- 네트워크에서 `server`를 떼면 `status`는 닿지 못함이고 `up`이 다시 잇는다.

## 셀프 리뷰 (`code-review`)

범위는 base `ee689047`, 커밋 0개, 작업 트리 전체(미추적 파일 3개 포함)다. 표준 축은 sonnet·high, 명세 축은 본 세션 모델이다. 두 축이 심각도를 매기지 않았다.

고친 것:
- 프로세스 목록 표지가 프로브 자신의 `revoke()`와 worker 확인의 명령줄만 보고도 참이 될 수 있었다(두 축). `manage.sh`를 부르는 동안에만 훑는다.
- 상태 확인이 프록시로 간 표지가 `URLError`라 다시 만든 직후의 접속 거부도 맞았다(표준 축). 이름 풀기 실패(`Errno -2`·`-3`)로 본다.
- 상태 보기가 컨테이너를 읽지 못한 것도 "떠 있지 않습니다"라고 했다(두 축).
- 토큰 명령이 1이 아닌 코드나 `--replace`로 실패하면 다음에 할 일이 없었다(명세 축).
- 서버가 답 없이 끊으면 "확인을 돌리지 못했습니다"가 됐다(명세 축). `broken`으로 따로 알린다.
- "`up`이 다시 잇습니다"는 확인하지 않은 말이었다(명세 축). 명세의 말로 바꾸고 프로브에 회차를 더해 봤다.
- 확인이 돌지 못했을 때의 안내가 `logs serve` 하나였다(명세 축). `ps -a serve`를 함께 적는다.
- "아무것도 바꾸지 않았습니다"는 네트워크를 만들었을 수 있어 틀렸다(표준 축). 토큰과 `.env`로 좁혔다.
- `NO_PROXY` 안내에 `127.0.0.1`이 없었다(두 축).
- 프로브 독스트링이 코드와 다른 곳, 시험의 실패 까닭 단언, 불리언 플래그(`_server`의 `endless`), `test_manage.py` 독스트링, 명세 문단의 토큰 꼴 서술(표준 축).

남긴 것과 까닭:
- `case $SEARCH_ANSWER`가 세 곳에 있다(냄새). 세 곳의 글과 종료 코드가 달라 둔다.
- 확인 프로그램이 `DOC_SEARCH_AUTHORIZATION`을 다시 적는다(냄새, Nit).
- 확인의 10초는 전체가 아니라 연결·읽기 단계마다의 한도다(명세 축, Nit). 컨테이너 안에서 전체 한도를 두려면 신호가 필요하고 윈도의 시험에는 그 신호가 없다.

## 검사

- `uv run pytest -q -n 4 tests/tools/test_manage.py tests/tools/test_manage_search.py tests/tools/test_manage_offline.py`: 276 passed.
- 변이 표 `link_search_mutations.toml`: 7개 모두 기대대로 빨강.
- `ruff`, `pyright`, `shellcheck`: 통과. 전체 검사는 커밋의 pre-commit이 판정한다.
- 첫 커밋 시도는 빨강 둘이었다. `web-verify`는 chromium이 죽었다는 오류였다(오류 글이 메모리 부족일 수 있다고 적는다. 같은 출력에서 시험 파일 312개, 시험 5987개는 통과했고 이 브랜치는 `web/`을 고치지 않았다). 변이 표 확인은 내 표의 표지 셋이 단언 풀이 줄이라는 것과, `link-search`가 `ensure_join_network` 호출을 더해 `manage_mutations.toml`의 원문 하나가 두 곳에 걸린다는 것이었다. 표지를 바꾸고 원문에 이어지는 줄을 더한 뒤 두 표를 다시 돌려 7개와 18개가 모두 기대대로였다.
- 둘째 커밋 시도는 pre-commit을 모두 지났다(`925021dc`).

## 인계 (커밋 뒤)

컨텍스트가 인계 문턱을 넘어 `925021dc` 뒤에 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/08-link-search-token`이었다. 사용자가 직접 친 말과 답을 기다리는 물음은 없다. 병합은 사용자에게 먼저 묻는다.

남은 단계:

1. `origin/dev`를 합친다. 커밋한 때의 dev(`f09b7886`)와는 함께 고친 파일이 없었다(`git diff --name-only HEAD...origin/dev`). 열린 PR #889가 `tests/tools/test_manage.py`를 고친다(`tools/sibling_overlap.py`의 출력).
2. PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2). `bug-perf-review`의 브리프에는 아래 "밀 주장"을 넣는다.
3. 티켓의 체크박스를 표시하고 `Status:`를 `done`으로 바꿔 `tools/plan_table.py`와 함께 커밋한다. 기능의 마지막 티켓이 아니다(12~14가 열려 있다. `.scratch/deploy-package/issues/`의 파일 이름을 본 것이다).
4. PR(base `dev`)을 열고 봇 회차를 거친 뒤 병합을 묻는다. 운영자가 올릴 때 손댈 것은 만들지 않는다고 판단해 제목에 느낌표를 붙이지 않는다(통합 배포의 묶음은 아직 판에 실리지 않는다. 명세 "티켓을 나눌 때 함께 둘 것"을 읽었다).

밀 주장(셀프 리뷰를 반영하며 새로 쓴 문장):

- `manage.sh`: "127.0.0.1 이 빠지면 serve 의 상태 확인(자기 /health)까지 프록시로 가 serve 가 건강해지지 않는다."
- `manage.sh`: "서버가 답 없이 연결을 끊으면 broken 이다."
- 명세 "검색 토큰 잇기"의 "티켓 08이 지으며 더 정한 것" 문단 전체.
- `probe.py` 독스트링의 "보는 것"과 "표지".

다음 작업으로 열지 않는 것(세션을 연 지시문에서 옮긴다): deploy-package 05와 09(이미 맡은 세션이 있다), 06(05가 병합된 뒤에 연다), 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 `tools/run_checks.py`를 고치는 다른 대기열 항목(그 일의 PR이 `dev`에 병합될 때까지).

이 컨테이너에만 있는 것은 프로브가 지은 Docker 이미지와 Compose 2.20.2 실행 파일이다. 프로브를 다시 돌리면 `--skip-build` 없이 짓고, Compose 2.20.2는 `https://github.com/docker/compose/releases/download/v2.20.2/docker-compose-linux-x86_64`에서 받아 `<폴더>/cli-plugins/docker-compose`에 둔다. 바깥 통신을 가로채는 프록시 때문에 `--ca-bundle /root/.ccr/ca-bundle.crt`를 줬다.
