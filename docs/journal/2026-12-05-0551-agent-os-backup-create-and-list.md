# 2026-12-05 (05:51) Agent OS 쪽 백업 만들기와 목록 명령 (ops-backup-upgrade 01)

브랜치 `feature/01-agent-os-backup-create-and-list-commands`, 워크트리 `.claude/worktrees/01-agent-os-backup-create-and-list-commands`. 모델 Sonnet 5.5 / high. 티켓은 `.scratch/ops-backup-upgrade/issues/01-agent-os-backup-create-and-list-commands.md`다. 이 일지는 컨텍스트가 문턱을 넘어 인계하는 순간(`셀프 리뷰 직전`)에 만들었다. 커밋은 아직 없고 `## 다음`도 쓰지 않았다. 이어받는 세션이 같은 파일을 이어 쓰고 커밋한다.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/ops-backup-upgrade/issues/01-agent-os-backup-create-and-list-commands.md
>
> 다음 작업: Agent OS 쪽 백업 만들기와 목록 명령. 다음 단계: 구현. 브랜치: feature/01-agent-os-backup-create-and-list-commands. 모델: Sonnet 5.5 / high. 읽을 것: 일지 docs/journal/2026-12-05-0103-ops-backup-upgrade-tickets.md의 "다음". 나란히 도는 티켓은 12(릴리스 노트 '바뀐 예시 플러그인')와 13(옛 트레이스 견본). 이번 요청 범위: 티켓까지

이 세션이 받은 말은 이 지시문 하나뿐이고 결정을 사용자에게 묻지 않았다.

## 시작할 때 한 것

- `tidy-checkouts`를 돌고 `EnterWorktree`로 이 워크트리에 들어가 브랜치를 바꿨다.
- 티켓 Status를 `in-progress`로 바꾸는 것이 첫 편집이었다.

## 지금까지 만든 것(커밋하지 않은 변경)

- `src/agent_os/http/backups.py`(새): 이름 규칙, 머리 정보와 실패 기록의 모양과 읽기, 실패의 글, 포트(`BackupVolume`), 목록의 행, 만들다 만 것 치우기(`sweep_interrupted`), 백업 하나 만들기(`make_backup`).
- `src/agent_os/adapters/backups.py`(새): `LocalBackups`. 잠금(`.backup.lock`, 리눅스 `fcntl.flock`과 윈도 `msvcrt.locking`을 `sys.platform`으로 가른 `_lock`과 `_unlock` 한 자리), 도구 띄우기(`PGPASSWORD` 환경 변수, 접속 정보는 낱 인자, 리눅스에서만 `pass_fds`), 묶기, 실패 기록 쓰기(`O_EXCL`).
- `src/agent_os/channel/cli/backup.py`(새): `create_command`, `list_command`, `write_tool_error`(마지막 20줄).
- `src/agent_os/channel/cli/main.py`, `src/agent_os/main.py`, `src/agent_os/adapters/postgres/database.py`: 인자(`backup create`, `backup list`), 조립 함수 `_backup_tooling`(시험이 갈아 끼운다), `DatabaseUrl.parts()`.
- `tests/backup_tools.py`(시험 이음매: `docker exec -i -e PGPASSWORD <컨테이너>`, 컨테이너 안 `localhost:5432`, 비밀번호 자리의 표지 글), `tests/test_backup_command.py`(16개), `tests/test_backup_rules.py`(순수 규칙과 `write_tool_error`).
- `.github/workflows/ci.yml`: python 잡의 `env`에 `AGENT_OS_TEST_POSTGRES_CONTAINER: ${{ job.services.postgres.id }}`를 더했다.
- `.claude/rules/adapters.md`: 백업 어댑터 항목을 더했다(`writing-for-agents`를 먼저 불렀다). 새 세션에서 불러 보는 것은 아직 안 했다.
- `.scratch/ops-backup-upgrade/probes/backup_create_mutations.toml`(새): 변이 다섯.

## 시험이 드러낸 것

