프록시 설정 파일 `proxy/site.conf`를 새 판의 것으로 바꿔야 합니다. 새 설정은 로그인 서버에서 돌아오는 주소(`/portal/login/` 아래)를 접속 기록(`docker compose logs proxy`)에 적을 때 `?` 앞까지만 남깁니다. 주소의 `?` 뒤에는 로그인 서버가 내주는 일회용 인가 코드가 실립니다. 바꾸지 않아도 다른 것은 그대로 돌지만, 회사 로그인을 한 사람의 인가 코드가 접속 기록에 남습니다.

1. 묶음을 푼 폴더의 `proxy/site.conf`를 새 묶음의 것으로 바꿉니다. `proxy/site.conf`에 직접 더한 설정이 있으면 바꾸기 전에 복사해 두고 새 파일로 옮깁니다.
2. 새 판을 띄운 뒤 배포 안내 "프록시 설정을 고칠 때"의 두 명령을 차례로 칩니다. 먼저 `docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -t`로 문법을 보고, 이상이 없으면 `docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -s reload`를 칩니다. `docker compose up -d`는 프록시 컨테이너의 정의가 그대로면 다시 만들지 않으므로, 두 명령을 치기 전까지 프록시는 옛 설정으로 기록합니다.
