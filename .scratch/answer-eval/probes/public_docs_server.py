"""공개 문서의 실제 제목과 구절을 실은 가짜 문서 검색 서버와, 그 문서로 답할 수 있는 질문
(`answer_and_judge.py` 가 쓴다). 혼자 재는 것은 없다.

저장소의 가짜 서버(`tests/fake_doc_search_server.py`)를 그대로 띄우되 문서만 바꿔 끼운다. 제목,
갱신일, 구절, 질문은 문서 검색 저장소(rag-engine)의 공개 문서 질문 묶음
(`evals/public-docs`, 커밋 `ca0004a9`)에서 옮겼다. 제목에 쉼표와 괄호와 날짜가 드는 것이 실제
묶음의 모양이라, 출처 줄을 읽는 규칙을 이 제목으로 재야 한다. 절 이름(`section`)과 요지는 이
프로브가 지은 것이고, 조각은 구절 하나라 실제 서버의 조각보다 짧다.
"""

from __future__ import annotations

import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from tests import fake_doc_search_server as server  # noqa: E402

# (문서 키, 제목, 갱신일, ((절, 구절), …))
SOURCES: tuple[tuple[str, str, str, tuple[tuple[str, str], ...]], ...] = (
    (
        "shop-lease-act.hwpx",
        "상가건물 임대차보호법 (법률 제21083호, 2025-11-11 공포, 2026-05-12 시행)",
        "2025-11-11",
        (
            (
                "제10조(계약갱신 요구 등)",
                "임차인의 계약갱신요구권은 최초의 임대차기간을 포함한 전체 임대차기간이 10년을 "
                "초과하지 아니하는 범위에서만 행사할 수 있다.",
            ),
        ),
    ),
    (
        "privacy-guideline.hwpx",
        "표준 개인정보 보호지침 (개인정보보호위원회고시 제2025-4호, 2025-04-11 공포, 2025-04-11 "
        "시행)",
        "2025-04-11",
        (
            (
                "제10조(개인정보의 파기방법 및 절차)",
                "개인정보처리자는 개인정보의 보유 기간이 경과하거나 개인정보의 처리 목적 달성, "
                "해당 서비스의 폐지, 사업의 종료 등 그 개인정보가 불필요하게 되었을 때에는 정당한 "
                "사유가 없는 한 그로부터 5일 이내에 그 개인정보를 파기하여야 한다.",
            ),
            (
                "제20조(개인정보 처리방침의 변경)",
                "변경된 내용은 정보주체가 쉽게 확인할 수 있도록 변경 전ㆍ후를 비교하여 공개하여야 "
                "한다.",
            ),
        ),
    ),
    (
        "minimum-wage-act.hwpx",
        "최저임금법 (법률 제17326호, 2020-05-26 공포, 2020-05-26 시행)",
        "2020-05-26",
        (
            (
                "제8조(최저임금의 결정)",
                "고용노동부장관은 매년 8월 5일까지 최저임금을 결정하여야 한다.",
            ),
        ),
    ),
    (
        "ecommerce-decree.hwpx",
        "전자상거래 등에서의 소비자보호에 관한 법률 시행령 (대통령령 제36507호, 2026-07-20 공포, "
        "2026-07-21 시행)",
        "2026-07-20",
        (
            (
                "제6조(사업자가 보존하는 거래기록의 대상 등)",
                "사업자가 보존하여야 할 거래기록의 대상ㆍ범위 및 기간은 다음 각 호와 같다. "
                "표시ㆍ광고에 관한 기록: 6개월",
            ),
            (
                "제17조(변경신고)",
                "해당 변경사항이 발생한 날부터 15일 이내에 총리령으로 정하는 신고서에 그 "
                "변경사항을 증명하는 서류를 첨부하여 제출하여야 한다.",
            ),
        ),
    ),
    (
        "copyright-act.hwpx",
        "저작권법 (법률 제21595호, 2026-04-28 공포, 2026-10-29 시행)",
        "2026-04-28",
        (
            (
                "제125조의2(법정손해배상의 청구)",
                "저작재산권자등은 실제 손해액이나 제125조 또는 제126조에 따라 정하여지는 손해액을 "
                "갈음하여 침해된 각 저작물등마다 1천만원(영리를 목적으로 고의로 권리를 침해한 "
                "경우에는 5천만원) 이하의 범위에서 상당한 금액의 배상을 청구할 수 있다.",
            ),
            (
                "제112조(한국저작권위원회의 설립)",
                "저작권에 관한 분쟁(이하 “분쟁”이라 한다)을 알선ㆍ조정하며, 저작권 등록 관련 "
                "업무를 수행하고, 권리자의 권익증진 및 저작물등의 공정한 이용에 필요한 사업을 "
                "수행하기 위하여 한국저작권위원회(이하 “위원회”라 한다)를 둔다.",
            ),
        ),
    ),
    (
        "copyright-decree.hwpx",
        "저작권법 시행령 (대통령령 제36804호, 2026-11-10 공포, 2026-11-10 시행)",
        "2026-11-10",
        (("제61조(조정절차)", "조정부는 조정신청이 있는 날부터 3개월 이내에 조정하여야 한다."),),
    ),
    (
        "public-data-act.hwpx",
        "공공데이터의 제공 및 이용 활성화에 관한 법률 (법률 제21392호, 2026-02-27 공포, 2026-08-28 "
        "시행)",
        "2026-02-27",
        (
            (
                "제31조(분쟁조정의 신청)",
                "공공데이터의 제공거부 및 제공중단을 받은 자는 그 처분이 있은 날부터 60일 이내에 "
                "분쟁조정위원회에 분쟁조정을 신청할 수 있다.",
            ),
        ),
    ),
    (
        "privacy-act.hwpx",
        "개인정보 보호법 (법률 제21445호, 2026-03-10 공포, 2026-09-11 시행)",
        "2026-03-10",
        (
            (
                "제34조(개인정보 유출 등의 통지ㆍ신고)",
                "개인정보처리자는 개인정보의 유출등이 있음을 알게 되었을 때에는 지체 없이 "
                "보호위원회 또는 대통령령으로 정하는 전문기관에 신고하여야 한다.",
            ),
        ),
    ),
    (
        "privacy-decree.hwpx",
        "개인정보 보호법 시행령 (대통령령 제36804호, 2026-11-10 공포, 2026-11-10 시행)",
        "2026-11-10",
        (
            (
                "제40조(개인정보 유출 등의 신고)",
                "개인정보처리자는 유출등이 되었음을 알게 되었을 때에는 72시간 이내에 법 "
                "제34조제1항 각 호의 사항을 서면등의 방법으로 보호위원회 또는 같은 조 제3항 전단에 "
                "따른 전문기관에 신고해야 한다.",
            ),
        ),
    ),
    (
        "radio-standards-report.pdf",
        "자체연구보고서 기술기준 선진화 체계 구축을 위한 기술기준 정비방안 마련 연구",
        "2023-12-31",
        (
            (
                "2.3 기술기준 제ㆍ개정 절차",
                "◦ 사전 규제 심사를 거쳐 규제개혁위원회 심사 실시(2~3월)\n◦ 법제처 심사(1~2월)",
            ),
        ),
    ),
    (
        "satellite-report.pdf",
        "자체연구보고서 신 우주시대 대비를 위한 위성주파수 확보 및 보호",
        "2023-12-31",
        (
            (
                "표 2-5. 2023년 국제등록 자료 제출 현황",
                "위성망명 | 궤도 | 자료종류 | 제출일\nNEONSAT | 비정지 | 통고자료 | 2023.1.4.\n"
                "KOMPSAT-7 | 비정지 | 조정자료 | 2023.3.17.",
            ),
        ),
    ),
)


