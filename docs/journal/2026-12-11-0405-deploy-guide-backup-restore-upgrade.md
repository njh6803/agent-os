# 2026-12-11 (04:05) 배포 안내의 백업·복원·판 올림 절과 WSL 확인 (ops-backup-upgrade 15)

브랜치 `feature/15-deploy-guide-backup-restore-upgrade`, 워크트리 `.claude/worktrees/15-deploy-guide-backup-restore-upgrade`(기준 `origin/dev`). 모델 Sonnet 5.5 / high.

## 사용자 프롬프트

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/ops-backup-upgrade/issues/15-deploy-guide-backup-restore-upgrade.md

지시문의 결정 부분은 다음과 같다. 다음 작업은 배포 안내(`deploy/standalone/README.md`)에 백업·복원·판 올림·판 되돌리기·새 서버로 옮기기 절을 더하고, 이 PC의 WSL Ubuntu에서 처음부터 따라 쳐 보고 프로브로 남기는 일이다. 다음 단계는 구현이고 이번 요청 범위는 구현·리뷰·커밋까지다(PR은 열지 않는다). 티켓 16은 PR #706으로 별도 진행 중이라 뺐다. 티켓 14(PR #707)는 병합됐다.

## 만든 것

- `deploy/standalone/README.md`
  - 8절에 "백업과 복원"(백업 만들기, 서버 밖으로 꺼내기, 복원하기, 백업 파일을 다른 배치에 넣기, 정기 백업)과 "새 판의 예시 플러그인 받기"를 더했다. 로그인 쿠키는 복원 뒤에도 기한 안이면 통하고 `rotate-key`로 끊는다는 것도 이 절에 있다.
  - 11절에 "판 올리기", "판 되돌리기", "새 서버로 옮기기"를 더했다. 절 번호는 그대로 두고(13절을 가리키는 시험과 문장이 많다) 하위 절로 넣었다.
  - 거짓이 된 문장을 고쳤다. 8절 "백업하고 복원하는 절차는 이 안내가 아직 다루지 않습니다"와 "필요한 파일을 직접 복사하십시오", 11절 "판을 올리는 절차 전체는 이 안내가 다루지 않습니다"와 "그 절차는 아직 이 안내에 없습니다". `다루지 않`·`아직`·`직접 복사`·`이 안내에 없`으로 다시 grep해 남은 것이 다른 사실을 말하는 문장인지 읽었다.
- `.scratch/ops-backup-upgrade/probes/deploy_guide_wsl/`: 안내의 명령을 WSL에서 처음부터 치는 `walk.sh`와 기록(`results.tsv`, `transcript.txt`, `summary.json`), `README.md`. 프로브 표(`probes/README.md`)에 한 줄을 더했다.

## 확인에서 알게 된 것

세 번 돌렸다(통과 69·어긋남 2 → 71·1 → 78·0). 앞의 결함은 모두 프로브의 것이었다. 결과와 한계는 프로브 `README.md`가 원천이고, 여기에는 안내를 바꾼 것만 적는다.

- 티켓의 조건(운영자 계정의 600 파일을 표준 입력 꼴로 넣으면 백업 볼륨에 uid 10001 소유로 써지고 복원 명령이 읽는다)이 섰다. 그래서 안내를 썼다. 멈춰서 사람에게 물을 일은 없었다.
- `docker compose cp`가 꺼낸 파일은 644라, 안내가 `chmod 600`을 시킨다(백업은 비밀번호 해시와 서명 키가 들어 있다).
- 운영자 계정의 `cp -a`는 root 소유의 키 파일(`tls/privkey.pem`, `portal/keys/portal.pem`)에서 `Permission denied`로 멈춘다. 그래서 안내의 "판 올리기"가 `sudo cp -a`를 시키고, "새 서버로 옮기기"가 `sudo tar -cpf`·`-xpf`를 시킨다(소유와 권한이 남는지는 `.scratch/ops-backup-upgrade/probes/deploy_guide_wsl/walk.sh`가 단언하고 다시 낸다).
- `rotate-key`는 친 직후가 아니라 10초 뒤부터 듣는다(명령이 찍는 글). 안내가 그 10초를 적는다.
- `cp -r`이 이미 있는 이름에 하면 같은 이름의 파일은 새 판의 것으로 덮이고 운영자가 더한 파일은 남는다. 그래서 안내는 먼저 호스트로 꺼내 두게 한다(`docker compose cp`로 폴더도 꺼낼 수 있다는 것은 같은 프로브가 단언한다).
- cron은 작업 폴더를 물려주지 않아 `cd`가 없으면 `no configuration file provided: not found`다. `-T`를 뺀 줄도 cron에서 돌았다. 안내의 줄에는 `-T`를 남기되 `-T`가 필요하다고 적지 않았다.

