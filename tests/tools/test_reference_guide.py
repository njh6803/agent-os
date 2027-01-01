"""통합 배포 안내(`deploy/reference/README.md`)가 관리 명령, 포트를 여는 파일, 두 단독 배포 안내와
어긋나지 않는지 보는 저장소 상태 시험.

안내는 운영자가 글자 그대로 따라 치는 명령과, 다른 안내의 절 이름을 적는다. 관리 명령의 하위
명령이나 포트의 기본 번호나 가리키는 절의 이름이 바뀌었는데 안내가 그대로면 운영자가 안내대로 하고도
멈춘다. 명령을 실제로 돌려 본 기록은 `.scratch/deploy-package/probes/guide_real/` 에 있고, 여기서는
Docker 없이 그 정합이 깨지지 않는지만 잠근다.

**못 보는 것.** 명령의 인자와 옵션이 맞는지, 안내가 가리키는 화면의 글, 문서 검색 서버 안내의 절
이름(그 파일은 이 저장소에 없다).
"""

from __future__ import annotations

import re
from pathlib import Path

from tests.tools.test_deploy_guide import 샌_안의_말

REPO = Path(__file__).resolve().parents[2]
REFERENCE = REPO / "deploy" / "reference"
GUIDE = REFERENCE / "README.md"
SCRIPT = REFERENCE / "manage.sh"
STANDALONE = REPO / "deploy" / "standalone"
STANDALONE_GUIDE = STANDALONE / "README.md"
COMPOSE = STANDALONE / "compose.yaml"

PORT_SECTION = "포트와 방화벽"

# 명세 "안내 문서"의 절과 티켓이 꼭 있어야 한다고 적은 글. 글마다 그 글이 지키는 것을 적는다.
REQUIRED: dict[str, str] = {
    "AGENT_OS_ADMIN_ADDRESS=127.0.0.1": "관리 화면용 포트를 서버 자신에서만 열게 닫는 법",
    "AGENT_OS_WIDGET_ADMIN_ADDRESS=127.0.0.1": "위젯 관리 화면용 포트를 닫는 법",
    "RAG_ENGINE_ADMIN_BIND=127.0.0.1": "문서 검색 서버의 관리자 포트를 닫는 법",
    "RAG_ENGINE_API_BIND": "닫아 둔 API 포트를 여는 설정",
    "| Agent OS |": "정기 백업을 거는 곳의 표, Agent OS 줄",
    "| 위젯 관리 서버 |": "정기 백업을 거는 곳의 표, 위젯 쪽 줄",
    "| 문서 검색 서버 |": "정기 백업을 거는 곳의 표, 문서 검색 서버 줄",
    "bash manage.sh backup": "지금 바로 백업, 판을 올리기 전의 백업",
    "declared as external, but could not be found": "잇는 네트워크가 없을 때 Compose 가 내는 글",
    "bash manage.sh setup": "잇는 네트워크를 다시 만드는 해법, 처음 채우기",
    "sha256sum": "옮긴 묶음 파일을 풀기 전에 모은 쪽의 값과 대 보는 법",
    "--sha256": "모은 목록의 해시를 올리기에 주는 법",
    "NO_PROXY": "바깥 프록시를 쓰는 서버에서 안쪽 주소를 빼는 법",
    "그리고 `127.0.0.1`을 `agent-os/.env`의 `NO_PROXY`": "NO_PROXY 에 함께 적을 주소",
    "모델을 고른 뒤 채운다": "대상 사양의 GPU 칸",
    "--profile": "리랭커를 켜는 법이 단독 안내와 달라지는 자리",
    "COMPOSE_PROFILES=reranker": "통합 배포에서 리랭커를 켜는 법",
    "compose.override.yaml": "이 파일을 만들거나 지운 뒤에는 켜기를 칠 것",
    "web/apps/widget/EMBED.md": "조직의 사이트에 위젯을 붙이는 안내",
    "sudo": "docker 에 sudo 가 필요한 계정이 할 일",
    "read -rs MODEL_SERVER_API_KEY": "모델 서버의 키를 환경 변수로 주는 길",
}

