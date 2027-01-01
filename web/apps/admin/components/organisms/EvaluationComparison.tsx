// 평가 둘 견주기 화면(answer-eval 티켓 23, 그림 compare·compare-warn, 주소 `/evals/compare?base=…&other=…`). 고르는 칸 둘
// (견줄 평가, 기준), 알림 다섯, 숫자, 유형별 비율, 항목이 차례로 선다. 고르는 칸은 읽기 골격의 `above` 에 둔다. 견주기를 읽다
// 실패해도(세트가 다른 둘, 돌지 않은 자리) 다른 것을 고를 수 있어야 한다. 목록을 읽지 못하면 고르는 칸도 없다.
//
// 함께 고를 수 없는 평가는 목록에 두되 고를 수 없게 하고 까닭을 함께 적는다. 세트가 다른지는 다른 칸에 고른 평가를 보고
// 정한다. 머리의 "둘을 바꾸기"는 기준을 바꾸고, "내려받기"는 '평가 관리' 권한이 있을 때만 선다.
import { Alert, Button } from "@agent-os/ui";
import { useState } from "react";
import type { Evaluation } from "../../api/evaluations";
import type { DownloadReport, EvaluationComparison as Compared } from "../../api/evaluations";
import { formatMinute, localClock } from "../atoms/clock";
import { TextLink } from "../atoms/TextLink";
import { SelectField } from "../molecules/SelectField";
import { ComparisonItems } from "./ComparisonItems";
import { ComparisonNumbers } from "./ComparisonNumbers";
import { ComparisonTypes } from "./ComparisonTypes";
import { formatCount, incomparableReason, slotWords } from "./evaluationText";
import type { EvaluationPermissions } from "./permissions";
import { ReadSection, type ReadState } from "./ReadSection";
import { ReportDialog, type ReportNotice } from "./ReportDialog";

/** 읽은 값은 견주기이고, 둘이 다 정해지지 않았으면 null 이다. */
interface EvaluationComparisonProps extends ReadState<Compared | null> {
  /** 고르는 칸이 쓰는 목록. 목록을 읽지 못했으면 undefined 다. */
  readonly rows: readonly Evaluation[] | undefined;
  /** 주소의 기준과 견줄 평가. */
  readonly base: string | null;
  readonly other: string | null;
  readonly onPick: (side: "base" | "other", id: string | null) => void;
  readonly onSwap: () => void;
  readonly permissions: EvaluationPermissions;
  /** 지금 견주는 둘의 보고서를 받는다. 둘이 다 정해지지 않았으면 null 이다. */
  readonly download: DownloadReport | null;
}

/** 고르는 칸의 평가 하나. 함께 고를 수 없으면 까닭을 이름 뒤에 적는다. `paired` 는 다른 칸에 고른 평가다. */
function optionOf(row: Evaluation, paired: Evaluation | null, clock: Intl.DateTimeFormat) {
  const name = `${formatMinute(clock, row.started_at)}, ${row.set_name} 판 ${String(row.version)}, ${row.model}`;
  const reason = incomparableReason(row) ?? (paired === null ? null : pairReason(row, paired));
  return {
    value: row.id,
    label: reason === null ? name : `${name} (고를 수 없다: ${reason})`,
    disabled: reason !== null,
  };
}

/** 다른 칸에 고른 평가와 함께 고를 수 없는 까닭. */
function pairReason(row: Evaluation, paired: Evaluation): string | null {
  if (row.id === paired.id) {
    return "다른 칸에서 고른 평가다";
  }
  return row.set_id === paired.set_id ? null : "평가 세트가 다르다";
}

function Pickers({
  rows,
  base,
  other,
  onPick,
}: {
  readonly rows: readonly Evaluation[];
  readonly base: string | null;
  readonly other: string | null;
  readonly onPick: (side: "base" | "other", id: string | null) => void;
}) {
  const clock = localClock();
  const rowOf = (id: string | null) => rows.find((row) => row.id === id) ?? null;
  const picker = (side: "base" | "other", label: string, value: string | null) => {
    const paired = rowOf(side === "base" ? other : base);
    return (
      <SelectField
        label={label}
        value={value ?? ""}
        options={[
          { value: "", label: "평가를 고른다" },
          ...rows.map((row) => optionOf(row, paired, clock)),
        ]}
        onChange={(next) => {
          onPick(side, next === "" ? null : next);
        }}
      />
    );
  };
  return (
    <div className="grid grid-cols-1 gap-4 @split:grid-cols-2">
      {picker("other", "견줄 평가", other)}
      {picker("base", "기준", base)}
    </div>
  );
}

