이 판부터 두 서버(`serve`와 `widget-admin`)가 백업을 쌓는 볼륨(`backups`, `widget-backups`)을 하나씩 갖고, 서버를 띄울 때 `--backups /data/backups`를 반드시 받습니다. 데이터베이스에는 백업 예약을 담을 표가 하나 늘어납니다(표 판 0003). 표 판이 올라간 데이터베이스는 옛 판의 서버가 읽지 못하므로(옛 판은 "데이터베이스가 이 판보다 새롭습니다."를 찍고 뜨지 않습니다), 올리기 전에 지금 판에서 백업을 떠 두어야 되돌릴 수 있습니다. 지금 판에는 백업 명령이 없어 손으로 뜹니다.

1. 지금 풀어 둔 묶음 폴더를 통째로 복사해 둡니다. 되돌릴 때 옛 `compose.yaml`과 `.env`를 쓰기 때문입니다. 예를 들어 묶음 폴더가 `agent-os`라면 `cp -r agent-os agent-os-old`를 칩니다. 지금 판의 손 백업(`hand-backup`)과 새 판에서 꺼낼 백업(`new-backup`)을 둘 폴더도 묶음 폴더 옆에 만듭니다. 묶음 폴더가 `agent-os`라면 그 윗 폴더에서 `mkdir hand-backup new-backup`을 칩니다.
2. 지금 판의 묶음 폴더 안에서 서버를 멈추고 손으로 백업합니다. 데이터베이스는 떠 있어야 합니다. 어느 판인지에 따라 칠 줄이 다릅니다.

   rc.1(데이터베이스가 없는 판)은 서버만 멈추고 두 볼륨의 파일만 묶습니다.

   ```
   docker compose stop serve
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . > ../hand-backup/plugins.tar
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . > ../hand-backup/traces.tar
   ```

   rc.2부터 rc.4까지(Agent OS 데이터베이스만 있는 판)는 데이터베이스 덤프를 하나 더합니다.

   ```
   docker compose stop serve
   docker compose exec -T postgres pg_dump -U agent_os -d agent_os -Fc > ../hand-backup/agent-os.dump
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . > ../hand-backup/plugins.tar
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . > ../hand-backup/traces.tar
   ```

   rc.5 이후(위젯 쪽 데이터베이스까지 있는 판)는 서버 둘을 멈추고 덤프 둘을 뜹니다.

   ```
   docker compose stop serve widget-admin
   docker compose exec -T postgres pg_dump -U agent_os -d agent_os -Fc > ../hand-backup/agent-os.dump
   docker compose exec -T widget-admin-postgres pg_dump -U widget_admin -d widget_admin -Fc > ../hand-backup/widget-admin.dump
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . > ../hand-backup/plugins.tar
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . > ../hand-backup/traces.tar
   ```

   끝나면 `../hand-backup`의 파일 크기가 0이 아닌지 봅니다. 백업에는 계정의 비밀번호 해시와 로그인 서명 키가 들어 있으니 다른 사용자가 읽지 못하는 곳에 둡니다.
3. 새 묶음의 `compose.yaml`로 통째로 바꿉니다. 운영자가 바꾼 것은 `compose.override.yaml`에 두었으므로 통째로 바꿔도 잃는 것이 없습니다. 다만 덧씌움 파일에서 `serve`나 `widget-admin`의 `command:`를 바꿔 썼다면 거기에 `--backups`와 `/data/backups`를 두 줄로 더해야 합니다. 없으면 서버가 인자 오류(종료 코드 2)로 끝나 뜨지 않습니다.
4. `.env`의 `AGENT_OS_VERSION`을 새 판 번호로 바꾸고 `docker compose up -d --wait --wait-timeout 600`을 칩니다. 두 백업 볼륨이 만들어지고 `migrate`가 표 판을 0003까지 올린 뒤 서버가 뜹니다. rc.1에서 올리는 경우에는 단독 배포가 데이터베이스를 함께 띄우기 시작한 판의 노트(`standalone-postgres.md`)에 적힌 비밀번호 줄도 더합니다. rc.1부터 rc.4까지에서 올리는 경우에는 위젯 관리 서버가 들어온 판의 노트(`widget-admin-server.md`)에 적힌 `WIDGET_ADMIN_DATABASE_PASSWORD` 줄도 `.env`에 더해야 합니다. 없으면 새 `compose.yaml`이 컨테이너를 하나도 만들지 않습니다.

