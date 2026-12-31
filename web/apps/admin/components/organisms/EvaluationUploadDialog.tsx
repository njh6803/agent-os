// 평가 세트 파일을 올리는 창(answer-eval 티켓 17, 그림 set-upload, 명세 "파일을 올리는 길"과 "그린 화면과 달라지는 것"). 고른 파일의
// 글을 검사에 보내 미리 보기(항목 수, 판정 기준의 수, 앞의 항목, 설정이 어느 쪽 것인지)나 틀린 줄을 보이고, "저장"이 그 결과를
// 새 세트 만들기나 있는 세트의 새 판 저장으로 보낸다. 크기가 넘거나 읽지 못하거나 UTF-8 이 아닌 파일은 보내지 않는다. 앞단이 본문이 크다고
// 거절하면(413) 파일을 보내지 못했다고 알린다.
//
// 있는 세트의 바탕 판과 이름은 그 세트를 고른 때의 것이다. 목록이 그 뒤에 다시 읽혀도 바꾸지 않아, 다른 사람이 먼저 저장한
// 것을 모르고 덮지 않는다. 저장이 409 로 거절되면 그때 다시 읽은 판을 바탕으로 잡고 파일을 다시 검사한다(고른 파일은 남는다).
//
// 파일 칸(`<input type="file">`)은 창 밖에 숨겨 두고 창의 단추가 누른다. 창이 열리면 첫 조작 요소에 포커스가 가는데(`Dialog`),
// 숨긴 칸이 창 안에 있으면 그 자리가 된다.
import { Alert, Button, TextField } from "@agent-os/ui";
import { useRef, useState } from "react";
import type { EvaluationSet } from "../../api/evaluations";
import type { SaveTarget, SetFileCheck, SetFileProblem } from "../../api/evaluations";
import { describeFailure, RequestFailure } from "../../api/failure";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";
import { SelectField } from "../molecules/SelectField";
import { fieldLabel, readFileText, versionWithParticle } from "./setFile";

/** 새 평가 세트를 고른 값. 세트의 식별자는 비어 있지 않아 겹치지 않는다. */
const NEW_SET = "";

/** 미리 보기가 보이는 항목의 수. */
const SHOWN_ITEMS = 3;

// 창은 좁아 열 폭을 못 박지 않고 글의 폭을 따르게 한다. 번호와 유형은 꺾지 않고, 긴 질문은 남은 폭에서 한 줄로 줄인다.
const HEAD_CELL =
  "h-row border-b border-border px-2 text-left text-small font-medium whitespace-nowrap text-text-muted";
const CELL = "h-row border-b border-border px-2 py-1 align-middle";

export interface UploadActions {
  readonly check: (text: string, setId: string | null) => Promise<SetFileCheck>;
  readonly save: (target: SaveTarget, checked: SetFileCheck) => Promise<void>;
}

/** 고른 파일. 글은 읽어 보낼 수 있을 때만 있다. */
interface Picked {
  readonly name: string;
  readonly text: string | null;
}

type Checking =
  | { readonly kind: "none" }
  | { readonly kind: "checking" }
  /** 보내지 않은 까닭(크기, 읽기 실패, UTF-8). */
  | { readonly kind: "unsent"; readonly reason: string }
  | { readonly kind: "failed"; readonly cause: unknown }
  | { readonly kind: "checked"; readonly checked: SetFileCheck };

interface Base {
  readonly id: string;
  readonly version: number;
  readonly name: string;
}

interface EvaluationUploadDialogProps {
  readonly sets: readonly EvaluationSet[];
  readonly actions: UploadActions;
  /** 저장이 끝난 뒤. 쓰는 쪽이 창을 닫고 평가 세트 탭을 연다. */
  readonly onSaved: () => void;
  readonly onClose: () => void;
  /** 열린 모양을 사진에 남기려는 스토리가 args 로 준다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`). */
  readonly preview?: {
    readonly fileName: string;
    readonly checked: SetFileCheck;
    /** 고른 세트의 식별자. 없으면 새 평가 세트다. */
    readonly setId?: string;
  };
}