## 인계 시점의 상태 (셀프 리뷰 직전)

이 세션의 제목은 `feature/15-deploy-guide-backup-restore-upgrade`였다. 컨텍스트가 인계 문턱을 넘은 채 `셀프 리뷰 직전` 경계에 와서 새 세션에 넘긴다.

- 작업 트리에 커밋하지 않은 변경이 있다. 수정은 `deploy/standalone/README.md`, `.scratch/ops-backup-upgrade/probes/README.md`, 티켓 15이고, 미추적은 `.scratch/ops-backup-upgrade/probes/deploy_guide_wsl/`(`walk.sh`, `README.md`, `results.tsv`, `transcript.txt`, `summary.json`)와 이 일지다.
- 티켓 15는 `Status: done`이고 체크박스 17개가 모두 `[x]`다. 그러나 "검증 명령이 모두 초록이다" 두 칸은 `run_checks.py` 결과를 보기 전에 표시했다. 새 세션이 게이트를 보고 맞지 않으면 `[ ]`로 되돌리고 `Status`를 고친다.
- `uv run python tools/run_checks.py`는 이 세션이 백그라운드로 돌리다가 인계 때문에 멈췄다. 멈추기 전에 check-ticket, check-notes, lint-imports, zizmor, check-instructions, check-type-escapes, pyright, pyright-linux, run-hooks가 통과했다. pytest 쪽은 끝나지 않았으니 결과는 없다. 새 세션이 다시 돈다(Bash `timeout` 600000 또는 백그라운드). 린트(`uv run ruff check . && uv run ruff format --check .`)는 앞서 `ruff=0 fmt=0`이었다.
- 아직 안 한 일은 셋이다. `/code-review`(고정점은 `git merge-base origin/dev HEAD`, 표준 축 sonnet·high와 명세 축, 두 브리프에 "주장 검증" 목록 10항을 붙인다)와 그 반영, 이 일지의 `## 다음`과 검증 결과 쓰기, 커밋. PR은 열지 않는다.
- 셀프 리뷰에서 특히 볼 것은 둘이다. 안내에 적은 명령이 `walk.sh`와 `results.tsv`가 실제로 친 꼴과 같은지, 프로브 `README.md`의 근거 문장이 `results.tsv`·`transcript.txt`와 맞는지.
- 지운 곳이 있는 임시물은 커밋하지 않는다. `C:\project\agent-guide-walk-dist`(rc.1·rc.2 묶음), 로컬 이미지 `agent-os-guide/*:0.1.0-rc.1`·`rc.2`, 테스트 DB 컨테이너(`compose.test.yaml`)가 남아 있다. 커밋 뒤에 정리하고 보고한다. 스크래치패드의 `build_images.sh`와 `walk-out*`은 저장소 밖이다.
- 티켓 16은 PR #706으로 별도 진행 중이라 이 일에서 뺐다. #706과 방금 병합된 #707이 `_pipe_restore` 근처와 `tests/test_backup_restore_command.py`를 함께 고쳐, 나중에 병합되는 쪽에서 글자 충돌이 날 수 있다. 그쪽이 푼다.

## 인계 지시문

아래 열 줄이 새 세션의 첫 메시지다.

