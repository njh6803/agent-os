"use client";

// 평가 메뉴의 첫 화면(answer-eval 티켓 16). 평가 목록과 평가 세트 목록을 읽어 `EvaluationHome` 에 넘긴다. 탭은 주소의 질의
// (`?tab=sets`)에 적어, 연 화면의 주소를 다른 운영자에게 보내면 같은 탭이 열린다. 화면은 저절로 바뀌지 않는다. "새로
// 고침", 다시 열기, 창으로 돌아오기가 다시 읽는다(명세 "상태와 차례").
//
// 평가 시작 창(티켓 19)은 창이 열린 동안에만 플러그인 목록과 고른 평가 세트의 판과 에이전트의 도구를 읽는다. 고른 세트와
// 판과 에이전트는 여기서 들고(읽을 것을 정한다), 나머지 고른 것은 창이 든다. 시작하면 평가와 세트의 목록을 다시 읽는다.
// 창을 열거나 세트를 고를 때마다 읽기 번호를 올려 최신 판을 새로 읽는다. 전에 읽은 답이 서면 그것을 처음 읽은 판으로
// 잡아 그사이 저장된 새 판을 지나친다. SWR 캐시는 다른 화면에 다녀와도 남아, 번호는 화면 밖에서 센다.

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { EvaluationStart } from "../../api/evaluations";
import {
  useCreateEvaluationSet,
  useEvaluationActions,
  useEvaluationAgent,
  useEvaluationList,
  useEvaluationSets,
  useEvaluationSetVersion,
  useSetFileActions,
} from "../../hooks/queries/evaluations";
import { usePlugins } from "../../hooks/queries/plugins";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationHome, type EvaluationTab } from "../organisms/EvaluationHome";
import { evaluationPermissions, type EvaluationPermissions } from "../organisms/permissions";
import { agentsOf } from "../organisms/startChoices";
import { StartEvaluationDialog, type StartChoices } from "../organisms/StartEvaluationDialog";
import type { StartTarget } from "../organisms/StartSetAndAgent";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";

let lastReading = 0;

/** 지금까지 쓴 적 없는 읽기 번호. 화면마다 0부터 세면 다시 연 화면의 창이 전에 읽은 답의 열쇠를 다시 쓴다. */
function nextReading(): number {
  lastReading += 1;
  return lastReading;
}

export function EvalsPage() {
  return (
    <AdminScreen current="evals">
      <ConnectedEvaluations />
    </AdminScreen>
  );
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedEvaluations() {
  const router = useRouter();
  const me = useMe();
  const list = useEvaluationList();
  const sets = useEvaluationSets();
  const [query, setQuery] = useQueryValue("tab");
  const tab: EvaluationTab = query === "sets" ? "sets" : "evaluations";
  const { mutate: reloadList } = list;
  const { mutate: reloadSets } = sets;
  const reload = useCallback(
    () => Promise.all([reloadList(), reloadSets()]),
    [reloadList, reloadSets],
  );
  const actions = useEvaluationActions(reload);
  const [starting, setStarting] = useState(false);
  const [reading, setReading] = useState(0);
  const upload = useSetFileActions(reload);
  const createSet = useCreateEvaluationSet(reload);
  if (me.data === undefined) {
    return null;
  }
  const permissions = evaluationPermissions(me.data.tier);
  const firstPage = list.data?.[0];
  return (
    <>
      <EvaluationHome
        {...readOf({
          data: list.data,
          error: list.error,
          isValidating: list.isValidating || sets.isValidating,
          mutate: reload,
        })}
        sets={{ data: sets.data, error: sets.error }}
        tab={tab}
        onTabChange={(next) => {
          setQuery(next === "evaluations" ? null : next);
        }}
        permissions={permissions}
        actions={actions}
        upload={upload}
        createSet={createSet}
        onOpenSet={(id) => {
          router.push(`/evals/sets/${id}`);
        }}
        onMore={() => {
          void list.setSize((size) => size + 1);
        }}
        onCompare={(id) => {
          router.push(`/evals/compare?other=${encodeURIComponent(id)}`);
        }}
        onOpenStart={() => {
          setReading(nextReading());
          setStarting(true);
        }}
      />
      {starting && sets.data !== undefined && firstPage !== undefined ? (
        <ConnectedStart
          queue={{ ahead: firstPage.active.length, workerRunning: firstPage.worker_running }}
          sets={sets}
          reading={reading}
          onPickSet={() => {
            setReading(nextReading());
          }}
          listError={list.error}
          permissions={permissions}
          onStart={actions.start}
          onClose={() => {
            setStarting(false);
          }}
        />
      ) : null}
    </>
  );
}

/** 평가 시작 창. 창이 열릴 때 선다. */
function ConnectedStart({
  queue,
  sets,
  reading,
  onPickSet,
  listError,
  permissions,
  onStart,
  onClose,
}: {
  readonly queue: Pick<StartChoices, "ahead" | "workerRunning">;
  readonly sets: ReturnType<typeof useEvaluationSets>;
  readonly reading: number;
  readonly onPickSet: () => void;
  readonly listError: unknown;
  readonly permissions: EvaluationPermissions;
  readonly onStart: (body: EvaluationStart) => Promise<void>;
  readonly onClose: () => void;
}) {
  const plugins = usePlugins();
  // 세트는 여는 때의 첫 세트를 잡아 둔다. 그래야 다시 읽어 차례가 바뀌어도 고른 것이 말없이 바뀌지 않는다.
  const [target, setTarget] = useState<StartTarget>(() => ({
    setId: sets.data?.[0]?.id ?? null,
    version: null,
    agent: null,
  }));
  // 에이전트의 처음 값은 플러그인을 읽은 뒤의 첫 켜진 에이전트다.
  if (target.agent === null && plugins.data !== undefined) {
    const first = agentsOf(plugins.data).find((agent) => agent.enabled);
    if (first !== undefined) {
      setTarget({ ...target, agent: first.name });
    }
  }
  const setVersion = useEvaluationSetVersion(target.setId, target.version, reading);
  // 처음 읽은 판을 잡아 둔다. 창이 열린 동안 새 판이 저장돼도 말없이 그 판으로 바뀌지 않는다.
  if (target.version === null && setVersion.data?.id === target.setId) {
    setTarget({ ...target, version: setVersion.data.version });
  }
  const agentInfo = useEvaluationAgent(target.agent);
  return (
    <StartEvaluationDialog
      choices={{
        data:
          sets.data === undefined || plugins.data === undefined
            ? undefined
            : { sets: sets.data, plugins: plugins.data, ...queue },
        error: plugins.error ?? sets.error ?? listError,
      }}
      target={target}
      onTargetChange={(next) => {
        if (next.setId !== target.setId) {
          onPickSet();
        }
        setTarget(next);
      }}
      setVersion={{ data: setVersion.data, error: setVersion.error }}
      agentInfo={{ data: agentInfo.data, error: agentInfo.error }}
      permissions={permissions}
      onStart={onStart}
      onClose={onClose}
    />
  );
}
