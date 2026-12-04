# 2026-12-04 (04:50) 백업 기능의 명세 (ops-backup-upgrade)

## 사용자 프롬프트

> 사용자(붙여 넣은 지시문): ".claude/skills/to-spec/SKILL.md 를 읽어 그대로 따른다. (…) 인자:" 뒤에 아래 아홉 줄.
>
> 다음 작업: 기능 ops-backup-upgrade. 백업 화면 목업이 dev에 들어갔다(PR 682). 이어서 이 기능의 명세(.scratch/ops-backup-upgrade/spec.md)를 쓴다
> 다음 단계: 명세
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 ops-backup-upgrade-spec)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /to-spec
> 브랜치: docs/ops-backup-upgrade-spec
> 모델: Opus 5.5 / xhigh
> 읽을 것: .scratch/ops-backup-upgrade/design/README.md(화면과 명세에 넘기는 것), 기능 계획 .scratch/ops-backup-upgrade/plan.md의 "ADR 0068이 명세에 넘긴 것" 문단, 일지 docs/journal/2026-12-01-2031-ops-backup-upgrade-screens.md의 "ui-design 6~7: 확정 메모와 옮기기"와 "인계: PR 연 뒤"
> 이어받을 상태: 없음. (…) 예약마다의 켜고 끄기 스위치와 늘 보이는 cron 표현식 칸처럼 ADR 0068 결정 "백업 예약"과 다른 것은 결정으로 바꾸면 그 ADR에 이력을 쌓는다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. (…)
> 이번 요청 범위: PR과 병합까지

## 시작 전 확인

- 세션 제목을 `docs/ops-backup-upgrade-spec`으로 바꿨다.
- tidy-checkouts: 루트(dev)는 깨끗했고 `8f24b93b1`에서 `a8018e79a`(origin/dev)로 빨리 감기로 당겼다. 쉬는 세션 둘이 쥐고 있던 병합된 워크트리 `kickoff-catch-up`을 `end-holders`로 풀고 워크트리와 브랜치 `chore/kickoff-catch-up`을 지웠다. 그 워크트리의 `web/node_modules` 한 갈래가 휴지통(`.claude/worktrees/.tidy-trash/`)에 남았다. `node.exe`(pid 19752)가 그 안의 `.node` 모듈을 올리고 있어 `empty-trash`가 1로 끝났다. 나머지 워크트리는 병합된 PR이 없거나, 바뀐 파일이나 다시 만들 수 없는 무시된 파일(`web/apps/widget/public/runtime.json` 등)이 있거나, 앱의 표지가 있어 남겼다.
- `EnterWorktree`(`ops-backup-upgrade-spec`)로 들어와 `docs/ops-backup-upgrade-spec` 브랜치를 땄다(기준 `a8018e79a`).
- `sibling_overlap.py`: 이 브랜치의 새 번호 없음, 번호 겹침 없음, 함께 고친 파일 없음. 나란히 도는 세션은 위젯 티켓 둘(`feature/10-…`, `feature/12-…`)과 rag-engine의 `docs/backup-upgrade`이고, 이 기능을 맡은 세션은 없다.
- 웹 편집 확인(`/ui-design`의 같은 절): 디자인 아티팩트에서 `canvas.json`과 화면 열다섯을 받아 커밋한 사본과 sha256을 맞댔고 열여섯 모두 같았다(스크래치패드의 비교 스크립트로 손으로 봤다). 웹에서 고친 것이 없다.

## 첫 물음 넷(화면이 넘긴 것과 시험 자리)

화면 README(`.scratch/ops-backup-upgrade/design/README.md`)가 명세 전에 사람에게 묻기로 둔 것(새 아이콘)과 제안, 그리고 to-spec 2단계의 시험 자리를 한 화면으로 물었다. 처음 띄우려던 화면은 훅이 한 번 막았다. 설명에 든 사실을 대 보라는 것이어서 `web/packages/ui/package.json`의 `lucide-react`와 `.github/workflows/ci.yml` 370행(단독 배포 e2e가 main으로 가는 PR과 main 푸시에서만 돈다)을 대 본 뒤 대 보지 못한 문장에 어림을 붙여 다시 띄웠다. 받은 답(질문 요지, 고른 라벨, 그 설명 글자 그대로):