- 명령 시험 열여섯과 규칙 시험이 실제 테스트 데이터베이스와 임시 폴더로 통과했다. 이음매(`docker exec`)는 이 PC에서 선다(덤프가 `PGDMP`로 시작하고 머리 정보의 `schema_revision`이 `alembic_version`과 같다).
- 첫 실행이 실제 결함을 잡았다. 플러그인과 트레이스를 묶은 임시 파일을 `fstat`로 재기 전에 `flush()`하지 않아, 멤버 `plugins.tar.gz`가 빈 파일로 들어갔다. `_add_file`에서 먼저 `flush()`하게 고쳤다.
- 잠금이 살아남는 시험(별도 프로세스를 `kill`)은 새 파이썬 프로세스가 `agent_os`를 불러오는 데 10초를 넘겨 첫 판이 빨갰다. 기다림을 90초로 늘렸다(혼자 돌면 약 8초).
- 목록 시험의 시작한 때는 시계의 첫 `now()`가 `T0`라 `03:00:00Z`다(`03:00:01Z`로 잘못 적었던 단언을 고쳤다).
- 변이 다섯(멤버 차례 바꾸기, 크기 재기 전 비우지 않기, 잠금이 막아도 0으로 끝나기, 목록이 잠금 없이 치우기, 기록 이름 번호를 셋부터)이 모두 기대대로 빨개졌다. 첫 변이의 표지 문구는 `At index 1 diff`로 고쳐 다시 돌려 통과했다. 소스에 변이가 남지 않았음은 `--check`(원문이 한 번씩 있다)로 확인했다.
- 가장 약한 시험은 비밀번호가 새지 않았는지 보는 것이다. 연결이 거절되는 실패에서 도구가 낸 글에는 비밀번호나 표지 글이 실리지 않아서, 오류 글을 기록에 싣는 변이도 이 시험은 빨갛게 하지 못한다. 표지 글이 새는 길(예: 연결 문자열을 인자로 넘기는 길)을 직접 재는 시험은 더하지 않았다.

## 고치며 배운 것

- 이 저장소의 ruff는 `try` 절의 문장이 다섯을 넘으면 막는다(`too-many-statements-in-try-clause`). `_acquire`, `create`, `_head_of`, `create_command`를 함수로 나눠 풀었다.
- `type Step = Literal[...]` 별칭을 `self.step = step`로만 두면 pyright가 속성을 `str`로 읽는다. `self.step: Step = step`로 주석을 달았다.
- 리터럴 여러 줄 문자열(`'''`)의 변이 원문에서 `\n`은 이스케이프가 없으므로 한 번만 쓴다.

## 이 세션이 번복하거나 고친 것

없다. 사용자 결정을 번복한 적이 없다.

## 아직 안 한 것(인계)

