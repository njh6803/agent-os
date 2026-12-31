"use client";

// 평가 하나의 결과 화면(answer-eval 티켓 20·21, 주소 `/evals/<평가>`). 그 평가를 읽어 `EvaluationResult` 에 넘기고, 항목 탭과
// 실행 패널의 읽기를 잇는다. 탭과 거르기와 연 항목은 주소의 질의(`?tab=items&show=failed&item=open-21&try=1.2`)에 적어, 연
// 화면의 주소를 다른 운영자에게 보내면 같은 화면이 열린다. 화면은 저절로 바뀌지 않는다. "새로 고침", 다시 열기, 창으로
// 돌아오기, 쓰기 직후에 다시 읽는다(명세 "상태와 차례").

import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import type {
  EvaluationAttempt,
  EvaluationDetail,
  EvaluationItemList,
  EvaluationItemRow,
  EvaluationRun,
  ItemFilter,
} from "../../api/evaluations";
import {
  useEvaluation,
  useEvaluationActions,
  useEvaluationItems,
  useEvaluationRun,
  useEvaluationSetVersion,
  useReloadEvaluation,
} from "../../hooks/queries/evaluations";
import { evaluationReportOf } from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationItems, itemFilters } from "../organisms/EvaluationItems";
import { EvaluationResult, type EvaluationResultTab } from "../organisms/EvaluationResult";
import { attemptKey, EvaluationRunPanel, type PanelData } from "../organisms/EvaluationRunPanel";
import { evaluationPermissions } from "../organisms/permissions";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";
import { decodeSegment } from "./segment";

export function EvaluationResultPage({ id }: { readonly id: string }) {
  return (
    <AdminScreen current="evals">
      <ConnectedResult id={decodeSegment(id) ?? id} />
    </AdminScreen>
  );
}

function tabOf(query: string | null): EvaluationResultTab {
  return query === "items" || query === "conditions" ? query : "summary";
}

