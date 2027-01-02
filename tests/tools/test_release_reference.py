"""tools/release.py 의 통합 배포 묶음(`reference-bundle`) 시험.

네트워크 없이 돈다. 문서 검색 서버의 묶음은 시험이 지어 그 해시를 잠금 파일에 적고, 담을 파일은
임시 폴더에 모두 차린다. 배치의 원천은 `.scratch/deploy-package/spec.md` 의 "묶음의 배치"다.
"""

from __future__ import annotations

import hashlib
import http.client
import io
import tarfile
from dataclasses import dataclass
from pathlib import Path
from urllib.error import URLError

import pytest
from tools.release import build_bundle, main, read_lock

RAG_VERSION = "0.1.0-rc.7"
RAG_TOP = f"rag-engine-{RAG_VERSION}"
# 문서 검색 서버의 묶음에 든 것. `@AGENT_OS_` 표지는 남의 파일이라 채우지 않는 것을 보려고 넣었다.
RAG_FILES = {
    ".env.example": b"RAG_ENGINE_VERSION=0.1.0-rc.7\nQDRANT_API_KEY=\n",
    "compose.yaml": b"name: rag-engine\n# @AGENT_OS_VERSION@\n",
    "proxy/nginx.conf": b"listen 443;\r\n",
    "models/README.md": b"\xff\x00binary",
}
RAG_EMPTY_FOLDERS = ("sources",)

REFERENCE = {
    "manage.sh": b"#!/usr/bin/env bash\necho ok\n",
    "join/agent-os.yaml": b"networks: {}\n",
    "join/rag-engine.yaml": b"services: {}\n",
    "README.md": "# 안내 @AGENT_OS_VERSION@\n".encode(),
}


@dataclass(frozen=True)
class Stage:
    """차린 입력과 명령."""

    reference: Path
    standalone: Path
    rag_bundle: Path
    out: Path

    def args(self, *extra: str) -> list[str]:
        return [
            "reference-bundle",
            "--number",
            "0.2.0",
            "--namespace",
            "agentos",
            "--source",
            str(self.standalone),
            "--reference",
            str(self.reference),
            "--rag-engine-bundle",
            str(self.rag_bundle),
            "--out",
            str(self.out),
            *extra,
        ]

    @property
    def target(self) -> Path:
        return self.out / "agent-os-reference-0.2.0.tar.gz"


def _tar(members: list[tuple[tarfile.TarInfo, bytes | None]]) -> bytes:
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w:gz") as archive:
        for info, data in members:
            if data is None:
                archive.addfile(info)
            else:
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
    return raw.getvalue()


def _member(name: str, kind: bytes = tarfile.REGTYPE, link: str = "") -> tarfile.TarInfo:
    info = tarfile.TarInfo(name)
    info.type = kind
    info.linkname = link
    info.mtime = 1_700_000_000
    info.mode = 0o755  # 받은 권한은 묶음에 옮기지 않는다
    return info


def _rag_members() -> list[tuple[tarfile.TarInfo, bytes | None]]:
    members: list[tuple[tarfile.TarInfo, bytes | None]] = [
        (_member(RAG_TOP, tarfile.DIRTYPE), None),
    ]
    for folder in RAG_EMPTY_FOLDERS:
        members.append((_member(f"{RAG_TOP}/{folder}", tarfile.DIRTYPE), None))
    for name, data in RAG_FILES.items():
        members.append((_member(f"{RAG_TOP}/{name}"), data))
    return members


def _lock(data: bytes, version: str = RAG_VERSION) -> bytes:
    return (
        "# 시험의 잠금 파일. 잠금 파일은 사본이라 @AGENT_OS_VERSION@ 를 채우지 않는다\n"
        f"RAG_ENGINE_VERSION={version}\n"
        f"RAG_ENGINE_BUNDLE_SHA256={hashlib.sha256(data).hexdigest()}\n"
        f"RAG_ENGINE_BUNDLE_URL=https://example.invalid/rag-engine-{version}.tar.gz\n"
    ).encode()


def _stage(tmp_path: Path, rag: bytes | None = None) -> Stage:
    data = _tar(_rag_members()) if rag is None else rag
    standalone = tmp_path / "standalone"
    (standalone / "proxy").mkdir(parents=True)
    (standalone / ".env.example").write_bytes(b"AGENT_OS_VERSION=@AGENT_OS_VERSION@\n")
    (standalone / "compose.yaml").write_bytes(b"image: @AGENT_OS_NAMESPACE@/runtime\n")
    (standalone / "proxy" / "nginx.conf").write_bytes(b"listen 443;\n")
    reference = tmp_path / "reference"
    for name, content in {**REFERENCE, "rag-engine.lock": _lock(data)}.items():
        path = reference / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    rag_bundle = tmp_path / "rag-engine.tar.gz"
    rag_bundle.write_bytes(data)
    return Stage(reference, standalone, rag_bundle, tmp_path / "out")