export function EvaluationUploadDialog({
  sets,
  actions,
  onSaved,
  onClose,
  preview,
}: EvaluationUploadDialogProps) {
  const input = useRef<HTMLInputElement>(null);
  /** 고른 파일이나 곳이 바뀔 때마다 오른다. 늦게 온 앞 것의 답은 버린다. */
  const sequence = useRef(0);
  const targetNow = useRef(preview?.setId ?? NEW_SET);
  const [picked, setPicked] = useState<Picked | null>(
    preview === undefined ? null : { name: preview.fileName, text: null },
  );
  const [target, setTarget] = useState(preview?.setId ?? NEW_SET);
  const [name, setName] = useState("");
  const [state, setState] = useState<Checking>(
    preview === undefined ? { kind: "none" } : { kind: "checked", checked: preview.checked },
  );
  const [base, setBase] = useState<Base | null>(null);
  const [saveFailure, setSaveFailure] = useState<{ readonly cause: unknown } | null>(null);
  const [pending, setPending] = useState(false);

  const setId = target === NEW_SET ? null : target;
  const row = sets.find((set) => set.id === setId);
  // 곳을 고른 때(그리고 409 뒤에 `base` 를 비운 때)의 판을 잡는다. 곳을 바꾸면 비워 다시 잡는다.
  if (row !== undefined && base?.id !== row.id) {
    setBase({ id: row.id, version: row.version, name: row.name });
  }
  // 고른 세트가 목록에서 사라졌다(다른 사람이 지웠다). 고른 값은 남겨 두고 알린다. 고르는 칸이 스스로 첫 선택지를 보이면
  // 새 세트를 고른 것처럼 보이고, 그 선택지를 다시 골라도 바뀐 것으로 알지 않는다.
  const gone = setId !== null && row === undefined;
  const pinned = !gone && base?.id === setId ? base : null;

  async function check(text: string, intoSet: string): Promise<void> {
    const mine = ++sequence.current;
    setState({ kind: "checking" });
    try {
      const checked = await actions.check(text, intoSet === NEW_SET ? null : intoSet);
      if (mine === sequence.current) {
        setState({ kind: "checked", checked });
      }
    } catch (cause) {
      if (mine === sequence.current) {
        setState({ kind: "failed", cause });
      }
    }
  }

  async function pick(file: File): Promise<void> {
    const mine = ++sequence.current;
    setSaveFailure(null);
    setPicked({ name: file.name, text: null });
    setState({ kind: "checking" });
    const read = await readFileText(file);
    if (mine !== sequence.current) {
      return;
    }
    if (read.kind === "unsent") {
      setState({ kind: "unsent", reason: read.reason });
      return;
    }
    setPicked({ name: file.name, text: read.text });
    await check(read.text, targetNow.current);
  }

  function changeTarget(next: string): void {
    targetNow.current = next;
    setTarget(next);
    setBase(null);
    setSaveFailure(null);
    if (picked !== null && picked.text !== null) {
      void check(picked.text, next);
    }
  }

  const checked = state.kind === "checked" ? state.checked : null;
  const clean = checked !== null && checked.problem_count === 0;
  const destination: SaveTarget | null =
    setId === null
      ? name.trim() === ""
        ? null
        : { kind: "new", name: name.trim() }
      : pinned === null
        ? null
        : { kind: "version", setId, baseVersion: pinned.version, baseName: pinned.name };

  async function submit(): Promise<void> {
    if (pending || checked === null || !clean || destination === null) {
      return;
    }
    setPending(true);
    setSaveFailure(null);
    try {
      await actions.save(destination, checked);
      onSaved();
    } catch (cause) {
      setSaveFailure({ cause });
      // 먼저 저장한 사람이 있다. 다시 읽은 판을 바탕으로 잡고, 앞 판의 설정을 쓰는 미리 보기도 다시 받는다.
      if (
        cause instanceof RequestFailure &&
        cause.status === 409 &&
        destination.kind === "version"
      ) {
        setBase(null);
        if (picked !== null && picked.text !== null) {
          void check(picked.text, destination.setId);
        }
      }
    } finally {
      setPending(false);
    }
  }

  const saveLabel =
    setId === null || pinned === null ? "저장" : `${versionWithParticle(pinned.version + 1)} 저장`;

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="평가 세트 파일"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // 비워야 같은 파일을 다시 골라도 바뀐 것으로 안다.
          event.currentTarget.value = "";
          if (file !== undefined) {
            void pick(file);
          }
        }}
      />
      <Dialog title="파일 올리기" onClose={onClose} busy={pending}>
        {state.kind === "unsent" ? (
          <Alert tone="danger" title="파일을 올리지 않았다">
            {state.reason}
          </Alert>
        ) : null}
        {state.kind === "failed" ? (
          <RequestAlert title="파일을 검사하지 못했다" cause={state.cause} />
        ) : null}
        {checked !== null && !clean ? (
          <Alert tone="danger" title="파일을 올리지 않았다">
            {`틀린 줄이 ${String(checked.problem_count)}개 있다. 파일을 고쳐 다시 고른다. 맞는 줄만 따로 저장하지 않는다.`}
          </Alert>
        ) : null}
        {saveFailure === null ? null : (
          <RequestAlert title="평가 세트를 저장하지 못했다" cause={saveFailure.cause} />
        )}
        {gone ? (
          <Alert tone="danger" title="고른 평가 세트가 없다">
            그사이 지워졌다. 넣을 곳을 다시 고른다.
          </Alert>
        ) : null}
        <div className="flex flex-col gap-2">
          <span className="text-small font-medium text-text">평가 세트 파일</span>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                input.current?.click();
              }}
            >
              {picked === null ? "파일 고르기" : "다른 파일 고르기"}
            </Button>
            {picked === null ? null : (
              <span className="min-w-0 font-mono text-mono wrap-anywhere">{picked.name}</span>
            )}
          </div>
        </div>
        <SelectField
          label="어디에 넣을까"
          value={target}
          onChange={changeTarget}
          disabled={pending}
          options={[
            { value: NEW_SET, label: "새 평가 세트" },
            ...sets.map((set) => ({ value: set.id, label: `${set.name}의 새 판` })),
            ...(gone ? [{ value: setId, label: "지워진 평가 세트" }] : []),
          ]}
        />
        {setId === null ? (
          <TextField label="이름" value={name} onChange={setName} maxLength={100} />
        ) : null}
        <div role="status" className="text-small text-text-muted">
          {state.kind === "checking" ? "파일을 검사하는 중" : null}
        </div>
        {checked === null ? null : clean ? (
          gone ? null : (
            <Preview checked={checked} baseVersion={pinned?.version ?? null} />
          )
        ) : (
          <Problems problems={checked.problems} count={checked.problem_count} />
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button
            variant="primary"
            disabled={!clean || destination === null}
            loading={pending}
            onClick={() => {
              void submit();
            }}
          >
            {saveLabel}
          </Button>
        </div>
      </Dialog>
    </>
  );
}

