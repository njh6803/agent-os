// 백업 예약 창(ops-backup-upgrade 명세 "화면", 그림 bk-form, bk-form-states, bk-form-m). 새 예약을 만들 때와 있는 예약을 고칠 때
// 같은 창이고 제목과 단추 글만 다르다.
//
// 칸은 주기(매일, 매주, 매달, 직접 적기), 요일이나 날짜와 시각, cron 표현식, 시간대, 보관 수다. 주기를 고르는 칸들과 cron
// 칸은 늘 함께 보이고 서로를 따라 바뀐다. 주기, 요일, 날짜, 시각을 고르면 cron 칸이 그 표현식으로 바뀌고, cron 칸을 고치면
// 주기가 '직접 적기'로 바뀌어 요일, 날짜, 시각 칸이 사라진다. '직접 적기'에서 다시 주기를 고르면 cron 칸이 고르는 칸의 값으로
// 돌아온다. 사람 말 풀이는 짓지 않는다(`atoms/cadence`).
//
// 표현식이나 시간대가 바뀌고 0.3초 동안 더 바뀌지 않으면 서버에 다음에 도는 때 셋을 묻고(`onPreview`) 그 시간대로 적은 세 줄을
// 보인다. 서버가 표현식이나 시간대가 틀렸다고 하면(422) 그 글을 칸 아래에 보이고 미리 보기 자리에 안내가 서며 만들기를 막는다.
// 만들기와 고치기의 422 는 칸마다 그 칸 아래에 선다. 칸에 닿지 않는 실패는 창 안의 알림이다. 고칠 때 시간대는 저장된 값으로
// 열고, 그 이름이 이 브라우저의 선택지에 없어도 선택지에 더해 이름이 바뀌지 않게 한다. 새 예약은 이 브라우저의 시간대로 채운다.
import { Button, TextField } from "@agent-os/ui";
import { useEffect, useState } from "react";
import type {
  BackupScheduleFields,
  SchedulePreview,
  ScheduleProblems,
  ScheduleSave,
} from "../../api/backups";
import { describeFailure } from "../../api/failure";
import {
  type MonthDay,
  MONTH_DAYS,
  WEEKDAYS,
  buildCron,
  clockText,
  parseClock,
  readCron,
} from "../atoms/cadence";
import { formatRun, timeZoneNames } from "../atoms/clock";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";
import { SelectField } from "../molecules/SelectField";

type Period = "daily" | "weekly" | "monthly" | "custom";

const PERIODS = [
  { value: "daily", label: "매일" },
  { value: "weekly", label: "매주" },
  { value: "monthly", label: "매달" },
  { value: "custom", label: "직접 적기" },
] as const satisfies readonly { value: Period; label: string }[];

const WEEKDAY_OPTIONS = WEEKDAYS.map((label, index) => ({ value: String(index), label }));
const MONTH_DAY_OPTIONS = MONTH_DAYS.map((day) => ({
  value: String(day),
  label: `${String(day)}일`,
}));

/** 미리 보기가 서버의 답을 기다리는 동안과 틀렸다는 답을 받고 나서의 글. */
const PREVIEW_PENDING = "다음 실행을 계산하는 중이다.";
const PREVIEW_INVALID = "표현식을 바로잡으면 다음 실행이 보인다.";
const TIME_INVALID = "시각은 시:분으로 적는다. 예: 03:00";
const KEEP_INVALID = "정수로 적는다. 1에서 100까지다.";
const CRON_HELP = "분 시 일 월 요일 다섯 칸이다. 이 칸을 바꾸면 주기가 '직접 적기'로 바뀐다.";
const SHORT_MONTH_NOTE = "31일이 없는 달은 건너뛴다.";

/** 입력이 멈춘 뒤 이만큼 기다렸다가 미리 보기를 묻는다(명세 "화면"). */
const PREVIEW_DELAY_MS = 300;