- 새 아이콘(database-backup, loader-circle)을 어떻게 할까 → "아이콘 모음에 둘 다 더한다 (추천)": "디자인 시스템(web/packages/ui, lucide-react를 쓴다)에 정식으로 넣어 다른 화면도 쓸 수 있게 합니다. 이번 기능의 화면 티켓이 함께 더하고, 사진 비교 정답이 늘어날 것입니다(어림)."
- 예약마다 켜고 끄는 스위치를 둘까 → "스위치를 둔다 (추천)": "예약마다 켜고 끌 수 있습니다. 꺼진 예약은 백업하지 않고 다음 실행 칸이 비며, 켜진 예약이 없으면 메뉴 옆에 경고 세모가 붙습니다(그린 '꺼진 예약만 남음' 화면 그대로입니다)."
- 제안 가운데 넣을 것(여럿 고름) → "다음 실행 미리 보기 세 줄 (추천)": "예약 생성·수정 창에서 적은 주기가 다음에 언제 도는지 세 번을 미리 보입니다(그린 화면의 예: 2026-12-06 (일) 04:30). 서버가 계산해 돌려주게 지으면 화면과 서버의 계산이 어긋나지 않습니다.", "제때 돌지 않은 예약 경고 (추천)": "다음 실행 시각이 지났는데 백업이 생기지 않은 예약을 표에 '04:30에 돌지 않았다'처럼 적고 메뉴 옆에 경고를 붙입니다. 서버의 예약 작업이 멈춘 것을 알아챌 길이 됩니다(ADR 0068이 명세에 넘긴 물음).", "디스크에 남은 자리 한 줄 (추천)": "백업 목록 위에 백업 수와 크기, 백업이 든 디스크의 남은 자리를 한 줄로 적습니다(그린 화면의 예: 남은 자리 18.4 GB). 디스크가 차서 백업이 실패하기 전에 알 수 있습니다(ADR 0068이 명세에 넘긴 물음)." 고르지 않은 것: "cron 표현식의 사람 말 풀이"("직접 적은 표현식 '0 */6 * * *'을 '6시간마다 정각'처럼 풀어 보입니다. 한국어로 푸는 코드를 새로 지어야 할 것이고(어림), 미리 보기 세 줄과 하는 일이 겹칩니다.").
- 시험 자리 여섯(① 명령 시험, ② 관리 경로 시험, ③ 예약 시험, ④ 관리 화면 e2e와 사진 비교, ⑤ 단독 배포 e2e, ⑥ 옛 판 트레이스 견본과 릴리스 노트 시험) → "제안 여섯대로 간다 (추천)": "가장 위의 자리(명령과 HTTP)에 시험을 모으고, 화면과 실제 배포는 지금 있는 e2e에 얹습니다. 새로 만드는 시험 틀이 없을 것입니다(어림, 아직 다 대 보지 않았다)."

## 프로브(명세 전에 잰 것)

to-spec의 "새 결정을 낳을 수 있는 측정은 지금 잰다"에 따라 서브에이전트 넷에 프로브 여섯을 맡겼다. 결과와 갈래는 폴더마다의 `README.md`가 원천이고 여기에는 명세가 고른 쪽만 적는다.