새 판에서는 백업을 명령 하나로 뜹니다. 서버를 멈춘 뒤 데이터베이스만 떠 있는 상태에서 칩니다.

```
docker compose stop serve widget-admin
docker compose run --rm --no-deps serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups
docker compose run --rm --no-deps widget-admin widget-admin backup create --backups /data/backups
docker compose cp serve:/data/backups/<이름>.tar ../new-backup/
docker compose cp widget-admin:/data/backups/<이름>.tar ../new-backup/
```

`<이름>`은 `backup create`가 "백업을 만들었다: <이름>"으로 찍은 값입니다(`backup list`로도 봅니다). 서버가 떠 있어도 이 명령은 돌지만 도는 중에 쓰이는 데이터가 바뀌면 백업이 서로 어긋날 수 있어 서버를 먼저 멈춥니다. 다른 백업이나 복원이 도는 중이면 명령이 "다른 백업이나 복원이 도는 중이다."를 찍고 종료 코드 1로 끝납니다.

이 판에서 올리기 전의 판으로 되돌릴 때는 아래 차례로 합니다. 새 판에서 쌓인 데이터를 남기려면 가장 먼저 위 명령으로 두 쪽을 백업해 꺼내 둡니다(되돌린 판은 그 백업을 읽지 못하니 보관용입니다).

1. 서버를 멈춥니다(`docker compose stop serve widget-admin`).
2. 1번에서 복사해 둔 묶음 폴더(`agent-os-old`)로 들어가 그 폴더의 옛 `compose.yaml`과 옛 `.env`(옛 판 번호가 든 것)를 씁니다. 이후 명령은 모두 그 폴더에서 칩니다.
3. `docker compose down -v`로 볼륨을 지웁니다. 옛 `compose.yaml`은 새 백업 볼륨 둘을 모르므로 그 둘은 남습니다.
4. 데이터베이스만 띄웁니다. rc.1에는 이 단계가 없습니다.

   ```
   docker compose up -d --wait --wait-timeout 120 postgres
   ```

   rc.5 이후는 `postgres` 뒤에 `widget-admin-postgres`를 덧붙입니다.
5. 위 "지금 판의 손 백업" 단계(처음 목록의 2번)에서 떠 둔 백업을 손으로 되돌립니다. 판에 있는 것만 칩니다.

   ```
   docker compose exec -T postgres pg_restore -U agent_os -d agent_os < ../hand-backup/agent-os.dump
   docker compose exec -T widget-admin-postgres pg_restore -U widget_admin -d widget_admin < ../hand-backup/widget-admin.dump
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -xf - < ../hand-backup/plugins.tar
   docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -xf - < ../hand-backup/traces.tar
   ```
6. `docker compose up -d --wait --wait-timeout 600`으로 띄웁니다.
7. 빈 플러그인 볼륨은 처음 붙을 때 이미지의 예시 플러그인으로 채워지므로, 백업 전에 지웠던 예시 플러그인이 되살아납니다. 다시 지우려면 `docker compose exec serve rm -rf /app/plugins/agents/<이름>`을 칩니다.

되돌린 서버에서는 백업을 뜬 때 살아 있던 로그인이 기한 안이면 그대로 통합니다. 백업이 샜거나 옛 로그인을 모두 끊고 싶으면 되돌린 판에서 `docker compose exec serve agent-os operator rotate-key`를 칩니다.

인터넷이 막힌 서버로 이미지를 옮긴다면 이번 판의 이미지 두 개(`agent-os-runtime`, `agent-os-widget-admin`)에 PostgreSQL 이미지의 도구(`pg_dump`, `pg_restore`, `psql`)가 함께 들어 있어 따로 옮길 것은 없습니다.
