// 평가 세트 하나의 화면(answer-eval 티켓 17, 그림 set-detail·set-old). 머리에 이름과 항목 수와 마지막 저장이 서고, 판을 고르고
// 항목(번호, 요청, 유형, 검사)이나 설정(읽는 법, 판정 지시문)을 읽는다. 옛 판은 읽기만 하는 화면이라 그렇게 알리고 최신 판으로
// 가는 길을 둔다. 고치는 것은 티켓 18 이 짓는다. 판과 보기(항목, 설정)는 주소의 질의에 적어, 연 화면의 주소를 보내면 같은
// 화면이 열린다. 고를 판은 쓰는 쪽(pages)이 들고 이 화면은 props 로 받는다.
//
// 항목은 50개씩 보이고 "더 보기"로 마저 본다. 판 하나는 1,000개까지라 한 번에 다 그리지 않는다. 넓은 갈래는 표, 좁은 갈래는
// 가로줄 목록이다(평가 첫 화면의 줄과 같다).
import { Alert, Button } from "@agent-os/ui";
import { useState } from "react";
import type { EvaluationItem, EvaluationSetVersion } from "../../api/evaluations";
import { formatMinute, localClock } from "../atoms/clock";
import { TextLink } from "../atoms/TextLink";
import { EmptyLine } from "../molecules/EmptyLine";
import { SelectField } from "../molecules/SelectField";
import { ReadSection, type ReadState } from "./ReadSection";
import { FIELD_LABELS, READING_FIELDS, versionWithParticle } from "./setFile";

export type SetView = "items" | "settings";

/** 한 번에 더 그리는 항목의 수. */
const PAGE_SIZE = 50;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

interface EvaluationSetDetailProps extends ReadState<EvaluationSetVersion> {
  /** 주소에 적은 판. 없으면(null) 최신 판이다. */
  readonly version: number | null;
  readonly view: SetView;
  readonly onVersionChange: (version: number | null) => void;
  readonly onViewChange: (view: SetView) => void;
}

export function EvaluationSetDetail({
  version,
  view,
  onVersionChange,
  onViewChange,
  ...read
}: EvaluationSetDetailProps) {
  const set = read.error === undefined ? read.data : undefined;
  const old = set !== undefined && set.version < set.latest_version;
  const settings = view === "settings";

  return (
    <div className="flex max-w-content flex-col gap-3">
      <div>
        <TextLink href="/evals?tab=sets">평가 세트</TextLink>
      </div>
      <ReadSection
        {...read}
        title={set === undefined ? "평가 세트" : settings ? "평가 세트 설정" : set.name}
        description={
          set === undefined
            ? undefined
            : settings
              ? `${set.name}의 읽는 법과 판정 지시문이다. 판 ${String(set.version)}의 것이다.`
              : savedSentence(set)
        }
        loadingLabel="평가 세트를 불러오는 중"
        failureTitle="평가 세트를 읽지 못했다"
        actions={
          set === undefined ? undefined : (
            <>
              <SelectField
                label="판"
                hideLabel
                value={String(version ?? set.latest_version)}
                options={[...set.versions]
                  .sort((left, right) => right.version - left.version)
                  .map((one) => ({
                    value: String(one.version),
                    label: `판 ${String(one.version)}${one.version === set.latest_version ? "(최신)" : ""}`,
                  }))}
                onChange={(chosen) => {
                  const next = Number(chosen);
                  onVersionChange(next === set.latest_version ? null : next);
                }}
              />
              <Button
                variant="secondary"
                onClick={() => {
                  onViewChange(settings ? "items" : "settings");
                }}
              >
                {settings ? "항목 보기" : old ? "설정 보기" : "설정"}
              </Button>
            </>
          )
        }
      >
        {(shown) => (
          <>
            {shown.version < shown.latest_version ? (
              <Alert
                tone="info"
                title="옛 판이라 고칠 수 없다"
                actions={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      onVersionChange(null);
                    }}
                  >
                    최신 판 보기
                  </Button>
                }
              >
                이 판으로 돌린 평가의 질문과 검사를 확인할 때 본다. 고치려면 최신 판을 연다.
              </Alert>
            ) : null}
            {settings ? (
              <Settings set={shown} />
            ) : (
              <Items key={shown.version} items={shown.items} />
            )}
          </>
        )}
      </ReadSection>
    </div>
  );
}