```
다음 작업: .scratch/ops-backup-upgrade/issues/15-deploy-guide-backup-restore-upgrade.md. 배포 안내의 백업·복원·판 올림·판 되돌리기·새 서버로 옮기기 절과 WSL 확인 프로브가 워크트리에 커밋 전 상태로 다 있고, 셀프 리뷰부터 이어 커밋까지 한다
다음 단계: 구현
어디서: 새 세션. 이 세션이 워크트리에 있고 같은 브랜치를 잇는다: git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/ops-backup-upgrade/issues/15-deploy-guide-backup-restore-upgrade.md
브랜치: feature/15-deploy-guide-backup-restore-upgrade
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-11-0405-deploy-guide-backup-restore-upgrade.md 의 "인계 시점의 상태"
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경(안내, 프로브, 티켓 15, 일지)이 워크트리에 있다. 셀프 리뷰(/code-review)부터 한다. docs/journal/2026-12-11-0405-deploy-guide-backup-restore-upgrade.md
확인할 선행 조건: 전체 게이트(run_checks.py)의 pytest 쪽은 끝나지 않은 채 멈췄다. 티켓 15의 검증 두 칸이 이미 [x]이니 결과를 보고 맞는지 확인한다
이번 요청 범위: 구현·리뷰·커밋까지(PR은 열지 않는다)
```

open-session을 부른다 2026-12-10T19:09Z

## 셀프 리뷰와 반영 (두 번째 세션)

고정점은 `eb402761e`(커밋 0개, 수정 3개, 미추적 일지와 프로브 폴더). 표준 축은 sonnet·high, 명세 축은 세션 모델로 돌렸다.

고친 것(안내 `deploy/standalone/README.md`와 프로브 README, 티켓):

- `rotate-key`가 로그인을 "모두 끊는다"고 적은 문장을 고쳤다. 그 명령의 출력이 "갱신으로 로그인은 이어집니다"라고 적는다(`ROTATED_TEXT`). 안내는 이제 "옛 서명 키로 만든 로그인 쿠키를 끊고 싶으면"이라 쓰고, 갱신으로 이어지는 로그인까지 끊는 명령은 아니라고 적는다.
- cron 줄은 root의 crontab으로만 쳤다. 안내를 "root로 `crontab -e`"로 좁혔다.
- 판 올리기: 백업 명령이 없는 옛 판의 예외를 맨 끝 문단에서 첫머리로 옮겼다. 차례대로 따르는 사람이 2번의 백업에서 먼저 막히지 않게 하려는 것이다.
- 복원하기에 "지금 데이터를 남기려면 복원 전에 백업을 하나 더 만든다"를 더했다(ADR 0068의 복원 확인 항목).
- 꺼내기에 `docker compose down` 뒤에는 컨테이너가 없어 꺼낼 수 없다는 주의를 더했다(`standalone_bundle` 프로브의 값).
- 새 서버로 옮기기의 `tar` 파일은 644로 나오므로 `sudo chmod 600 agent-os-folder.tar`를 더했다. WSL에서 손으로 쳐 봤다(root `umask` 0022, 644에서 600).
- 예시 플러그인 절에 `rules.toml: 바뀜`일 때 읽는 줄(`--entrypoint cat serve /usr/share/agent-os/plugins/rules.toml`)을 더했다. 이미지에서 `docker run --entrypoint cat`으로 15줄을 읽은 것을 손으로 봤고, compose의 `run`으로 그 줄 자체를 친 것은 아니다.
- `--keep`이 밀려난 백업을 볼륨에서 지운다는 문장을 더했고, 판 되돌리기 3번에 그 때문에 볼륨에 없을 수 있다고 적었다.
- 꺼낸 파일이 644인 까닭을 "cp가 만든다"에서 "644로 나온다"로 바꿨다. 가른 적이 없는 원인이기 때문이다.
- 프로브 README: `results.tsv`의 모양 설명, "7분 안팎"(첫 백업 18:54:33Z와 마지막 백업 19:00:21Z 사이가 6분 남짓이고 앞 준비는 재지 않았다고 고쳤다), 반쯤 남은 백업의 복원 거절은 이름의 꼴 검사에서 먼저 걸린 것이라는 점, 위젯 쪽 `y` 질문 pty는 치지 않았다는 점, `rotate-key`의 범위, 손으로 본 것 셋(Ubuntu 22.04.5, tar 권한, rules.toml 읽기)을 적었다.
- 티켓 15의 WSL 칸에 한계를 적었다. 올리기는 같은 이미지에 태그 둘을 붙여 친 것이고 이미 낸 판(rc.1~rc.6)에서 올리는 손 백업은 `upgrade_note` 프로브가 쳤다.

남긴 것:

- 위젯 쪽 복원의 `y` 질문을 pty로 치는 확인. 두 쪽이 같은 코드 계약이라 안내는 같은 꼴로 적었고, 프로브 README의 "이 확인이 보지 못하는 것"에 적었다.
- 표준 축의 smell 하나: 두 쪽 명령 쌍의 반복(Duplicated Code). 안내 문서의 성격상 두 쪽을 나란히 적는 것이 맞아 고치지 않았다.
- 명세 축 (c)6 "되돌린 판은 그 백업을 읽지 못하므로 보관용"은 명세 5번(제품 판 견줌)의 결정이고 이 프로브가 재지 않았다. 그대로 두었다.

PR 직전 리뷰에 밀 주장으로 넘길 새 문장: "안내의 `rotate-key`는 로그인 쿠키의 서명 키만 바꾸고 갱신으로 이어지는 로그인은 끊지 않는다", "cron 줄은 root의 crontab으로 쳤다", "`docker compose down` 뒤에는 `docker compose cp`로 꺼낼 수 없다", "`tar`가 만든 파일은 644라 `chmod 600`이 필요하다".

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5로 `--base origin/dev` 범위(파일 12개)를 한 번 돌렸다. `Seat: not assigned`(Plan: Free)였지만 `review_completed`까지 끝났다. Critical·Major는 없고 지적은 CLI 5건과 서브에이전트가 직접 찾은 것이다. 지정한 네 문장은 `rotate-key`(코드를 따라가 맞다), `docker compose down` 뒤 `cp` 불가(반례 없음)는 맞고, cron은 안내 본문이 root로만 적어 범위와 맞고, `tar` 644는 "umask 022가 기본인 서버에서"라는 조건이 붙는다고 짚었다. 이 보고에서 서브에이전트가 안내 명령을 직접 친 것은 없다.

고친 것(PR을 열기 전, 값이 작아 고쳤다):

- 꺼낸 백업 파일이 `chmod 600` 전까지 644로 열려 있다(안내의 꺼내기와 판 올리기 2번). 꺼내기 앞에 `mkdir -p -m 700 <호스트 폴더>`를 더했다. 이미 있는 폴더는 권한을 바꾸지 않는다고 적었다(손으로 봤다, 755인 폴더는 700으로 바뀌지 않는다).
- 새 서버로 옮기기의 `tar` 묶음이 만들어진 순간부터 닫을 때까지 644다. `sudo sh -c 'umask 077; tar -cpf …'`로 처음부터 600으로 만들게 바꿨다. 그런데 `sudo`로 만든 파일은 root 소유라 운영자 계정이 `scp`로 옮기지 못한다. 서브에이전트가 짚은 것이 아니라 이 수정을 따지다 드러난 틈이어서 `sudo chown "$USER"`를 더했다. 이전 판의 `sudo chmod 600`은 그 틈을 안은 채였다. umask 077로 만든 `tar`가 600이고, 풀어도 `root:101 640`인 키 파일 권한이 남는 것을 WSL에서 손으로 봤다.
- 판 올리기 5번과 판 되돌리기 4번에, `proxy/`의 파일을 바꿨으면 6절의 두 명령(문법을 보고 다시 읽히기)을 치라고 더했다. 11절 첫머리 불릿이 이미 적은 점이 차례 안에는 빠져 있었다. 새 서버로 옮기기 6번은 새 서버에 프록시 컨테이너가 아직 없어 첫 `up -d`가 새 설정을 읽으므로 같은 점검이 필요 없다고 판정했다.
- `agent-os.before`가 이미 있으면 `cp -a`가 그 안에 겹쳐 복사한다(두 번째 올리기). 먼저 지우거나 이름을 바꾸라고 적었다. 손으로 쳐 겹침을 봤다.
- 판 되돌리기 2번에 `.env`가 사본으로 통째로 바뀌므로 올린 뒤에 고친 것은 다시 고치라고 더했고, 3번에 `<이름>`이 올리기 2번의 백업 이름이라고 못 박았다.
- 복원하기의 "살아 있던 로그인이 기한 안이면 다시 통합니다"가 과했다. 갱신 번호는 해시로 DB에 있어(`src/agent_os/http/logins.py`) 백업 뒤에 갱신한 브라우저는 복원한 DB에 그 번호가 없다. "접근 쿠키가 기한 안인 것은 통하고, 백업 뒤에 갱신한 브라우저는 다시 로그인해야 할 수 있다"로 고쳤다. 코드를 읽어 쓴 문장이고 요청을 보내 보지 않았다.

남긴 것과 이유:

- `walk.sh`에 `trap`이 없어 도중에 끊기면 호스트 root의 crontab에 매분 백업 줄이 남는다. 스크립트를 고치면 `results.tsv`가 그 스크립트의 결과가 아니게 되고 다시 도는 값이 크다. 프로브 README에 한계로 적었다. 인자 폴더를 지우는 안전장치(절대 경로, 표지 파일, `rm` 실패에 멈춤)는 `walk.sh`에 있다고 서브에이전트가 짚었다.
- rootless Docker에서는 root의 cron이 운영자의 데몬에 닿지 못할 수 있다. 안내는 root 데몬 서버로 쓰고 이 확인도 그 갈래를 보지 않았다. 프로브 README에 적었다.
- 오탐: CLI 지적 5(복원이 빈 DB에서 성공하는지)는 `walk.sh`가 볼륨 0개 확인 뒤 복원했고 통과했다. CLI 지적 1(비밀 치환 뒤 `grep -F` 재확인)은 비밀이 일회용이고 `transcript.txt`에는 이미 가려져 있다.

PR을 연 뒤 PR 봇 리뷰에 밀 주장으로 남기는 새 문장은 이렇다. "`umask 077`으로 만든 `tar`는 600이고 `sudo chown`으로 소유를 돌려도 권한은 600이다", "`agent-os.before`가 있는 채 `cp -a`를 하면 안으로 겹쳐 복사된다", "백업 뒤에 갱신한 브라우저는 복원한 DB에 갱신 번호가 없어 다시 로그인해야 할 수 있다".

## 검증 결과

