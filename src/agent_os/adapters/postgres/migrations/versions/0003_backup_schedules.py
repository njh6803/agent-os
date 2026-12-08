"""제품 마이그레이션 0003: 백업 예약의 표 하나(ops-backup-upgrade).

예약 하나가 표 한 줄이다. 칸은 식별자, cron 표현식, 시간대, 보관 수, 켜짐, 다음 실행 시각(UTC이고
꺼진 예약은 비어 있다), 만든 때, 고친 때다. 예약을 읽고 쓰는 길은 뒤 티켓이 들인다.

**줄을 넣거나 바꾸거나 형을 바꾸지 않는다.** 표를 만들기만 한다.

**어느 칸에도 기본값(`server_default`)이나 `now()`를 두지 않는다.** 시각은 주입된 시계에서 읽어
넘기고 켜짐과 보관 수는 부르는 쪽이 정한다. 칸의 기본값으로 지으면 시험의 가짜 시계가 그 칸을
움직이지 못한다.

보관 수는 1 이상이다. 0 이하를 데이터베이스가 막는다.

이미 dev 에 들어간 파일은 고치지 않고 새 파일을 더한다. 되돌리는 함수는 두지 않는다. 되돌리는
길은 올리기 전의 백업을 복원하는 것이다.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"


def upgrade() -> None:
    """백업 예약의 표를 만든다."""
    op.create_table(
        "backup_schedules",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("cron", sa.Text(), nullable=False),
        sa.Column("timezone", sa.Text(), nullable=False),
        sa.Column("keep", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("next_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_backup_schedules"),
        sa.CheckConstraint("keep >= 1", name="ck_backup_schedules_keep"),
    )
