// 사이트 하나를 고치는 화면(portal-admin 티켓 07·08). 머리, 탭 줄, 고른 탭의 칸, 저장 띠를 한데 엮는다. 양식의 상태와 그것을 바꾸는
// 규칙은 `lib/site-form/state.ts` 가 들고, 이 부품은 그것을 화면에 잇고 "저장"을 누르면 받은 처리기(`onSave`)로 요청을 일으킨다. 서버에
// 직접 묻지 않는다(층 규칙). 서버가 돌려준 사이트로 양식을 다시 채우는 것은 `saved` 행동이다.
//
// 양식 옆에 미리보기가 붙는다(티켓 11). 넓은 폭에서는 양식을 스크롤해도 화면에 붙은 칸이고, 좁은 폭에서는 칸이 없고 머리의 "미리보기"
// 단추가 같은 미리보기를 창으로 연다. 보는 상태와 밝기 단추의 값은 이 부품이 쥐어 둘이 같은 값을 본다. 저장 요청도 서버 읽기도
// 미리보기와 무관하다.
//
// 이 화면은 처음 받은 사이트(`site`)로 양식을 세우고 그 뒤 prop 이 바뀌어도 양식을 다시 세우지 않는다. 저장이 되면 읽어 둔 값이
// 서버가 돌려준 값으로 바뀌어 prop 도 바뀌지만, 양식은 이미 같은 값으로 다시 채워져 있다. 다른 계정이 먼저 고쳐서 새로 불러올 때는
// 쓰는 쪽(`SitePage`)이 이 부품을 새로 세운다.
//
// 저장이 되지 못했을 때(거절, 저장 번호가 다름, 요청 실패, 로그인이 끝남) 양식은 그대로이고 칸이 풀린다. 그 까닭은 저장 띠의 글과 칸
// 아래의 오류로 보인다. 거절이면 첫 오류가 든 탭이 골라지고 그 칸에 포커스가 간다. 바뀐 칸이 있는 채로 다른 곳으로 가는 링크를
// 누르면 확인 창이 한 번 묻는다. 탭을 바꾸는 것은 떠나는 것이 아니라 묻지 않는다.
import { useEffect, useId, useReducer, useRef, useState } from "react";
import type { SaveResult } from "../../api/site";
import { useLeaveGuard } from "../../hooks/leaveGuard";
import { useUnsavedHold } from "../../hooks/unsaved";
import { fieldAddressProblem } from "../../lib/site-form/address";
import { updateOf, type Site, type SiteUpdate, type TextKey } from "../../lib/site-form/form";
import { portalOpenLink, widgetNameOf } from "../../lib/site-form/header";
import { chooseBrightness, chooseState, followMode, initialView } from "../../lib/preview/view";
import { changedCountByTab, TABS } from "../../lib/site-form/layout";
import {
  changedOf,
  initialState,
  reduce,
  rejectedOf,
  type NotSaved,
  type StartPreview,
} from "../../lib/site-form/state";
import {
  errorCount,
  errorCountByTab,
  visibleErrors,
  type FocusTarget,
} from "../../lib/site-form/violations";
import { SaveBar } from "../molecules/SaveBar";
import { panelId, tabId, TabBar } from "../molecules/TabBar";
import { LeaveDialog } from "./LeaveDialog";
import { PreviewDialog } from "./PreviewDialog";
import { PreviewPanel, type PreviewPanelProps } from "./PreviewPanel";
import { SiteHeader } from "./SiteHeader";
import { SitePanels } from "./SitePanels";