- `uv run python tools/run_checks.py` 한 바퀴. 이 세션이 백그라운드로 돌리다 인계하며 멈췄다(결과를 보지 못했다). 린트, 포맷, pyright, `lint-imports`는 따로 돌려 통과를 봤다.
- `uv run --env-file .env pytest -m llm`. 로컬 모델 시험(`uv run --env-file ../../../.env python tools/llm_local.py run`)은 `--yes` 없이 쳐 예상 비용을 사용자에게 보여 주고 확인받은 뒤에만 `--yes`로 돈다.
- 셀프 리뷰(`/code-review`)와 Critical·Major 반영. 이 세션이 막 불렀으나 단계를 밟지 않았다.
- 이 일지 마무리(셀프 리뷰 결과, 검증 결과), 티켓 Status를 `done`으로 바꾸기, `uv run python tools/plan_table.py`와 `.scratch/plan.md` 싣기(이 티켓은 기능의 첫 티켓이라 `**끝:**`은 쓰지 않는다), 커밋 전 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`.
- CI에서 이음매가 서는지는 PR의 `python` 잡이 처음 본다. 서지 않으면 CI에서만 앞머리를 비우고 러너에 같은 주 판(18)의 도구를 까는 길로 바꾸고, 바꾼 것과 까닭을 명세 Testing Decisions와 이 일지에 적는다. 서면 서는 것을 일지에 적는다.
- 고친 `.claude/rules/adapters.md`를 새 세션에서 불러 보기(티켓 "문서와 검증").

## 인계 1

이 세션의 컨텍스트가 문턱(200,000)을 넘은 채(300,555토큰) 경계 `셀프 리뷰 직전`에 왔다. `handoff.md` 1의 인계하지 않는 때 다섯은 모두 해당하지 않았다. 계기를 낸 호출은 성공했고, 요청 범위 "티켓까지"는 이 경계에서 끝나지 않으며, 이 세션의 지시문의 이어받을 상태는 `인계:`로 시작하지 않고, 일지에 `인계 못함` 줄이 없고, `get_session`의 `self`에 `parentSessionId`가 없다.

- 이 세션이 받은 말은 위 "사용자 프롬프트"의 지시문 하나뿐이다.
- 커밋하지 않은 변경은 위 "지금까지 만든 것"과 이 일지다. 커밋과 푸시는 하나도 없다.
- 이 세션이 백그라운드로 돌리던 `uv run python tools/run_checks.py`(작업 b2hw7naco)는 인계하며 멈춘다. 결과를 보지 못했다.
- 인계 지시문(`handoff.md` 3, `directive.md`):

```text
다음 작업: .scratch/ops-backup-upgrade/issues/01-agent-os-backup-create-and-list-commands.md. Agent OS 쪽 백업 만들기와 목록 명령의 셀프 리뷰, 전체 검증, 일지와 티켓 닫기, 커밋
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/ops-backup-upgrade/issues/01-agent-os-backup-create-and-list-commands.md
브랜치: feature/01-agent-os-backup-create-and-list-commands
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: 일지 docs/journal/2026-12-05-0551-agent-os-backup-create-and-list.md 전체
이어받을 상태: 인계: 셀프 리뷰 직전. 구현과 시험은 끝났고 커밋하지 않은 변경이 워크트리에 있다. 셀프 리뷰(/code-review)부터 한다. 린트, 포맷, pyright, lint-imports, 새 시험 둘, 변이 다섯은 이 세션이 돌려 통과를 봤고 run_checks.py 한 바퀴와 -m llm과 로컬 모델 시험(--yes 없이 쳐 예상 비용을 사용자에게 보인 뒤에만 --yes)은 아직이다. 티켓 Status는 in-progress이고 일지의 "아직 안 한 것"이 남은 단계다. 같은 이름을 쓴 곁 세션은 없다. docs/journal/2026-12-05-0551-agent-os-backup-create-and-list.md
확인할 선행 조건: 없음
이번 요청 범위: 티켓까지
```

제목을 `feature/01-agent-os-backup-create-and-list-commands (인계함)`으로 바꿨다. 백그라운드 검사(`run_checks.py`)를 멈췄고, 이 워크트리의 시험이 남긴 자는 프로세스 하나(명령줄에 `SLEEPER_PID_FILE`과 이 워크트리의 `.venv`가 있었다)를 껐다. 다른 워크트리(`13-old-trace-samples`)의 `run_checks.py`는 건드리지 않았다. `git worktree unlock`은 오류 없이 끝났다.

open-session을 부른다 2026-12-04T20:53:16Z

## 이어받은 세션 1

위 "인계 1"의 지시문으로 열린 세션이다. 제목을 `feature/01-agent-os-backup-create-and-list-commands`로 바꾸고 이 워크트리에 들어갔다. 이 세션이 받은 말은 그 지시문 하나뿐이고 결정을 사용자에게 묻지 않았다. 고정점은 `origin/dev`의 merge-base `134aa26df`(커밋 0, 고친 파일 6, 미추적 8)다.

### 셀프 리뷰(표준 축 + 명세 축)

두 축을 서브에이전트로 돌렸고 판정은 아래와 같다. 주장은 이 세션이 코드나 실행으로 다시 대 본 것만 고쳤다.

**고친 것**

- **`ci.yml`의 `job.services.postgres.id`가 잡 수준 `env`에 있었다(두 축이 모두 냈다).** `job` 컨텍스트는 잡의 `env`에서 쓸 수 없고 스텝의 `env`에서만 쓸 수 있다는 것이 두 서브에이전트의 기억이었고, 이 세션도 문서를 열어 재지는 못했다(어림). 틀렸다면 워크플로 전체가 거부되는 쪽이라 값을 pytest를 도는 스텝의 `env`로 옮겼다. `tests/tools/test_zizmor_gate.py`가 새 `ci.yml`로 통과했다.
- **시간대 없는 `started_at`이 목록을 죽였다(명세 축이 직접 재현했다).** `AwareDatetime`으로 바꿔 시간대 없는 시각은 읽지 못한 기록(실패한 행)이 된다. 규칙 시험 하나를 더했고, 변이(`datetime`으로 되돌리기)가 `can't compare offset-naive and offset-aware datetimes`로 빨개진다.
- **`Ctrl-C`가 `.partial`을 지워 "만드는 중에 서버나 명령이 꺼졌다." 기록이 남지 않았다.** 단계의 실패가 아닌 예외는 `.partial`을 남긴 채 올리게 했다(`kill -9`와 같게 다음 잠금 쥔 쪽이 치운다).
- **도구의 환경에 `AGENT_OS_DATABASE_URL`(비밀번호가 든 연결 문자열)이 실렸다.** 도구의 환경에서 뺀다. 도구 앞에 받은 인자와 환경을 적는 앞머리를 끼운 시험을 더했고(인자에 `://`와 표지 글이 없고 `PGPASSWORD`가 표지 글이며 주소 환경 변수가 없다), 변이(환경 그대로 넘기기)가 빨개진다.
- **`backup list`가 `AGENT_OS_DATABASE_URL`을 요구했다.** 목록은 도구를 부르지 않으므로 읽지 않는다(`LocalBackups`의 접속 정보를 선택으로). 주소 없이 도는 시험을 더했다.
- **운영 체제를 고르는 자리가 셋(`_lock`, `_unlock`, `_run`)이었는데 티켓은 한 자리를 요구한다.** 모듈 위쪽의 `sys.platform` 갈래 하나가 `_lock`, `_unlock`, `PASS_FDS`를 함께 정한다. `pyright`와 `pyright --pythonplatform Linux`가 모두 통과했다.
- **거짓 문장 셋.** (1) "이 모듈도 어댑터도 시스템 시계를 읽지 않는다"는 거짓이었다(tar 멤버의 `mtime`이 `time.time()`을 읽는다). 어댑터만 그것을 읽고 판정에는 쓰이지 않는다고 고쳤다. (2) "윈도는 프로세스가 죽으면 임시 파일이 남을 수 있다"는 거짓이었다. 임시 파일을 연 프로세스를 죽여 윈도에서 폴더가 비는 것을 이 세션이 직접 봤다(실행 중 파일 하나, 죽인 뒤 빈 폴더). (3) "시험 픽스처의 포트 타입이 pyright로 잡는다"는 거짓이었다(`tests/`에 그런 주해가 없다). 잡는 곳은 `main.py`의 조립 자리이고, `Step`이 `FailedStep`의 부분집합이면 안 잡힌다는 한계를 `http/backups.py`와 `adapters.md`에 적었다. `_TOOL_ERROR_TAIL_BYTES`의 주석도 "표준 에러는 끝까지 모은 뒤 이만큼만 남긴다"로 고쳤다.
- **시험의 빈틈.** 같은 이름 충돌이 `.tar` 하나만 재던 것을 `.tar.partial`(이어서 `.failed.json`)까지 재도록 했다. 도구를 띄우지 못하는 길(`OSError`)과 운영 조립(`_backup_tooling`이 앞머리를 비우고 주소 조각을 낱 접속 정보로 넘기는 것, `DatabaseUrl.parts()`)을 재는 시험을 더했다. 폴더 인자가 빠진 시험은 빠진 인자 이름이 에러에 있는지도 본다. 윈도 갈래에서 자는 프로세스가 120초 남던 것을 어느 플랫폼에서나 거둔다. `_Reader`는 `io.BytesIO`로 바꿨다.