/** 검사나 저장이 실패한 알림. 앞단이 본문이 크다고 거절하면(413) 봉투가 없어 따로 적는다. 422 는 까닭을 함께 적는다. */
function RequestAlert({ title, cause }: { readonly title: string; readonly cause: unknown }) {
  if (cause instanceof RequestFailure && cause.status === 413) {
    return (
      <Alert tone="danger" title="파일을 보내지 못했다">
        파일이 너무 커 앞단이 받지 않았다. 제어 문자가 많이 든 깨진 파일은 아닌지 본다.
      </Alert>
    );
  }
  const { message, requestId } = describeFailure(cause);
  const violations = cause instanceof RequestFailure ? (cause.envelope?.violations ?? []) : [];
  return (
    <FailureAlert title={title} message={message} requestId={requestId}>
      {violations.length === 0 ? null : (
        <ul className="m-0 list-disc pl-6">
          {violations.map((violation, index) => (
            <li key={`${violation.field} ${String(index)}`} className="wrap-anywhere">
              {violation.message}
            </li>
          ))}
        </ul>
      )}
    </FailureAlert>
  );
}

/** 설정이 어느 쪽 것인지(명세 "그린 화면과 달라지는 것"의 `set-upload` 줄). */
function settingsNote(source: SetFileCheck["settings_from"], baseVersion: number | null): string {
  switch (source) {
    case "file":
      return "읽는 법과 판정 지시문은 파일에 적힌 것을 쓴다.";
    case "none":
      return "읽는 법과 판정 지시문이 비어 있다. 저장한 뒤 설정에서 적는다.";
    case "previous":
      return baseVersion === null
        ? "읽는 법과 판정 지시문은 앞 판의 것을 그대로 쓴다."
        : `읽는 법과 판정 지시문은 판 ${String(baseVersion)}의 것을 그대로 쓴다.`;
  }
}