interface SiteEditorProps {
  readonly site: Site;
  /** 위젯 테스트 페이지의 주소. 서버에서 그릴 때처럼 아직 모르면 null. */
  readonly portalLink: string | null;
  readonly onSave: (body: SiteUpdate) => Promise<SaveResult>;
  /**
   * 다른 계정이 먼저 고쳐 새로 불러온다. 이 화면의 바뀜은 사라진다. 읽는 일이 끝날 때까지 기다린다. 기다리는 동안 이 화면은 칸과
   * 단추를 막아, 읽는 사이에 고친 값이 읽기가 끝나며 조용히 사라지지도, 읽기가 겹치지도 않게 한다. 읽지 못해도 끝나고 그때 풀린다.
   */
  readonly onReload: () => Promise<void>;
  /** 처음 상태를 고쳐 그린다. 화면(pages)은 쓰지 않는다. 사진에 고른 탭이나 바뀐 모양을 남기려는 스토리가 쓴다. */
  readonly preview?: StartPreview;
}

/** 저장하지 못한 답을 상태의 말로 옮긴다. 거절은 칸의 오류로 읽고, 글을 정하지 못하면 요청 실패다. */
function notSavedOf(result: Exclude<SaveResult, { readonly kind: "saved" }>): NotSaved {
  switch (result.kind) {
    case "rejected":
      return rejectedOf(result.violations);
    case "conflict":
    case "signed-out":
    case "failed":
      return { kind: result.kind };
  }
}

/** 요청한 자리에 포커스를 둔다. 칸은 `data-field` 로, 예시 질문의 줄은 입력의 `id` 로 찾는다. */
function focusOn(panel: HTMLElement | null, target: FocusTarget): void {
  if (panel === null) {
    return;
  }
  const found =
    target.kind === "question"
      ? panel.querySelector(`[id="example_questions-${String(target.index)}"]`)
      : panel.querySelector(`[data-field="${target.field}"]`);
  // 라디오 묶음은 묶음(`fieldset`)에 표지가 있어 그 안의 첫 입력에 포커스를 준다(고른 것이 있으면 그것).
  const control =
    found instanceof HTMLFieldSetElement
      ? (found.querySelector("input:checked") ?? found.querySelector("input"))
      : found;
  if (control instanceof HTMLElement) {
    control.focus();
  }
}