UPGRADE_SECTION = "판을 올릴 때"
# 판 올리기 절에 이 차례로 있어야 하는 글. 두 안내의 명령은 두 폴더 안에서 치므로 새 묶음은 두 단계
# 위에 있다.
UPGRADE_ORDER = (
    "docker compose stop serve worker widget-admin",
    "docker compose stop server worker admin",
    "bash manage.sh backup",
    "tar xzf",
    "mkdir old-integrated",
    "`../../agent-os-reference-<새 판>/agent-os/`",
    "`../../agent-os-reference-<새 판>/rag-engine/`",
    "`AGENT_OS_VERSION`",
    "`RAG_ENGINE_VERSION`",
    "bash manage.sh setup",
    "bash manage.sh up",
)


def 절(guide: str, title: str) -> str:
    """제목에 `title` 이 든 `## ` 절의 본문. 없으면 빈 문자열."""
    found = re.search(
        rf"^## [^\n]*{re.escape(title)}[^\n]*\n(.*?)(?=^## |\Z)", guide, re.MULTILINE | re.DOTALL
    )
    return found.group(1) if found else ""


def 없는_글(guide: str) -> list[str]:
    return [f"{word}: {why}" for word, why in REQUIRED.items() if word not in guide]


def 어긋난_차례(guide: str) -> list[str]:
    """판 올리기 절에서 앞의 글보다 뒤에 찾지 못한 글."""
    body = 절(guide, UPGRADE_SECTION)
    position = 0
    missing: list[str] = []
    for word in UPGRADE_ORDER:
        found = body.find(word, position)
        if found < 0:
            missing.append(word)
        else:
            position = found + len(word)
    return missing


def 스크립트의_하위_명령(script: str) -> set[str]:
    """`main` 의 case 갈래 이름. `help` 는 다른 꼴의 줄이라 들지 않는다."""
    body = script[script.index("\nmain() {") :]
    return set(re.findall(r"^    ([a-z][a-z-]*)\)$", body, re.MULTILINE))


def 안내의_하위_명령(guide: str) -> set[str]:
    return set(re.findall(r"manage\.sh ([a-z][a-z-]*)", guide))


def 하위_명령의_어긋남(guide: str, script: str) -> list[str]:
    known = 스크립트의_하위_명령(script)
    used = 안내의_하위_명령(guide)
    unknown = [f"{name}: 스크립트에 없다" for name in sorted(used - known - {"help"})]
    unused = [f"{name}: 안내에 없다" for name in sorted(known - used)]
    return unknown + unused


def 열리는_포트(compose: str, script: str) -> set[int]:
    """밖으로 여는 포트의 기본 번호. Agent OS 는 compose 의 프록시가, 문서 검색 서버의 관리자 포트는
    처음 채우기 돕기가 정한다."""
    published = re.findall(
        r'^      - "(?:0\.0\.0\.0|\$\{\w+:-0\.0\.0\.0\}):(?:\$\{\w+:-)?(\d+)\}?:\d+"$',
        compose,
        re.MULTILINE,
    )
    admin = re.search(r"^  RAG_ENGINE_ADMIN_PORT=(\d+)$", script, re.MULTILINE)
    assert admin is not None, "관리 명령에 RAG_ENGINE_ADMIN_PORT 줄이 없다"
    return {int(port) for port in published} | {int(admin.group(1))}


def 표의_포트(guide: str) -> set[int]:
    """포트 절의 표에서 첫 칸이 번호인 줄."""
    rows = re.findall(r"^\| (\d{2,5}) \|", 절(guide, PORT_SECTION), re.MULTILINE)
    return {int(port) for port in rows}


def 가리키는_절(guide: str) -> list[str]:
    """`Agent OS 안내의 "절 이름"` 꼴로 가리킨 이름."""
    return re.findall(r'Agent OS 안내의 "([^"]+)"', guide)


def 없는_절(guide: str, standalone: str) -> list[str]:
    """제목 앞의 번호(`11. `)는 떼고 견준다."""
    titles = {
        re.sub(r"^\d+\. ", "", title)
        for title in re.findall(r"^#{2,4} (.+)$", standalone, re.MULTILINE)
    }
    return [name for name in 가리키는_절(guide) if name not in titles]


def _guide() -> str:
    return GUIDE.read_text(encoding="utf-8")