- `cron_library`(프로브): cronsim 2.9를 고른다. 의존성이 없고 `py.typed`가 있어 소비 지점이 pyright strict를 우회 없이 지났다. 가을에 두 번 오는 01:30에 한 번만 돌았다. 여섯 칸을 초가 붙은 꼴로 받으므로 서버가 다섯 칸인지 먼저 센다. 윈도 가상환경에 `tzdata`가 없으면 `ZoneInfo("Asia/Seoul")`이 `ZoneInfoNotFoundError`로 끝나 `tzdata`도 의존성으로 더한다.
- `file_lock`(프로브): serve와 같은 조건(uid 10001, 읽기 전용 루트, 권한 모두 빼기)의 두 컨테이너가 같은 이름 있는 볼륨 안의 파일에 `fcntl.flock`을 걸면 `LOCK_EX`끼리, `LOCK_SH`와 `LOCK_EX`가 errno 11로 막혔다. 쥔 프로세스를 `kill -9`로 죽이거나 컨테이너째 `docker kill`로 죽이면 기다리던 쪽이 0~5ms 뒤에 얻었고, 잠금 파일은 그대로 남았다. 그래서 "파일이 있다"는 잠금의 표지가 아니고, 죽은 표지를 가리는 판별이 따로 필요 없다. 윈도의 `msvcrt.locking`도 두 프로세스 사이를 막았다(errno 13). 재지 않은 것은 쥔 프로세스가 띄운 자식이 살아 있을 때, 리눅스 서버의 Docker Engine, NFS 같은 볼륨 드라이버다.
- `pg_minor_digest`(프로브): 18.0과 18.1이 만든 볼륨에 고정 digest(18.7)를 붙이자 표의 내용, 시퀀스, 색인 정의가 같았고 `amcheck`가 지났다. 반대 방향(18.7 볼륨에 18.0)도 같았다. 세 이미지 모두 glibc 2.41이라 정렬 규칙 판이 바뀌는 경우는 재지 못했다.
- `standalone_bundle`(프로브): `docker compose run --rm --no-deps serve <명령>`은 표가 더 새로워 `migrate`가 실패한 상태에서도 돌았고, 볼륨과 환경 변수가 serve와 같았으며, `postgres`를 스스로 띄우지 않았다. 이미지에 `/data/backups`를 10001 소유로 두면 compose로 붙인 새 볼륨도 10001 소유였다(대조군은 `0:0`). 꺼내기는 `docker compose cp`가 도는 serve와 멈춘 serve 모두에서 됐다. serve 컨테이너가 아직 없는 새 서버에서는 `compose cp`가 실패했고 `run --no-deps -v <폴더>:/in:ro --entrypoint cp`가 10001 소유로 넣었다. 예시 플러그인의 둘째 자리(`/usr/share/agent-os/plugins`)에서 `run --entrypoint cp`로 복사한 것을 도는 serve가 다시 시작하지 않고 냈다. 권한 600인 호스트 파일은 평범한 `docker cp`로 넣으면 10001이 읽지 못했다(WSL에서 손으로 봤다).
- `released_versions`(프로브): rc.1~rc.6의 serve 이미지가 Docker Hub에 있고, 판마다 echo 에이전트로 `agent-os run`을 돌린 트레이스(형식 3)를 지금 코드가 모두 읽었다. rc.5부터 `run_started`에 `requesting_account`가 는다. rc.6 묶음에서 손으로 백업하고(`exec pg_dump`, `run --entrypoint tar`) 볼륨을 모두 지운 뒤 손으로 복원하자 계정, 실행, 플러그인, 위젯 설정이 돌아왔고 백업 전의 로그인 쿠키가 다시 통했다(복원하지 않은 새 서버에서는 401). 백업 전에 지운 예시 플러그인이 복원 뒤 되살아났다. 새 플러그인 볼륨이 처음 붙으며 이미지의 예시로 채워진 위에 풀었기 때문이다. 그래서 복원 명령은 폴더를 비운 뒤 푼다.
- `restore_tools`(프로브): 두 도구에 `psql`을 더해 옮기면 파일 13개, 이미지 +4.04 MiB, dpkg 목록에 새로 든 것 0이었다. `pg_restore -f -`의 SQL 앞에 `DROP SCHEMA public CASCADE`와 되돌리는 세 문장을 붙여 `psql --single-transaction -v ON_ERROR_STOP=1`에 넣으면, 멀쩡한 덤프는 원본과 글자 그대로 같아졌고 틀린 SQL과 가드를 붙인 자른 덤프는 복원 전 그대로 되돌아갔다. 가드 없이 자른 덤프를 파이프로 넣으면 `psql`이 0으로 커밋했다. `pg_restore --list`는 끝을 뗀 덤프 둘을 놓쳤고 `-f /dev/null`은 잡았다. Syft는 옮긴 PostgreSQL 파일을 패키지로 잡지 않았고(postgres 18 이미지에서는 여섯을 잡았다), 함께 옮긴 `libkrb5`에서 `krb5`를 알아봐 Grype 매치가 6 늘었다. 명세는 한 트랜잭션 복원과 `psql`을 고르고, 지우기 전 확인을 `-f /dev/null`로 하며, 판 내기가 compose의 PostgreSQL 이미지도 훑게 정했다

## 명세를 채운 것

- ADR 0068에 이력 "명세가 예약의 켜고 끄기와 늘 보이는 cron 칸, 경고 넷, 한 트랜잭션 복원과 도구 셋, 견본을 뽑는 길을 정했다"를 쌓고 본문 열두 자리에 포인터를 달았다. ADR 0056의 "취약점 점검"은 점검할 이미지를 적지 않아 글자 그대로 참이라 달지 않았다
- `docs/constitution/tech.md`의 런타임 의존성 칸(cronsim, `tzdata`, 아직 선언 전)과 판 내기 점검 칸(PostgreSQL 이미지도 훑는다, 워크플로는 아직)을 고쳤다
- 명세 머리에 넘겨받은 것 마흔세 행의 표를 두었다
- 명세 "백업 도구와 이미지"에서 판 내기가 PostgreSQL 이미지도 훑게 정했다. 처음에는 그 이미지에 문턱 실행을 걸지 않는다고 썼는데, `tech.md`가 문턱에 걸려도 판은 내고 노트 맨 위에 경고만 싣는다(ADR 0056)고 적어 "문턱이 판 내기를 막는다"는 근거가 틀렸다. 우리 이미지와 같게 문턱 실행을 돌리고 경고에 그 이미지 이름을 싣는 것으로 고쳤다
- 명세 "받는 백업과 판 견주기" 6을 `pg_restore --list`에서 `-f /dev/null`로 고쳤다(restore_tools가 `--list`의 놓침을 보였다)
- 명세 "실패의 기록"의 "도구의 오류 글에 비밀번호가 실릴 길이 없다"를 프로브가 잰 범위(명령줄과 오류 글 넷)로 좁히고 `/proc/<pid>/environ`은 어림으로 적었다

## 인계(셀프 리뷰 직전)

