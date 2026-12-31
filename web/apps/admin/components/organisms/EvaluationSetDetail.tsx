// 평가 세트 하나의 화면(answer-eval 티켓 17·18, 그림 set-detail·set-item·set-settings·set-old). 머리에 이름과 항목 수와 마지막 저장이
// 서고, 판을 고르고 항목이나 설정을 본다. 옛 판은 읽기만 하는 화면이라 그렇게 알리고 최신 판으로 가는 길을 둔다. 판과 보기(항목,
// 설정)는 주소의 질의에 적어, 연 화면의 주소를 보내면 같은 화면이 열린다. 고를 판은 쓰는 쪽(pages)이 들고 이 화면은 props 로
// 받는다.
//
// 고칠 수 있는 계정('평가 관리')은 최신 판에서 항목을 더하고 고치고 지우며 이름과 설정을 고친다. 고친 것은 이 화면이 모아 두었다가
// (`setDraft`) 한 번에 저장하므로 판은 한 번만 오른다. 모아 둔 초안은 읽기 골격 밖에 있어, 다시 읽다 실패해 내용이 사라져도 남고,
// 다른 판을 골라 보는 동안에도 남는다. 초안은 판의 질의가 없는 화면에 서고, 그 화면의 머리와 판 고르기는 고치던 판의 것이다. 그사이
// 다른 사람이 새 판을 저장했으면 그렇게 알리고, 그 판도 골라 읽는다. 저장하지 않은 채 다른 곳으로 가려 하면 묻는다
// (`useLeaveGuard`). 항목은 50개씩 보인다(판 하나는 1,000개까지다).

import { Alert, Button } from "@agent-os/ui";
import { useState } from "react";
import type { EvaluationSetSave, EvaluationSetVersion } from "../../api/evaluations";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import { formatMinute, localClock } from "../atoms/clock";
import { TextLink } from "../atoms/TextLink";
import { SelectField } from "../molecules/SelectField";
import { EvaluationItemDialog } from "./EvaluationItemDialog";
import { EvaluationSetItems } from "./EvaluationSetItems";
import { EvaluationSetSaveFailure } from "./EvaluationSetSaveFailure";
import { SettingsForm, SettingsView } from "./EvaluationSetSettings";
import { LeaveDialog } from "./LeaveDialog";
import { ReadSection, type ReadState } from "./ReadSection";
import {
  draftChanges,
  type DraftChanges,
  isDirty,
  isNameOnly,
  keepDraft,
  putItem,
  removeItem,
  type SetDraft,
  startDraft,
  toSave,
} from "./setDraft";
import { objectParticle, subjectParticle, topicParticle, versionWithParticle } from "./setFile";

export type SetView = "items" | "settings";

/** 한 번에 더 그리는 항목의 수. */
const PAGE_SIZE = 50;

/** 열린 항목 창. `base` 는 창을 열 때의 초안이라, 창을 연 뒤 판이 다시 읽혀도 그때의 것을 바탕으로 삼는다. */
interface ItemDialog {
  readonly base: SetDraft;
  /** 고치는 줄. 새 항목이면 null 이다. */
  readonly key: string | null;
}

interface EvaluationSetDetailProps extends ReadState<EvaluationSetVersion> {
  /** 주소에 적은 판. 없으면(null) 최신 판이다. */
  readonly version: number | null;
  readonly view: SetView;
  readonly onVersionChange: (version: number | null) => void;
  readonly onViewChange: (view: SetView) => void;
  /** '평가 관리' 권한. 거짓이면 고치는 단추가 없다. */
  readonly manage: boolean;
  /** 고친 것을 한 번에 저장한다. 실패하면 던진다. */
  readonly onSave: (body: EvaluationSetSave) => Promise<void>;
  /** 고친 것이 있거나 항목 창이 열린 모양으로 연다. 스토리(사진)가 준다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`). */
  readonly preview?: { readonly draft?: SetDraft; readonly editingKey?: string };
}