function savedSentence(set: EvaluationSetVersion): string {
  const at = formatMinute(localClock(), set.saved_at);
  return `항목 ${String(set.item_count)}개, 판정 기준 ${String(set.criterion_count)}개. ${at}에 ${set.saved_by}가 ${versionWithParticle(set.version)} 저장했다.`;
}

/** 그 항목에 거는 검사의 이름. */
function checksOf(item: EvaluationItem): string {
  return [
    item.evidence.length > 0 ? FIELD_LABELS.evidence : null,
    item.tools.required.length + item.tools.forbidden.length > 0 ? FIELD_LABELS.tools : null,
    item.phrases.required.length + item.phrases.forbidden.length > 0 ? FIELD_LABELS.phrases : null,
    item.criterion === null || item.criterion === undefined ? null : FIELD_LABELS.criterion,
  ]
    .filter((name) => name !== null)
    .join(", ");
}

function typeOf(item: EvaluationItem) {
  return item.type ?? <span className="text-text-muted">없음</span>;
}

function Items({ items }: { readonly items: readonly EvaluationItem[] }) {
  const [count, setCount] = useState(PAGE_SIZE);
  const shown = items.slice(0, count);
  return (
    <section aria-labelledby="evaluation-set-items" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="evaluation-set-items" className="text-body font-semibold">
          항목
        </h2>
        <span className="text-body text-text-muted">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <EmptyLine icon="clipboard-check" iconSize="16">
          항목이 없다
        </EmptyLine>
      ) : (
        <>
          <table className="hidden w-full table-fixed border-collapse text-table @split:table">
            <caption className="sr-only">항목</caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL} style={{ width: "14%" }}>
                  항목
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "50%" }}>
                  질문
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "14%" }}>
                  유형
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "22%" }}>
                  검사
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className={`${CELL} text-left font-regular`}>
                    <span className="font-mono text-mono">{item.id}</span>
                  </th>
                  <td className={CELL}>{item.request}</td>
                  <td className={CELL}>{typeOf(item)}</td>
                  <td className={CELL}>{checksOf(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul
            aria-label="항목"
            className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
          >
            {shown.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 border-b border-border py-3">
                <span className="font-mono text-mono wrap-anywhere">{item.id}</span>
                <span className="text-body wrap-anywhere">{item.request}</span>
                <span className="text-small text-text-muted wrap-anywhere">
                  유형 {item.type ?? "없음"} · 검사 {checksOf(item)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {items.length > shown.length ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => {
              setCount((previous) => previous + PAGE_SIZE);
            }}
          >
            더 보기
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function Settings({ set }: { readonly set: EvaluationSetVersion }) {
  const { reading, judging_instructions: instructions } = set.settings;
  const empty = READING_FIELDS.every(({ key }) => reading[key] === "");
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="evaluation-set-reading" className="flex flex-col gap-3">
        <h2 id="evaluation-set-reading" className="text-body font-semibold">
          읽는 법
        </h2>
        <p className="text-body text-text-muted">
          문서 근거 검사가 검색 결과와 답의 출처 줄을 이대로 읽는다.
        </p>
        {empty ? (
          <p className="text-body">읽는 법이 비어 있다.</p>
        ) : (
          <dl className="m-0 table text-table">
            {READING_FIELDS.map(({ key, label }) => (
              <div key={key} className="table-row">
                <dt className="table-cell pr-4 pb-2 whitespace-nowrap text-text-muted">{label}</dt>
                <dd className="m-0 table-cell w-full pb-2 font-mono text-mono wrap-anywhere">
                  {reading[key] === "" ? "없음" : reading[key]}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <section aria-labelledby="evaluation-set-judging" className="flex flex-col gap-3">
        <h2 id="evaluation-set-judging" className="text-body font-semibold">
          판정 지시문
        </h2>
        {instructions === "" ? (
          <p className="text-body text-text-muted">비어 있어 기본 지시문을 쓴다.</p>
        ) : (
          <p className="text-body whitespace-pre-wrap wrap-anywhere">{instructions}</p>
        )}
      </section>
    </div>
  );
}
