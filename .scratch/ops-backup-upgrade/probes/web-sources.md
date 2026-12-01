# ops-backup-upgrade 설계가 든 웹 원문의 주소와 요지

설계 인터뷰(일지 `docs/journal/2026-12-01-1226-ops-backup-upgrade-design.md`의 "웹 조사")가 받아 본 웹 원문 가운데 ADR 0068이 근거로 드는 대목을 주소와 함께 적어 둔 기록이다. 프로브가 아니라 기록이라 다시 돌리는 스크립트는 없다. 프로브 폴더에 두는 것은 ADR이 근거로 드는 자료가 모이는 자리이기 때문이다.

근거의 종류는 "손으로 봤다"다. 2026-12-01에 조사 서브에이전트가 아래 주소의 원문(HTML은 글자만 남긴 사본, 그 밖은 저장소의 원본 파일)을 세션 스크래치패드에 내려받았고, 원문에서 뽑은 문장 목록을 그 파일들에 grep해 글자 그대로 있는 것을 대 봤다. WebFetch의 요약이 아니다. 원문 파일과 뽑은 문장 목록은 저장소에 두지 않았고, 아래 "요지" 칸은 그 문장을 우리말로 줄여 적은 것이다. 글자 그대로의 문장이 필요하면 주소의 원문을 다시 연다. 문서는 그 뒤에 바뀔 수 있으므로, 아래 요지는 그날의 것이다. Sentry의 두 줄은 PR 직전 리뷰의 지적을 받아 같은 날 그 원문을 다시 받아 절의 머리(`## Partial JSON backup`, `#### Encryption`, `## Full backup`)까지 읽고, 암호화와 같은 판 권고가 부분 JSON 백업의 것이라는 범위를 더해 적었다(손으로 봤다).

## PostgreSQL과 공식 이미지

| 주소 | 요지 |
|---|---|
| `https://www.postgresql.org/docs/18/upgrading.html` | 같은 주 판 안의 부 판은 내부 저장 형식을 바꾸지 않고, 앞뒤의 부 판과 서로 호환된다 |
| 같은 쪽 | 호환되는 판 사이의 올림은 서버를 멈춘 동안 실행 파일만 바꾸고 다시 띄우면 되며, 데이터 폴더는 그대로 둔다 |
| 같은 쪽 | 주 판을 올릴 때의 덤프에는 새 판의 `pg_dump`와 `pg_dumpall`을 쓰기를 권한다 |
| `https://www.postgresql.org/support/versioning/` | 주 판 올림에는 덤프한 뒤 다시 읽어 들이기나 `pg_upgrade`가 필요하다 |
| `https://www.postgresql.org/docs/18/app-pgdump.html` | `pg_dump`는 자기보다 새 주 판의 서버를 덤프하지 못한다 |
| 같은 쪽 | `pg_dump`가 낸 것은 그보다 새 판의 서버에 들어갈 것으로 기대할 수 있다 |
| 같은 쪽 | 데이터베이스가 쓰이는 중에도 일관된 내보내기를 만들고, 읽는 사용자도 쓰는 사용자도 막지 않는다 |
| 같은 쪽 | 한 번에 데이터베이스 하나만 덤프한다 |
| `https://www.postgresql.org/docs/18/backup-dump.html` | 역할과 테이블스페이스의 정보는 덤프에 담기지 않는다 |
| `https://www.postgresql.org/docs/18/app-pgrestore.html` | `--clean`은 복원하기 전에, 복원할 객체를 지우는 명령을 먼저 낸다(복원할 객체만이다) |
| `https://www.postgresql.org/docs/release/19.0/` | 19.0의 출시일은 2026-11-19다 |
| `https://raw.githubusercontent.com/docker-library/official-images/master/library/postgres` | 태그 `19.0`, `19`, `latest`가 같은 줄에 묶여 있다 |
| `https://raw.githubusercontent.com/docker-library/docs/master/postgres/content.md` | 18 이미지의 데이터 폴더는 `/var/lib/postgresql/18/docker`다 |

## 다른 설치형 제품의 백업 안내