const NO_CHANGES: DraftChanges = { items: 0, settings: false, name: false };

/** 저장 단추의 글. 이름만 고쳤으면 판이 그대로라 "저장"이다. */
function saveLabel(changes: DraftChanges, baseVersion: number): string {
  return isNameOnly(changes) ? "저장" : `${versionWithParticle(baseVersion + 1)} 저장`;
}

/** 저장하면 판이 어떻게 되는지. 남이 새 판을 저장했으면(최신 판이 바탕보다 뒤) 저장이 거절되므로 바탕만 적는다. */
function versionNote(
  changes: DraftChanges,
  { base: baseVersion, latest }: { readonly base: number; readonly latest: number },
): string {
  if (latest > baseVersion) {
    return `판 ${String(baseVersion)}${objectParticle(baseVersion)} 바탕으로 한 고침이다.`;
  }
  if (isNameOnly(changes)) {
    return "이름만 바꾸면 판은 그대로다.";
  }
  const next = baseVersion + 1;
  return `저장하면 판 ${String(next)}${subjectParticle(next)} 생기고 판 ${String(baseVersion)}${topicParticle(baseVersion)} 그대로 남는다.`;
}

/** 저장하지 않은 것을 부르는 말. */
function unsavedWhat(changes: DraftChanges): string {
  if (changes.items > 0) {
    return `고친 항목 ${String(changes.items)}개를`;
  }
  return changes.settings ? "고친 설정을" : "고친 이름을";
}

