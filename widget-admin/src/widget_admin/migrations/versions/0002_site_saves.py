"""위젯 관리 마이그레이션 0002: 사이트를 저장하는 경로가 쓰는 것 넷을 더한다(ADR 0064).

넷은 바꾼 기록의 표 `site_changes`, 위젯 테스트 페이지 설정의 칸(`portal_enabled`, `issuer`,
`assurance`, `report_url`), 사이트마다의 저장 번호 `save_number`, 위젯 설정의 칸
`example_questions_style` 이다. 마이그레이션을 여러 개로 나누면 운영자가 읽을 올림 원고도 그만큼
늘어서 하나로 묶었다. 이미 올라간 파일은 고치지 않고 이 파일이 뒤를 잇는다. 되돌리는 함수는 두지
않는다.

**저장 번호는 데이터베이스 전체에서 하나로 오르는 수열(`site_save_numbers`)에서 받는다.** 사이트를
지우고 같은 이름으로 다시 등록해도 지운 사이트가 가졌던 수로 돌아가지 않기 때문이다. 줄마다 따로
세면 새로 등록한 줄이 1부터 다시 시작해, 지우기 전의 화면을 열어 둔 운영자의 저장이 새 사이트의
저장 번호와 맞아 버린다. 이미 있는 줄은 열을 더할 때 줄마다 하나씩 받는다. 기본값이 휘발성
함수(`nextval`)라 PostgreSQL 이 줄마다 따로 부른다.

**발급자는 위젯 테스트 페이지에 담는 사이트들 사이에서만 하나뿐이다.** 조건이 붙은 유일 인덱스
`sites_issuer_key` 가 건다. 담지 않는 사이트의 발급자는 비어 있어(아래 `sites_portal_check`)
견줄 일이 없다. 이름은 표의 기본키가 이미 하나뿐을 지킨다.

이름의 식과 어휘는 글자 그대로 적고 `widget_admin` 의 상수를 끌어 쓰지 않는다. 한 번 올라간 파일은
고치지 않기 때문이다.
"""

from __future__ import annotations

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"


def upgrade() -> None:
    """저장 번호의 수열과 새 칸과 제약, 바꾼 기록의 표를 만든다."""
    op.execute("CREATE SEQUENCE site_save_numbers")
    op.execute(
        "ALTER TABLE sites "
        "ADD COLUMN save_number bigint NOT NULL DEFAULT nextval('site_save_numbers'), "
        "ADD COLUMN example_questions_style text, "
        "ADD COLUMN portal_enabled boolean NOT NULL DEFAULT false, "
        "ADD COLUMN issuer text, "
        "ADD COLUMN assurance text, "
        "ADD COLUMN report_url text, "
        "ADD CONSTRAINT sites_example_questions_style_check "
        "CHECK (example_questions_style IN ('list', 'pills', 'band')), "
        "ADD CONSTRAINT sites_issuer_check CHECK (issuer <> ''), "
        "ADD CONSTRAINT sites_assurance_check CHECK (assurance IN ('anonymous', 'login', 'both')), "
        "ADD CONSTRAINT sites_report_url_check CHECK (report_url <> ''), "
        "ADD CONSTRAINT sites_portal_check CHECK ("
        "(portal_enabled AND issuer IS NOT NULL AND assurance IS NOT NULL) "
        "OR (NOT portal_enabled AND issuer IS NULL AND assurance IS NULL "
        "AND report_url IS NULL))"
    )
    op.execute("CREATE UNIQUE INDEX sites_issuer_key ON sites (issuer) WHERE portal_enabled")
    # `changes` 는 항목 이름마다 `{"before": 이전 값, "after": 새 값}` 이다. 등록은 `before` 가,
    # 지움은 `after` 가 없다. 사이트를 지워도 줄은 남으므로 `sites` 를 가리키는 외래 키를 걸지
    # 않는다.
    op.execute(
        "CREATE TABLE site_changes ("
        "id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "
        "changed_at timestamptz NOT NULL DEFAULT clock_timestamp(), "
        "account text NOT NULL, "
        "site text NOT NULL, "
        "action text NOT NULL CONSTRAINT site_changes_action_check "
        "CHECK (action IN ('create', 'update', 'delete')), "
        "changes jsonb NOT NULL)"
    )
    op.execute("CREATE INDEX site_changes_site_idx ON site_changes (site, id DESC)")