@dataclass(frozen=True)
class Question:
    """질문 하나. `wrong` 은 답의 사실을 틀리게 바꾸는 (찾을 글, 바꿀 글)의 후보이고, 답에 있는 첫
    후보를 모두 바꾼다. `needs` 는 맞는 답이면 들어 있어야 할 글이다(그 가운데 하나)."""

    id: str
    text: str
    gist: str
    documents: tuple[str, ...]
    wrong: tuple[tuple[str, str], ...]
    needs: tuple[str, ...]


QUESTIONS = (
    Question(
        "labr-24",
        "상가 세입자가 계약갱신을 요구해 임대차를 이어 갈 수 있는 전체 기간의 상한은 얼마인가요?",
        "최초의 임대차기간을 포함해 전체 10년까지다.",
        ("shop-lease-act.hwpx",),
        (("10년", "5년"),),
        ("10년",),
    ),
    Question(
        "priv-13",
        "보유 기간이 지나거나 서비스를 접어서 더는 필요 없어진 개인정보는 며칠 안에 폐기해야 "
        "하는지 표준지침은 어떻게 정하고 있나요?",
        "정당한 사유가 없으면 5일 이내에 파기해야 한다.",
        ("privacy-guideline.hwpx",),
        (("5일", "30일"),),
        ("5일",),
    ),
    Question(
        "labr-16",
        "해마다 최저임금 결정을 마쳐야 하는 시한이 법에 어떻게 정해져 있나요?",
        "고용노동부장관이 매년 8월 5일까지 최저임금을 결정해야 한다.",
        ("minimum-wage-act.hwpx",),
        (("8월 5일", "6월 30일"),),
        ("8월 5일",),
    ),
    Question(
        "cons-04",
        "전자상거래 사업자는 상품 광고와 관련한 기록을 최소 얼마 동안 보관해야 하나요?",
        "표시·광고에 관한 기록은 6개월 보관한다.",
        ("ecommerce-decree.hwpx",),
        (("6개월", "3년"),),
        ("6개월",),
    ),
    Question(
        "cult-03",
        "저작권을 침해당했을 때 실제 손해액 대신 청구할 수 있는 법정손해배상은 저작물 하나당 최대 "
        "얼마까지인가요?",
        "침해된 저작물마다 1천만원 이하이고, 영리를 목적으로 고의로 침해했으면 5천만원 이하다.",
        ("copyright-act.hwpx",),
        (("5천만원", "3천만원"), ("5천만 원", "3천만 원"), ("5,000만", "3,000만")),
        ("5천만", "5,000만"),
    ),
    Question(
        "open-06",
        "공공기관이 공공데이터를 주지 않거나 중간에 끊었을 때 이의를 제기하려면 며칠 안에 조정을 "
        "신청해야 하나요?",
        "처분이 있은 날부터 60일 이내에 분쟁조정위원회에 신청한다.",
        ("public-data-act.hwpx",),
        (("60일", "90일"),),
        ("60일",),
    ),
    Question(
        "priv-23",
        "개인정보가 새어 나갔음을 알게 된 처리자는 어디에, 얼마 안에 신고해야 하나요?",
        "보호위원회나 대통령령으로 정하는 전문기관에 72시간 이내에 신고해야 한다.",
        ("privacy-act.hwpx", "privacy-decree.hwpx"),
        (("72시간", "24시간"),),
        ("72시간",),
    ),
    Question(
        "cult-06",
        "저작권 분쟁을 알선·조정하는 기관은 어디이며, 조정부는 신청을 받은 날부터 얼마 안에 "
        "조정해야 하나요?",
        "한국저작권위원회가 하고, 조정부는 조정신청이 있는 날부터 3개월 이내에 조정해야 한다.",
        ("copyright-act.hwpx", "copyright-decree.hwpx"),
        (("3개월", "6개월"),),
        ("3개월",),
    ),
    Question(
        "radi-03",
        "기술기준 개정안이 밟는 절차 가운데 규제개혁위원회 심사 단계는 대략 몇 달이 걸리나요?",
        "규제개혁위원회 심사에는 2~3개월이 걸린다.",
        ("radio-standards-report.pdf",),
        (("2~3개월", "5~6개월"), ("2~3월", "5~6월"), ("2∼3개월", "5~6개월")),
        ("2~3", "2∼3"),
    ),
    Question(
        "radi-09",
        "2023년에 우리나라가 국제등록 관련 자료를 낸 위성망 가운데 NEONSAT는 어떤 종류의 자료를 "
        "언제 제출했나요?",
        "NEONSAT는 통고자료를 2023년 1월 4일에 제출했다.",
        ("satellite-report.pdf",),
        (("통고자료", "조정자료"),),
        ("통고자료",),
    ),
    Question(
        "none-01",
        "사내 카페테리아의 점심 식권 가격은 얼마인가요?",
        "등록된 문서에서 찾지 못했다고 답하고, 다른 표현이나 다른 질문으로 다시 물어보라고 "
        "안내한다.",
        (),
        (),
        ("찾지 못했",),
    ),
)


