"""에이전트 평가의 표 다섯(ADR 0069, 명세 answer-eval "저장"): 평가 세트, 판, 평가, 시도, 사람의
판정. 칸을 처음부터 모두 갖추고 채우는 코드는 뒤 티켓이 하나씩 더한다. 뒤 티켓이 채우는 칸은 비울 수
있다. 어느 칸에도 기본값이나 `now()`를 두지 않는다. 시각은 시계에서 읽어 넘긴다. 되돌리기는 두지
않는다(되돌릴 때는 올리기 전 백업을 복원한다, ADR 0066).

상태와 중단된 까닭의 이름은 명세 "복원한 뒤의 평가"의 갱신문(`UPDATE public.evaluations SET
state = ...`)도 쓰는 값이다. 그 갱신문은 복원 명령이 붙인다(`adapters/backups.py`).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"


def upgrade() -> None:
    """평가의 표 다섯과 색인을 만든다."""
    op.create_table(
        "evaluation_sets",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("latest_version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_evaluation_sets"),
        sa.UniqueConstraint("name", name="uq_evaluation_sets_name"),
    )
    op.create_table(
        "evaluation_set_versions",
        sa.Column("set_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("saved_by", sa.Text(), nullable=False),
        sa.Column("settings", postgresql.JSONB(), nullable=False),
        sa.Column("items", postgresql.JSONB(), nullable=False),
        sa.Column("item_count", sa.Integer(), nullable=False),
        sa.Column("criterion_count", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("set_id", "version", name="pk_evaluation_set_versions"),
        sa.ForeignKeyConstraint(
            ["set_id"],
            ["evaluation_sets.id"],
            name="fk_evaluation_set_versions_set",
            ondelete="CASCADE",
        ),
    )
    op.create_table(
        "evaluations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("set_id", sa.Uuid(), nullable=False),
        sa.Column("set_version", sa.Integer(), nullable=False),
        sa.Column("agent", sa.Text(), nullable=False),
        sa.Column("agent_version", sa.Text(), nullable=True),
        sa.Column("model", sa.Text(), nullable=False),
        sa.Column("model_id", sa.Text(), nullable=True),
        sa.Column("model_version", sa.Text(), nullable=True),
        sa.Column("judge_model", sa.Text(), nullable=True),
        sa.Column("judge_model_id", sa.Text(), nullable=True),
        sa.Column("rounds", sa.Integer(), nullable=True),
        sa.Column("approved_tools", postgresql.JSONB(), nullable=True),
        sa.Column("license", sa.Text(), nullable=True),
        sa.Column("quantization", sa.Text(), nullable=True),
        sa.Column("gpu", sa.Text(), nullable=True),
        sa.Column("agent_os_version", sa.Text(), nullable=True),
        sa.Column("judge_instructions", sa.Text(), nullable=True),
        sa.Column("settings_fingerprint", sa.Text(), nullable=True),
        sa.Column("judge_fingerprint", sa.Text(), nullable=True),
        sa.Column("state", sa.Text(), nullable=False),
        sa.Column("interruption", sa.Text(), nullable=True),
        sa.Column("pass_number", sa.Integer(), nullable=True),
        sa.Column("queued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_by", sa.Text(), nullable=False),
        sa.Column("last_run_by", sa.Text(), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_evaluations"),
        # 판을 함께 지우지 않는다. 돌린 평가가 있는 세트는 지우지 못한다(명세 "평가 세트와 판")
        sa.ForeignKeyConstraint(
            ["set_id", "set_version"],
            ["evaluation_set_versions.set_id", "evaluation_set_versions.version"],
            name="fk_evaluations_set_version",
        ),
        sa.CheckConstraint(
            "state IN ('queued', 'running', 'stopping', 'finished', 'interrupted')",
            name="ck_evaluations_state",
        ),
        sa.CheckConstraint(
            "interruption IN ('stopped', 'restored', 'account_blocked')",
            name="ck_evaluations_interruption",
        ),
    )
    op.create_index("ix_evaluations_set", "evaluations", ["set_id"])
    op.create_table(
        "evaluation_attempts",
        sa.Column("evaluation_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Text(), nullable=False),
        sa.Column("round", sa.Integer(), nullable=False),
        sa.Column("attempt", sa.Integer(), nullable=False),
        sa.Column("pass_number", sa.Integer(), nullable=True),
        sa.Column("run_id", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("answered", sa.Boolean(), nullable=True),
        sa.Column("failure_cause", sa.Text(), nullable=True),
        sa.Column("failure_text", sa.Text(), nullable=True),
        sa.Column("tool_failure", sa.Boolean(), nullable=True),
        sa.Column("evidence_result", postgresql.JSONB(), nullable=True),
        sa.Column("tools_result", postgresql.JSONB(), nullable=True),
        sa.Column("phrases_result", postgresql.JSONB(), nullable=True),
        sa.Column("search_count", sa.Integer(), nullable=True),
        sa.Column("tool_call_count", sa.Integer(), nullable=True),
        sa.Column("model_call_count", sa.Integer(), nullable=True),
        sa.Column("input_tokens", sa.Integer(), nullable=True),
        sa.Column("output_tokens", sa.Integer(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("denied_tools", postgresql.JSONB(), nullable=True),
        sa.Column("settings_fingerprint", sa.Text(), nullable=True),
        sa.Column("model_correct", sa.Boolean(), nullable=True),
        sa.Column("model_ungrounded", sa.Boolean(), nullable=True),
        sa.Column("model_reason", sa.Text(), nullable=True),
        sa.Column("unjudged_reason", sa.Text(), nullable=True),
        sa.Column("judge_pass", sa.Integer(), nullable=True),
        sa.Column("judge_fingerprint", sa.Text(), nullable=True),
        sa.Column("judge_input_tokens", sa.Integer(), nullable=True),
        sa.Column("judge_output_tokens", sa.Integer(), nullable=True),
        sa.Column("judge_duration_ms", sa.Integer(), nullable=True),
        sa.PrimaryKeyConstraint(
            "evaluation_id", "item_id", "round", "attempt", name="pk_evaluation_attempts"
        ),
        sa.ForeignKeyConstraint(
            ["evaluation_id"],
            ["evaluations.id"],
            name="fk_evaluation_attempts_evaluation",
            ondelete="CASCADE",
        ),
        # 사람의 판정이 실행 식별자에 붙는다. 비운 식별자는 여럿이어도 된다
        sa.UniqueConstraint("run_id", name="uq_evaluation_attempts_run"),
    )
    op.create_table(
        "evaluation_verdicts",
        sa.Column("run_id", sa.Text(), nullable=False),
        sa.Column("correct", sa.Boolean(), nullable=False),
        sa.Column("ungrounded", sa.Boolean(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("account", sa.Text(), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("run_id", name="pk_evaluation_verdicts"),
        sa.ForeignKeyConstraint(
            ["run_id"],
            ["evaluation_attempts.run_id"],
            name="fk_evaluation_verdicts_run",
            ondelete="CASCADE",
        ),
    )