interface ScheduleFormDialogProps {
  /** 새 예약이면 "create", 있는 예약을 고치면 "edit". 제목과 단추 글을 가른다. */
  readonly mode: "create" | "edit";
  /** 칸의 처음 값. 새 예약은 기본값(매일 03:00, 이 브라우저의 시간대, 8개)이고, 고칠 때는 그 예약에 저장된 값이다. */
  readonly initial: BackupScheduleFields;
  /** 서버에 만들거나 고친다. 칸의 위반(422)은 던지지 않고 돌려준다. */
  readonly onSave: (fields: BackupScheduleFields) => Promise<ScheduleSave>;
  /** 이 표현식과 시간대로 다음에 도는 세 때를 서버에 묻는다. */
  readonly onPreview: (cron: string, timezone: string) => Promise<SchedulePreview>;
  readonly onClose: () => void;
  /**
   * 처음부터 받아 둔 미리 보기. 사진에 남기려는 스토리가 args 로 준다(사진은 0.3초 뒤의 그림을 기다리지 않는다). 화면(pages)은
   * 쓰지 않는다(`.claude/rules/web-design.md`).
   */
  readonly previewed?: SchedulePreview | undefined;
}

/** 칸마다의 서버 위반 글. 없으면 null 이다. */
interface Problems {
  readonly cron: string | null;
  readonly timezone: string | null;
  readonly keep: string | null;
}

const NO_PROBLEMS: Problems = { cron: null, timezone: null, keep: null };

function problemsOf(problems: ScheduleProblems): Problems {
  return {
    cron: problems.cron ?? null,
    timezone: problems.timezone ?? null,
    keep: problems.keep ?? null,
  };
}

/** 서버가 답한 미리 보기와 그 답이 어느 표현식과 시간대에 대한 것인지. 열쇠가 다르면 지난 답이라 쓰지 않는다. */
interface Answer {
  readonly key: string;
  readonly result: SchedulePreview | "failed";
}

/** 창이 열릴 때의 고르는 칸의 값. 표현식이 고르는 칸으로 다시 지을 수 있으면 그 주기로, 아니면 '직접 적기'로 연다. */
function openingOf(cron: string) {
  const shape = readCron(cron);
  const period: Period = shape === null ? "custom" : shape.kind;
  const day: MonthDay = shape?.kind === "monthly" ? shape.day : 1;
  return {
    period,
    weekday: shape?.kind === "weekly" ? shape.weekday : 0,
    day,
    clock: shape === null ? { hour: 3, minute: 0 } : { hour: shape.hour, minute: shape.minute },
  };
}

/** 고르는 칸의 값에서 cron 칸의 글을 짓는다. '직접 적기'면 적은 글 그대로다. */
function cronFrom(fields: {
  readonly period: Period;
  readonly clock: { readonly hour: number; readonly minute: number };
  readonly weekday: number;
  readonly day: MonthDay;
  readonly customCron: string;
}): string {
  switch (fields.period) {
    case "daily":
      return buildCron({ kind: "daily", ...fields.clock });
    case "weekly":
      return buildCron({ kind: "weekly", ...fields.clock, weekday: fields.weekday });
    case "monthly":
      return buildCron({ kind: "monthly", ...fields.clock, day: fields.day });
    case "custom":
      return fields.customCron;
  }
}

