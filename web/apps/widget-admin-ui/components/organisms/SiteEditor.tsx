// 사이트 하나를 고치는 화면(portal-admin 티켓 07). 머리, 탭 줄, 고른 탭의 칸, 저장 띠를 한데 엮는다. 양식의 상태와 그것을 바꾸는 규칙은
// `lib/site-form/state.ts` 가 들고, 이 부품은 그것을 화면에 잇고 "저장"을 누르면 받은 처리기(`onSave`)로 요청을 일으킨다. 서버에 직접
// 묻지 않는다(층 규칙). 서버가 돌려준 사이트로 양식을 다시 채우는 것은 `saved` 행동이다.
//
// 이 화면은 처음 받은 사이트(`site`)로 양식을 세우고 그 뒤 prop 이 바뀌어도 양식을 다시 세우지 않는다. 저장이 되면 읽어 둔 값이
// 서버가 돌려준 값으로 바뀌어 prop 도 바뀌지만, 양식은 이미 같은 값으로 다시 채워져 있다.
//
// 저장이 되지 못했을 때(거절, 저장 번호가 다름, 요청 실패, 로그인이 끝남) 양식은 그대로이고 칸이 풀린다. 그 까닭을 화면에 보이는 것은 티켓 08 이다.
import { useId, useReducer } from "react";
import type { SaveResult } from "../../api/site";
import { updateOf, type Site, type SiteUpdate } from "../../lib/site-form/form";
import { portalOpenLink, widgetNameOf } from "../../lib/site-form/header";
import { changedCountByTab, TABS } from "../../lib/site-form/layout";
import { changedOf, initialState, reduce, type StartPreview } from "../../lib/site-form/state";
import { SaveBar } from "../molecules/SaveBar";
import { panelId, tabId, TabBar } from "../molecules/TabBar";
import { SiteHeader } from "./SiteHeader";
import { SitePanels } from "./SitePanels";

interface SiteEditorProps {
  readonly site: Site;
  /** 위젯 테스트 페이지의 주소. 서버에서 그릴 때처럼 아직 모르면 null. */
  readonly portalLink: string | null;
  readonly onSave: (body: SiteUpdate) => Promise<SaveResult>;
  /** 처음 상태를 고쳐 그린다. 화면(pages)은 쓰지 않는다. 사진에 고른 탭이나 바뀐 모양을 남기려는 스토리가 쓴다. */
  readonly preview?: StartPreview;
}

export function SiteEditor({ site, portalLink, onSave, preview }: SiteEditorProps) {
  const [state, dispatch] = useReducer(reduce, null, () => initialState(site, preview));
  const idPrefix = useId();
  const changed = changedOf(state);
  const counts = changedCountByTab(changed);

  async function save(): Promise<void> {
    dispatch({ type: "save-started" });
    const result = await onSave(updateOf(state.form, state.saveNumber));
    dispatch(
      result.kind === "saved" ? { type: "saved", site: result.site } : { type: "not-saved" },
    );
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
      />
      <TabBar
        items={TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          count: counts.get(tab.id) ?? 0,
        }))}
        selected={state.tab}
        idPrefix={idPrefix}
        label="사이트 설정"
        onSelect={(tab) => {
          dispatch({ type: "select-tab", tab });
        }}
      />
      <div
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
          locked={state.saving}
          onEdit={(patch) => {
            dispatch({ type: "edit", patch });
          }}
        />
      </div>
      {changed.size === 0 ? null : (
        <SaveBar
          changedCount={changed.size}
          saving={state.saving}
          onRevert={() => {
            dispatch({ type: "revert" });
          }}
          onSave={() => {
            void save();
          }}
        />
      )}
    </div>
  );
}
