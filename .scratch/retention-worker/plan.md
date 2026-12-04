# retention-worker: 별도 worker 명령이 승인 만료 닫기와 보존 기간이 지난 기록 지우기를 주기로 돌린다.
**슬라이스:** 11
**Blocked by:** token-limit

보존 기간·승인 만료·worker(후보 12). 별도 명령 `agent-os worker`가 주기 작업(승인 만료 닫기, 보존 기간 지우기, 담당이 사라진 실행 회수)을 돌린다. 승인 만료는 재개 시점 판정에 더해 worker가 `run_failed` 원인 `approval_expired`를 쓴다. 설정의 원천은 PostgreSQL의 운영 설정 표 하나이고 관리 API GET·PUT으로 바꾼다. ADR 0009의 만료 없음을 뒤집는다(ADR 0042 묶음 ②)

ops-backup-upgrade의 설계가 넘긴 것(2026-12-01, ADR 0068 결정 "Agent OS 쪽은 `serve`가 만든다"와 "백업 예약"): 백업 예약은 `serve`가 스스로 지켜보다가 때가 되면 백업을 만든다. `serve`가 정해진 때에 스스로 되풀이하는 작업은 이것이 처음이다. 이 행이 주기 작업을 맡는 `agent-os worker`를 지으면, 백업 예약을 지켜보는 일을 그 worker로 옮길지를 이 행의 설계가 정한다. 옮기면 worker가 백업 볼륨과 플러그인 폴더와 트레이스 폴더에 닿아야 하고, 화면의 '지금 백업'이 worker에 일을 시키는 길도 있어야 한다.

ops-backup-upgrade의 명세가 넘긴 것(2026-12-04, `.scratch/ops-backup-upgrade/spec.md`의 "한 번에 하나"): 백업 볼륨의 잠금 파일 둘을 운영 체제의 파일 잠금으로 쥔다. `.backup.lock`은 백업이나 복원이 도는 동안, `.server.lock`은 서버가 떠 있는 내내 쥐고, 복원 명령은 둘을 모두 쥐지 못하면 아무것도 바꾸지 않는다. 그래서 복원은 `serve`가 떠 있는 동안 돌지 않지만, `serve` 밖에서 데이터베이스나 트레이스 폴더를 바꾸는 worker는 이 잠금이 모른다. 이 행의 worker가 떠 있는 동안 복원이 돌면 worker의 쓰기(승인 만료의 `run_failed`, 보존 기간 지우기)가 복원 도중의 데이터에 섞인다. 그래서 worker도 복원 명령이 알아볼 잠금을 떠 있는 내내 쥐어야 하고, 백업 예약을 worker로 옮기면 백업을 만드는 동안 `.backup.lock`도 쥐어야 한다. `.server.lock`은 하나만 쥐는 잠금이라 `serve`와 worker가 같은 파일을 쥘 수는 없으므로, 어떤 잠금을 둘지는 이 행의 설계가 정한다.
