"""낸 이미지에 오픈소스의 라이선스 글이 함께 들어 있는지 센다(pilot-release 명세 "이미지에 든
오픈소스의 라이선스 글").

    uv run python .scratch/pilot-release/probes/image_licenses.py \
        --namespace <Docker Hub 이름공간> --version <판 번호> --work <저장소 밖의 절대 경로 폴더> \
        [--local]

이미지 여섯을 Docker Hub 에서 받아(`docker pull`. `--local` 을 주면 받지 않고 이 컴퓨터의 Docker 에
있는 이미지를 쓴다) 컨테이너를 만들고(`docker create`. 띄우지 않는다)
파일 시스템을 tar 로 꺼내(`docker export`) 그 안의 경로 이름만 읽는다. 이미지 안의 프로그램은 하나도
돌리지 않으므로 이미지에 `find` 나 셸이 없어도 된다.

세는 것은 셋이다.

- 파이썬 패키지: `<이름>.dist-info/` 폴더마다 그 아래에 라이선스 글로 보이는 파일이 있는지.
- node 패키지: `node_modules/<이름>/package.json`(범위 이름 `@a/b` 와 중첩 `node_modules` 포함)이
  있는 폴더마다 그 폴더 바로 아래에 라이선스 글로 보이는 파일이 있는지.
- 그 밖의 자리: 번들러가 조각 옆에 떨구는 `*.LICENSE.txt`, 이름이 `THIRD-PARTY…`·`NOTICE…` 인 파일,
  데비안 패키지의 `usr/share/doc/<패키지>/copyright`.

라이선스 글을 채워 둔 자리도 센다(pilot-release 티켓 03).

- 제품의 글: `/usr/share/licenses/agent-os/LICENSE`. 이미지마다 있어야 하고, 글이 없다고 나온 제품
  자신(`agent_os`, `widget_admin`)은 이 파일이 있으면 채워진 것으로 센다.
- 남의 글: `/usr/share/licenses/agent-os/third-party/<패키지 이름>/` 아래에 빈 것이 아닌 파일이
  하나라도 있으면 그 이름의 글 없는 패키지를 채워진 것으로 센다. 판은 보지 않고 이름만 본다.
  빈 것이 아닌 파일이 든 폴더 가운데 이미지에 없는 패키지의 것이 있으면 "남는 폴더"로 적는다
  (이미지마다 든 것만 담는다).

"라이선스 글로 보이는 파일"은 파일 이름(확장자 앞)이 대소문자 없이 `LICENSE`, `LICENCE`, `COPYING`,
`NOTICE` 로 시작하는 것과 `dist-info/licenses/` 아래의 파일이다. 내용은 읽지 않는다.

라이선스 글이 없는 패키지는 이름을 모두 찍고, 그 패키지가 스스로 적은 라이선스 이름을 옆에 적는다.
node 패키지는 `package.json` 의 `license` 칸, 파이썬 패키지는 `METADATA` 의 `License-Expression` 줄
(없으면 `License` 줄, 그것도 없으면 `Classifier: License ::` 줄)이다. 읽는 내용은 이 두 파일뿐이다.

회차는 이미지 하나다. 표지는 꺼낸 tar 에서 패키지를 하나 이상 찾은 것이다(파이썬 이미지는
`dist-info/METADATA`, node 이미지는 `node_modules` 아래의 `package.json`). 패키지를 하나도 찾지 못한
회차는 이미지를 잘못 꺼냈거나 이미지의 배치가 예상과 다른 것이라 측정으로 세지 않는다.

못 보는 것.

- 라이선스 파일의 내용. 이름만 본다. 이름이 맞아도 빈 파일일 수 있고, `README` 안에 라이선스 글을
  적은 패키지는 없는 것으로 센다.
- 채운 글의 내용과 판. 폴더에 파일이 있는지만 본다. 어느 판의 글인지는
  `deploy/images/third-party/` 의 표가 적는다.
- 패키지가 적은 라이선스 이름이 맞는지. 적힌 글자를 그대로 옮긴다.
- 번들러가 자바스크립트 조각 안에 주석으로 남긴 라이선스 글.
- 바탕 이미지에 든 프로그램 가운데 데비안 패키지가 아닌 것(node, python 의 실행 파일 자신).
- 이 스크립트가 적는 수는 그 판의 이미지의 것이다. 의존성이 바뀌면 다시 잰다.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tarfile
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path, PurePosixPath

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from tools.probe_kit import Rounds  # noqa: E402

IMAGES = (
    "agent-os-runtime",
    "agent-os-widget-admin",
    "agent-os-admin",
    "agent-os-widget-admin-ui",
    "agent-os-widget",
    "agent-os-widget-test-page",
)
PULL_TIMEOUT = 900.0
EXPORT_TIMEOUT = 900.0
SHORT_TIMEOUT = 120.0
LICENSE_NAME = re.compile(r"^(licen[sc]e|copying|notice)", re.IGNORECASE)
LOOSE_NOTICE = re.compile(r"(\.license\.txt$|^third[-_ ]?party|^notice)", re.IGNORECASE)
SHARE = "usr/share/licenses/agent-os/"
PRODUCT_LICENSE = SHARE + "LICENSE"
THIRD_PARTY = SHARE + "third-party/"
PRODUCT_PACKAGES = frozenset({"agent_os", "widget_admin"})
SHOWN = 12
MANIFEST_LIMIT = 1024 * 1024
UNKNOWN = "(적지 않음)"


class Kind(Enum):
    PYTHON = "파이썬"
    NODE = "node"


@dataclass
class Count:
    kind: Kind
    packages: set[str] = field(default_factory=set)
    licensed: set[str] = field(default_factory=set)
    declared: dict[str, str] = field(default_factory=dict)
    versions: dict[str, str] = field(default_factory=dict)

    def missing(self) -> list[str]:
        return sorted(self.packages - self.licensed)


def node_version(raw: bytes) -> str:
    try:
        loaded: object = json.loads(raw)
    except ValueError:
        return UNKNOWN
    if not isinstance(loaded, dict):
        return UNKNOWN
    value: object = loaded.get("version")
    return value if isinstance(value, str) and value else UNKNOWN


def package_name(folder: str, kind: Kind) -> str:
    """패키지 폴더 경로에서 패키지 이름을 읽는다. 파이썬은 `<이름>-<판>.dist-info`, node 는 마지막
    `node_modules/` 뒤의 `<이름>` 이나 `@범위/<이름>` 이다."""
    if kind is Kind.PYTHON:
        return folder.rsplit("/", 1)[-1].removesuffix(".dist-info").rsplit("-", 1)[0]
    return folder.rsplit("node_modules/", 1)[-1]


def package_version(folder: str, count: Count) -> str:
    if count.kind is Kind.PYTHON:
        return folder.rsplit("/", 1)[-1].removesuffix(".dist-info").rsplit("-", 1)[-1]
    return count.versions.get(folder, UNKNOWN)


def node_license(raw: bytes) -> str:
    """`package.json` 의 `license` 칸. 옛 꼴(`{"type": …}`)과 `licenses` 목록도 읽는다."""
    try:
        loaded: object = json.loads(raw)
    except ValueError:
        return UNKNOWN
    if not isinstance(loaded, dict):
        return UNKNOWN
    for key in ("license", "licenses"):
        value: object = loaded.get(key)
        entries: list[object] = value if isinstance(value, list) else [value]
        names: list[str] = []
        for entry in entries:
            if isinstance(entry, str) and entry:
                names.append(entry)
            elif isinstance(entry, dict):
                kind: object = entry.get("type")
                if isinstance(kind, str) and kind:
                    names.append(kind)
        if names:
            return ", ".join(names)
    return UNKNOWN


def python_license(raw: bytes) -> str:
    """`METADATA` 머리의 라이선스 줄. 본문(빈 줄 뒤)은 읽지 않는다."""
    head = raw.decode("utf-8", errors="replace").split("\n\n", 1)[0].splitlines()
    for prefix in ("License-Expression:", "License:"):
        for line in head:
            if line.startswith(prefix) and line[len(prefix) :].strip():
                return line[len(prefix) :].strip()
    classifiers = [
        line.split("::")[-1].strip() for line in head if line.startswith("Classifier: License ::")
    ]
    return ", ".join(classifiers) if classifiers else UNKNOWN


@dataclass
class Found:
    python: Count = field(default_factory=lambda: Count(Kind.PYTHON))
    node: Count = field(default_factory=lambda: Count(Kind.NODE))
    loose: list[str] = field(default_factory=list)
    debian: int = 0
    product_license: bool = False
    filled: set[str] = field(default_factory=set[str])


def dist_info_of(parts: tuple[str, ...]) -> tuple[str, int] | None:
    for index, part in enumerate(parts):
        if part.endswith(".dist-info"):
            return "/".join(parts[: index + 1]), index
    return None


def node_package_of(parts: tuple[str, ...]) -> tuple[str, int] | None:
    """경로가 든 가장 안쪽 node 패키지 폴더와 그 폴더의 깊이. `node_modules/<이름>` 이나
    `node_modules/@범위/<이름>` 이다. `.pnpm` 같은 점 폴더는 패키지가 아니다."""
    best: tuple[str, int] | None = None
    for index, part in enumerate(parts):
        if part != "node_modules" or index + 1 >= len(parts):
            continue
        name = parts[index + 1]
        if name.startswith("."):
            continue
        end = index + 2 if name.startswith("@") else index + 1
        if end >= len(parts) and name.startswith("@"):
            continue
        best = ("/".join(parts[: end + 1]), end)
    return best


def manifest(stream: tarfile.TarFile, member: tarfile.TarInfo) -> bytes:
    """패키지의 머리 파일(`package.json`, `METADATA`)의 내용. 보통 파일이 아니거나 너무 크면 빈
    바이트다."""
    if not member.isfile() or member.size > MANIFEST_LIMIT:
        return b""
    handle = stream.extractfile(member)
    return b"" if handle is None else handle.read()


def read_names(archive: Path) -> Found:
    found = Found()
    with tarfile.open(archive, mode="r|") as stream:
        for member in stream:
            if not (member.isfile() or member.islnk() or member.issym()):
                continue
            path = PurePosixPath(member.name)
            parts = path.parts
            base = path.name
            if member.name == PRODUCT_LICENSE and member.size > 0:
                found.product_license = True
                continue
            if member.name.startswith(THIRD_PARTY):
                inside_third = member.name.removeprefix(THIRD_PARTY).split("/")
                take = 2 if inside_third[0].startswith("@") else 1
                if len(inside_third) > take and member.size > 0:
                    found.filled.add("/".join(inside_third[:take]))
                continue
            dist = dist_info_of(parts)
            if dist is not None:
                folder, depth = dist
                if base == "METADATA" and len(parts) == depth + 2:
                    found.python.packages.add(folder)
                    found.python.declared[folder] = python_license(manifest(stream, member))
                inside = parts[depth + 1 :]
                if LICENSE_NAME.match(base) or (len(inside) > 1 and inside[0] == "licenses"):
                    found.python.licensed.add(folder)
                continue
            package = node_package_of(parts)
            if package is not None:
                folder, depth = package
                if len(parts) == depth + 2:
                    if base == "package.json":
                        found.node.packages.add(folder)
                        raw = manifest(stream, member)
                        found.node.declared[folder] = node_license(raw)
                        found.node.versions[folder] = node_version(raw)
                    if LICENSE_NAME.match(base):
                        found.node.licensed.add(folder)
                continue
            if len(parts) == 5 and parts[:3] == ("usr", "share", "doc") and base == "copyright":
                found.debian += 1
            elif LOOSE_NOTICE.search(base):
                found.loose.append(member.name)
    return found


def docker(*args: str, timeout: float) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", *args],
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


class Source(Enum):
    """잴 이미지를 어디서 가져오는지. 같은 이름의 낡은 로컬 이미지를 조용히 재지 않게
    인자로만 고른다."""

    REGISTRY = "registry"
    LOCAL = "local"


def fetch(image: str, source: Source) -> str | None:
    """이미지를 잴 수 있게 둔다. `REGISTRY` 면 받고, `LOCAL` 이면 받지 않고 있는지 본다.
    실패하면 까닭을 낸다."""
    if source is Source.LOCAL:
        inspected = docker("image", "inspect", "-f", "{{.Id}}", image, timeout=SHORT_TIMEOUT)
        if inspected.returncode != 0:
            return f"로컬에 이미지가 없다: {inspected.stderr.strip()[-200:]}"
        print(f"{image} 로컬 이미지 {inspected.stdout.strip()}")
        return None
    pulled = docker("pull", "-q", image, timeout=PULL_TIMEOUT)
    return None if pulled.returncode == 0 else f"pull 실패: {pulled.stderr.strip()[-200:]}"


def export(image: str, archive: Path) -> str | None:
    """이미지의 파일 시스템을 `archive` 로 꺼낸다. 실패하면 까닭을 낸다."""
    created = docker("create", image, timeout=SHORT_TIMEOUT)
    if created.returncode != 0:
        return f"create 실패: {created.stderr.strip()[-200:]}"
    container = created.stdout.strip()
    try:
        exported = docker("export", "-o", str(archive), container, timeout=EXPORT_TIMEOUT)
        if exported.returncode != 0:
            return f"export 실패: {exported.stderr.strip()[-200:]}"
    finally:
        docker("rm", container, timeout=SHORT_TIMEOUT)
    return None


def unfilled(found: Found, count: Count) -> list[str]:
    """글이 없는 패키지 폴더 가운데 채운 자리에도 글이 없는 것."""
    left: list[str] = []
    for folder in count.missing():
        name = package_name(folder, count.kind)
        if count.kind is Kind.PYTHON and name in PRODUCT_PACKAGES:
            if found.product_license:
                continue
        elif name in found.filled:
            continue
        left.append(folder)
    return left


def surplus(found: Found) -> list[str]:
    """이미지에 없는 패키지의 채운 폴더."""
    names = {
        package_name(folder, count.kind)
        for count in (found.python, found.node)
        for folder in count.packages
    }
    return sorted(found.filled - names)


def describe(found: Found, count: Count) -> list[str]:
    missing = count.missing()
    left = set(unfilled(found, count))
    lines = [
        f"  {count.kind.value}: 패키지 {len(count.packages)}, 라이선스 글 있음 "
        f"{len(count.packages & count.licensed)}, 패키지 폴더에 없음 {len(missing)}, "
        f"채우지 않음 {len(left)}"
    ]
    for folder in missing:
        state = "빠짐" if folder in left else "채움"
        lines.append(
            f"    {state}: {package_name(folder, count.kind)} "
            f"{package_version(folder, count)} "
            f"[{count.declared.get(folder, UNKNOWN)}] {folder}"
        )
    return lines


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--namespace", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--work", required=True, type=Path)
    parser.add_argument(
        "--local",
        dest="source",
        action="store_const",
        const=Source.LOCAL,
        default=Source.REGISTRY,
        help="받지 않고 로컬 이미지를 쓴다",
    )
    args = parser.parse_args(argv)
    work: Path = args.work
    if not work.is_absolute() or not work.is_dir():
        print(f"--work 는 이미 있는 폴더의 절대 경로여야 한다: {work}")
        return 2
    rounds = Rounds()
    for name in IMAGES:
        image = f"{args.namespace}/{name}:{args.version}"
        archive = work / f"image-licenses-{name}.tar"
        with rounds.round(image) as current:
            problem = fetch(image, args.source) or export(image, archive)
            if problem is not None:
                current.mark(measured=False, result=problem)
                continue
            try:
                found = read_names(archive)
            finally:
                archive.unlink(missing_ok=True)
            print(image)
            for line in (
                *describe(found, found.python),
                *describe(found, found.node),
            ):
                print(line)
            state = "있음" if found.product_license else "없음"
            print(f"  제품의 글({PRODUCT_LICENSE}): {state}")
            print(f"  채운 남의 글 폴더: {len(found.filled)}")
            extra = surplus(found)
            for name in extra:
                print(f"    남는 폴더: {name}")
            print(f"  데비안 패키지의 copyright 파일: {found.debian}")
            print(f"  그 밖의 자리의 라이선스 파일: {len(found.loose)}")
            for loose in found.loose[:SHOWN]:
                print(f"    {loose}")
            total = len(found.python.packages) + len(found.node.packages)
            if total == 0:
                current.mark(measured=False, result="패키지를 하나도 찾지 못했다")
                continue
            lacking = len(unfilled(found, found.python))
            lacking += len(unfilled(found, found.node))
            if not found.product_license:
                lacking += 1
            if lacking:
                result = "빠진 것 있음"
            elif extra:
                result = "남는 폴더 있음"
            else:
                result = "빠진 것 없음"
            current.mark(measured=True, result=result)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
