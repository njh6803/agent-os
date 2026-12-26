// 사이트 하나를 고치거나 새로 등록하는 화면(portal-admin 티켓 07·08·09). 머리, 탭 줄, 고른 탭의 칸, 저장 띠를 한데 엮는다. 양식의
// 상태와 그것을 바꾸는 규칙은 `lib/site-form/state.ts` 가 들고, 이 부품은 그것을 화면에 잇고 "저장"(등록이면 "등록")을 누르면 받은
// 처리기(`onSave`, `onRegister`)로 요청을 일으킨다. 서버에 직접 묻지 않는다(층 규칙). 서버가 돌려준 사이트로 양식을 다시 채우는 것은
// `saved` 행동이다.
//
// 등록(`registering`)과 고치기는 같은 양식을 쓰고 갈리는 곳만 다르다. 등록에는 이름 칸을 쓸 수 있고, 저장 띠가 처음부터 서며, 머리가
// 사이트 머리(`SiteHeader`) 대신 새 사이트 머리(`NewSiteHeader`)이고, 새로 불러올 사이트도 지울 사이트도 없다. 고치는 화면의 더 보기
// 메뉴에는 "사이트 지우기"가 있고, 누르면 확인 창(`DeleteDialog`)이 열린다. 지우는 요청은 받은 처리기(`onDelete`)로 일으키고 이 화면이
// 읽은 저장 번호를 싣는다. 바뀐 칸이 있어도 지울 수 있다.
//
// 저장해 둔 사이트가 익명으로도 받던 것을 로그인만 받게 바꾸면, 저장 앞에 확인 창(`LoginOnlyDialog`)이 한 번 묻는다(portal-login-admin
// 티켓 10). 등록에는 영향을 받을 익명 사용자가 없어 묻지 않는다.
//
// 양식 옆에 미리보기가 붙는다(티켓 11). 넓은 폭에서는 양식을 스크롤해도 화면에 붙은 칸이고, 좁은 폭에서는 칸이 없고 머리의 "미리보기"
// 단추가 같은 미리보기를 창으로 연다. 보는 상태와 밝기 단추의 값은 이 부품이 쥐어 둘이 같은 값을 본다. 저장 요청도 서버 읽기도
// 미리보기와 무관하다.
//
// 위젯 테스트 페이지가 이 사이트를 열지 않으면(티켓 16) 머리 아래, 탭 줄 위에 경고 알림이 서서 까닭과 고치는 법을 적고 "위젯 설정은 그대로
// 쓰인다"고 말한다. 그 사이트에서는 머리의 "위젯 테스트 페이지에서 열기"가 서지 않는다. 열리는지 확인하지 못했으면 열기가 서고 알림은
// 두지 않는다. 열림은 양식의 값이 아니라 서버가 돌려준 사이트(`site`)의 읽기 전용 값이라 저장 요청에 싣지 않는다.
//
// 이 화면은 처음 받은 사이트(`site`)로 양식을 세우고 그 뒤 prop 이 바뀌어도 양식을 다시 세우지 않는다. 저장이 되면 읽어 둔 값이
// 서버가 돌려준 값으로 바뀌어 prop 도 바뀌지만, 양식은 이미 같은 값으로 다시 채워져 있다. 다른 계정이 먼저 고쳐서 새로 불러올 때는
// 쓰는 쪽(`SitePage`)이 이 부품을 새로 세운다.
//
// 저장이 되지 못했을 때(거절, 저장 번호가 다름, 요청 실패, 로그인이 끝남) 양식은 그대로이고 칸이 풀린다. 그 까닭은 저장 띠의 글과 칸
// 아래의 오류로 보인다. 거절이면 첫 오류가 든 탭이 골라지고 그 칸에 포커스가 간다. 바뀐 칸이 있는 채로 다른 곳으로 가는 링크를
// 누르면 확인 창이 한 번 묻는다. 탭을 바꾸는 것은 떠나는 것이 아니라 묻지 않는다.
import { Alert } from "@agent-os/ui";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import type { DeleteResult, SaveResult } from "../../api/site";
import { useLeaveGuard } from "../../hooks/leaveGuard";
import { useUnsavedHold } from "../../hooks/unsaved";
import { fieldAddressProblem } from "../../lib/site-form/address";
import {
  createOf,
  isSwitchToLoginOnly,
  updateOf,
  type LoginServerChoices,
  type Site,
  type SiteCreate,
  type SiteUpdate,
  type TextKey,
} from "../../lib/site-form/form";
import { closedReasonsOf, isClosed } from "../../lib/openness";
import { portalOpenLink, widgetNameOf } from "../../lib/site-form/header";
import { chooseBrightness, chooseState, followMode, initialView } from "../../lib/preview/view";
import { changedCountByTab, TABS } from "../../lib/site-form/layout";
import {
  changedOf,
  initialNewState,
  initialState,
  reduce,
  rejectedOf,
  type EditorKind,
  type EditorState,
  type NotSaved,
  type StartPreview,
} from "../../lib/site-form/state";
import {
  errorCount,
  errorCountByTab,
  visibleErrors,
  type FocusTarget,
} from "../../lib/site-form/violations";
import { ClosedReasons } from "../molecules/ClosedReasons";
import { SaveBar } from "../molecules/SaveBar";
import { panelId, tabId, TabBar } from "../molecules/TabBar";
import { DeleteDialog } from "./DeleteDialog";
import { LeaveDialog } from "./LeaveDialog";
import { LoginOnlyDialog } from "./LoginOnlyDialog";
import { NewSiteHeader } from "./NewSiteHeader";
import { PreviewDialog } from "./PreviewDialog";
import { PreviewPanel, type PreviewPanelProps } from "./PreviewPanel";
import { SiteHeader } from "./SiteHeader";
import { SitePanels } from "./SitePanels";