세션 컨텍스트가 인계 문턱을 넘은 채 셀프 리뷰 직전에 와서 `hook_handoff`의 계기대로 넘긴다. 이 세션의 제목은 `docs/ops-backup-upgrade-spec`이고 넘기며 `docs/ops-backup-upgrade-spec (인계함)`으로 바꾼다. 커밋은 하나도 하지 않았다.

남은 일: 셀프 리뷰(`/code-review`, 고정점 `origin/dev`, 미추적 파일 포함)와 반영, 명세 머리의 `<!-- 셈 문단은 셀프 리뷰 뒤에 센다 -->` 자리 채우기(사용자가 고른 것, "명세가 정했다" 표시의 수, 거부한 안), ADR 0068 이력을 사용자에게 보여 승인받기, 검증, 커밋, PR, 병합, 지시문.

지시문:

다음 작업: 기능 ops-backup-upgrade. 명세(.scratch/ops-backup-upgrade/spec.md)를 셀프 리뷰하고 PR로 병합한다
다음 단계: 명세
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /to-spec
브랜치: docs/ops-backup-upgrade-spec
모델: Fable 5.1 / xhigh. 2의 잇는 지시문
읽을 것: 일지 docs/journal/2026-12-04-0450-ops-backup-upgrade-spec.md의 "인계(셀프 리뷰 직전)"
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(`/code-review`)부터 한다. 명세의 자리 표시는 셈 문단 하나만 남았고 셀프 리뷰를 반영한 뒤 센다. ADR 0068 이력 2026-12-04는 셀프 리뷰를 반영한 뒤 사용자에게 보여 승인을 받는다. 프로브 여섯의 서브에이전트는 모두 끝났다. docs/journal/2026-12-04-0450-ops-backup-upgrade-spec.md
확인할 선행 조건: 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
- open-session을 부른다 2026-12-03T21:08:05Z
- open-session: 새 세션 화면에 지시문을 채웠으나 모델 메뉴에 'Fable 5.1'이 없어 보내지 않고 멈췄다(모델 오류). 사람에게 모델과 노력을 맞춰 보내 달라고 부탁했다. 보낸 뒤 기본값 되돌리기: pwsh -NoProfile -File tools/open_session.ps1 -Action defaults -Model 'Opus 5.5' -Effort high

## 이어받은 세션: 시작 전 확인

> 사용자(붙여 넣은 지시문): 위 "인계(셀프 리뷰 직전)"의 지시문 그대로(모델 줄 없이).

- 세션 제목을 `docs/ops-backup-upgrade-spec`으로 바꾸고 `git worktree list`에서 찾은 워크트리 `.claude/worktrees/ops-backup-upgrade-spec`에 `EnterWorktree(path)`로 들어왔다.
- `sibling_overlap.py`가 1로 끝났다. `docs/constitution/tech.md`를 고치고 헌법 판을 올리지 않았다는 것이다. 형제의 가장 높은 판이 3.1.11이라 `docs/constitution/README.md`를 3.1.12(문구 수정, patch)로 올리고 고친 날을 2026-12-04로 했다. tech.md에서 바뀐 것은 런타임 의존성 칸(cronsim, `tzdata`)과 판 내기 점검 칸(PostgreSQL 이미지도 훑는다)이다. 번호 겹침과 함께 고친 파일은 없었다. origin/dev는 `a882bcffe`로 두 커밋(widget-login-state 08, 10) 앞서 있고, 이 브랜치의 파일과 겹치지 않는다(`git log`와 `git diff --stat a8018e79a origin/dev`로 손으로 봤다).
- `ListAgents`: 이 기능을 맡은 다른 세션은 없다(앞 세션 `docs/ops-backup-upgrade-spec (인계함)`은 쉬고 있다).

## 셀프 리뷰

`/code-review`, base `a8018e79a`(origin/dev와의 merge-base), 고친 파일 여섯(헌법 판 포함)과 미추적 스물하나(명세, 일지, 프로브 여섯의 파일 열아홉), 커밋 0.

### 표준 축(sonnet, high)

Critical 0. 맞게 확인한 것: 43행과 그 나눔, ADR 본문 포인터 열두 자리와 `check_adr_pointers.py` rc=0, 헌법 판 3.1.12, 프로브 수치(파일 13개, +4.04 MiB, Grype 270→276, errno 11과 13, 0~5ms, rc.1~rc.6, 여섯 칸 동작), `database.py` 인용.

