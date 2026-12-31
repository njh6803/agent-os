// 판정 화면의 오른쪽 열(answer-eval 티켓 22, 그림 judge-b). 위는 모델의 판정, 아래는 사람의 판정이다. 고를 칸은 비어 있고
// (적힌 판정이 있으면 그 값이다) 맞나를 고르면 저장할 수 있다. 섞였나와 까닭은 비워도 된다. 글쇠 1·2는 맞나, 3·4는 섞였나,
// Ctrl+Enter 는 "저장하고 다음"이다. 글을 쓰는 칸과 고르는 칸에 초점이 있으면 숫자는 글자다.
//
// 손대지 않은 칸은 적힌 판정을 따르고, 손댄 칸은 다른 사람의 저장을 다시 읽어도 그대로 둔다. 자기 저장이나 되돌리기가
// 끝나면 다시 적힌 판정을 따른다. 저장이 가는 동안에는 칸도 글쇠도 받지 않는다.
import { Button, Icon, TextField } from "@agent-os/ui";
import { type ReactNode, useEffect, useState } from "react";
import type { EvaluationAnswer, VerdictSave } from "../../api/evaluations";
import { formatMinute, localClock } from "../atoms/clock";
import { Correctness } from "../molecules/Correctness";

type HumanVerdict = NonNullable<EvaluationAnswer["human_verdict"]>;

const HEADING = "text-body font-semibold";
const NOTE = "text-small text-text-muted";

/** 사람의 판정을 적을 수 있는지와, 없으면 그 까닭. "unsettled" 는 도는 중, 기다리는 중, 중지하는 중이다. */
export type Writable = "writable" | "no-permission" | "unsettled";

const BLOCKED = {
  "no-permission": "판정을 고치려면 '평가 관리' 권한이 필요하다",
  unsettled: "판정은 평가가 끝난 뒤에 고칠 수 있다",
} as const satisfies Record<Exclude<Writable, "writable">, string>;

function ModelVerdict({
  answer,
  judge,
}: {
  readonly answer: EvaluationAnswer;
  readonly judge: string | null;
}) {
  const { verdict, unjudged_reason: reason } = answer;
  return (
    <section aria-label="모델의 판정" className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className={HEADING}>모델의 판정</h2>
        <span className="flex text-table">
          <Correctness correct={verdict?.correct ?? null} />
        </span>
        {verdict?.ungrounded === true ? (
          <span className="flex items-center gap-1 text-table text-warning">
            <Icon name="triangle-alert" size="14" />
            근거 없는 문장이 섞임
          </span>
        ) : null}
      </div>
      {verdict === null ? (
        reason === null ? null : (
          <p className="text-body wrap-anywhere">{reason}</p>
        )
      ) : (
        <>
          {verdict.reason === "" ? null : (
            <p className="text-body wrap-anywhere">{verdict.reason}</p>
          )}
          {judge === null ? null : <p className={NOTE}>{`${judge}가 판정했다.`}</p>}
        </>
      )}
    </section>
  );
}

/** 적힌 판정의 계정과 때. */
function Decided({ verdict }: { readonly verdict: HumanVerdict }) {
  return (
    <p className={NOTE}>
      {`${verdict.account}가 ${formatMinute(localClock(), verdict.decided_at)}에 적었다.`}
    </p>
  );
}

/** 칸 없이 보이는 적힌 판정(고칠 수 없는 때). */
function ReadOnlyVerdict({ verdict }: { readonly verdict: HumanVerdict }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3 text-table">
        <Correctness correct={verdict.correct} />
        {verdict.ungrounded === true ? <span>근거 없는 문장이 섞임</span> : null}
        {verdict.ungrounded === false ? <span>근거 없는 문장이 섞이지 않음</span> : null}
      </div>
      {verdict.reason === "" ? null : <p className="text-body wrap-anywhere">{verdict.reason}</p>}
      <Decided verdict={verdict} />
    </div>
  );
}

const CHOICE =
  "flex h-control flex-1 cursor-pointer items-center justify-between gap-2 rounded-m border border-border-control bg-bg-raised px-3 text-body whitespace-nowrap";

function Choice({
  name,
  label,
  shortcut,
  checked,
  onCheck,
  children,
}: {
  readonly name: string;
  readonly label: string;
  readonly shortcut: string;
  readonly checked: boolean;
  readonly onCheck: () => void;
  readonly children?: ReactNode;
}) {
  return (
    <label className={CHOICE}>
      <span className="flex items-center gap-2">
        <input
          type="radio"
          name={name}
          checked={checked}
          onChange={onCheck}
          className="accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
        {children}
        {label}
      </span>
      {/* 글쇠 안내는 좁은 폭에 두지 않는다(그림 judge-m) */}
      <kbd
        aria-hidden
        className="hidden font-mono text-mono font-regular text-text-muted @split:inline"
      >
        {shortcut}
      </kbd>
    </label>
  );
}

function Group({
  legend,
  disabled,
  children,
}: {
  readonly legend: string;
  readonly disabled: boolean;
  readonly children: ReactNode;
}) {
  return (
    <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-body font-medium">{legend}</legend>
      <div className="flex gap-2">{children}</div>
    </fieldset>
  );
}

/** 글을 쓰는 칸이나 고르는 칸인가. 거기서 누른 숫자는 판정이 아니다. */
function takesText(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement && target.type !== "radio")
  );
}

/** 폼의 칸 셋. 초안은 이 가운데 손댄 칸만 든다. */
interface Values {
  readonly correct: boolean | null;
  readonly ungrounded: boolean | null;
  readonly reason: string;
}