/** 차이를 모델 탓으로 읽지 않게 알리는 다섯(명세 "평가 둘 견주기"의 알림). */
function Notices({ comparison }: { readonly comparison: Compared }) {
  const { notices, base, other } = comparison;
  const version = (row: Compared["base"]) =>
    `판 ${String(row.version)}(항목 ${formatCount(row.slot_count / row.rounds)}개)`;
  return (
    <>
      {notices.version_differs ? (
        <Alert tone="warning" title="평가 세트의 판이 다르다">
          견줄 평가는 {version(other)}, 기준은 {version(base)}로 돌았다. 질문이 달라 숫자의 차이가
          모델 때문이 아닐 수 있다.
        </Alert>
      ) : null}
      {notices.judge_differs ? (
        <Alert tone="warning" title="판정 모델이나 판정 지시문이 다르다">
          정답률의 차이가 판정한 쪽에서 왔을 수 있다.
        </Alert>
      ) : null}
      {notices.human_verdicts_differ ? (
        <Alert tone="warning" title="사람이 본 답의 수가 다르다">
          사람이 고친 답은 정답률에 사람의 판정으로 센다.
        </Alert>
      ) : null}
      {notices.tool_failures ? (
        <Alert tone="warning" title="도구 실패가 있는 평가가 있다">
          검색 서버가 멈췄던 평가일 수 있다.
        </Alert>
      ) : null}
      {notices.settings_changed ? (
        <Alert tone="warning" title="도는 동안 설정이 바뀐 평가가 있다">
          바뀌기 전과 뒤의 답이 한 평가에 섞여 있다.
        </Alert>
      ) : null}
    </>
  );
}

/** 내려받는 창이 알릴 판정 없는 답. 두 평가의 합과 평가마다의 수다. */
function reportNoticeOf({ numbers, base, other }: Compared): ReportNotice | null {
  const mine = numbers.accuracy.other?.unjudged ?? 0;
  const theirs = numbers.accuracy.base?.unjudged ?? 0;
  if (mine + theirs === 0) {
    return null;
  }
  const { unit, is } = slotWords(Math.max(base.rounds, other.rounds));
  return {
    title: `판정이 없는 답이 ${formatCount(mine + theirs)}${unit} 있다`,
    body: `견줄 평가 ${formatCount(mine)}${unit}, 기준 ${formatCount(theirs)}${is}. 정답률은 판정이 있는 답만 센 값이고, 평가마다의 수가 함께 적힌다.`,
  };
}

export function EvaluationComparison({
  rows,
  base,
  other,
  onPick,
  onSwap,
  permissions,
  download,
  ...read
}: EvaluationComparisonProps) {
  // 누른 때의 값을 잡아 둔다. 창이 열린 사이에 다시 읽다 실패해도 창이 사라지지 않는다
  const [downloading, setDownloading] = useState<{
    readonly notice: ReportNotice | null;
    readonly download: DownloadReport;
  } | null>(null);
  const comparison = read.error === undefined ? (read.data ?? null) : null;
  return (
    <div className="flex flex-col gap-3">
      <TextLink href="/evals">평가</TextLink>
      <ReadSection
        {...read}
        title="평가 둘 견주기"
        description="같은 평가 세트를 돌린 평가 둘의 숫자와 항목을 나란히 놓는다."
        actions={
          comparison === null ? undefined : (
            <>
              <Button variant="secondary" onClick={onSwap}>
                둘을 바꾸기
              </Button>
              {permissions.manage && download !== null ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDownloading({ notice: reportNoticeOf(comparison), download });
                  }}
                >
                  내려받기
                </Button>
              ) : null}
            </>
          )
        }
        actionsWrap="wrap"
        loadingLabel="견주기를 불러오는 중"
        failureTitle={rows === undefined ? "평가 목록을 읽지 못했다" : "견주기를 읽지 못했다"}
        above={
          rows === undefined ? null : (
            <Pickers rows={rows} base={base} other={other} onPick={onPick} />
          )
        }
      >
        {(found) =>
          found === null ? (
            <p className="text-body text-text-muted">
              견줄 평가와 기준을 고르면 숫자와 항목이 나란히 선다.
            </p>
          ) : (
            <>
              <Notices comparison={found} />
              <ComparisonNumbers comparison={found} />
              <ComparisonTypes comparison={found} />
              {/* 고른 둘이 바뀌면 거르기와 더 보기가 처음으로 돌아간다 */}
              <ComparisonItems key={`${found.base.id} ${found.other.id}`} comparison={found} />
            </>
          )
        }
      </ReadSection>
      {downloading === null ? null : (
        <ReportDialog
          notice={downloading.notice}
          onDownload={downloading.download}
          onClose={() => {
            setDownloading(null);
          }}
        />
      )}
    </div>
  );
}