- `uv run python tools/run_checks.py`는 처음 맞는 한 바퀴를 마쳤다. check-notes, lint-imports, check-ticket, zizmor, check-instructions, check-type-escapes, pyright, pyright-linux, run-hooks, pytest(846.6초), web-verify(953.4초)가 모두 Passed다. 이 한 바퀴는 위 반영 일부가 들어가기 전에 시작했으므로, 반영 뒤에 `tests/tools/test_deploy_guide.py`(84개 통과), `tools/check_md_tables.py`, `tools/check_line_separators.py`(둘 다 출력 없이 종료)와 `uv run ruff check . && uv run ruff format --check .`(통과)를 다시 쳤다. 커밋 직전 판정은 그 커밋의 pre-commit이 갈음한다.
- 커밋 `b4adfbb82`의 pre-commit은 두 번째 시도에서 통과했다. 첫 시도는 pytest의 `test_이_저장소의_추적_파일에_날것_줄_구분_문자가_없다`와 줄 구분 검사가 막았다. `probes/deploy_guide_wsl/results.tsv`의 한 기록(`walk.sh`가 `head -c`로 한글 중간을 자른 것)이 UTF-8이 아니었다. 끊긴 끝 바이트 둘(9610바이트에서 9608바이트)을 지우고 README에 적었으며, 그 검사와 시험을 다시 쳐 통과한 뒤 다시 커밋했다. 앞서 `run_checks.py`를 돌릴 때는 그 폴더가 아직 추적되지 않아 그 시험이 보지 않았고, 파일을 스테이지한 뒤의 pre-commit이 처음 잡았다(그 시험이 추적 파일만 본다는 것은 시험 이름에서 읽었다). 인용 대조 경고 여섯 건은 막지 않는 경고이고, 모두 "밀 주장"이나 제안 문장을 따옴표로 쓴 것이라 그대로 두었다.
- 티켓 15의 검증 두 칸은 이 결과를 보고 맞다고 확인했다.
- 임시물 정리: `C:\project\agent-guide-walk-dist`(묶음 둘)와 `agent-os-guide/*` 이미지 열 개(태그 기준)를 지웠다. 테스트 데이터베이스 컨테이너 `agent-os-test-postgres`(9일째 떠 있고 다른 세션이 쓴다)는 그대로 두었다.
- 변경하지 않은 것: PR은 열지 않는다. 티켓 16(PR #706)과 겹치는 파일은 없다(`sibling_overlap` 결과 "함께 고친 파일 없음").

## 회고

후보 일곱, 판정은 승인 1, 기각 6, 넘김 0이다.

- 승인 1: 티켓의 검증 칸을 게이트 결과를 보기 전에 `[x]`로 표시했다. 사건은 첫 세션이 `run_checks.py`가 끝나기 전에 티켓 15의 검증 두 칸을 표시한 것이다(둘째 세션이 인계 글로 알고 다시 돌려 통과를 확인했다. 인계 글은 이 일지의 "인계 시점의 상태"). 같은 일을 다룬 대기열 항목은 `--search`로 찾지 못했다(`검증.*칸.*표시`, `게이트.결과.*표시`, `초록.*표시.*전에` 모두 맞은 항목 없음). 손상이 없고 같은 실수의 첫 번째라서 반영하지 않고 새 항목 `ticket-verify-boxes-before-gate`로 두었다(1회차).
- 기각 1: 셀프 리뷰가 잡은 문서의 근거 어긋남(`rotate-key`가 "모두 끊는다", cron 줄의 `docker` 그룹 사용자, "7분 안팎", `cp`가 644를 "만든다"). `code-review`의 주장 검증 목록(근거의 종류, 닫힌 주장)이 겨눈 기준을 어겨 리뷰가 잡은 사건이라 회차 셈에서 뺀다. 검사로 옮길 수 없고 표준에 더할 새 판단 기준도 아니다.
- 기각 2: 중단된 게이트가 남긴 `web/judge-*` 임시 트리. `web-verify`가 지우게 이미 만들어져 있고(트리 안의 `.judge-tree`가 그렇게 적고, 이번 게이트가 지웠다) 손으로 본 대로 사라졌다.
- 기각 3: 내 영어 중간 문장 둘을 PreToolUse 훅이 한국어로 쓰라고 알렸다. 훅이 그 자리에서 알렸으므로 새 검사는 필요 없다.
- 기각 4: Grep의 긴 줄 생략 알림을 훅이 알렸다. 이미 있는 훅이 알렸다.
- 만료: 대기열의 `coderabbit-review-hands-back-before-cli-finishes`(2회차)와 `llm-local-exit3-tests-passed`(1회차)를 닫았다. `tools/queue_open_rows.py`가 작업 트리와 `--ref origin/dev` 둘 다에서 만료할 항목으로 냈다(승인 줄의 가장 늦은 날짜가 2026-11-26이고 둘 다 사람 몫도 회차 5 이상도 아니다). 상태 줄을 `만료 2026-12-11 (ADR 0036)`으로 고쳤다.
- 기각 6: PR 직전 리뷰를 반영하며 WSL을 손으로 치다가 PowerShell의 따옴표 때문에 `$d`가 비어, 시험 폴더 둘(`agent-os`, `agent-os.before`)이 WSL root의 홈에 만들어졌다. 내용을 열어 방금 만든 시험 파일뿐인 것을 보고 그 둘만 지웠다(`rm -rf`에는 빈 변수가 아니라 경로 둘을 직접 줬다). 잃은 것이 없고 같은 실수의 첫 번째라 반영하지 않는다. 같은 일이 되풀이되면 "WSL 명령은 스크립트 파일로 치고 경로를 인자로 넘긴다"를 센다.
- 기각 5: 서브에이전트 보고의 줄 번호가 명세의 번호와 맞지 않았다(명세 43행 등). 한 번의 어긋남이고 사건의 손상이 없으며 내가 그 줄을 grep으로 다시 찾아 풀었다.

## PR 봇 첫 회차 (PR 708)

CodeRabbit의 첫 리뷰는 Critical 1, Minor 7이었다. claude-review는 지적 없음이었다.

- 고쳤다: Critical(`walk.sh`가 원래 crontab을 합쳐 `transcript.txt`에 찍는 줄, 탐침이 더한 세 줄만 찍게 바꿨다. 기록은 손으로 읽어 세 줄뿐인 것을 봤다), 새 서버로 옮기기의 키 파일 그룹 번호(안내에 푼 뒤 `chown`을 다시 치라고 더했다), 티켓 15의 `rotate-key` 문장, 티켓의 위젯 쪽 `y` 질문과 `compose run … --entrypoint cat` 줄에 "보지 않았다"를 덧붙인 것, 회고 대기열 항목을 만료된 `ticket-box-checked-before-action`에 이어 2회차로 센 것.
- 보류했다(스크립트를 고치면 다시 돌려야 해서): `walk.sh`의 `trap`, `walk-partial`의 이름 규칙 문제, `head -c`의 UTF-8 절단. 셋 다 프로브 README의 한계에 적었다.

## 다음

- 프로브 `walk.sh`를 다시 돌 일이 생기면 위 보류 셋(`trap`, `walk-partial` 이름, `head -c` UTF-8)을 먼저 고친다. 이 PR에서는 하지 않았다.
- 이 브랜치로 PR을 열고 병합한다(사용자가 "pr 열고 병합"이라고 했다. 이 세션이 `next-session` `merge.md`대로 한다). 느낌표 PR이 아니다. 이 변경은 문서와 프로브뿐이라 운영자가 올릴 때 손댈 것이 없다.
- 티켓 16(PR #706)과 방금 병합된 티켓 14(PR #707)는 `_pipe_restore` 근처와 `tests/test_backup_restore_command.py`를 고쳤다. 이 브랜치는 그 파일을 건드리지 않아 충돌이 없다.
- 이 브랜치가 병합되면 `ops-backup-upgrade` 기능에서 남은 열린 티켓을 `.scratch/plan.md`에서 고른다. 티켓 16이 닫히면 마지막 티켓을 닫는 커밋이 기능 계획의 `**끝:**` 줄과 기능 단락을 싣는다.
- 임시물은 이미 정리했다(위 "검증 결과"). 테스트 DB 컨테이너(`compose.test.yaml`)만 다른 세션이 쓰므로 남겨 둔다.

## 인계

> 사용자: pr열고 병합

이 요청은 앞의 "구현·리뷰·커밋까지(PR은 열지 않는다)" 범위를 넘는다. 이 세션은 PR 직전 리뷰(CodeRabbit CLI)를 돌려 지적을 반영하고(위 "PR 직전 리뷰") 커밋 `94c024030`까지 마친 뒤, 컨텍스트가 23만 토큰을 넘어 `커밋 뒤` 경계에서 인계했다. 푸시와 PR은 아직 없다(원격에 이 브랜치가 없다).

지시문:

```
다음 작업: .scratch/ops-backup-upgrade/issues/15-deploy-guide-backup-restore-upgrade.md. 배포 안내의 백업·복원·판 올림 절을 PR로 열어 병합한다
다음 단계: PR 반영·병합
어디서: 새 세션. 이 세션이 워크트리에 있으므로 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다.
시작 프롬프트: PR을 열고 병합한다. 먼저 .claude/skills/next-session/merge.md를 Read로 열어 따른다.
브랜치: feature/15-deploy-guide-backup-restore-upgrade
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: 이 일지(docs/journal/2026-12-11-0405-deploy-guide-backup-restore-upgrade.md)의 "PR 직전 리뷰", "검증 결과", "다음". PR 본문은 .github/PULL_REQUEST_TEMPLATE.md를 채운다.
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-11-0405-deploy-guide-backup-restore-upgrade.md. 커밋 b4adfbb82·cee4b3a28·94c024030까지 했고 푸시와 PR은 없다. 전체 게이트와 세 커밋의 pre-commit은 통과했고, 셀프 리뷰와 PR 직전 CodeRabbit CLI 리뷰(Critical·Major 없음)의 반영은 끝났다(일지). 사용자가 "pr열고 병합"이라고 했으므로 푸시, PR 제목과 본문 확인, 병합은 묻지 않는다. PR은 사용자 수준 git-pr 스킬의 순서(base는 dev, 푸시 뒤 열기)대로 열되 본문은 저장소의 PR 서식으로 채운다. 제목은 첫 커밋과 같은 꼴(docs 타입, 끝에 (ops-backup-upgrade 15))이고 느낌표 PR이 아니다(문서와 프로브뿐). 서식의 체크리스트에는 일지의 PR 직전 리뷰 결과를 옮긴다(CLI가 끝까지 돌았다, Seat not assigned, 지적 5건과 직접 찾은 것 가운데 유효 반영·보류·오탐). "리뷰어 참고"에는 일지 "PR 직전 리뷰" 끝의 밀 주장 셋을 적는다. 병합 전 일지와 회고는 이미 일지에 있다. 새로 푸시하는 일지 수정은 claude-review를 한 번 더 돌리므로 모아서 한다(merge.md 2). 병합 뒤 일지 "다음"의 `ops-backup-upgrade` 남은 티켓(16)을 .scratch/plan.md에서 확인한다.
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-10T23:08:30Z
