# 02: 위젯 쪽 백업 만들기와 목록 명령

**What to build:** 운영자가 서버에서 `widget-admin backup create --backups <폴더>`를 치면 백업 폴더에 `widget-backup-<만들기 시작한 UTC 시각>.tar` 파일 하나가 생긴다. 그 안에는 머리 정보, 위젯 쪽 데이터베이스(위젯 설정과 위젯 미리보기 페이지 설정과 바꾼 기록이 든 데이터베이스)의 덤프, 다 만들었다는 표지가 든다. `--keep N`을 주면 서버 명령으로 만든 위젯 쪽 백업 가운데 최근 N개만 남기고 오래된 것을 지운다. 운영자가 서버의 cron에 이 줄을 걸어 위젯 쪽을 정기적으로 백업한다(ADR 0068 결정 "위젯 쪽"). `widget-admin backup list --backups <폴더>`는 01과 같은 칸으로 목록을 찍는다.

01과 같은 꼴(이름, 머리 정보, 잠금, 치우기, 실패의 기록, 목록)을 위젯 관리 서버의 패키지(`widget_admin`)에 따로 짓는다. 두 패키지는 서로 import하지 않고 코드를 나눠 쓰지 않는다(ADR 0064). 시험은 01이 공용 자리에 둔 도구 이음매를 쓴다. 그래서 01 뒤에 든다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "백업 하나의 꼴", "한 번에 하나", "만들다 만 것 치우기", "실패의 기록", "서버 명령", "층과 포트"의 끝 글머리, Testing Decisions 1의 "위젯 쪽"이다. 결정은 ADR 0068 결정 "위젯 쪽", "백업 하나의 꼴", "한 번에 하나"다.

**Blocked by:** 01

**Status:** ready-for-agent

### 백업 파일과 명령

- [ ] 백업 하나는 압축하지 않은 tar 파일 하나이고 멤버는 `manifest.json`, `database.pgdump`, `finished.json` 차례다. 머리 정보의 `side`는 `widget`이고 `trace_format` 칸이 없다. 그 밖의 칸과 이름 꼴(`widget-backup-<YYYYMMDDTHHMMSSZ>`), `.partial`에서 `.tar`로 바꾸는 차례, 같은 이름이면 실패하는 것은 01과 같다(명세 "백업 하나의 꼴")
- [ ] `widget-admin backup create --backups <폴더> [--keep N]`과 `widget-admin backup list --backups <폴더>`를 더한다. `--backups`는 기본값 없이 받고, 빠지면 argparse가 2로 끝낸다. 종료 코드와 표준 출력·표준 에러의 쓰임은 01과 같다
- [ ] `--keep N`은 트리거가 `command`인 성공한 위젯 쪽 백업만 시작한 때의 차례로 세어, N개를 넘는 오래된 것을 지운다. 실패의 기록은 세지도 지우지도 않는다
- [ ] 데이터베이스 주소는 지금처럼 `WIDGET_ADMIN_DATABASE_URL`에서 읽고, 도구에는 비밀번호를 `PGPASSWORD`로 넘긴다

### 잠금, 치우기, 실패의 기록

- [ ] 위젯 쪽 백업 폴더의 `.backup.lock`을 01과 같은 규칙(리눅스 `fcntl.flock`, 윈도 `msvcrt.locking`, 리눅스에서만 `pass_fds`)으로 쥔다. 쥐지 못하면 "다른 백업이나 복원이 도는 중이다."와 1이다
- [ ] 남은 `.partial`을 치우는 것, 실패의 기록의 칸과 글, 기록 이름의 `-2`·`-3`, 도구 오류 글을 표준 에러에만 마지막 20줄까지 찍는 것은 01과 같다. 그 찍기는 05의 복원 명령도 쓰도록 `widget_admin` 안에서 만들기와 복원이 함께 부르는 한 자리에 둔다. `CONTEXT:`·`DETAIL:` 줄 거르기는 05가 그 자리에 더한다

### 시험(`tests/widget_admin/` 아래, 명세 Testing Decisions 1의 "위젯 쪽")

- [ ] 01의 만들기, 잠금(별도 프로세스의 `kill -9` 사례 포함, 리눅스에서만, 시험 본문에서 플랫폼으로 가른다), 남은 것, 목록, 실패의 글, 인자 사례를 위젯 쪽 이름으로 둔다
- [ ] `--keep`이 서버 명령으로 만든 위젯 쪽 백업만 세어 지우고, 실패의 기록은 남긴다

### 문서와 검증

- [ ] `.claude/rules/widget-admin.md`에서 이 변경이 거짓으로 만드는 문장이 있으면 고친다(규칙 파일을 고치기 전에 Skill 도구로 `writing-for-agents`를 부르고, 고친 규칙은 새 세션에서 불러 본다)
- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