interface EditorCommon {
  /** 로그인 서버 칸이 고를 수 있는 것. */
  readonly loginServers: LoginServerChoices;
  /** 처음 상태를 고쳐 그린다. 화면(pages)은 쓰지 않는다. 사진에 고른 탭이나 바뀐 모양을 남기려는 스토리가 쓴다. */
  readonly preview?: StartPreview;
}

/** 이미 등록한 사이트를 고친다. */
interface EditingProps extends EditorCommon {
  readonly registering?: false;
  readonly site: Site;
  /** 위젯 테스트 페이지의 주소. 서버에서 그릴 때처럼 아직 모르면 null. */
  readonly portalLink: string | null;
  readonly onSave: (body: SiteUpdate) => Promise<SaveResult>;
  /**
   * 다른 계정이 먼저 고쳐 새로 불러온다. 이 화면의 바뀜은 사라진다. 읽는 일이 끝날 때까지 기다린다. 기다리는 동안 이 화면은 칸과
   * 단추를 막아, 읽는 사이에 고친 값이 읽기가 끝나며 조용히 사라지지도, 읽기가 겹치지도 않게 한다. 읽지 못해도 끝나고 그때 풀린다.
   */
  readonly onReload: () => Promise<void>;
  /**
   * 사이트를 지운다. 이 화면이 읽은 저장 번호를 받은 대로 싣는다. 지워지면 쓰는 쪽(`SitePage`)이 사이트 목록으로 보낸다. 바뀐 칸이
   * 있어도 지울 수 있다.
   */
  readonly onDelete: (saveNumber: string) => Promise<DeleteResult>;
}

/** 새 사이트를 등록한다. 처음 값이 든 양식이 서고 저장 띠가 처음부터 보인다. */
interface RegisteringProps extends EditorCommon {
  readonly registering: true;
  /** 등록을 보낸다. 되면 쓰는 쪽(`NewSitePage`)이 그 사이트의 화면으로 보낸다. */
  readonly onRegister: (body: SiteCreate) => Promise<SaveResult>;
}

type SiteEditorProps = EditingProps | RegisteringProps;