export function EvaluationSetDetail({
  version,
  view,
  onVersionChange,
  onViewChange,
  manage,
  onSave,
  preview,
  ...read
}: EvaluationSetDetailProps) {
  const set = read.error === undefined ? read.data : undefined;
  const settingsView = view === "settings";
  const [held, setDraft] = useState<SetDraft | null>(preview?.draft ?? null);
  const [count, setCount] = useState(PAGE_SIZE);
  const [dialog, setDialog] = useState<ItemDialog | null>(() => {
    const key = preview?.editingKey;
    const base = preview?.draft ?? (set === undefined ? null : startDraft(set));
    return key === undefined || base === null ? null : { base, key };
  });
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{
    readonly cause: unknown;
    readonly ids: readonly string[];
  } | null>(null);
  const found = held === null ? null : draftChanges(held);
  const changes = found !== null && isDirty(found) ? found : null;
  const guard = useLeaveGuard({ active: changes !== null });
  // 고친 것 없이 이름 끝의 공백만 남은 초안은, 남이 새 판을 저장하면 내려놓고 최신 판을 따른다.
  const outdated =
    held !== null &&
    changes === null &&
    set !== undefined &&
    set.latest_version > held.base.version;
  const draft = outdated ? null : held;

  // 초안은 판의 질의가 없는 화면에 선다. 판을 골라 보는 동안에는 초안을 남겨 두고 읽기만 한다.
  const drafted = draft !== null && version === null;
  const old = set !== undefined && set.version < set.latest_version;
  // 저장이 가는 동안 캐시가 먼저 새 판으로 바뀌어, 그동안에는 남이 저장한 것으로 보지 않는다.
  const stale = !pending && drafted && set !== undefined && set.latest_version > draft.base.version;
  // 판을 바꿔 읽는 동안에는 앞 판이 남아 보이므로(`keepPreviousData`), 보이는 판이 고른 판일 때만 고친다.
  const shownIsChosen = version === null || version === set?.version;
  const editable =
    manage && set !== undefined && (drafted || (draft === null && !old && shownIsChosen));
  // 머리의 이름과 마지막 저장은 초안을 보는 동안 고치던 판의 것이다.
  const head = drafted ? draft.base : set;

  function apply(next: SetDraft): void {
    const kept = keepDraft(next);
    setDraft(kept);
    if (kept === null) {
      setFailure(null);
    } else if (version !== null) {
      onVersionChange(null);
    }
  }

  function discard(): void {
    setDraft(null);
    setFailure(null);
  }

  async function save(): Promise<void> {
    if (pending || draft === null) {
      return;
    }
    const sent = draft;
    setPending(true);
    setFailure(null);
    try {
      await onSave(toSave(sent));
    } catch (cause) {
      setFailure({ cause, ids: sent.rows.map((row) => row.item.id) });
      return;
    } finally {
      setPending(false);
    }
    setDraft(null);
  }

  const baseVersion = draft?.base.version ?? set?.version ?? 0;
  const latest = pending ? baseVersion : (set?.latest_version ?? baseVersion);
  const nothingToSave = changes === null || draft?.name.trim() === "";
  /** 고칠 때 바탕이 되는 초안. 아직 고친 것이 없으면 보이는 판에서 새로 시작한다. */
  const editingFrom = (shown: EvaluationSetVersion): SetDraft => draft ?? startDraft(shown);
  const saveButton =
    set === undefined ? null : (
      <Button
        variant="primary"
        disabled={nothingToSave}
        loading={pending}
        onClick={() => {
          void save();
        }}
      >
        {saveLabel(changes ?? NO_CHANGES, baseVersion)}
      </Button>
    );

  return (
    <div className="flex max-w-content flex-col gap-3">
      <div>
        <TextLink href="/evals?tab=sets">평가 세트</TextLink>
      </div>
      <ReadSection
        {...read}
        title={head === undefined ? "평가 세트" : settingsView ? "평가 세트 설정" : head.name}
        description={
          head === undefined
            ? undefined
            : !settingsView
              ? savedSentence(head)
              : editable
                ? `${head.name}의 이름과 읽는 법과 판정 지시문이다. ${versionNote(changes ?? NO_CHANGES, { base: baseVersion, latest })}`
                : `${head.name}의 읽는 법과 판정 지시문이다. 판 ${String(head.version)}의 것이다.`
        }
        loadingLabel="평가 세트를 불러오는 중"
        failureTitle="평가 세트를 읽지 못했다"
        actions={
          set === undefined ? undefined : (
            <>
              {/* 줄어들면 고른 판의 글이 잘린다. */}
              <div className="shrink-0">
                <SelectField
                  label="판"
                  hideLabel
                  value={String(drafted ? draft.base.version : (version ?? set.latest_version))}
                  options={[...set.versions]
                    .sort((left, right) => right.version - left.version)
                    .map((one) => ({
                      value: String(one.version),
                      label: `판 ${String(one.version)}${one.version === set.latest_version ? "(최신)" : ""}`,
                    }))}
                  onChange={(chosen) => {
                    const next = Number(chosen);
                    setCount(PAGE_SIZE);
                    // 고치던 판(없으면 최신 판)을 고르면 질의를 비운다.
                    onVersionChange(
                      next === (draft?.base.version ?? set.latest_version) ? null : next,
                    );
                  }}
                />
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  onViewChange(settingsView ? "items" : "settings");
                }}
              >
                {settingsView ? "항목 보기" : editable || !old ? "설정" : "설정 보기"}
              </Button>
              {!editable ? null : settingsView ? (
                <>
                  {changes !== null && (changes.settings || changes.name) ? (
                    <Button
                      variant="secondary"
                      disabled={pending}
                      onClick={() => {
                        if (draft !== null) {
                          apply({
                            ...draft,
                            name: draft.base.name,
                            settings: draft.base.settings,
                          });
                        }
                        onViewChange("items");
                      }}
                    >
                      취소
                    </Button>
                  ) : null}
                  {saveButton}
                </>
              ) : (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    setDialog({ base: editingFrom(set), key: null });
                  }}
                >
                  항목 추가
                </Button>
              )}
            </>
          )
        }
        actionsWrap="wrap"
      >
        {(shown) => {
          const current = drafted ? draft : startDraft(shown);
          const older = shown.version < shown.latest_version;
          return (
            <>
              {!drafted && shownIsChosen && (older || draft !== null) ? (
                <Alert
                  tone="info"
                  title={
                    older
                      ? "옛 판이라 고칠 수 없다"
                      : `다른 사람이 저장한 판 ${String(shown.version)}이다`
                  }
                  actions={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setCount(PAGE_SIZE);
                        onVersionChange(null);
                      }}
                    >
                      {draft === null ? "최신 판 보기" : "고치던 판 보기"}
                    </Button>
                  }
                >
                  {draft === null
                    ? "이 판으로 돌린 평가의 질문과 검사를 확인할 때 본다. 고치려면 최신 판을 연다."
                    : "고친 것은 남아 있고 고치던 판에서 이어 고친다."}
                </Alert>
              ) : null}
              {stale ? (
                <Alert
                  tone="warning"
                  title={`다른 사람이 판 ${String(shown.latest_version)}${objectParticle(shown.latest_version)} 저장했다`}
                >
                  {`고친 것은 판 ${String(baseVersion)}${objectParticle(baseVersion)} 바탕으로 한 것이라 저장하면 거절된다. 판 ${String(shown.latest_version)}${objectParticle(shown.latest_version)} 골라 내용을 확인하고, 옮겨 적은 뒤 되돌리고 다시 고친다.`}
                </Alert>
              ) : null}
              {drafted && failure !== null ? <EvaluationSetSaveFailure {...failure} /> : null}
              {drafted && changes !== null && !settingsView ? (
                <Alert
                  tone="info"
                  title={`${unsavedWhat(changes)} 아직 저장하지 않았다`}
                  actions={
                    <>
                      <Button variant="secondary" disabled={pending} onClick={discard}>
                        되돌리기
                      </Button>
                      {saveButton}
                    </>
                  }
                >
                  {versionNote(changes, { base: baseVersion, latest })}
                  {stale || isNameOnly(changes)
                    ? ""
                    : ` ${versionWithParticle(baseVersion)} 돌린 평가의 결과도 바뀌지 않는다.`}
                </Alert>
              ) : null}
              {!settingsView ? (
                <EvaluationSetItems
                  rows={current.rows}
                  count={count}
                  onMore={() => {
                    setCount((previous) => previous + PAGE_SIZE);
                  }}
                  editing={
                    editable
                      ? {
                          busy: pending,
                          onEdit: (key) => {
                            setDialog({ base: editingFrom(shown), key });
                          },
                          onRemove: (key) => {
                            apply(removeItem(editingFrom(shown), key));
                          },
                        }
                      : null
                  }
                />
              ) : editable ? (
                <SettingsForm
                  set={shown}
                  name={current.name}
                  settings={current.settings}
                  disabled={pending}
                  onNameChange={(name) => {
                    apply({ ...editingFrom(shown), name });
                  }}
                  onSettingsChange={(settings) => {
                    apply({ ...editingFrom(shown), settings });
                  }}
                />
              ) : (
                <SettingsView set={shown} />
              )}
            </>
          );
        }}
      </ReadSection>
      {dialog === null ? null : (
        <EvaluationItemDialog
          item={dialog.base.rows.find((row) => row.key === dialog.key)?.item ?? null}
          onClose={() => {
            setDialog(null);
          }}
          onApply={(item) => {
            const next = putItem(dialog.base, dialog.key, item);
            apply(next);
            setDialog(null);
            if (dialog.key === null) {
              setCount((previous) => Math.max(previous, next.rows.length));
            }
          }}
        />
      )}
      {guard.asking && changes !== null ? (
        <LeaveDialog
          what={unsavedWhat(changes)}
          saving={pending}
          onStay={guard.stay}
          onLeave={guard.leave}
        />
      ) : null}
    </div>
  );
}

function savedSentence(set: EvaluationSetVersion): string {
  const at = formatMinute(localClock(), set.saved_at);
  return `항목 ${String(set.item_count)}개, 판정 기준 ${String(set.criterion_count)}개. ${at}에 ${set.saved_by}가 ${versionWithParticle(set.version)} 저장했다.`;
}