**남긴 것과 이유**

- **`format: true`나 `1.0`을 `1`로 받는 것.** pydantic의 `Literal[1]`은 엄격 모드에서도 이를 받는다(이 세션이 재 봤다). 기록의 `format`을 그렇게 쓰는 쪽이 이 서버뿐이라 위험이 없어 두었다.
- **표준 축의 판단 항목(`list_command`의 질의·명령 섞임, `make`와 `create` 낱말 혼용, `try_lock`이 모든 `OSError`를 "쥐었다"로 접는 것, 파일 끝 세 개를 여러 곳이 아는 것, 데이터 뭉치, `LocalBackups._target`의 Feature Envy, 한 파일에 일이 여럿인 것).** 명세가 정한 동작이거나 이 티켓 범위 밖의 구조 손질이라 고치지 않았다.
- **오류 글을 기록에 싣는 변이를 잡는 시험.** 시험 데이터베이스가 컨테이너 안에서 `trust`라 도구의 오류 글에 비밀번호가 실릴 길이 없다. 도구를 가짜로 바꾸는 시험은 명세가 복원 5단계의 `psql` 자리에만 허락해 더하지 않았다(`tests/backup_tools.py` 독스트링에 적힌 한계 그대로다).
- **`BACKUP_NAME_PATTERN`과 `write_tool_error`를 `src` 안에서 아직 쓰지 않는 것.** 티켓이 06과 04가 쓰도록 요구한 것이다.
- **변이 파일 머리의 "구현을 먼저 쓰고 시험을 나중에 써서"** 는 원칙 II와 어긋나는 사실 그대로의 기록이라 지우지 않았다.

### 로컬 모델 시험

