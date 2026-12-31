# 일지: 처음 채우기 돕기가 모델 서버를 잇는다 (deploy-package 06)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/06-setup-model-server.md
>
> 다음 작업: .scratch/deploy-package/issues/06-setup-model-server.md. 처음 채우기 돕기가 모델 서버를 잇는다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/deploy-package/issues/06-setup-model-server.md
> 브랜치: feature/06-setup-model-server
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1138-setup-portal-key-and-site-files.md 의 "다음"
> 이어받을 상태: deploy-package 05(PR #893)는 dev에 병합됐다. 08(PR #894, 클라우드 세션)과 09(사용자의 PC 세션)는 이미 맡은 세션이 있고 deploy/reference/manage.sh와 tests/tools/test_manage.py를 함께 고친다. 먼저 병합된 쪽을 뒤의 쪽이 합쳐 맞춘다. 출시 후보 PR(dev에서 main으로)은 2026-12-31 사용자가 PC 세션에서 "이번엔 안 냄"이라고 답해 열지 않았다. 다음 작업으로 열지 않는 것(사용자 지시): 08, 09, 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(그 일의 PR이 dev에 병합될 때까지)
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `manage.sh setup`이 모델 서버의 주소(`--model-url`), 모델 이름(`--model-name`), 키(화면에서 글자를 보이지 않게, 또는 환경 변수 `MODEL_SERVER_API_KEY`)를 받는다. serve 이미지의 컨테이너 안 파이썬 글이 플러그인 볼륨의 `models/model-server/plugin.toml`을 읽고, 서버의 읽기 코드로 판정하고, 쓴다. `AGENT_OS_MODEL`을 `model-server`로 적고 키는 Agent OS 폴더의 `.env`에만 둔다.
- 키를 `.env`에 적는 꼴은 큰따옴표와 `\`, `"`, `$` 앞의 `\`다(`.scratch/deploy-package/probes/model_key_env/`, 192회차).
- 가짜 모델 서버에 듣는 주소, 혼자 뜨는 진입점, 받은 요청을 내주는 경로를 더했다.
- 명세 "모델 서버와 모델 파일"에 티켓 06이 더 정한 것을 적었다.

티켓의 글자와 다르게 정한 것: 운영자가 `AGENT_OS_MODEL`에 다른 모델을 골랐고 모델 파일이 바뀌지 않았으면, 다시 친 `setup`은 그 줄을 두고 알린다. 티켓은 "그 이름으로 바꾼다"이고, 명세의 "다른 값을 주면 그 값과 그 값에서 나온 칸만 고친다"를 따랐다.

## 셀프 리뷰 (`code-review`)

범위는 base `46c6f9db`, 커밋 0개, 작업 트리(미추적 프로브 넷 포함). 표준 축은 sonnet·high, 명세 축은 본 세션 모델이다. Critical은 없었다. 표준 축은 Major 3과 Minor·Nit, 명세 축은 Minor 2, Nit 4를 냈다.

고친 것:
- Major: `local-model`의 변이 표 원문이 가짜 모델 서버의 변경으로 0번이 됐다. 원문을 옮겼다.
- Major: 새 변이 표의 표지 13개 중 11개가 도구의 품질 확인에서 거부됐다(시험 원문의 글 8, 단언 풀이 줄 3). 실행 중에만 나오는 글로 바꿨고, 키를 보이지 않게 받는 시험은 `-s`를 뺀 변이가 시간 초과가 아니라 단언으로 빨개지게 고쳤다.
- Major: `ThreadPoolExecutor`의 `result(timeout=)`는 `with`를 나갈 때 `readline`을 기다려 제한이 걸리지 않는다. `tools/probe_kit.py`의 `LineReader`로 바꿨다.
- 명세 Minor: 첫 설치에서 주소가 거부된 뒤 안내한 명령만으로는 인증서 옵션이 빠져 2로 끝났다. 함께 줄 것과 키를 적지 않았다는 것을 알린다.
- 명세 Minor: 운영자가 `api_key_env`를 다른 이름으로 바꾼 때의 키 안내가 어긋났다. 쓴 뒤의 키 칸을 컨테이너 글이 돌려주고 그 이름으로 알린다.
- Minor·Nit: 키 칸이 새로 서면 `up`을 알린다, 따옴표로 적은 칸 이름도 고친다, 거부 시험 둘에 까닭 단언, 플러그인 이름과 키 변수 이름을 컨테이너 글에 인자로 넘긴다, `setup_real` 프로브에 새 옵션, 프로브의 느슨한 표지, 명세와 독스트링의 거짓이 된 문장, 프로브 `README.md`의 빠진 행.

리뷰 전에 스스로 고친 것: 키를 `.env`에 먼저 적으면 주소가 거부된 뒤의 `up`이 새 키를 옛 모델 서버에 보낸다. 모델 파일이 판정을 지난 뒤에 적는다.

남긴 것: 표준 입력 네 줄과 `1`/`0` 두 값(Data Clumps, 판단 항목). `README.md` "재지 못한 것"의 키 항목은 기록으로 두고 뒤에 잰 것을 덧붙였다.