export function SiteEditor({ site, portalLink, onSave, onReload, preview }: SiteEditorProps) {
  const [state, dispatch] = useReducer(reduce, null, () => initialState(site, preview));
  const [reloading, setReloading] = useState(false);
  // 미리보기가 쥐는 값. 넓은 폭의 칸과 좁은 폭의 창이 같은 값을 본다. 양식의 처음 밝기가 바뀌었으면 그리기 전에 밝기 단추를 그
  // 값으로 옮긴다(그리는 중에 상태를 바꾸면 React 가 바로 다시 그린다).
  const [view, setView] = useState(() => initialView(state.form.mode));
  const followed = followMode(view, state.form.mode);
  if (followed !== view) {
    setView(followed);
  }
  const [previewOpen, setPreviewOpen] = useState(false);
  // 양식 옆의 칸과 좁은 폭의 창이 같은 처리기를 쓴다.
  const pickState: PreviewPanelProps["onState"] = (next) => {
    setView(chooseState(view, next));
  };
  const pickBrightness: PreviewPanelProps["onBrightness"] = (brightness) => {
    setView(chooseBrightness(view, brightness));
  };
  const idPrefix = useId();
  const panel = useRef<HTMLDivElement>(null);
  const changed = changedOf(state);
  const counts = changedCountByTab(changed);
  const errors = visibleErrors(state.errors, state.form);
  const errorCounts = errorCountByTab(errors);
  const guard = useLeaveGuard(changed.size);
  // 바뀜이 있는 동안 로그인이 끝나도 문이 이 화면을 로그인 화면으로 바꾸지 않게 붙잡아 둔다.
  useUnsavedHold(changed.size);
  const showBar = changed.size > 0;

  async function save(): Promise<void> {
    dispatch({ type: "save-started" });
    const result = await onSave(updateOf(state.form, state.saveNumber));
    dispatch(
      result.kind === "saved"
        ? { type: "saved", site: result.site }
        : { type: "not-saved", outcome: notSavedOf(result) },
    );
  }

  async function reload(): Promise<void> {
    if (reloading) {
      return;
    }
    setReloading(true);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  }

  // 거절된 첫 칸에 포커스를 옮긴다. 고른 탭이 같은 렌더에서 바뀌므로 그 탭의 칸이 그려진 뒤에 찾는다.
  useEffect(() => {
    if (state.focus !== null) {
      focusOn(panel.current, state.focus);
      dispatch({ type: "focus-handled" });
    }
  }, [state.focus]);

  // 저장하거나 되돌려 저장 띠가 사라지면 누르던 단추도 함께 사라져 포커스가 문서 맨 앞으로 간다. 그때는 고른 탭으로 옮긴다.
  const barWas = useRef(showBar);
  useEffect(() => {
    if (barWas.current && !showBar && document.activeElement === document.body) {
      document.getElementById(tabId(idPrefix, state.tab))?.focus();
    }
    barWas.current = showBar;
  }, [showBar, idPrefix, state.tab]);

  function checkAddress(field: TextKey, value: string): void {
    dispatch({ type: "address-checked", field, problem: fieldAddressProblem(value) });
  }

  // "열기"는 마지막으로 저장한 값을 보인다. 저장하지 않은 바뀜이 있어도 이 주소는 그 바뀜을 싣지 않는다.
  const openLink = state.saved.portal_enabled ? portalOpenLink(portalLink, site.name) : null;

  return (
    <div className="flex flex-col gap-6">
      <SiteHeader
        name={site.name}
        widgetName={widgetNameOf(state.saved.heading, state.saved.agent)}
        changedAt={state.lastChangedAt}
        changedBy={state.lastChangedBy}
        openLink={openLink}
        justSaved={state.justSaved}
        onPreview={() => {
          setPreviewOpen(true);
        }}
      />
      <div className="flex flex-col gap-6 @split:flex-row @split:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <TabBar
            items={TABS.map((tab) => ({
              id: tab.id,
              label: tab.label,
              count: counts.get(tab.id) ?? 0,
              errorCount: errorCounts.get(tab.id) ?? 0,
            }))}
            selected={state.tab}
            idPrefix={idPrefix}
            label="사이트 설정"
            onSelect={(tab) => {
              dispatch({ type: "select-tab", tab });
            }}
          />
          <div
            ref={panel}
            role="tabpanel"
            id={panelId(idPrefix)}
            aria-labelledby={tabId(idPrefix, state.tab)}
            className="flex max-w-form flex-col gap-6"
          >
            <SitePanels
              tab={state.tab}
              siteName={site.name}
              form={state.form}
              changed={changed}
              locked={state.saving || reloading}
              errors={errors}
              onEdit={(patch) => {
                dispatch({ type: "edit", patch });
              }}
              onAddressBlur={checkAddress}
            />
          </div>
        </div>
        {/* 양식 옆의 미리보기 칸. 양식을 스크롤해도 화면에 붙어 있다. 좁은 폭에서는 칸이 없고 머리의 "미리보기" 단추가 창으로 연다. */}
        <div className="hidden w-wide shrink-0 @split:sticky @split:top-4 @split:block">
          <PreviewPanel
            form={state.form}
            view={view}
            onState={pickState}
            onBrightness={pickBrightness}
            placement="beside"
          />
        </div>
      </div>
      {showBar ? (
        <SaveBar
          changedCount={changed.size}
          errorCount={errorCount(errors)}
          notice={state.notice}
          saving={state.saving}
          reloading={reloading}
          onRevert={() => {
            dispatch({ type: "revert" });
          }}
          onSave={() => {
            void save();
          }}
          onReload={() => {
            void reload();
          }}
        />
      ) : null}
      {guard.asking ? (
        <LeaveDialog changedCount={changed.size} onStay={guard.stay} onLeave={guard.leave} />
      ) : null}
      {previewOpen ? (
        <PreviewDialog
          form={state.form}
          view={view}
          onState={pickState}
          onBrightness={pickBrightness}
          onClose={() => {
            setPreviewOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