function startOf(props: SiteEditorProps): EditorState {
  return props.registering === true
    ? initialNewState(props.preview)
    : initialState(props.site, props.preview);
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

export function SiteEditor(props: SiteEditorProps) {
  const kind: EditorKind = props.registering === true ? "register" : "edit";
  const registering = kind === "register";
  const [state, dispatch] = useReducer(reduce, null, () => startOf(props));
  const [reloading, setReloading] = useState(false);
  // 미리보기가 쥐는 값. 넓은 폭의 칸과 좁은 폭의 창이 같은 값을 본다. 양식의 처음 밝기가 바뀌었으면 그리기 전에 밝기 단추를 그
  // 값으로 옮긴다(그리는 중에 상태를 바꾸면 React 가 바로 다시 그린다).
  const [view, setView] = useState(() => initialView(state.form.mode));
  const followed = followMode(view, state.form.mode);
  if (followed !== view) {
    setView(followed);
  }
  const [previewOpen, setPreviewOpen] = useState(false);
  // 사이트를 지울지 묻는 확인 창이 열려 있다. 지우는 요청이 도는 중인지는 그 창이 쥔다.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // 로그인만 받게 바꿔 저장할지 묻는 확인 창이 열려 있다.
  const [confirmingLoginOnly, setConfirmingLoginOnly] = useState(false);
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
  // 등록하는 중에는 바뀐 칸이 없어도 저장 띠가 서 있다. 등록은 바뀐 것이 없어도 누르는 것이다(처음 값이 곧 보낼 값이다).
  const showBar = registering || changed.size > 0;

  async function save(): Promise<void> {
    dispatch({ type: "save-started" });
    const result =
      props.registering === true
        ? await props.onRegister(createOf(state.form))
        : await props.onSave(updateOf(state.form, state.saveNumber));
    dispatch(
      result.kind === "saved"
        ? { type: "saved", site: result.site }
        : { type: "not-saved", outcome: notSavedOf(result) },
    );
  }

  function pressSave(): void {
    if (!registering && isSwitchToLoginOnly(state.saved, state.form)) {
      setConfirmingLoginOnly(true);
      return;
    }
    void save();
  }

  async function reload(): Promise<void> {
    // 등록에는 새로 불러올 사이트가 없다(저장 번호가 다르다는 답이 오지 않는다).
    if (reloading || props.registering === true) {
      return;
    }
    setReloading(true);
    try {
      await props.onReload();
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

  // 위젯 테스트 페이지가 이 사이트를 열지 않는다는 알림(티켓 16). 서버가 저장할 때마다 돌려주는 사이트(`props.site`)의 열림을 읽어, 저장한
  // 직후의 화면이 방금 저장한 값의 판정을 보인다. 저장하지 않은 바뀜은 판정에 들지 않는다.
  const closed = props.registering !== true && isClosed(props.site);
  // "열기"는 마지막으로 저장한 값을 보인다. 저장하지 않은 바뀜이 있어도 이 주소는 그 바뀜을 싣지 않는다. 위젯 테스트 페이지가 열지 않는
  // 사이트에서는 열어도 그 사이트를 고를 수 없어 서지 않는다. 열리는지 확인하지 못한 사이트에는 선다.
  const openLink =
    props.registering !== true && state.saved.portal_enabled && !closed
      ? portalOpenLink(props.portalLink, props.site.name)
      : null;
  const openPreview = () => {
    setPreviewOpen(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {props.registering === true ? (
        <NewSiteHeader onPreview={openPreview} />
      ) : (
        <SiteHeader
          name={props.site.name}
          widgetName={widgetNameOf(state.saved.heading, state.saved.agent)}
          changedAt={state.lastChangedAt}
          changedBy={state.lastChangedBy}
          openLink={openLink}
          justSaved={state.justSaved}
          onPreview={openPreview}
          onDelete={() => {
            setConfirmingDelete(true);
          }}
        />
      )}
      {props.registering !== true && closed ? (
        <Alert tone="warning" title="위젯 테스트 페이지가 이 사이트를 열지 않는다">
          <ClosedReasons
            reasons={closedReasonsOf(props.site)}
            issuer={props.site.issuer}
            place="site"
          />{" "}
          위젯 설정은 그대로 쓰인다.
        </Alert>
      ) : null}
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
              kind={kind}
              form={state.form}
              changed={changed}
              locked={state.saving || reloading}
              errors={errors}
              loginServers={props.loginServers}
              fillNote={state.fillNote}
              onEdit={(patch) => {
                dispatch({ type: "edit", patch, loginServers: props.loginServers });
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
          kind={kind}
          changedCount={changed.size}
          errorCount={errorCount(errors)}
          notice={state.notice}
          saving={state.saving}
          reloading={reloading}
          onRevert={() => {
            dispatch({ type: "revert" });
          }}
          onSave={pressSave}
          onReload={() => {
            void reload();
          }}
        />
      ) : null}
      {guard.asking ? (
        <LeaveDialog changedCount={changed.size} onStay={guard.stay} onLeave={guard.leave} />
      ) : null}
      {confirmingLoginOnly ? (
        <LoginOnlyDialog
          onCancel={() => {
            setConfirmingLoginOnly(false);
          }}
          onSave={() => {
            setConfirmingLoginOnly(false);
            void save();
          }}
        />
      ) : null}
      {confirmingDelete && props.registering !== true ? (
        <DeleteDialog
          name={props.site.name}
          onDelete={() => props.onDelete(state.saveNumber)}
          onCancel={() => {
            setConfirmingDelete(false);
          }}
        />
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