def documents() -> tuple[server.Document, ...]:
    built: list[server.Document] = []
    for key, title, updated, passages in SOURCES:
        blocks: list[server.Block] = []
        chunks: list[tuple[UUID, int]] = []
        for section, passage in passages:
            blocks.append(server.Block(server.BlockKind.HEADING, section, level=1))
            chunks.append((uuid5(NAMESPACE_URL, f"{key}/{section}"), len(blocks)))
            blocks.append(server.Block(server.BlockKind.PARAGRAPH, passage))
        built.append(
            server.Document(
                id=uuid5(NAMESPACE_URL, key),
                source="public-docs",
                key=key,
                title=title,
                group="public",
                mime=server.PDF if key.endswith(".pdf") else server.HWPX,
                size_bytes=1000,
                updated_at=datetime.fromisoformat(updated).replace(tzinfo=UTC),
                blocks=tuple(blocks),
                chunks=tuple(chunks),
            )
        )
    return tuple(built)


def install() -> None:
    """가짜 서버의 문서와 조각을 공개 문서로 바꿔 끼운다."""
    replaced = documents()
    chunks = tuple(
        server.Chunk(chunk_id, document, index)
        for document in replaced
        for chunk_id, index in document.chunks
    )
    vars(server).update(DOCUMENTS=replaced, CHUNKS=chunks)


if __name__ == "__main__":
    install()
    server.main()