1. Major. 명세 59행의 배포 안내 인용 둘이 원문과 다르다(원문 303행 "데이터베이스를 백업하고 복원하는 절차는 이 안내가 아직 다루지 않습니다.", 386행 "판을 올리는 절차 전체는 이 안내가 다루지 않습니다."). → 고친다. `sed -n '303p;386p' deploy/standalone/README.md`로 손으로 봤고 지적대로다.
2. Major. 새로 지을 구현 파일의 경로를 적었다(층과 포트의 새 모듈 셋, `tools/trace_samples.py`, 새 시험 파일 이름). `to-spec` 63행 위반. → 고친다. 층과 포트의 이름은 남기고 새 파일 경로를 뺀다. 지금 있는 파일을 근거로 든 경로(권한 표, `tools/release.py`, `tests/test_postgres_image_pin.py` 같은 선례)는 남긴다.
3. Minor. 명세 161행의 `.claude/rules/admin.md` 인용이 괄호를 뺀 채 따옴표 안에 있다. → 고친다. `grep -n "409를 내는 것" .claude/rules/admin.md`로 손으로 봤다.
4. Minor. 명세 "ADR과 문서"의 "이력이 든 것은 …"이 ADR 이력의 항목("겹친 '지금 백업'은 409다", "digest만 바꾸는 올림과 복원한 서버의 로그인을 봤다")보다 적다. → 고친다. 목록을 닫지 않고 "이력이 든 것은 ADR 이력이 원천이다"로 일반 조항을 적고 목록은 그 예로 둔다.
5. Minor. ADR 0068 124행(Consequences)에 46행과 같은 포인터가 없다. → 받지 않는다. 46행의 포인터는 "409는 지금 계정을 다루는 경로만 낸다"가 거짓이 되어 단 것이고, 124행은 "명세가 고른다"만 적어 글자 그대로 여전히 참이다(`.claude/rules/adr.md`의 "달지 않는 것").
6. Minor. 처음 나오는 낯선 말(트랜잭션, cron 표현식, digest, uid 10001, advisory lock)에 풀이가 없고, "백업 볼륨"과 "표의 판"이 `CONTEXT.md`에 없다. → 풀이는 고친다(명세 머리 문단에 붙인다). 157행 "데이터베이스의 행 잠금(advisory lock)"은 행 잠금이 아니라 이름 붙인 번호에 거는 잠금이라 사실도 고친다. "백업 볼륨"과 "표의 판"은 용어집에 올리지 않는다. 앞은 Docker 볼륨 하나를 가리키는 배치의 말이고 뒤는 ADR 0066이 정한 말이라, 명세 머리 문단의 풀이로 충분하다(남김).
7. Nit. 55행의 셈 문단 자리 표시. → 셀프 리뷰 반영 뒤 채운다(인계대로).

### 명세 축(본 세션의 모델을 물려받음)

맞게 확인한 것: 머리 표 마흔세 행과 "답한 자리", ADR 포인터 열두 개, 새 아이콘 둘이 lucide-react 1.51.0에 있다, 페이지 크기 50/200, 409 봉투의 뜻(`errors.py`), 트레이스 형식 "1"~"3", 판 꼴 정규식, 판마다의 compose 서비스, 확정 화면의 글.

