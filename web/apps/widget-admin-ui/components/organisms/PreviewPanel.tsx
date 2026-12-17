// 사이트 화면의 미리보기(portal-admin 티켓 11, 완성 화면 `mk-preview-states.dc.html`). 지금 양식의 값(저장하지 않은 값 포함)으로 위젯을
// 그리고, 위에 보는 상태 고르기와 밝기 단추가, 아래에 흐린 도움말이 선다. 질문을 보내지 않고 Agent OS 에도 위젯 관리 서버에도 묻지 않는다.
// 그리는 것은 위젯 앱이 쓰는 화면 부품(`@agent-os/widget-ui` 의 `WidgetScreen`) 그대로이고, 모양을 흉내 낸 부품은 짓지 않는다. 양식의
// 값을 화면 부품의 입력으로 옮기는 규칙은 `lib/preview/screen.ts` 가 든다.
//
// 보기만 하는 그림이라 감싼 요소 둘로 가린다. 바깥 요소가 그림의 역할(`role="img"`)과 이름을 들고, 위젯을 감싼 안쪽 요소에 `inert` 와
// `aria-hidden="true"` 를 함께 준다. 위젯 안의 단추와 입력창은 포커스를 받지 않고 눌러도 아무 일도 없으며, 화면 읽기 프로그램에는
// 이름 한 줄로 읽힌다. `aria-hidden` 만 주면 포커스가 위젯 안에 들고 접근성 검사가 위반을 낸다. 위젯의 틀은 대화 자리를 `<main>` 으로
// 그려서 가리지 않으면 이 화면의 `<main>` 과 겹친다. 위젯을 감싼 요소가 색 테마와 밝기와 밀도(보통)와 높이를 준다. 위젯의 틀이 자기
// 자리를 채우게 그려지기 때문이다. 밝기 단추는 이 요소의 밝기만 바꾼다.
//
// 상태(보는 상태와 밝기)는 쓰는 쪽이 쥔다. 넓은 폭의 칸과 좁은 폭의 전체 화면이 같은 값을 보기 때문이다. `placement` 가 `beside`
// 이면 칸 제목과 한 줄 안내가 서고(양식 옆의 칸, 넓은 폭), `dialog` 이면 제목은 창의 제목이 맡고 한 줄 안내만 선다(좁은 폭, 완성 화면
// `mk-site-m.dc.html`).
import { Icon } from "@agent-os/ui";
import { WidgetScreen } from "@agent-os/widget-ui";
import { useId } from "react";
import {
  PREVIEW_STATES,
  previewScreenOf,
  previewThemeOf,
  type PreviewStateKey,
} from "../../lib/preview/screen";
import type { PreviewView } from "../../lib/preview/view";
import type { SiteForm } from "../../lib/site-form/form";

export interface PreviewPanelProps {
  readonly form: SiteForm;
  readonly view: PreviewView;
  readonly onState: (state: PreviewStateKey) => void;
  readonly onBrightness: (brightness: "light" | "dark") => void;
  /** 선 자리. `beside` 는 양식 옆의 칸이라 칸의 제목과 안내를 그리고, `dialog` 는 창 안이라 창의 제목이 있어 그리지 않는다. */
  readonly placement: "beside" | "dialog";
}

const TOGGLE =
  "inline-flex h-control items-center gap-1 rounded-m border border-border px-3 text-body font-medium text-text hover:bg-bg-hover aria-pressed:bg-bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

/** 위젯을 그릴 자리. 위젯의 틀이 높이를 채우므로 높이를 준다. 좁은 창에서는 폭이 줄어든다. */
const WIDGET_BOX = { width: "100%", maxWidth: 320, height: 520 } as const;

export function PreviewPanel({ form, view, onState, onBrightness, placement }: PreviewPanelProps) {
  const titleId = useId();
  const stateId = useId();
  const titled = placement === "beside";
  const note = (
    <p className="text-small text-text-muted">저장하지 않은 값으로 그린다. 질문은 보내지 않는다.</p>
  );

  const body = (
    <>
      {titled ? (
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-body font-semibold">
            미리보기
          </h2>
          {note}
        </div>
      ) : (
        note
      )}
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <label htmlFor={stateId} className="text-small font-medium">
            보는 상태
          </label>
          <select
            id={stateId}
            value={view.state}
            onChange={(event) => {
              const picked = PREVIEW_STATES.find((state) => state.key === event.target.value);
              if (picked !== undefined) {
                onState(picked.key);
              }
            }}
            className="block h-control w-full rounded-m border border-border-control bg-bg-raised px-3 text-body text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {PREVIEW_STATES.map((state) => (
              <option key={state.key} value={state.key}>
                {state.label}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="미리보기 밝기" className="flex gap-1">
          <button
            type="button"
            aria-pressed={!view.dark}
            onClick={() => {
              onBrightness("light");
            }}
            className={TOGGLE}
          >
            {view.dark ? null : <Icon name="check" size="16" />}
            밝게
          </button>
          <button
            type="button"
            aria-pressed={view.dark}
            onClick={() => {
              onBrightness("dark");
            }}
            className={TOGGLE}
          >
            {view.dark ? <Icon name="check" size="16" /> : null}
            어둡게
          </button>
        </div>
      </div>
      <div
        role="img"
        aria-label="미리보기, 저장하지 않은 값으로 그린 위젯"
        className="flex justify-center rounded-l border border-border bg-bg px-2 py-6"
      >
        <div aria-hidden="true" inert style={WIDGET_BOX}>
          <div
            data-theme={previewThemeOf(form)}
            data-mode={view.dark ? "dark" : "light"}
            data-density="regular"
            className="h-full"
          >
            <WidgetScreen {...previewScreenOf(form, view)} />
          </div>
        </div>
      </div>
      <p className="text-small text-text-muted">
        미리보기 안은 스크롤할 수 없다. 긴 글의 나머지는 저장한 뒤 &quot;테스트&quot;에서 본다.
      </p>
    </>
  );

  return titled ? (
    <aside aria-labelledby={titleId} className="flex flex-col gap-3">
      {body}
    </aside>
  ) : (
    <div className="flex flex-col gap-3">{body}</div>
  );
}
