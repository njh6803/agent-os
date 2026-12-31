"""평가 보고서의 HTTP 모양과 라우트(ADR 0069, 명세 answer-eval "관리 경로와 권한", "보고서 파일").

라우트는 평가 라우터에 더해 그 라우터의 권한 검사를 같이 받는다. 읽기지만 글을 실어 밖으로 낼 수
있어 '평가 관리'(`manage_evaluations`) 권한이다. 파일을 그대로 응답하지 않고 글을 JSON의 `text`로
준다. HTML이 관리 화면과 같은 주소에서 열리면 그 안의 글이 운영자의 로그인으로 움직일 수 있다.
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from agent_os.admin.evaluations import EVALUATION_ABSENT_MESSAGE
from agent_os.evaluation.report_admin import ReportAdmin, ReportFormat
from agent_os.evaluation.run_admin import EvaluationAbsent, EvaluationConflict
from agent_os.http.routes import documented_errors


class EvaluationReport(BaseModel):
    """내려받을 평가 보고서 파일."""

    file_name: str
    media_type: str
    text: str


def add_report_routes(router: APIRouter, *, admin: ReportAdmin) -> None:
    """`create_app`이 평가 라우터에 더한다."""

    @router.get(
        "/evaluations/{evaluation_id}/report",
        operation_id="read_evaluation_report",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "기다리는 중이거나 도는 중이거나 중지하는 중인 평가다"},
        ),
    )
    async def read_evaluation_report(
        evaluation_id: UUID, *, format: ReportFormat = "html", texts: bool = False
    ) -> EvaluationReport:
        try:
            file = await admin.report(evaluation_id, report_format=format, texts=texts)
        except EvaluationAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
        except EvaluationConflict as error:
            raise HTTPException(status_code=409, detail=str(error)) from None
        return EvaluationReport.model_validate(file, from_attributes=True)