def _read(bundle: Path) -> tuple[dict[str, bytes], dict[str, int]]:
    """묶음의 파일 내용과, 모든 항목(폴더 포함)의 권한."""
    files: dict[str, bytes] = {}
    modes: dict[str, int] = {}
    with tarfile.open(bundle) as archive:
        for member in archive:
            modes[member.name] = member.mode
            if member.isdir():
                continue
            assert member.isreg(), member.name
            opened = archive.extractfile(member)
            assert opened is not None
            files[member.name] = opened.read()
    return files, modes


ROOT = "agent-os-reference-0.2.0"


def test_묶음은_명세의_배치대로_한_폴더에_풀린다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    stage = _stage(tmp_path)
    assert main(stage.args()) == 0
    assert capsys.readouterr().out.strip() == str(stage.target)
    files, modes = _read(stage.target)
    assert sorted(files) == sorted(
        [
            f"{ROOT}/agent-os/.env.example",
            f"{ROOT}/agent-os/compose.yaml",
            f"{ROOT}/agent-os/proxy/nginx.conf",
            *[f"{ROOT}/rag-engine/{name}" for name in RAG_FILES],
            f"{ROOT}/join/agent-os.yaml",
            f"{ROOT}/join/rag-engine.yaml",
            f"{ROOT}/manage.sh",
            f"{ROOT}/README.md",
            f"{ROOT}/rag-engine.lock",
        ]
    )
    folders = sorted(name for name in modes if name not in files)
    assert folders == sorted(
        [
            ROOT,
            f"{ROOT}/agent-os",
            f"{ROOT}/agent-os/proxy",
            f"{ROOT}/join",
            f"{ROOT}/rag-engine",
            f"{ROOT}/rag-engine/models",
            f"{ROOT}/rag-engine/proxy",
            f"{ROOT}/rag-engine/sources",
        ]
    )
    assert {name: mode for name, mode in modes.items() if name in files} == dict.fromkeys(
        files, 0o644
    )
    assert {modes[name] for name in folders} == {0o755}


def test_문서_검색_서버_폴더는_받은_파일과_한_바이트도_다르지_않다(tmp_path: Path) -> None:
    stage = _stage(tmp_path)
    assert main(stage.args()) == 0
    files, _ = _read(stage.target)
    for name, data in RAG_FILES.items():
        assert files[f"{ROOT}/rag-engine/{name}"] == data, name


def test_agent_os_폴더는_단독_배포의_묶음과_같은_내용이다(tmp_path: Path) -> None:
    stage = _stage(tmp_path)
    assert main(stage.args()) == 0
    standalone = build_bundle(stage.standalone, tmp_path / "alone", "0.2.0", "agentos")
    alone, alone_modes = _read(standalone)
    files, modes = _read(stage.target)
    prefix = f"{ROOT}/agent-os"
    assert {
        name.removeprefix(prefix): data
        for name, data in files.items()
        if name.startswith(f"{prefix}/")
    } == {name.removeprefix("agent-os-0.2.0"): data for name, data in alone.items()}
    assert {
        name.removeprefix(prefix): mode
        for name, mode in modes.items()
        if name == prefix or name.startswith(f"{prefix}/")
    } == {name.removeprefix("agent-os-0.2.0"): mode for name, mode in alone_modes.items()}


def test_통합_배포의_파일은_판_번호를_채우고_잠금_파일은_사본을_담는다(tmp_path: Path) -> None:
    stage = _stage(tmp_path)
    assert main(stage.args()) == 0
    files, _ = _read(stage.target)
    assert files[f"{ROOT}/README.md"] == "# 안내 0.2.0\n".encode()
    assert files[f"{ROOT}/rag-engine.lock"] == (stage.reference / "rag-engine.lock").read_bytes()
    assert files[f"{ROOT}/manage.sh"] == REFERENCE["manage.sh"]


def test_같은_입력이면_통합_배포_묶음의_바이트가_같다(tmp_path: Path) -> None:
    stage = _stage(tmp_path)
    assert main(stage.args()) == 0
    first = stage.target.read_bytes()
    stage.target.unlink()
    assert main(stage.args()) == 0
    assert stage.target.read_bytes() == first


# ---------- 빠진 파일 ----------


