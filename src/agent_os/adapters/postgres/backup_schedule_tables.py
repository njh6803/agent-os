"""백업 예약이 읽고 쓰는 표의 SQLAlchemy 정의.

마이그레이션 `0003`이 표의 원천이다. 이 정의는 표 하나(`backup_schedules`)의 칸을 모두 적는다. 칸
이름과 타입을 실제 표와 견주는 시험이 표 전체를 보기 때문이다(`tests/adapters/
test_postgres_backup_schedule_tables.py`). 어떤 칸에도 기본값을 두지 않는다. 켜짐과 보관 수와 시각은
부르는 쪽이 정해 넘기고, 시각은 시계에서 읽는다.

예약 하나가 표 한 줄이다. 예약을 읽고 쓰는 어댑터는 이 표 정의를 쓰도록 뒤 티켓(ops-backup-upgrade
07)이 짓는다. 꺼진 예약의 다음 실행(`next_run_at`)은 비어 있다.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, MetaData, Table, Text, Uuid

metadata = MetaData()

SCHEDULE_ID = Column("id", Uuid, nullable=False)
SCHEDULE_CRON = Column("cron", Text, nullable=False)
SCHEDULE_TIMEZONE = Column("timezone", Text, nullable=False)
SCHEDULE_KEEP = Column("keep", Integer, nullable=False)
SCHEDULE_ENABLED = Column("enabled", Boolean, nullable=False)
SCHEDULE_NEXT_RUN_AT: Column[datetime | None] = Column(
    "next_run_at", DateTime(timezone=True), nullable=True
)
SCHEDULE_CREATED_AT = Column("created_at", DateTime(timezone=True), nullable=False)
SCHEDULE_UPDATED_AT = Column("updated_at", DateTime(timezone=True), nullable=False)
BACKUP_SCHEDULES = Table(
    "backup_schedules",
    metadata,
    SCHEDULE_ID,
    SCHEDULE_CRON,
    SCHEDULE_TIMEZONE,
    SCHEDULE_KEEP,
    SCHEDULE_ENABLED,
    SCHEDULE_NEXT_RUN_AT,
    SCHEDULE_CREATED_AT,
    SCHEDULE_UPDATED_AT,
)