| 제품 | 주소 | 요지 |
|---|---|---|
| GitLab | `https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/administration/backup_restore/backup_gitlab.md` | 백업 작업은 설정 파일을 담지 않는다 |
| GitLab | 같은 쪽 | 백업은 만든 것과 정확히 같은 판, 같은 종류(CE/EE)에만 복원할 수 있다 |
| GitLab | 같은 쪽 | 정기 백업은 cron에 백업 명령을 거는 예시(매일 02:00)로 안내한다 |
| Gitea | `https://gitea.com/gitea/docs/raw/branch/main/docs/administration/backup-and-restore.md` | 일관성을 지키려면 백업하는 동안 인스턴스를 내려야 한다 |
| Gitea | 같은 쪽 | `custom/` 폴더의 설정과 손본 파일이 백업에 든다 |
| Forgejo | `https://forgejo.org/docs/latest/admin/setup/backup/` | 특정 백업 도구를 주지도 권하지도 않는다 |
| Nextcloud AIO | `https://raw.githubusercontent.com/nextcloud/all-in-one/main/readme.md` | 백업은 AIO 화면에 보이는 키로 암호화된다 |
| Nextcloud AIO | 같은 쪽 | `DAILY_BACKUP`을 `1`로 두면 컨테이너를 멈추고 백업을 만든다 |
| Discourse | `https://meta.discourse.org/raw/14855/1` | 남길 백업의 최대 수를 두고, 넘는 옛 백업은 스스로 지운다(기본 5) |
| Discourse | `https://meta.discourse.org/raw/122710/1` | 복원받는 사이트는 옛 사이트와 같은 판이어야 한다 |
| Mattermost | `https://raw.githubusercontent.com/mattermost/docs/master/source/deployment-guide/backup-disaster-recovery.rst` | 깨끗한 백업을 만들려면 백업하는 동안 서버를 멈춰야 하고, 그러지 않으면 데이터베이스와 파일이 어긋날 수 있다 |
| Sentry | `https://raw.githubusercontent.com/getsentry/sentry-docs/master/develop-docs/self-hosted/backup.mdx` | 부분 JSON 백업(`./sentry-admin.sh export`)을 2048비트 비대칭 RSA 키로 암호화하고 푸는 것을 지원한다. 그 백업은 사용자, 조직, 설정처럼 양이 적은 데이터만 담고 이벤트와 이슈는 뺀다. 볼륨을 통째로 뜨는 전체 백업의 절에는 암호화가 없다 |
| Sentry | 같은 쪽 | 부분 JSON 백업은 같은 판의 Sentry에 복원하기를 강하게 권한다 |
| Immich | `https://raw.githubusercontent.com/immich-app/immich/main/docs/docs/administration/backup-and-restore.md` | 기본값은 매일 02:00에 만들고 최근 14개를 남기는 것이다 |
| Immich | 같은 쪽 | 다른 판의 백업을 복원하면 데이터베이스 마이그레이션이 필요할 수 있다 |
| Immich | 같은 쪽 | 백업하는 동안 서버 컨테이너를 멈추는 것이 가장 좋다고 적는다 |
| authentik | `https://raw.githubusercontent.com/goauthentik/authentik/main/website/docs/sys-mgmt/ops/backup-restore.mdx` | PostgreSQL의 자체 도구를 쓰라고 안내한다 |
| Keycloak | `https://www.keycloak.org/docs/latest/upgrading/index.html` | 쓰는 관계형 데이터베이스의 문서대로 데이터베이스를 백업하라고 안내한다 |

## 센 것

일지의 "웹 조사"가 설치형 제품 12줄을 두고 센 수(백업 도구를 주는 것 6, 관리 화면에서 백업을 다루는 것 3, 설정을 백업에서 일부러 빼는 도구 3, 도구가 암호화해 주는 것 2, 도는 중에 백업하는 것 3, 예약과 보관을 둘 다 주는 것 3)는 조사 서브에이전트가 원문을 읽고 가른 것이다. 가름의 기준이 사람의 읽기라, 수 자체는 위 요지만큼 단단하지 않다. ADR은 그 수를 선택지의 값으로만 들고 결정의 조건으로 삼지 않는다.