1. Major. 문턱 실행(`--only-fixed --fail-on critical`)을 재지 않고 도구를 옮기는 티켓에 넘겼다(명세 288행, 287행의 PostgreSQL 이미지 문턱 실행도). → 지금 잰다. `.scratch/ops-backup-upgrade/probes/restore_tools/probe.sh`에 5-3(세 이미지의 문턱 실행과 `--fail-on low` 양성 대조)을 더해 넷째로 돌렸다. 측정 23, 측정 아님 0, 680초(스크립트가 찍은 값). 세 이미지 모두 고칠 수 있는 Critical 0개이고 문턱 실행이 0으로 끝났다. 양성 대조는 2로 걸렸다. `krb5` 여섯은 High 다섯과 Medium 하나이고 고칠 수 있는 것은 CVE-2025-24528(High, 1.22) 하나다. Grype DB는 2026-12-03T06:27:31Z에 지은 것이다. 그래서 명세의 "걸리면 멈춰 묻는다"를 걷고, 앞으로 DB가 바뀌어 걸리면 ADR 0056대로 노트 맨 위에 경고를 싣고 판은 낸다고 고친다.
2. Major. Out of Scope가 "이 명세가 더한 것은 없다"고 적었지만 `.server.lock`이 같은 백업 볼륨으로 `serve` 둘이 뜨는 것을 막는 새 제약이고, multi-instance 기능 계획에 없다. "그 넷을 읽었다"도 받는 쪽은 다섯이다. → 고친다. `grep`으로 다섯 기능 계획(multi-instance, trace-postgres, retention-worker, admin-roles, deploy-package)에 ADR 0068 문단이 있는 것을 손으로 봤다. multi-instance의 `**Blocked by:**`는 `admin-crud`뿐이라 그 기능이 먼저 돌 수 있다. multi-instance와 retention-worker의 기능 계획에 명세가 넘긴 문단을 더하고 `.scratch/plan.md`를 다시 짓는다.
3. Major. 사용자가 고른 시험 자리의 설명("새로 만드는 시험 틀이 없을 것입니다(어림, 아직 다 대 보지 않았다)")과 달리 명세가 새 이음매(테스트 컨테이너 안에서 `docker exec`로 도구를 부른다)를 두고, CI에서 도는지를 첫 티켓에 넘겼다. → 로컬에서 재고(새 프로브 `test_tool_seam`, 아래) 사용자에게 다시 물었다(아래 "사용자에게 다시 물은 것").
4. Major. `docker compose run … serve agent-os backup …`은 이미지의 기본 명령을 통째로 바꾸므로 폴더 인자가 붙지 않고, CLI의 기본값은 상대 경로(`DEFAULT_TRACES = Path("traces")`, 작업 폴더 `/app`)라 트레이스와 백업 폴더가 `/app` 아래로 잡힌다. 복원이면 데이터베이스를 커밋한 뒤 폴더 단계에서 실패한다. → 고친다. `deploy/images/serve.Dockerfile`의 `CMD`와 `src/agent_os/channel/cli/main.py` 68~69행을 읽어 지적대로인 것을 확인했다(코드를 읽었다). 백업 명령은 폴더 인자를 기본값 없이 반드시 받고, 복원은 지우기 전의 확인에서 폴더가 있고 쓸 수 있는지를 본다.
5. Minor. 머리 표 29행의 "이 PC에서 실제 배포 파일 묶음으로 다시 쟀다"가 "백업 도구와 이미지"에는 맞지 않는다(`.scratch/ops-backup-upgrade/probes/restore_tools/`는 바탕 이미지에서 파생한 이미지로 쟀다). → 고친다.
6. Minor. 인용이 원문과 다르다(59행 둘, 161행, 220행, 338행). → 고친다. 같은 길로 다른 인용도 모두 원문과 맞대 보니 317행("예약을 지켜보는 작업이 죽었을 때 화면이 알 수 있게 하는 길"), 346행("디스크가 차는 것을 알리는 길"), 350행("직접 적은 표현식을 '6시간마다 정각'처럼 풀어 보이기"), 280행("올리기 전에 백업한다")도 원문에 글자 그대로 없었다(`grep`으로 손으로 봤다). 함께 고친다.
7. Minor. 판 견주기가 `-rc.N`끼리(rc.6과 rc.7)를 정하지 않는다. → 고친다.
8. Minor. ADR 결정 "위젯 쪽"의 "배포 안내에 그 예시 한 줄을 싣는다"(위젯 쪽 백업 명령을 서버의 cron에 거는 예)가 명세의 배포 안내 목록에 없다. → 고친다. 목록과 "리눅스에서 다시 볼 것"에 더한다.
9. Minor. 예시 플러그인의 둘째 자리(`/usr/share/agent-os/plugins`)가 ADR 이력과 고칠 자리 목록에 없고, "ADR과 문서"의 이력 목록이 실제 이력보다 적다. → 뒤의 것은 표준 축 4와 같이 고친다. 앞의 것은 ADR 결정 "예시 플러그인"이 목록과 복사 명령을 명세에 맡겼고 둘째 자리는 본문을 거짓으로 만들지 않아 이력을 쌓지 않는다(`.claude/rules/adr.md`의 "달지 않는 것"). 다만 명세의 "구현 티켓이 함께 고칠 자리"에 더한다.
10. Nit. 342행 "날짜 칸의 값(29, 30, 31)"이 확정 화면의 날짜 칸(1, 15, 28, 31)과 다르다. → 고친다. 338행의 "예약을 고칠 때 그 주기로 연다"도 날짜가 그 넷 가운데 하나일 때로 좁힌다.

### 새 프로브 `test_tool_seam`

`.scratch/ops-backup-upgrade/probes/test_tool_seam/probe.py`가 윈도 파이썬에서 `docker exec -i agent-os-test-postgres pg_dump -Fc`의 바이트를 받아 같은 길로 끝까지 풀기, 끝을 뗀 덤프의 대조, `pg_restore -f -`와 `psql --single-transaction`의 복원(0x00~0xff를 든 표의 md5가 원본과 같고 덤프에 없던 표가 0개), TCP 접속이 컨테이너 안 5432로는 되고 호스트 포트 25432로는 안 되는지를 쟀다. 측정 4, 측정 아님 0(스크립트가 찍은 값, 커밋하지 않은 스크립트로 돌렸다). CI의 서비스 컨테이너는 재지 않았다.

### 사용자에게 다시 물은 것