@pytest.mark.parametrize("name", [*REFERENCE, "rag-engine.lock"])
def test_담을_파일이_하나라도_없으면_이름을_찍고_아무것도_쓰지_않는다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], name: str
) -> None:
    stage = _stage(tmp_path)
    (stage.reference / name).unlink()
    assert main(stage.args()) == 1
    error = capsys.readouterr().err
    assert error.startswith("release: ")
    assert (stage.reference / name).as_posix() in error
    assert not stage.out.exists()


def test_빠진_파일은_모두_찍는다(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    stage = _stage(tmp_path)
    (stage.reference / "manage.sh").unlink()
    (stage.reference / "join" / "agent-os.yaml").unlink()
    (stage.reference / "join" / "rag-engine.yaml").unlink()
    (stage.reference / "README.md").unlink()
    assert main(stage.args()) == 1
    error = capsys.readouterr().err
    for name in REFERENCE:
        assert (stage.reference / name).as_posix() in error


def test_적히지_않은_파일이_더_있으면_담지_않고_짓는다(tmp_path: Path) -> None:
    stage = _stage(tmp_path)
    (stage.reference / "메모.txt").write_bytes(b"x")
    (stage.reference / "join" / "extra.yaml").write_bytes(b"x")
    assert main(stage.args()) == 0
    files, _ = _read(stage.target)
    assert not any(name.endswith(("메모.txt", "extra.yaml")) for name in files)


@pytest.mark.parametrize("linked", ["manage.sh", "join"])
def test_담을_파일이나_그_폴더가_심볼릭_링크면_짓지_않는다(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    linked: str,
) -> None:
    """윈도에서는 링크를 만들 권한이 없을 수 있어 `is_symlink` 만 바꿔 같은 길을 밟는다."""
    stage = _stage(tmp_path)
    original = Path.is_symlink

    def fake(self: Path) -> bool:
        return self.name == linked or original(self)

    monkeypatch.setattr(Path, "is_symlink", fake)
    assert main(stage.args()) == 1
    assert "심볼릭 링크" in capsys.readouterr().err
    assert not stage.out.exists()


# ---------- 문서 검색 서버의 묶음 ----------


def test_해시가_잠금_파일과_다르면_풀기_전에_거부하고_아무것도_쓰지_않는다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    stage = _stage(tmp_path)
    # 압축 파일이 아닌 내용이다. 해시를 대 보기 전에 풀면 다른 오류가 난다.
    stage.rag_bundle.write_bytes(b"not a tarball")
    assert main(stage.args()) == 1
    error = capsys.readouterr().err
    assert "해시" in error
    assert hashlib.sha256(b"not a tarball").hexdigest() in error
    assert not stage.out.exists()


@pytest.mark.parametrize(
    "rag",
    [b"not a tarball", _tar(_rag_members())[:20]],
    ids=["압축이_아니다", "중간에_잘렸다"],
)
def test_해시는_맞는데_압축_파일로_읽지_못하면_까닭을_적고_실패한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], rag: bytes
) -> None:
    stage = _stage(tmp_path, rag=rag)
    assert main(stage.args()) == 1
    assert "압축 파일로 읽지 못했다" in capsys.readouterr().err
    assert not stage.out.exists()


OUTSIDE = "밖을 가리키는 이름"
LINK = "링크나 특수 파일"
OVERLAP = "겹치거나 틀렸다"


@pytest.mark.parametrize(
    ("bad", "reason"),
    [
        (_member(f"{RAG_TOP}/../escape"), OUTSIDE),
        (_member(f"{RAG_TOP}/a/../../escape"), OUTSIDE),
        (_member("/etc/passwd"), OUTSIDE),
        (_member("elsewhere/file"), OUTSIDE),
        (_member(f"./{RAG_TOP}/file"), OUTSIDE),
        (_member(f"{RAG_TOP}//file"), OUTSIDE),
        (_member(RAG_TOP), OVERLAP),
        (_member(f"{RAG_TOP}/link", tarfile.SYMTYPE, "../../etc/passwd"), LINK),
        (_member(f"{RAG_TOP}/inner", tarfile.SYMTYPE, "compose.yaml"), LINK),
        (_member(f"{RAG_TOP}/hard", tarfile.LNKTYPE, f"{RAG_TOP}/compose.yaml"), LINK),
        (_member(f"{RAG_TOP}/pipe", tarfile.FIFOTYPE), LINK),
        (_member(f"{RAG_TOP}/compose.yaml"), OVERLAP),  # 같은 파일이 두 번
        (_member(f"{RAG_TOP}/compose.yaml/child"), "파일이면서 폴더"),  # 파일 아래의 파일
    ],
    ids=lambda value: value.name if isinstance(value, tarfile.TarInfo) else "",
)
def test_폴더_밖을_가리키거나_링크가_든_압축_파일은_거부한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], bad: tarfile.TarInfo, reason: str
) -> None:
    data = b"x" if bad.isreg() else None
    stage = _stage(tmp_path, rag=_tar([*_rag_members(), (bad, data)]))
    assert main(stage.args()) == 1
    error = capsys.readouterr().err
    assert error.startswith("release: 문서 검색 서버의 묶음")
    assert reason in error
    assert not stage.out.exists()