export function ScheduleFormDialog({
  mode,
  initial,
  onSave,
  onPreview,
  onClose,
  previewed,
}: ScheduleFormDialogProps) {
  const opening = openingOf(initial.cron);
  const [period, setPeriod] = useState<Period>(opening.period);
  const [weekday, setWeekday] = useState(opening.weekday);
  const [day, setDay] = useState<MonthDay>(opening.day);
  const [time, setTime] = useState(clockText(opening.clock));
  // 시각 칸이 시:분이 아닌 동안(타자 도중)에도 cron 칸은 마지막으로 읽힌 시각으로 남는다.
  const [clock, setClock] = useState(opening.clock);
  const [customCron, setCustomCron] = useState(initial.cron);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [keep, setKeep] = useState(String(initial.keep));

  const [answer, setAnswer] = useState<Answer | null>(
    previewed === undefined
      ? null
      : { key: `${initial.cron}\n${initial.timezone}`, result: previewed },
  );
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  // 저장이 거절당했을 때의 표현식과 시간대. 표현식이나 시간대가 그 뒤에 바뀌면 지난 위반 글(cron, timezone)은 더 이상 맞지 않는다.
  const [problemKey, setProblemKey] = useState<string | null>(null);
  const [keepProblem, setKeepProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  const cron = cronFrom({ period, clock, weekday, day, customCron });
  const key = `${cron}\n${timezone}`;
  useEffect(() => {
    // 이 표현식과 시간대의 답을 이미 받아 두었으면(스토리가 처음부터 준 것) 다시 묻지 않는다.
    if (answer !== null && answer.key === key) {
      return undefined;
    }
    const handle = setTimeout(() => {
      onPreview(cron, timezone).then(
        (result) => {
          setAnswer({ key, result });
        },
        () => {
          setAnswer({ key, result: "failed" });
        },
      );
    }, PREVIEW_DELAY_MS);
    return () => {
      clearTimeout(handle);
    };
  }, [answer, key, cron, timezone, onPreview]);

  const current = answer !== null && answer.key === key ? answer.result : null;
  const previewProblems =
    current !== null && current !== "failed" && current.kind === "invalid"
      ? current.problems
      : null;
  const timeInvalid = period !== "custom" && parseClock(time) === null;
  const rejected = problemKey === key ? problems : NO_PROBLEMS;
  const cronProblem = previewProblems?.cron ?? rejected.cron;
  const timezoneProblem = previewProblems?.timezone ?? rejected.timezone;
  const blocked = previewProblems !== null || timeInvalid;

  async function submit(): Promise<void> {
    if (pending) {
      return;
    }
    const kept = keep.trim();
    if (!/^\d+$/.test(kept)) {
      setKeepProblem(KEEP_INVALID);
      return;
    }
    setPending(true);
    setFailure(null);
    try {
      const result = await onSave({ cron, timezone, keep: Number(kept) });
      if (result.kind === "saved") {
        onClose();
      } else {
        setProblems(problemsOf(result.problems));
        setProblemKey(key);
      }
    } catch (cause) {
      setFailure(cause);
    } finally {
      setPending(false);
    }
  }

  function chooseTime(text: string): void {
    setTime(text);
    const parsed = parseClock(text);
    if (parsed !== null) {
      setClock(parsed);
    }
  }

  const failureText = failure === null ? null : describeFailure(failure);
  const creating = mode === "create";
  const zoneOptions = timeZoneNames([initial.timezone, timezone]).map((name) => ({
    value: name,
    label: name,
  }));
  const whenChoices = period === "weekly" || period === "monthly";
  const shortMonth = period === "monthly" && day === 31;

  return (
    <Dialog title={creating ? "백업 예약 생성" : "백업 예약 수정"} onClose={onClose} busy={pending}>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {failureText === null ? null : (
          <FailureAlert
            title={creating ? "예약을 만들지 못했다" : "예약을 고치지 못했다"}
            message={failureText.message}
            requestId={failureText.requestId}
          />
        )}
        <SelectField
          label="주기"
          value={period}
          options={PERIODS}
          onChange={(value) => {
            const chosen = PERIODS.find((candidate) => candidate.value === value);
            if (chosen === undefined) {
              return;
            }
            if (chosen.value === "custom") {
              // 직접 적기로 넘어가는 순간의 표현식이 적는 칸의 처음 글이 된다. 창을 열 때의 글로 돌아가지 않는다.
              setCustomCron(cron);
            }
            setPeriod(chosen.value);
          }}
        />
        {period === "custom" ? null : (
          <div className={`grid grid-cols-1 gap-3 ${whenChoices ? "wide:grid-cols-2" : ""}`}>
            {period === "weekly" ? (
              <SelectField
                label="요일"
                value={String(weekday)}
                options={WEEKDAY_OPTIONS}
                onChange={(value) => {
                  setWeekday(Number(value));
                }}
              />
            ) : null}
            {period === "monthly" ? (
              <SelectField
                label="날짜"
                value={String(day)}
                options={MONTH_DAY_OPTIONS}
                onChange={(value) => {
                  const chosen = MONTH_DAYS.find((candidate) => String(candidate) === value);
                  if (chosen !== undefined) {
                    setDay(chosen);
                  }
                }}
              />
            ) : null}
            <TextField
              label="시각"
              name="time"
              autoComplete="off"
              value={time}
              error={timeInvalid ? TIME_INVALID : null}
              onChange={chooseTime}
            />
          </div>
        )}
        <TextField
          label="cron 표현식"
          name="cron"
          autoComplete="off"
          spellCheck={false}
          value={cron}
          help={CRON_HELP}
          error={cronProblem}
          onChange={(value) => {
            setCustomCron(value);
            setPeriod("custom");
            setProblems((before) => ({ ...before, cron: null }));
          }}
        />
        <SelectField
          label="시간대"
          value={timezone}
          options={zoneOptions}
          help={
            creating
              ? "이 브라우저의 시간대를 채웠다. 서버는 이 시간대로 때를 읽는다."
              : "서버는 이 시간대로 때를 읽는다."
          }
          error={timezoneProblem}
          onChange={(value) => {
            setTimezone(value);
            setProblems((before) => ({ ...before, timezone: null }));
          }}
        />
        <NextRuns
          timezone={timezone}
          answer={current}
          note={shortMonth ? SHORT_MONTH_NOTE : null}
        />
        <TextField
          label="보관 수"
          name="keep"
          autoComplete="off"
          inputMode="numeric"
          value={keep}
          help={`이 예약으로 생성한 백업 가운데 최근 ${keep.trim() === "" ? "N" : keep.trim()}개를 보관하고, 더 오래된 것은 삭제한다. ‘지금 백업’으로 생성한 것과 다른 예약으로 생성한 것은 삭제하지 않는다.`}
          error={keepProblem ?? problems.keep}
          onChange={(value) => {
            setKeep(value);
            setKeepProblem(null);
            setProblems((before) => ({ ...before, keep: null }));
          }}
        />
        <div className="flex flex-col gap-2 wide:flex-row wide:justify-end">
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" loading={pending} disabled={blocked && !pending}>
            {creating ? "생성" : "저장"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

interface NextRunsProps {
  readonly timezone: string;
  /** 지금 표현식과 시간대에 대한 서버의 답. 아직 못 받았으면 null 이다. */
  readonly answer: SchedulePreview | "failed" | null;
  readonly note: string | null;
}

/** "다음 실행(시간대)" 구역. 그 시간대로 적은 세 줄, 틀렸을 때의 안내, 계산하는 중의 한 줄 가운데 하나가 서고 덧붙일 글이 아래에 선다. */
function NextRuns({ timezone, answer, note }: NextRunsProps) {
  let body;
  if (answer === null) {
    body = <p className="text-body text-text-muted">{PREVIEW_PENDING}</p>;
  } else if (answer === "failed") {
    body = <p className="text-body text-text-muted">다음 실행을 계산하지 못했다.</p>;
  } else if (answer.kind === "invalid") {
    body = <p className="text-body text-text-muted">{PREVIEW_INVALID}</p>;
  } else {
    body = (
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {answer.runs.map((at) => (
          <li key={at} className="font-mono text-mono">
            {formatRun(timezone, at)}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <section
      aria-label={`다음 실행(${timezone})`}
      aria-live="polite"
      className="flex flex-col gap-2 rounded-m border border-border bg-bg p-3"
    >
      <h3 className="text-small font-medium text-text-muted">다음 실행({timezone})</h3>
      {body}
      {note === null ? null : <p className="text-small text-text-muted">{note}</p>}
    </section>
  );
}