> 질문: "백업 기능의 명령 시험이 PostgreSQL 도구(pg_dump, pg_restore, psql)를 어디서 부를까요? 윈도 개발 PC에는 이 도구가 없습니다. 앞서 고르신 시험 자리의 설명은 '새로 만드는 시험 틀이 없을 것(어림)'이었는데, 아래 추천 안은 시험 도우미 하나를 새로 둡니다."
>
> 사용자: "테스트 DB 컨테이너 안에서 부른다 (추천)": "시험이 이미 떠 있는 테스트 데이터베이스 컨테이너 안에서 docker exec로 도구를 부릅니다. 그 컨테이너는 배포와 같은 이미지(도구 18.7)이고 개발 PC에 깔 것이 없습니다. 새 시험 도우미가 하나 생깁니다(명령 앞에 docker exec를 붙이고 접속 포트를 컨테이너 안의 5432로 바꿈). 로컬에서는 방금 프로브로 재서 섰고, CI에서 서는지는 재지 않았습니다(어림. 서지 않으면 CI만 러너에 도구를 까는 길로 바꿉니다)."

고르지 않은 것: "개발 PC와 CI에 도구를 깐다", "명령 시험은 도구를 가짜로 둔다". 처음 띄운 화면은 훅이 한 번 막았고, 같은 digest(`compose.test.yaml`, `deploy/standalone/compose.yaml`, `ci.yml`)와 단독 배포 e2e가 도는 때(`ci.yml` 346행)를 `grep`으로 대 본 뒤 대 보지 못한 문장에 어림을 붙여 다시 띄웠다.

### 반영 결과

고친 것: 표준 축 1, 2, 3, 4, 6(풀이와 advisory lock의 사실), 7과 명세 축 1~10을 모두 위 판정대로 고쳤다. 컨텍스트 압축을 한 번 넘겼고, 압축 뒤에는 "옛 트레이스의 견본"부터 이어 고쳤다. 반영하며 따로 본 것과 판정을 바꾼 것은 셋이다.

- 이음매의 접속 정보를 고치다가, 테스트 컨테이너 안의 `localhost` 접속은 인증 규칙이 `trust`라는 것을 `docker exec agent-os-test-postgres psql -U agent_os -d agent_os -At -c "select type, database, user_name, address, auth_method from pg_hba_file_rules"`로 손으로 봤다(`local`, `127.0.0.1`, `::1`이 `trust`, 그 밖의 주소가 `scram-sha-256`). 그래서 `test_tool_seam`의 port 회차는 포트만 가르고 비밀번호는 보지 않는다. 그 README와 독스트링에 적고, 명세에는 비밀번호를 환경으로 넘기는 길을 `restore_tools`(네트워크 이름으로 붙고 틀린 비밀번호 대조를 뒀다, `probe.sh` 143~144행과 598~603행을 읽었다)와 단독 배포 e2e가 본다고 적었다. 단독 배포의 두 서버가 서비스 이름 `postgres`와 `widget-admin-postgres`로 붙는 것은 `deploy/standalone/compose.yaml` 85, 109, 159, 172행을 읽었다.
- 명세 축 2의 받는 쪽: multi-instance의 Blocked by에 이 기능이 없어 그 기능이 먼저 지어질 수 있다. 그래서 multi-instance 기능 계획 문단과 명세 "티켓을 나눌 때 함께 둘 것"에 양쪽에서 보는 문장을 함께 적었다(`.server.lock`을 들이는 티켓이 서버가 여럿인 배치가 이미 있으면 멈춰 묻는다).
- 명세 축 9의 앞부분을 바꿨다. 결정 "예시 플러그인"의 본문은 그대로 참이지만, Consequences "구현 티켓이 함께 고칠 자리"는 "고칠 자리는 다음과 같다"로 닫은 목록이라 명세가 자리를 더하면 본문만 읽는 구현 티켓이 자리를 놓친다. 그래서 ADR 이력에 "구현 티켓이 함께 고칠 자리가 늘었다"를 더하고 그 글머리에 포인터를 달았다. `uv run python tools/check_adr_pointers.py`가 출력 없이 끝났다.

남긴 것: 표준 축 5(ADR 124행 포인터, 위 판정대로 달지 않는다), 표준 축 6의 용어집(백업 볼륨과 표의 판은 명세 머리 문단의 풀이로 둔다).

셈: 넘겨받은 것 마흔셋(표의 행, 바뀌지 않았다), 사용자가 고른 것 일곱과 고르지 않은 것 하나, 명세가 정한 절 스물둘(`grep -c "^### .*명세가 정했다"`), 이력 하나, 거부한 안 열넷(한 단락에 둘인 절 셋)이다. 명세 머리의 셈 문단에 적었다.

