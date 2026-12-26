"""평가 세트를 만들고 저장하고 읽고 지우는 일(명세 "평가 세트와 판"). HTTP 모양은
`agent_os.admin.evaluation_sets`가 갖고 이 모듈은 저장소 포트와 시계만 쓴다.

저장은 세트의 줄을 잠근 뒤 바탕 판 번호와 바탕 이름을 지금 값과 견준다. 설정이나 항목이 달라졌을
때만 판이 하나 오른다. 이름은 판이 아니라 세트의 것이라 이름만 바꾸면 판이 오르지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID, uuid4

from agent_os.core.ports import Clock
from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings
from agent_os.evaluation.set_file import FileCheck, read_set_file
from agent_os.evaluation.store import (
    EvaluationStore,
    EvaluationWork,
    SetSummary,
    StoredVersion,
    VersionSummary,
)


class EvaluationSetAbsent(Exception):
    """그런 평가 세트가 없다."""


class EvaluationSetVersionAbsent(Exception):
    """그런 판이 없다."""


class SavedByOthers(Exception):
    """바탕으로 삼은 판이 최신이 아니다."""

    def __init__(self, latest_version: int) -> None:
        super().__init__(latest_version)
        self.latest_version = latest_version


class RenamedByOthers(Exception):
    """바탕으로 삼은 때와 세트의 이름이 다르다."""

    def __init__(self, name: str) -> None:
        super().__init__(name)
        self.name = name


class EvaluationSetInUse(Exception):
    """그 세트로 돌린 평가가 있다."""

    def __init__(self, evaluation_count: int) -> None:
        super().__init__(evaluation_count)
        self.evaluation_count = evaluation_count


@dataclass(frozen=True)
class SetVersionView:
    """세트의 판 하나를 보이는 데 쓰는 값."""

    id: UUID
    name: str
    latest_version: int
    shown: StoredVersion
    versions: tuple[VersionSummary, ...]
    evaluation_count: int


def _version_row(
    version: int,
    at: datetime,
    by: str,
    settings: EvaluationSetSettings,
    items: tuple[EvaluationItem, ...],
) -> StoredVersion:
    # 판정 기준 칸은 answer-eval 10이 더하고 그때 여기서 센다. 그전의 판에는 하나도 없다
    return StoredVersion(
        version=version,
        saved_at=at,
        saved_by=by,
        settings=settings,
        items=items,
        criterion_count=0,
    )


async def _view(work: EvaluationWork, set_id: UUID, version: int | None) -> SetVersionView:
    found = await work.find_set(set_id)
    if found is None:
        raise EvaluationSetAbsent
    wanted = found.latest_version if version is None else version
    # 세트의 줄을 읽은 뒤에 저장된 판은 이 응답의 최신 판보다 커서 없는 판으로 답한다
    shown = None if wanted > found.latest_version else await work.find_version(set_id, wanted)
    if shown is None:
        raise EvaluationSetVersionAbsent
    summaries = await work.list_versions(set_id)
    return SetVersionView(
        id=found.id,
        name=found.name,
        latest_version=found.latest_version,
        shown=shown,
        versions=tuple(one for one in summaries if one.version <= found.latest_version),
        evaluation_count=await work.evaluation_count(set_id),
    )


class EvaluationSetAdmin:
    """관리 API가 평가 세트에 하는 일."""

    def __init__(self, store: EvaluationStore, clock: Clock) -> None:
        self._store = store
        self._clock = clock

    async def summaries(self) -> list[SetSummary]:
        async with self._store.transaction() as work:
            return await work.list_sets()

    async def read(self, set_id: UUID, version: int | None) -> SetVersionView:
        async with self._store.transaction() as work:
            return await _view(work, set_id, version)

    async def create(
        self,
        name: str,
        settings: EvaluationSetSettings,
        items: tuple[EvaluationItem, ...],
        actor: str,
    ) -> SetVersionView:
        set_id = uuid4()
        now = self._clock.now()
        async with self._store.transaction() as work:
            await work.add_set(set_id, name=name, at=now, by=actor)
            await work.add_version(set_id, _version_row(1, now, actor, settings, items))
            return await _view(work, set_id, None)

    async def save(
        self,
        set_id: UUID,
        *,
        base_version: int,
        base_name: str,
        name: str,
        settings: EvaluationSetSettings,
        items: tuple[EvaluationItem, ...],
        actor: str,
    ) -> SetVersionView:
        async with self._store.transaction() as work:
            # 줄을 잠그지 않으면 둘이 같은 판을 바탕으로 읽고 같은 번호의 판을 넣으려 한다
            found = await work.lock_set(set_id)
            if found is None:
                raise EvaluationSetAbsent
            if found.latest_version != base_version:
                raise SavedByOthers(found.latest_version)
            if found.name != base_name:
                raise RenamedByOthers(found.name)
            latest = await work.find_version(set_id, found.latest_version)
            if latest is None:
                raise EvaluationSetVersionAbsent
            version = found.latest_version
            if latest.settings != settings or latest.items != items:
                version += 1
                added = _version_row(version, self._clock.now(), actor, settings, items)
                await work.add_version(set_id, added)
            if (name, version) != (found.name, found.latest_version):
                await work.update_set(set_id, name=name, latest_version=version)
            return await _view(work, set_id, None)

    async def delete(self, set_id: UUID) -> None:
        async with self._store.transaction() as work:
            if await work.lock_set(set_id) is None:
                raise EvaluationSetAbsent
            count = await work.evaluation_count(set_id)
            if count:
                raise EvaluationSetInUse(count)
            await work.delete_set(set_id)

    async def check_file(self, text: str, set_id: UUID | None) -> FileCheck:
        """저장하지 않는다. `set_id`가 있으면 그 세트의 최신 설정이 설정 줄이 없는 파일의
        설정이다."""
        previous: EvaluationSetSettings | None = None
        if set_id is not None:
            async with self._store.transaction() as work:
                previous = (await _view(work, set_id, None)).shown.settings
        return read_set_file(text, previous)