function Preview({
  checked,
  baseVersion,
}: {
  readonly checked: SetFileCheck;
  readonly baseVersion: number | null;
}) {
  const shown = checked.items.slice(0, SHOWN_ITEMS);
  const rest = checked.item_count > shown.length;
  return (
    <section aria-label="미리 보기" className="flex flex-col gap-2">
      <h3 className="text-body font-semibold">미리 보기</h3>
      <p className="text-body text-text-muted">
        {`항목 ${String(checked.item_count)}개, 판정 기준 ${String(checked.criterion_count)}개.`}
        {rest ? ` 앞의 ${String(shown.length)}개만 보인다.` : ""}
      </p>
      {shown.length === 0 ? null : (
        <table className="w-full border-collapse text-table">
          <caption className="sr-only">파일의 앞 항목</caption>
          <thead>
            <tr>
              <th scope="col" className={HEAD_CELL}>
                항목
              </th>
              <th scope="col" className={HEAD_CELL}>
                질문
              </th>
              <th scope="col" className={HEAD_CELL}>
                유형
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id}>
                <th scope="row" className={`${CELL} text-left font-regular whitespace-nowrap`}>
                  <span className="font-mono text-mono">{item.id}</span>
                </th>
                <td className={`${CELL} w-full max-w-0`}>
                  <span title={item.request} className="block truncate">
                    {item.request}
                  </span>
                </td>
                <td className={`${CELL} whitespace-nowrap`}>
                  {item.type ?? <span className="text-text-muted">없음</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-body text-text-muted">
        {settingsNote(checked.settings_from, baseVersion)}
      </p>
    </section>
  );
}

function Problems({
  problems,
  count,
}: {
  readonly problems: readonly SetFileProblem[];
  readonly count: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full border-collapse text-table">
        <caption className="sr-only">틀린 줄</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              줄
            </th>
            <th scope="col" className={HEAD_CELL}>
              칸
            </th>
            <th scope="col" className={HEAD_CELL}>
              까닭
            </th>
          </tr>
        </thead>
        <tbody>
          {problems.map((problem, index) => (
            <tr key={`${String(problem.line)} ${problem.field ?? ""} ${String(index)}`}>
              <th scope="row" className={`${CELL} text-left font-regular whitespace-nowrap`}>
                {problem.line === null ? (
                  "전체"
                ) : (
                  <span className="font-mono text-mono">{problem.line}</span>
                )}
              </th>
              <td className={`${CELL} break-keep`}>{fieldLabel(problem.field)}</td>
              <td className={`${CELL} break-keep wrap-anywhere`}>{problem.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {count > problems.length ? (
        <p className="text-small text-text-muted">{`앞의 ${String(problems.length)}개만 보인다.`}</p>
      ) : null}
    </div>
  );
}
