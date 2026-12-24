"""위젯 관리 마이그레이션 0003: 로그인 서버 항목을 더한다(ADR 0070, 명세 portal-login-admin
"데이터베이스", "바꾼 기록").

더하는 것은 항목의 표 `login_servers`, 항목의 저장 번호 수열 `login_server_save_numbers`, 사이트가
항목을 가리키는 칸 `sites.login_server`, 바꾼 기록의 표 `login_server_changes` 다. 이미 있는
사이트의 줄은 그대로 두고 새 칸은 비어 있다. 되돌리는 함수는 두지 않는다.

**표가 규칙을 든다.** 이름의 꼴, 고르는 값, 길이의 범위, 로그인을 유지하는 시간의 기준과 길이의
짝, 사이트 칸의 조건을 제약으로 건다. 주소와 글자의 검사는 저장 경로가 한다. 암호화한 글은 이 표에만
있다.

**사이트는 항목의 이름을 가리키고 이름을 바꾸면 따라온다(`ON UPDATE CASCADE`).** 지우기는 가리키는
사이트가 있으면 막힌다. 로그인을 받지 않는 사이트는 가리킬 수 없다.

이름의 식과 어휘는 글자 그대로 적고 `widget_admin` 의 상수를 끌어 쓰지 않는다.
"""

from __future__ import annotations

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"


def upgrade() -> None:
    """수열과 항목의 표, 사이트의 칸, 바꾼 기록의 표를 만든다."""
    op.execute("CREATE SEQUENCE login_server_save_numbers")
    op.execute(
        "CREATE TABLE login_servers ("
        "name text CONSTRAINT login_servers_pkey PRIMARY KEY "
        "CONSTRAINT login_servers_name_check CHECK (name ~ '^[a-z][a-z0-9-]{1,62}$'), "
        "method text NOT NULL CONSTRAINT login_servers_method_check CHECK (method = 'oidc'), "
        "issuer text NOT NULL CONSTRAINT login_servers_issuer_check CHECK (issuer <> ''), "
        "client_id text NOT NULL "
        "CONSTRAINT login_servers_client_id_check CHECK (client_id <> ''), "
        "client_secret_sealed text NOT NULL "
        "CONSTRAINT login_servers_client_secret_sealed_check "
        "CHECK (client_secret_sealed <> ''), "
        "client_auth text NOT NULL "
        "CONSTRAINT login_servers_client_auth_check CHECK (client_auth IN ('basic', 'post')), "
        "subject_claim text NOT NULL "
        "CONSTRAINT login_servers_subject_claim_check CHECK (subject_claim <> ''), "
        # 빈 목록의 `array_length` 는 NULL 이라 `coalesce` 로 0 을 만든다.
        "scopes text[] NOT NULL CONSTRAINT login_servers_scopes_check "
        "CHECK (coalesce(array_length(scopes, 1), 0) > 0 "
        "AND array_position(scopes, NULL) IS NULL AND array_position(scopes, '') IS NULL), "
        "session text NOT NULL "
        "CONSTRAINT login_servers_session_check CHECK (session IN ('fixed', 'id_token')), "
        "session_minutes integer "
        "CONSTRAINT login_servers_session_minutes_check "
        "CHECK (session_minutes BETWEEN 1 AND 43200), "
        "logout text NOT NULL "
        "CONSTRAINT login_servers_logout_check CHECK (logout IN ('local', 'login_server')), "
        "save_number bigint NOT NULL DEFAULT nextval('login_server_save_numbers'), "
        "CONSTRAINT login_servers_session_pair_check "
        "CHECK ((session = 'fixed') = (session_minutes IS NOT NULL)))"
    )
    op.execute(
        "ALTER TABLE sites "
        "ADD COLUMN login_server text, "
        "ADD CONSTRAINT sites_login_server_fkey FOREIGN KEY (login_server) "
        "REFERENCES login_servers (name) ON UPDATE CASCADE, "
        "ADD CONSTRAINT sites_login_server_check CHECK (login_server IS NULL "
        "OR (portal_enabled AND assurance IN ('login', 'both')))"
    )
    # `changes` 는 칸 이름마다 `{"before": 이전 값, "after": 새 값}` 이고 비밀 값은
    # `{"changed": true}` 뿐이다. 항목을 지워도 줄은 남으므로 외래 키를 걸지 않는다.
    op.execute(
        "CREATE TABLE login_server_changes ("
        "id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "
        "changed_at timestamptz NOT NULL DEFAULT clock_timestamp(), "
        "account text NOT NULL, "
        "login_server text NOT NULL, "
        "action text NOT NULL CONSTRAINT login_server_changes_action_check "
        "CHECK (action IN ('create', 'update', 'delete')), "
        "changes jsonb NOT NULL)"
    )
    op.execute(
        "CREATE INDEX login_server_changes_login_server_idx "
        "ON login_server_changes (login_server, id DESC)"
    )