# ---------- 잠금 파일 ----------


@pytest.mark.parametrize(
    ("key", "value"),
    [
        ("RAG_ENGINE_VERSION", "v0.1.0"),
        ("RAG_ENGINE_BUNDLE_SHA256", "abc"),
        ("RAG_ENGINE_BUNDLE_URL", "http://example.invalid/a.tar.gz"),
        ("RAG_ENGINE_BUNDLE_URL", None),
    ],
)
def test_잠금_파일의_값이_틀리거나_없으면_짓지_않는다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], key: str, value: str | None
) -> None:
    stage = _stage(tmp_path)
    lock = stage.reference / "rag-engine.lock"
    lines = [
        line
        for line in lock.read_text(encoding="utf-8").splitlines()
        if not line.startswith(f"{key}=")
    ]
    if value is not None:
        lines.append(f"{key}={value}")
    lock.write_text("\n".join(lines), encoding="utf-8")
    assert main(stage.args()) == 1
    assert key in capsys.readouterr().err
    assert not stage.out.exists()


def test_UTF_8_이_아닌_잠금_파일은_까닭을_적고_실패한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    stage = _stage(tmp_path)
    lock = stage.reference / "rag-engine.lock"
    lock.write_bytes(lock.read_text(encoding="utf-8").encode("cp949"))
    assert main(stage.args()) == 1
    error = capsys.readouterr().err
    assert error.startswith("release: ")
    assert "rag-engine.lock 를 읽지 못했다" in error
    assert not stage.out.exists()


def test_이_저장소의_잠금_파일을_읽는다() -> None:
    repo = Path(__file__).resolve().parents[2]
    lock = read_lock(repo / "deploy" / "reference" / "rag-engine.lock")
    assert f"/v{lock.version}/rag-engine-{lock.version}.tar.gz" in lock.url


# ---------- 잠금 파일의 주소에서 받기 ----------


class _Response(io.BytesIO):
    """`urlopen` 이 돌려주는 것처럼 `with` 로 열고 `read` 한다."""


def _download_args(stage: Stage) -> list[str]:
    args = stage.args()
    at = args.index("--rag-engine-bundle")
    return args[:at] + args[at + 2 :]


def test_묶음_파일을_주지_않으면_잠금_파일의_주소에서_받는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    stage = _stage(tmp_path)
    asked: list[str] = []

    def fake(url: str, timeout: float) -> _Response:
        assert timeout > 0
        asked.append(url)
        return _Response(stage.rag_bundle.read_bytes())

    monkeypatch.setattr("tools.release.urlopen", fake)
    assert main(_download_args(stage)) == 0
    assert asked == [f"https://example.invalid/rag-engine-{RAG_VERSION}.tar.gz"]
    assert stage.target.is_file()


@pytest.mark.parametrize(
    "failure",
    [URLError("닿지 않는다"), http.client.IncompleteRead(b"half")],
    ids=["닿지_않는다", "중간에_끊겼다"],
)
def test_주소에서_받지_못하면_까닭과_파일을_주는_길을_적고_실패한다(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    failure: Exception,
) -> None:
    stage = _stage(tmp_path)

    def fake(url: str, timeout: float) -> _Response:
        raise failure

    monkeypatch.setattr("tools.release.urlopen", fake)
    assert main(_download_args(stage)) == 1
    error = capsys.readouterr().err
    assert "example.invalid" in error
    assert "--rag-engine-bundle" in error
    # 무엇을 다시 치는지: 손으로 칠 때와 판 내기 워크플로에서 멈췄을 때
    assert "같은 명령" in error
    assert "gh run rerun <실행 번호> --failed" in error
    assert not stage.out.exists()


def test_주소의_꼴이_깨졌으면_받지_못한_것으로_적고_실패한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """`urlopen` 이 연결하기 전에 거절하는 주소라 네트워크를 쓰지 않는다."""
    stage = _stage(tmp_path)
    lock = stage.reference / "rag-engine.lock"
    good = f"https://example.invalid/rag-engine-{RAG_VERSION}.tar.gz"
    lock.write_text(lock.read_text(encoding="utf-8").replace(good, "https://[x"), encoding="utf-8")
    assert main(_download_args(stage)) == 1
    error = capsys.readouterr().err
    assert error.startswith("release: 문서 검색 서버의 묶음을 받지 못했다(https://[x)")
    assert not stage.out.exists()