다시 돌린 명령: 커밋의 pre-commit으로 갈음한다(결과는 커밋 뒤 아래에 적는다). 첫 커밋 시도는 pre-commit의 `web-verify` 하나로 막혔다(768초. 나머지 열은 통과). 실패는 위젯 시험 `web/apps/widget/components/pages/WidgetLogin.test.tsx`의 "뜰 때 저장한 대화가 있어도 denied 는 그 저장을 지우지도 빈 대화로 덮지도 않는다"였다. 기대한 세션 저장에는 다시 붙을 실행(`reattach: "run_1"`)이 남아야 하는데, 받은 값은 그 실행이 끝난 뒤의 꼴(`outcome: finished`, `reattach: null`)이었다. 이 브랜치는 `web/`을 건드리지 않았고, 기준 브랜치가 그 뒤 이 파일을 고친 다섯 줄도 이 사례에 닿지 않는다(`git diff HEAD origin/dev`로 봤다). `pnpm -C web exec vitest run --project widget-pages apps/widget/components/pages/WidgetLogin.test.tsx`로 그 파일만 돌리자 36개가 모두 통과했다. 그래서 검사 여럿이 함께 도는 부하 아래에서 흔들린 것으로 보고 다시 커밋했다(어림. 원인은 가르지 않았다). 흔들리는 시험의 회고 후보다.

PR 직전 리뷰에 밀 주장(반영으로 새로 쓴 사실 문장):

- 명세 "예약 창의 늘 보이는 cron 칸": "다시 지을 수 있는 꼴은 셋이다. 분과 시가 숫자 하나씩이고, 나머지가 `* * *`(매일), `* * 요일`(매주, 요일 숫자 하나), `날짜 * *`(매달, 날짜가 1, 15, 28, 31 가운데 하나)인 꼴이다. 그래서 `0 */6 * * *`과 `0 3 30 * *`은 '직접 적기'로 열린다."
- 명세 "다음 실행 미리 보기": "날짜 칸이 고를 수 있는 값(1, 15, 28, 31) 가운데 어떤 달에 없는 날짜는 31 하나다."
- 명세 "백업 도구와 이미지"의 `krb5` 단락: "2026-12-03에 지은 Grype DB로 … 도구를 옮긴 이미지와 serve 바탕 이미지와 postgres 18 이미지 모두 고칠 수 있는 Critical이 0개였고 종료 코드도 0이었다. 같은 DB로 postgres 18 이미지에 `--fail-on low`를 돌린 양성 대조는 2로 걸렸다." ADR 0068 이력의 같은 문장도.
- 명세 Testing Decisions 이음매: "그 컨테이너 안의 `localhost` 접속은 비밀번호를 묻지 않는다(인증 규칙이 `trust`다)", "그 길은 프로브 `restore_tools`가 도구를 다른 컨테이너에서 네트워크 이름으로 붙여 쟀고(틀린 비밀번호가 실패하는 대조를 뒀다)", "같은 이미지의 인증 규칙에서 그런 접속은 `scram-sha-256`으로 비밀번호를 묻는다".
- multi-instance 기능 계획: "서버(`serve`와 위젯 관리 서버)는 뜰 때 백업 볼륨의 잠금 파일 `.server.lock`을 … 쥐고, 쥐지 못하면 뜨지 않는다", "이 행의 Blocked by에 ops-backup-upgrade가 없어 이 행이 먼저 지어질 수 있다."
- retention-worker 기능 계획: "`.server.lock`은 하나만 쥐는 잠금이라 `serve`와 worker가 같은 파일을 쥘 수는 없으므로".
- ADR 0068 이력 "구현 티켓이 함께 고칠 자리가 늘었다": "Consequences의 목록에 든 파일 둘에 고칠 까닭이 하나씩 늘었다", "목록에 없던 자리도 둘 는다".
- 명세 Out of Scope: "받는 기능의 기능 계획 다섯 … 에는 ADR 0068이 2026-12-01에 적었다".
- 명세 셈 문단의 수 넷(일곱, 스물둘, 하나, 열넷).

### ADR 이력 승인

ADR 0068 이력 2026-12-04를 셀프 리뷰 반영 뒤 열한 항목의 쉬운 말 요약과 셀프 리뷰 뒤 바뀐 것(문턱 결과, 새 항목 "구현 티켓이 함께 고칠 자리가 늘었다", 머리의 "여섯" 셈을 뺌)으로 보이고 물었다. 처음 띄운 화면은 훅이 한 번 막았고, 설명의 "한 커밋에 싣는 것"을 `git status --porcelain`으로 대 보고 고쳐 다시 띄웠다.

> 질문: "백업 기능(ops-backup-upgrade)의 설계 결정 기록 ADR 0068에 명세가 더한 이력(2026-12-04)을 승인하시겠습니까? 핵심은 예약 켜고 끄기, 늘 보이는 cron 칸, 경고 넷, 한 트랜잭션 복원과 psql 추가, 판 내기 점검에서 PostgreSQL 이미지도 훑기, 견본을 agent-os run으로 뽑기입니다. 승인하면 명세와 함께 커밋하고 PR을 엽니다."
>
> 사용자: "승인한다 (추천)": "적힌 대로 확정합니다. 명세와 프로브, ADR 이력, 용어집, tech.md, 다른 기능 계획 둘(multi-instance, retention-worker)의 변경을 한 커밋에 싣고, PR 직전 리뷰를 거쳐 PR을 열고 병합합니다."
