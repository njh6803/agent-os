"""평가가 읽고 쓰는 표 다섯의 SQLAlchemy 정의.

마이그레이션 `0004`가 표의 원천이다. 이 정의는 칸을 모두 적고, 칸 이름과 타입과 비어도 됨을 실제
표와 견주는 시험이 표 전체를 본다(`tests/adapters/test_postgres_evaluation_tables.py`). 키와 색인과
제약은 견주지 않는다. 어떤 칸에도 기본값을 두지 않는다. 시각은 부르는 쪽이 시계에서 읽어 넘긴다.

세트, 판, 평가, 시도의 칸은 저장소 어댑터(`evaluations.py`)가 읽고 쓴다. 사람의 판정의 줄은 그것을
채우는 티켓이 읽고 쓴다. 뒤 티켓이 채우는 칸은 비울 수 있고, 빈 칸은 재지 않은 것이다.
"""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import Boolean, Column, DateTime, Integer, MetaData, Table, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB

metadata = MetaData()

SET_ID: Column[UUID] = Column("id", Uuid, nullable=False)
SET_NAME = Column("name", Text, nullable=False)
SET_LATEST_VERSION = Column("latest_version", Integer, nullable=False)
SET_CREATED_AT = Column("created_at", DateTime(timezone=True), nullable=False)
SET_CREATED_BY = Column("created_by", Text, nullable=False)
EVALUATION_SETS = Table(
    "evaluation_sets",
    metadata,
    SET_ID,
    SET_NAME,
    SET_LATEST_VERSION,
    SET_CREATED_AT,
    SET_CREATED_BY,
)

VERSION_SET_ID: Column[UUID] = Column("set_id", Uuid, nullable=False)
VERSION_NUMBER = Column("version", Integer, nullable=False)
VERSION_SAVED_AT = Column("saved_at", DateTime(timezone=True), nullable=False)
VERSION_SAVED_BY = Column("saved_by", Text, nullable=False)
VERSION_SETTINGS: Column[object] = Column("settings", JSONB, nullable=False)
VERSION_ITEMS: Column[object] = Column("items", JSONB, nullable=False)
VERSION_ITEM_COUNT = Column("item_count", Integer, nullable=False)
VERSION_CRITERION_COUNT = Column("criterion_count", Integer, nullable=False)
EVALUATION_SET_VERSIONS = Table(
    "evaluation_set_versions",
    metadata,
    VERSION_SET_ID,
    VERSION_NUMBER,
    VERSION_SAVED_AT,
    VERSION_SAVED_BY,
    VERSION_SETTINGS,
    VERSION_ITEMS,
    VERSION_ITEM_COUNT,
    VERSION_CRITERION_COUNT,
)

# 빈 값은 JSON의 null이 아니라 SQL의 NULL로 적는다. 빈 칸은 재지 않은 것이다
_JSONB_OR_NULL = JSONB(none_as_null=True)

# 저장소가 세트마다 평가의 수를 세는 데 쓰는 칸
EVALUATION_SET_ID: Column[UUID] = Column("set_id", Uuid, nullable=False)
EVALUATIONS = Table(
    "evaluations",
    metadata,
    Column("id", Uuid, nullable=False),
    EVALUATION_SET_ID,
    Column("set_version", Integer, nullable=False),
    Column("agent", Text, nullable=False),
    Column("agent_version", Text, nullable=True),
    Column("model", Text, nullable=False),
    Column("model_id", Text, nullable=True),
    Column("model_version", Text, nullable=True),
    Column("judge_model", Text, nullable=True),
    Column("judge_model_id", Text, nullable=True),
    Column("rounds", Integer, nullable=True),
    Column("approved_tools", _JSONB_OR_NULL, nullable=True),
    Column("license", Text, nullable=True),
    Column("quantization", Text, nullable=True),
    Column("gpu", Text, nullable=True),
    Column("agent_os_version", Text, nullable=True),
    Column("judge_instructions", Text, nullable=True),
    Column("settings_fingerprint", Text, nullable=True),
    Column("judge_fingerprint", Text, nullable=True),
    Column("state", Text, nullable=False),
    Column("interruption", Text, nullable=True),
    Column("pass_number", Integer, nullable=True),
    Column("queued_at", DateTime(timezone=True), nullable=False),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("started_by", Text, nullable=False),
    Column("last_run_by", Text, nullable=True),
    Column("finished_at", DateTime(timezone=True), nullable=True),
)

EVALUATION_ATTEMPTS = Table(
    "evaluation_attempts",
    metadata,
    Column("evaluation_id", Uuid, nullable=False),
    Column("item_id", Text, nullable=False),
    Column("round", Integer, nullable=False),
    Column("attempt", Integer, nullable=False),
    Column("pass_number", Integer, nullable=True),
    Column("run_id", Text, nullable=True),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("ended_at", DateTime(timezone=True), nullable=True),
    Column("answered", Boolean, nullable=True),
    Column("failure_cause", Text, nullable=True),
    Column("failure_text", Text, nullable=True),
    Column("tool_failure", Boolean, nullable=True),
    Column("evidence_result", _JSONB_OR_NULL, nullable=True),
    Column("tools_result", _JSONB_OR_NULL, nullable=True),
    Column("phrases_result", _JSONB_OR_NULL, nullable=True),
    Column("search_count", Integer, nullable=True),
    Column("tool_call_count", Integer, nullable=True),
    Column("model_call_count", Integer, nullable=True),
    Column("input_tokens", Integer, nullable=True),
    Column("output_tokens", Integer, nullable=True),
    Column("duration_ms", Integer, nullable=True),
    Column("denied_tools", _JSONB_OR_NULL, nullable=True),
    Column("settings_fingerprint", Text, nullable=True),
    Column("model_correct", Boolean, nullable=True),
    Column("model_ungrounded", Boolean, nullable=True),
    Column("model_reason", Text, nullable=True),
    Column("unjudged_reason", Text, nullable=True),
    Column("judge_pass", Integer, nullable=True),
    Column("judge_fingerprint", Text, nullable=True),
    Column("judge_input_tokens", Integer, nullable=True),
    Column("judge_output_tokens", Integer, nullable=True),
    Column("judge_duration_ms", Integer, nullable=True),
)

EVALUATION_VERDICTS = Table(
    "evaluation_verdicts",
    metadata,
    Column("run_id", Text, nullable=False),
    Column("correct", Boolean, nullable=False),
    Column("ungrounded", Boolean, nullable=True),
    Column("reason", Text, nullable=True),
    Column("account", Text, nullable=False),
    Column("decided_at", DateTime(timezone=True), nullable=False),
)