/** 도는 평가, 기다리는 평가, 중지하는 평가다. 거르기가 그 셋의 것이다. */
function isLive(detail: EvaluationDetail): boolean {
  return detail.state === "queued" || detail.state === "running" || detail.state === "stopping";
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedResult({ id }: { readonly id: string }) {
  const router = useRouter();
  const me = useMe();
  const read = useEvaluation(id);
  const [tabQuery, setTab] = useQueryValue("tab");
  const [item, setItem] = useQueryValue("item");
  const [attempt, setAttempt] = useQueryValue("try");
  const tab = tabOf(tabQuery);
  const reload = useReloadEvaluation(id);
  const actions = useEvaluationActions(reload);
  const detail = read.error === undefined ? read.data : undefined;
  const close = useCallback(() => {
    setItem(null);
    setAttempt(null);
  }, [setItem, setAttempt]);
  if (me.data === undefined) {
    return null;
  }
  return (
    <>
      <EvaluationResult
        {...readOf(read)}
        onRefresh={() => {
          void reload();
        }}
        tab={tab}
        onTabChange={(next) => {
          // 다른 탭에는 실행 패널이 없어 연 항목을 주소에서 뺀다
          close();
          setTab(next === "summary" ? null : next);
        }}
        permissions={evaluationPermissions(me.data.tier)}
        actions={actions}
        onCompare={() => {
          router.push(`/evals/compare?other=${encodeURIComponent(id)}`);
        }}
        download={evaluationReportOf(id)}
        items={
          detail === undefined ? null : (
            <ConnectedItems
              id={id}
              detail={detail}
              onOpen={(next) => {
                setAttempt(null);
                setItem(next);
              }}
            />
          )
        }
      />
      {tab === "items" && item !== null && detail !== undefined ? (
        <ConnectedPanel
          id={id}
          detail={detail}
          itemId={item}
          chosen={attempt}
          onSelect={setAttempt}
          onClose={close}
        />
      ) : null}
    </>
  );
}

/** 항목 탭. 탭이 섰을 때만 그려져, 그때만 항목과 평가 세트의 판을 읽는다. */
function ConnectedItems({
  id,
  detail,
  onOpen,
}: {
  readonly id: string;
  readonly detail: EvaluationDetail;
  readonly onOpen: (itemId: string) => void;
}) {
  const [show, setShow] = useQueryValue("show");
  const live = isLive(detail);
  const { rounds, criterion_count: criteria } = detail;
  const filters = itemFilters({ live, rounds, criteria });
  // 그 상태에 없는 거르기(도는 동안의 "끝난 것"이 끝난 뒤)는 처음 고르는 것으로 돌아간다
  const filter: ItemFilter = filters.find((one) => one === show) ?? filters[0] ?? "all";
  const items = useEvaluationItems(id, filter);
  const set = useEvaluationSetVersion(detail.set_id, detail.version, 0);
  return (
    <EvaluationItems
      read={{
        items: items.data,
        set: set.data,
        error: items.error ?? set.error,
        isValidating: items.data !== undefined && items.isValidating,
      }}
      rounds={rounds}
      criteria={criteria}
      judgeModel={detail.judge_model}
      live={live}
      filter={filter}
      onFilterChange={(next) => {
        setShow(next === filters[0] ? null : next);
      }}
      onOpen={onOpen}
    />
  );
}

/** 고른 시도. 주소에 시도가 없으면 항목의 첫 회차의 결과가 나온 시도, 그것도 없으면 마지막 시도다. */
function attemptOf(
  row: EvaluationItemRow | undefined,
  chosen: string | null,
): EvaluationAttempt | undefined {
  const attempts = row?.attempts ?? [];
  if (chosen !== null) {
    return attempts.find((one) => attemptKey(one) === chosen);
  }
  const result = row?.rounds[0]?.attempt;
  return attempts.find((one) => one.round === 1 && one.attempt === result) ?? attempts.at(-1);
}

/**
 * 패널에 줄 값. 아직 모르면 undefined 다. 목록을 다시 읽는 동안에는 못 찾은 것을 "없다"고 하지 않는다. 실행이 있는 시도는
 * 실행까지 읽어야 안다.
 */
function panelData({
  items,
  reading,
  row,
  attempt,
  run,
}: {
  readonly items: EvaluationItemList | undefined;
  /** 목록을 읽는 중이다. */
  readonly reading: boolean;
  readonly row: EvaluationItemRow | undefined;
  readonly attempt: EvaluationAttempt | undefined;
  readonly run: EvaluationRun | undefined;
}): PanelData | undefined {
  if (items === undefined) {
    return undefined;
  }
  if (row === undefined || attempt === undefined) {
    return reading ? undefined : { kind: "missing" };
  }
  if (attempt.run_id === null) {
    return { kind: "attempt", row, attempt, run: null };
  }
  return run === undefined ? undefined : { kind: "attempt", row, attempt, run };
}

/** 실행 패널. 그 항목의 시도는 거르기와 상관없는 전체 목록에서 찾고, 고른 시도에 실행이 있으면 그 실행을 읽는다. */
function ConnectedPanel({
  id,
  detail,
  itemId,
  chosen,
  onSelect,
  onClose,
}: {
  readonly id: string;
  readonly detail: EvaluationDetail;
  readonly itemId: string;
  readonly chosen: string | null;
  readonly onSelect: (key: string) => void;
  readonly onClose: () => void;
}) {
  const items = useEvaluationItems(id, "all");
  const row = items.data?.items.find((one) => one.item_id === itemId);
  const attempt = attemptOf(row, chosen);
  const runId = attempt?.run_id ?? null;
  const run = useEvaluationRun(id, runId);
  const { mutate: mutateItems } = items;
  const { mutate: mutateRun } = run;
  // 패널이 먼저 읽은 목록은 도는 평가에서 낡는다. 다른 항목을 열면 다시 읽는다
  useEffect(() => {
    void mutateItems();
  }, [itemId, mutateItems]);
  return (
    <EvaluationRunPanel
      itemId={itemId}
      data={panelData({
        items: items.data,
        reading: items.isValidating,
        row,
        attempt,
        run: run.data,
      })}
      error={items.error ?? run.error}
      isValidating={items.isValidating || run.isValidating}
      onRefresh={() => {
        void mutateItems();
        if (runId !== null) {
          void mutateRun();
        }
      }}
      attempts={row?.attempts ?? []}
      selected={attempt === undefined ? null : attemptKey(attempt)}
      onSelect={onSelect}
      rounds={detail.rounds}
      judgeModel={detail.judge_model}
      onClose={onClose}
    />
  );
}