function savedValues(saved: HumanVerdict | null): Values {
  return {
    correct: saved?.correct ?? null,
    ungrounded: saved?.ungrounded ?? null,
    reason: saved?.reason ?? "",
  };
}

/** 쓰기 둘. `done` 은 그 쓰기가 끝난 뒤에 부른다. */
interface Writes {
  readonly onSave: (verdict: VerdictSave, done: () => void) => void;
  readonly onRevert: (done: () => void) => void;
}

interface FormProps extends Writes {
  readonly answer: EvaluationAnswer;
  readonly pending: boolean;
  readonly moves: ReactNode;
}

function VerdictForm({ answer, pending, onSave, onRevert, moves }: FormProps) {
  const saved = answer.human_verdict;
  const [draft, setDraft] = useState<Partial<Values>>({});
  const { correct, ungrounded, reason } = { ...savedValues(saved), ...draft };

  function change(part: Partial<Values>): void {
    setDraft((current) => ({ ...current, ...part }));
  }
  function follow(): void {
    setDraft({});
  }

  function submit(): void {
    if (correct !== null) {
      onSave({ correct, ungrounded, reason }, follow);
    }
  }

  useEffect(() => {
    const choose: Readonly<Record<string, Partial<Values>>> = {
      "1": { correct: true },
      "2": { correct: false },
      "3": { ungrounded: false },
      "4": { ungrounded: true },
    };
    function onKeyDown(event: KeyboardEvent): void {
      if (pending || event.defaultPrevented || event.isComposing) {
        return;
      }
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        submit();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || takesText(event.target)) {
        return;
      }
      const chosen = choose[event.key];
      if (chosen !== undefined) {
        event.preventDefault();
        change(chosen);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  return (
    <div className="flex flex-col gap-4">
      {saved === null ? null : <Decided verdict={saved} />}
      <Group legend="답이 맞나" disabled={pending}>
        <Choice
          name="correct"
          label="맞음"
          shortcut="1"
          checked={correct === true}
          onCheck={() => {
            change({ correct: true });
          }}
        >
          <Icon name="check" size="14" />
        </Choice>
        <Choice
          name="correct"
          label="틀림"
          shortcut="2"
          checked={correct === false}
          onCheck={() => {
            change({ correct: false });
          }}
        >
          <Icon name="x" size="14" />
        </Choice>
      </Group>
      <Group legend="근거 없는 문장이 섞였나" disabled={pending}>
        <Choice
          name="ungrounded"
          label="섞이지 않음"
          shortcut="3"
          checked={ungrounded === false}
          onCheck={() => {
            change({ ungrounded: false });
          }}
        />
        <Choice
          name="ungrounded"
          label="섞임"
          shortcut="4"
          checked={ungrounded === true}
          onCheck={() => {
            change({ ungrounded: true });
          }}
        />
      </Group>
      <TextField
        variant="multi"
        label="까닭"
        optional
        rows={2}
        maxLength={2000}
        value={reason}
        disabled={pending}
        onChange={(next) => {
          change({ reason: next });
        }}
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {moves}
          {/* 좁은 폭에서는 저장이 한 줄을 다 쓰고 이전·건너뛰기 위에 선다 */}
          <div className="order-first grid w-full @split:order-none @split:w-auto">
            <Button
              variant="primary"
              loading={pending}
              disabled={correct === null}
              onClick={submit}
            >
              저장하고 다음
            </Button>
          </div>
          {saved === null ? null : (
            <Button
              variant="secondary"
              loading={pending}
              onClick={() => {
                onRevert(follow);
              }}
            >
              모델의 판정으로 되돌리기
            </Button>
          )}
        </div>
        <span className={NOTE}>
          답이 맞는지 고르면 저장할 수 있다.
          <span className="hidden @split:inline">
            {" "}
            <kbd className="font-mono text-mono">Ctrl+Enter</kbd> 저장하고 다음
          </span>
        </span>
      </div>
    </div>
  );
}

interface JudgePanelProps extends Writes {
  readonly answer: EvaluationAnswer;
  /** 판정한 모델의 이름(평가의 `judge_model`). */
  readonly judge: string | null;
  readonly writable: Writable;
  readonly pending: boolean;
  readonly onPrevious: (() => void) | null;
  readonly onSkip: (() => void) | null;
}

export function JudgePanel({
  answer,
  judge,
  writable,
  pending,
  onSave,
  onRevert,
  onPrevious,
  onSkip,
}: JudgePanelProps) {
  const moves = (
    <>
      <Button
        variant="secondary"
        disabled={onPrevious === null || pending}
        onClick={() => {
          onPrevious?.();
        }}
      >
        이전
      </Button>
      <Button
        variant="secondary"
        disabled={onSkip === null || pending}
        onClick={() => {
          onSkip?.();
        }}
      >
        건너뛰기
      </Button>
    </>
  );
  return (
    <aside
      aria-label="판정"
      className="flex min-w-0 flex-col gap-4 border-t border-border pt-4 @split:border-t-0 @split:border-l @split:pt-0 @split:pl-6"
    >
      <ModelVerdict answer={answer} judge={judge} />
      <section className="flex flex-col gap-4 border-t border-border pt-4">
        <h2 className={HEADING}>사람 판정</h2>
        {writable === "writable" ? (
          <VerdictForm
            key={answer.run_id}
            answer={answer}
            pending={pending}
            onSave={onSave}
            onRevert={onRevert}
            moves={moves}
          />
        ) : (
          <>
            {answer.human_verdict === null ? null : (
              <ReadOnlyVerdict verdict={answer.human_verdict} />
            )}
            <p className="text-body text-text-muted">{BLOCKED[writable]}</p>
            <div className="flex flex-wrap items-center gap-2">{moves}</div>
          </>
        )}
      </section>
    </aside>
  );
}