- 처음 Bash(Git Bash)에서 `uv run --env-file ../../../.env python tools/llm_local.py run`(`--yes` 없이)을 쳤더니 `terraform을 실행하지 못했다(설치와 PATH를 본다. 1.6 이상이 필요하다)`로 종료 코드 4에 끝났다(손으로 봤다). 이 세션이 그것을 "이 PC에 `terraform`이 없다"로 읽은 것은 틀렸다. PowerShell의 `Get-Command terraform`이 `C:\Terraform\terraform.exe`를 찾았다(손으로 봤다). Git Bash의 `PATH`에만 없었다. 그래서 이 시험은 PowerShell에서 친다.
- PowerShell에서 `--yes` 없이 치자 예상 비용을 찍고 종료 코드 4로 끝났다(아무것도 띄우지 않았다). 가장 싼 후보는 RTX A5000 파드 2개로 어림 30분 $0.27, 최악 90분 $0.81이고, 재고가 없으면 다음 후보로 넘어가 가장 비싼 후보(A40 파드 2개)는 최악 90분 $1.77이다. 가격은 도구가 "2026-11-13에 웹 요약에서 읽은 값이고 원문과 대조하지 않았다"고 적은 값이다.
- 사용자에게 이 비용을 선택 화면으로 보여 확인받았다.

> 사용자: 로컬 모델 시험(tools/llm_local.py)을 이 티켓의 검증으로 지금 돌릴까요? … 예상 비용은 가장 싼 후보(RTX A5000 2대)가 어림 30분 $0.27, 최악 90분 $0.81이고, 재고가 없으면 더 비싼 후보로 넘어가 최악 $1.77까지 갈 수 있습니다 … 타이머가 90분 뒤 서버를 지웁니다. → 고른 선택지: "지금 돌린다 (Recommended)" — `--yes`를 붙여 돌립니다. 티켓의 검증 명령이 모두 초록이라는 칸을 닫을 수 있고, 최악 $1.77까지 쓸 수 있습니다.

이 답으로 `--yes`를 붙여 PowerShell에서 돌렸다.

