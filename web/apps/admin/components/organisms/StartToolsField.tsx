// 평가 시작 창 3단계의 "미리 승인할 도구"(answer-eval 명세 "미리 승인", 그림 start-steps, start-states 의 (나)). 목록은
// 운영자의 규칙과 에이전트의 매니페스트에 이름이 적힌 도구이고, 막힌 도구는 고를 수 없게 까닭을 적는다. 목록에 없는 도구는
// 아래에서 연결을 고르고 이름을 적어 더한다. '승인 결정' 권한이 없으면 고를 수 없고 직접 적는 줄을 두지 않는다.
import { Button, Icon, TextField } from "@agent-os/ui";
import { useId, useState } from "react";
import type { ApprovedTool } from "../../api/evaluations";
import { SelectField } from "../molecules/SelectField";

/** 목록의 도구 한 줄. `blocked` 면 운영자의 규칙이 막은 도구다. */
export interface ToolRow extends ApprovedTool {
  readonly blocked: boolean;
}

/** 고른 도구의 열쇠. 이름이 같은 도구가 서버 둘에 있어도 고른 것만 허가한다(명세 "미리 승인"). */
export function toolKey({ server, tool }: ApprovedTool): string {
  return `${server}:${tool}`;
}

const BLOCKED_NOTE = "운영자 규칙이 막은 도구라 승인해도 부르지 않는다.";
const WILDCARD_PROBLEM = "이름에 *를 적을 수 없다. 멈춘 실행에는 진짜 도구 이름이 남는다.";
const BLOCKED_PROBLEM = "운영자 규칙이 막은 도구다.";

interface StartToolsFieldProps {
  readonly rows: readonly ToolRow[];
  /** 고른 도구의 열쇠(`toolKey`). */
  readonly checked: ReadonlySet<string>;
  /** 에이전트가 쓰는 연결. 직접 적는 줄의 선택지다. */
  readonly servers: readonly string[];
  /** '승인 결정' 권한이 있는가. */
  readonly canDecide: boolean;
  readonly onToggle: (key: string) => void;
  /** 직접 적은 도구를 고른다. 목록에 없으면 목록에 더한다. */
  readonly onAdd: (tool: ApprovedTool) => void;
}

export function StartToolsField({
  rows,
  checked,
  servers,
  canDecide,
  onToggle,
  onAdd,
}: StartToolsFieldProps) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-border p-0 pt-4">
      <legend className="float-left p-0 text-body font-medium">미리 승인할 도구</legend>
      <p className="clear-both text-small text-text-muted">
        사람의 승인을 기다리는 도구다. 고르지 않은 도구를 부르면 거부한 것으로 돈다.
      </p>
      {rows.length === 0 ? (
        <p className="text-body text-text-muted">이름이 적힌 도구가 없다.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((row) => (
            <ToolLine
              key={toolKey(row)}
              row={row}
              checked={canDecide && !row.blocked && checked.has(toolKey(row))}
              disabled={!canDecide || row.blocked}
              onToggle={() => {
                onToggle(toolKey(row));
              }}
            />
          ))}
        </ul>
      )}
      {canDecide ? (
        <AddTool servers={servers} rows={rows} onAdd={onAdd} />
      ) : (
        <p className="flex items-start gap-2 text-body">
          <span className="flex pt-1 text-text-muted">
            <Icon name="lock" size="16" />
          </span>
          미리 승인하려면 ‘승인 결정’ 권한이 있어야 한다.
        </p>
      )}
    </fieldset>
  );
}

function ToolLine({
  row,
  checked,
  disabled,
  onToggle,
}: {
  readonly row: ToolRow;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <li className="flex items-start gap-2">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={row.blocked ? noteId : undefined}
        onChange={onToggle}
        className="m-1 size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      />
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className={`font-mono text-mono font-medium wrap-anywhere ${disabled ? "text-text-disabled" : "text-text"}`}
          >
            {row.tool}
          </label>
          <span className="text-small text-text-muted">{row.server}</span>
        </div>
        {row.blocked ? (
          <span id={noteId} className="text-small text-text-muted">
            {BLOCKED_NOTE}
          </span>
        ) : null}
      </div>
    </li>
  );
}

function AddTool({
  servers,
  rows,
  onAdd,
}: {
  readonly servers: readonly string[];
  readonly rows: readonly ToolRow[];
  readonly onAdd: (tool: ApprovedTool) => void;
}) {
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const server = servers.includes(chosen) ? chosen : servers[0];
  if (server === undefined) {
    return null;
  }

  function add(to: string): void {
    const tool = name.trim();
    if (tool === "") {
      return;
    }
    if (tool.includes("*")) {
      setProblem(WILDCARD_PROBLEM);
      return;
    }
    if (rows.some((row) => row.blocked && row.server === to && row.tool === tool)) {
      setProblem(BLOCKED_PROBLEM);
      return;
    }
    onAdd({ server: to, tool });
    setName("");
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-small font-medium text-text">도구 직접 적기</p>
      <SelectField
        label="연결"
        value={server}
        options={servers.map((one) => ({ value: one, label: one }))}
        onChange={setChosen}
      />
      <TextField
        label="도구 이름"
        name="tool"
        autoComplete="off"
        spellCheck={false}
        value={name}
        help="목록에 없는 도구를 미리 승인하려면 이름을 글자 그대로 적는다."
        error={problem}
        onChange={(value) => {
          setName(value);
          setProblem(null);
        }}
        onKeyDown={(event) => {
          // Enter 가 창의 '다음'이 되지 않게 여기서 더하고 멈춘다. 글자를 조합하는 중의 Enter 는 조합을 끝낼 뿐이다.
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            add(server);
          }
        }}
      />
      <div className="flex justify-end">
        <Button
          variant="secondary"
          onClick={() => {
            add(server);
          }}
        >
          도구 더하기
        </Button>
      </div>
    </div>
  );
}