def test_이_저장소의_통합_안내는_꼭_있어야_하는_글을_모두_싣는다() -> None:
    missing = 없는_글(_guide())
    assert missing == [], f"안내에 없는 글: {missing}"


def test_꼭_있어야_하는_글_하나가_빠진_안내를_잡는다() -> None:
    word = "declared as external, but could not be found"
    missing = 없는_글(_guide().replace(word, ""))
    assert [entry.split(":")[0] for entry in missing] == [word]


def test_이_저장소의_통합_안내는_판_올리기를_정해진_차례로_적는다() -> None:
    assert 어긋난_차례(_guide()) == []


def test_판을_올리기_전의_백업을_뺀_안내를_잡는다() -> None:
    changed = 절(_guide(), UPGRADE_SECTION).replace("bash manage.sh backup", "")
    assert 어긋난_차례(f"## 8. {UPGRADE_SECTION}\n{changed}") == ["bash manage.sh backup"]


def test_새_묶음의_경로가_한_단계_모자란_안내를_잡는다() -> None:
    changed = _guide().replace("`../../agent-os-reference-", "`../agent-os-reference-")
    assert 어긋난_차례(changed) == [
        "`../../agent-os-reference-<새 판>/agent-os/`",
        "`../../agent-os-reference-<새 판>/rag-engine/`",
    ]


def test_이_저장소의_통합_안내는_저장소_안의_말을_쓰지_않는다() -> None:
    leaked = 샌_안의_말(_guide())
    assert leaked == [], f"안내에 샌 저장소 안의 말: {leaked}"


def test_이_저장소의_통합_안내가_적은_하위_명령은_스크립트와_같다() -> None:
    script = SCRIPT.read_text(encoding="utf-8")
    assert len(스크립트의_하위_명령(script)) >= 8, "스크립트에서 하위 명령을 읽지 못했다"
    assert 하위_명령의_어긋남(_guide(), script) == []


def test_스크립트에_없는_하위_명령을_적은_안내를_잡는다() -> None:
    changed = _guide() + "\n```bash\nbash manage.sh restore\n```\n"
    assert 하위_명령의_어긋남(changed, SCRIPT.read_text(encoding="utf-8")) == [
        "restore: 스크립트에 없다"
    ]


def test_하위_명령_하나를_빠뜨린_안내를_잡는다() -> None:
    changed = _guide().replace("manage.sh diag", "manage.sh status")
    assert 하위_명령의_어긋남(changed, SCRIPT.read_text(encoding="utf-8")) == ["diag: 안내에 없다"]


def test_이_저장소의_포트_표는_여는_포트와_같다() -> None:
    expected = 열리는_포트(COMPOSE.read_text(encoding="utf-8"), SCRIPT.read_text(encoding="utf-8"))
    assert len(expected) == 5, f"여는 포트를 다섯으로 읽지 못했다: {expected}"
    assert 표의_포트(_guide()) == expected


def test_번호_하나가_다른_포트_표를_잡는다() -> None:
    changed = re.sub(r"^\| 8444 \|", "| 9444 |", _guide(), flags=re.MULTILINE)
    expected = 열리는_포트(COMPOSE.read_text(encoding="utf-8"), SCRIPT.read_text(encoding="utf-8"))
    assert 표의_포트(changed) != expected


def test_이_저장소의_통합_안내가_가리키는_절은_Agent_OS_안내에_있다() -> None:
    standalone = STANDALONE_GUIDE.read_text(encoding="utf-8")
    assert len(가리키는_절(_guide())) >= 5, "가리키는 절을 읽지 못했다"
    assert 없는_절(_guide(), standalone) == []


def test_없는_절을_가리키는_안내를_잡는다() -> None:
    changed = _guide() + '\nAgent OS 안내의 "없는 절"을 본다.\n'
    standalone = STANDALONE_GUIDE.read_text(encoding="utf-8")
    assert 없는_절(changed, standalone) == ["없는 절"]


def test_이_저장소의_Agent_OS_안내는_머리에서_통합_배포를_알린다() -> None:
    head = STANDALONE_GUIDE.read_text(encoding="utf-8").split("\n## ", 1)[0]
    assert "통합 배포" in head