- 결과: `uv run pytest -m llm_local` 4개 통과(종료 코드 0). 기준 커밋은 `134aa26df`이고 모델은 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`과 `openai/gpt-oss-20b`(vLLM 0.33.0)다. 토큰은 입력 6,191, 출력 138이고 모델 호출 4건이다.
- 띄우기: 첫 후보(RTX A5000 파드 2개)와 둘째 후보(RTX 3090 파드 2개)는 둘째 파드가 "요청한 사양의 재고가 없다"(400)로 실패해 넘어갔고, 셋째 후보인 A40 파드 2개에서 돌았다. 걸린 시간은 271.4초, 시간당 $1.18(도구가 찍은 값)이라 어림 $0.09다(계산은 이 세션이 했고 청구서와 대조하지 않았다). 앞의 두 실패 파드는 도구가 정리했는지 Runpod의 파드 목록으로 확인했고 목록이 비어 있었다(손으로 봤다).
- 회차 기록 묶음은 `C:\Users\User\.agent-os\llm-local\feature%2F01-agent-os-backup-create-and-list-commands\records\round-0001-20261207T014059Z.json`이다.

### 검증 결과

- 이 세션이 고친 뒤 손으로 쳐서 통과를 봤다: `uv run ruff check`와 `uv run ruff format`, `uv run pyright`와 `uv run pyright --pythonplatform Linux`(둘 다 0 errors), `uv run lint-imports`(9 kept, 0 broken).
- `uv run python tools/run_checks.py` 한 바퀴를 고친 뒤 쳤다. 9014개 통과, 4개 실패였다. 실패 하나는 이 티켓의 것이었다. `test_다른_프로세스가_잠금을_쥐고…`가 쥔 프로세스를 죽인 바로 뒤의 `main`이 1로 끝났다(윈도에서 죽은 프로세스의 잠금이 풀리기까지 틈이 있다고 본다. 어림이다). 죽인 뒤 `_can_lock`이 참이 되기를 기다리게 고치고 `tests/test_backup_command.py`와 `tests/test_backup_rules.py` 57개를 다시 쳐 통과를 봤다. 나머지 셋(`tests/channel/cli/test_interrupt.py` 둘, `tests/tools/test_rerun_runner.py` 하나)은 이 티켓이 건드리지 않은 시험이고, 홀로 치면 69개 모두 통과했다. 첫 한 바퀴(고치기 전)에서는 이 셋이 통과했고 `tests/tools/test_zizmor_gate.py` 22개만 실패했는데, 한 바퀴가 도는 동안 이 세션이 `ci.yml`을 고쳐 줄 번호가 밀린 탓으로 보이며(어림) 고친 `ci.yml`로 그 시험이 통과했다. `web-verify`는 두 바퀴 모두 통과했다.
- `uv run --env-file ../../../.env pytest -m llm -q`: 24개 통과(토큰 251,845, 모델 호출 59건. 출력에 찍힌 합계다).
- `uv run --env-file ../../../.env python tools/llm_local.py run --yes`: 4개 통과(위 "로컬 모델 시험").
- 변이: 기존 다섯의 원문 확인(`--check`)과 새 둘(서버의 주소 환경 변수를 도구의 환경에 싣는다, 시간대가 없는 시각도 받는다)이 모두 기대대로 빨개졌다.
- 새 `claude -p` 세션에서 `adapters.md`의 백업 어댑터 항목이 실리는지 카나리아 명세 `.scratch/ops-backup-upgrade/probes/canary/adapters_rule_backup_lock.toml`로 쟀다(claude 2.1.325). 사전 확인 통과 뒤 `uv run python tools/canary.py`로 돌려 통과 4, 실패 0, "없음" 섞임 0이었다. 실험군 셋이 `pass_fds`와 `.partial` 두 구절을 글자 그대로 옮겼고 대조군은 "없음"이었다(손으로 봤다). 기존 카나리아 명세 일곱(`adapters_rule_*`)은 이 티켓이 바꾸지 않은 항목을 묻는 것이라 다시 돌리지 않았다.

### PR 직전 리뷰

기준 브랜치의 새 커밋(`origin/dev`의 #686, #689)을 충돌 없이 합친 뒤 돌렸다. 합친 결과에서 `uv run ruff check . && uv run ruff format --check .`가 통과했다.

- **CodeRabbit CLI(0.7.5)는 돌지 못했다.** `coderabbit review --agent --include-untracked --base origin/dev`가 연결 단계에서 종료 코드 1로 끝났다. 오류는 `Your CodeRabbit session or Git provider access could not be authenticated`이고 `recoverable: false`였다. 좌석 거절 문구와 한도 초과 문구는 없었다. `auth status`는 로그인된 것으로 보였다. 서브에이전트는 다시 로그인하면 풀릴 것 같다고 했으나 로그인은 사람 몫이라 이 세션은 하지 않았고, 규칙대로 대체 둘을 돌렸다.
- **`/security-review`(서브태스크로 찾았다): 확신 7 이상의 지적 없음.** 명령 주입, 경로 탈출, 비밀 노출(`PGPASSWORD`, 실패 기록, 이벤트), 잠금과 임시 파일, CI의 `job` 컨텍스트 보간을 입력에서 싱크까지 따라갔다. 확신 7 미만이라 보고하지 않은 참고 하나는 백업 파일의 권한이 프로세스의 umask를 따라 보통 0644라는 것이다. 백업에는 비밀번호 해시와 로그인 서명 키가 들지만 배포 이미지는 uid 10001 한 사용자의 볼륨이라 악용 경로를 만들지 못했고, 모드를 바꾸면 명세 253줄의 읽기 흐름과 부딪힐 수 있어 이번에는 두었다.
- **`bug-perf-review`: Critical·Major 없음, Minor 유효 셋과 보류 하나.** 리눅스는 이 PC가 윈도라 실행하지 못했고 코드와 표준 라이브러리 의미로만 보았다.

| 지적 | 판정 | 처리 |
|---|---|---|
| `_acquire`가 모든 `OSError`를 "다른 쪽이 쥐었다"로 본다(잠금이 안 되는 파일시스템도 "도는 중"으로 알린다) | 유효 | 고쳤다. 잠금이 막힌 경우(`BlockingIOError`, 윈도의 `PermissionError`)만 `None`이고 나머지는 올려 "백업 폴더를 쓰지 못했다(OSError)"로 간다. 시험을 먼저 써서 빨간 것을 보고(`다른 백업이나 복원이 도는 중이다.`가 찍혔다) 고쳤다 |
| 첫 멤버가 `manifest.json`이라는 이름의 링크인 tar가 `KeyError`로 목록 전체를 죽인다 | 유효 | 고쳤다. `first.isfile()`이 아니면 머리 정보를 읽지 못한 행이 된다. 시험을 먼저 써서 `KeyError: "linkname 'elsewhere' not found"`로 빨간 것을 보고 고쳤다 |
| `tarfile.open(mode="w:gz")`의 기본 압축 수준이 9라 큰 트레이스 폴더에서 느릴 수 있다 | 보류 | 두었다. 수 GB로 재 보지 않았고, 수준을 낮추면 크기와 시간을 맞바꾸는 결정이라 잰 뒤에 정한다 |
| 목록이 잠금 파일을 쓰기로 열어 읽기 전용 볼륨에서는 읽기만 하는 목록도 실패할 수 있다 | 보류 | 두었다. 윈도에서 재현하지 못했다. 목록이 잠금을 쥐어야 남은 `.partial`을 치우는 설계(명세)와 맞물려 있어, 읽기 전용 볼륨을 받을지는 목록을 관리 경로로 내는 티켓 06이 정한다. 아래 "다음"에 적었다 |

기각한 오탐은 아홉이다(`pass_fds`로 물린 `flock`의 상속, 윈도의 `pass_fds=()`, 잠금 해제 경로, `kill -9` 시험, `-e PGPASSWORD`와 `trust`, `docker exec -i`의 표준 입력, CI의 `job` 컨텍스트, 같은 초의 둘째 `create`, 목록이 잠깐 쥔 잠금). 고친 뒤 `tests/test_backup_command.py`와 `tests/test_backup_rules.py` 59개 통과, `ruff` 둘, `pyright`와 `pyright --pythonplatform Linux` 0 errors, 변이 표 `--check` 통과를 손으로 봤다.

### PR 봇 리뷰 1회차(PR 690, `claude[bot]`)

Critical·Major는 없었고 Minor 넷과 Nit 둘이었다. 첫 회차라 Minor와 Nit를 하나씩 판정했다. CodeRabbit은 자동으로 돌지 않는 저장소라 "skip review" 안내만 남겼다.

| 지적 | 판정 | 처리 |
|---|---|---|
| Minor 1: `try_lock`이 `self._held`를 바꾸는 명령이면서 잠금을 돌려준다 | 보류 | 잠금을 쥐는 일과 쥔 것을 돌려주는 일을 나누면 `BackupVolume` 포트의 모양이 바뀌어 티켓 02, 06의 호출 자리가 함께 바뀐다. 지금은 부르는 쪽이 `release()`만 부르면 되는 단순함이 이득이라 두었다 |
| Minor 2: `write_failure`, `sweep_interrupted`의 반환값이 명령과 질의를 섞는다 | 보류 | `sweep_interrupted`의 반환(치운 이름)은 티켓 06이 목록을 관리 경로로 낼 때 쓰려는 값이다. 지금 지우면 06이 다시 더한다 |
| Minor 3: `list_command`가 폴더를 바꾼다(`.partial` 치우기) | 보류 | 위 "PR 직전 리뷰"의 읽기 전용 볼륨 보류와 같은 뿌리다. 아래 "다음"의 티켓 06 항목이 이미 정한다 |
| Minor 4: `Step`과 `FailedStep`이 같은 목록이라 어긋날 수 있다 | 유효 | 고쳤다. `tests/test_backup_rules.py`가 두 목록의 집합이 같은지 본다. 어댑터의 `Step`에서 `"exists"`를 빼 빨간 것을 보고 되돌렸다(`어댑터 [...], 규칙 [..., 'exists', ...]`). `adapters.md`와 두 모듈 주석의 "손으로 같게 둔다"를 시험을 가리키는 글로 바꿨다 |
| Nit: `DUMP_MEMBER`, `_dump`가 `CONTEXT.md`의 피할 말 "덤프"를 쓴다 | 유효 | 고쳤다. `DATABASE_MEMBER`, `_export_database`로 바꿨고 변이 표의 원문 둘도 같이 고쳐 `--check`가 통과했다. 멤버 이름 `database.pgdump`는 형식이라 그대로다 |
| Nit: `_size_text`의 반복문 끝 `return`이 닿지 않는다 | 유효 | 고쳤다. 1024 미만을 먼저 돌려주고 KiB, MiB를 지나 GiB는 반복문 밖에서 돌려준다. 같은 시험(`test_backup_command.py`의 크기 칸 정규식)이 통과했다 |

## 회고

후보 다섯을 냈고 승인 1, 기각 4, 넘김 0이다. 만료할 항목은 없었다(`tools/queue_open_rows.py`의 "만료할 항목"이 비어 있었다).

| 후보 | 판정 | 근거 |
|---|---|---|
| CI 잡 수준 `env`에 `job` 컨텍스트를 쓴 것을 기계가 못 잡았다 | 승인 | 사건이 있다(`ci.yml`의 `AGENT_OS_TEST_POSTGRES_CONTAINER`, 셀프 리뷰의 서브에이전트 기억이 잡았다). 층은 검사(워크플로 식 컨텍스트 검사)로 올렸다. PR 하나로 되돌린다. 손상이 없고 첫 사건이라 지금 반영하지 않고 1회차로 대기열에 둔다 |
| Git Bash의 `PATH`에 `terraform`이 없어 "설치 안 됨"으로 잘못 읽었다 | 기각 | 이 세션의 오독이고 도구의 메시지("설치와 PATH를 본다")가 이미 `PATH`를 가리킨다. 이 PC의 Git Bash와 PowerShell의 `PATH`가 다른 한 번의 사건이라 사건 하나로는 더하지 않는다 |
| 한 바퀴가 도는 동안 `ci.yml`을 고쳐 `test_zizmor_gate` 22개가 빨갰다 | 기각 | 이 세션이 한 바퀴 도중에 검사 대상 파일을 고친 것이고, 다시 돌리자 통과했다. 이미 있는 시험이 줄 번호 불일치로 알렸다 |
| 윈도에서 죽은 프로세스의 잠금이 풀리기까지 틈이 있어 내 잠금 시험이 실패했다 | 기각 | 시험을 `wait_until`로 고쳤다. 이 세션이 쓴 시험의 고침이고, 실제 프로세스를 재는 시험의 기한은 `.claude/rules/tests.md`가 이미 다룬다 |
| 부하에서만 빨간 `test_interrupt` 둘, `test_rerun_runner` 하나 | 기각 | 대기열 0306이 닫힌 채 "받아들인다"로 판정한 종류다. 새 사례는 일지에만 적는다 |

- 승인한 것: `ci-job-context-in-job-env`(`.scratch/retro-queue/ci-job-context-in-job-env.md`), 1회차. 저장소 루트에서 `tools/queue_open_rows.py --search`를 `job.services`, `ci.yml`, `job-level`, `actionlint`로 쳐 열린 항목 0개와 닫힌 항목 11개를 보았고, 11개는 시간 제한이나 다른 CI 문제라 같은 일이 아니다.
- 일지에만 남기는 것: 위 기각 넷. 사용자가 판정을 뒤집은 것은 없다.

## CI 결과

PR 690의 마지막 푸시(`3a1725232`)에서 12개 가운데 통과 10, 건너뜀 2(`CodeRabbit`은 요청 전이고 `llm`은 이 PR에서 돌지 않는 잡), 실패 0이었다. 병합 상태는 `CLEAN`이다. 백업 시험은 `python` 잡(19분 34초, 실행 47742817746)에서 돌았고, `tests/conftest.py`가 skip을 세션 실패로 만들므로 통과는 백업 시험이 실제로 돈 것이다.

- **이음매가 선다.** `ci.yml`의 스텝 수준 `env`에서 `job.services.postgres.id`가 풀렸고, 서비스 컨테이너 안의 `pg_dump`와 `psql`이 `localhost:5432`에 붙었다. 그래서 CI에서 앞머리를 비우고 러너에 도구를 까는 길로 바꾸지 않았고, 명세 Testing Decisions도 고치지 않았다.
- **봇 리뷰 2회차(`claude[bot]`, 댓글 7470859766).** Critical과 Major가 없고 Minor 둘과 Nit 하나였다. 이 저장소는 2회차부터 Critical·Major만 반영하므로 코드는 고치지 않았다. `try_lock`이 `self._held`를 바꾸는 Minor는 1회차에서 보류한 같은 항목이라 티켓 06에서 정리한다. `Step`과 `FailedStep`의 일치는 1회차에서 더한 시험(`test_어댑터의_단계_이름은_실패의_글이_아는_단계와_같다`)이 이미 막는다. `_row_of`가 `BackupRow(...)`를 되풀이하는 Nit은 동작과 무관해 이번 PR에서는 두었다.

## 다음

- **PR 690을 병합한다.** CI와 리뷰는 끝났다. 병합은 사용자가 정한다.
- **로컬 모델 시험(`tools/llm_local.py`)은 PowerShell에서 친다.** Git Bash의 `PATH`에는 `terraform`이 없고 PowerShell에는 있다. 이 티켓의 시험은 이미 통과했다.
- **티켓 06(목록을 관리 경로로 낸다)이 읽기 전용 볼륨을 받을지 정한다.** 목록은 지금 잠금 파일을 쓰기로 열어, 쓸 수 없는 폴더에서는 읽기만 하는 목록도 "백업 폴더를 읽지 못했다"로 끝난다(PR 직전 리뷰의 보류). 리눅스에서 `chmod a-w`한 폴더에 `.backup.lock`이 없거나 소유가 다른 상태로 `list_command`를 불러 보고, 목록은 찍고 치우기만 건너뛸지 정한다.
- **큰 트레이스 폴더의 묶음 시간을 재어 압축 수준을 정한다.** `_pack`의 `tarfile.open(mode="w:gz")`가 기본 수준 9다(PR 직전 리뷰의 보류). 재기 전에는 바꾸지 않는다.
- **티켓 02(위젯 쪽)가 이 티켓의 시험 이음매(`tests/backup_tools.py`의 `tooling_for`, `replace_tooling`)를 쓴다.** 02는 01을 기다렸으므로 이 PR이 병합되면 연다.
