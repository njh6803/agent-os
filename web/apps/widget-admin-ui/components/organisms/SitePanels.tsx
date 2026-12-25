// 사이트 화면의 칸들(portal-admin 티켓 07). 고른 탭의 칸만 그린다. 칸의 이름·꼴·도움말은 명세 "사이트 하나의 화면과 칸"의 표와 완성
// 화면(`mk-site.dc.html`)의 것이다. 값은 양식(`SiteForm`)에서 받고, 고치면 바뀐 부분(`patch`)만 `onEdit` 로 알린다. 서버에 묻지 않는다.
//
// "위젯 테스트 페이지에 담는다"를 끄면 발급자·신원 확인 방식·로그인 서버·보고서 링크 칸이 사라진다. 로그인 서버 칸은 신원 확인 방식이
// 로그인을 받지 않아도 사라진다(`hasLoginServerField`). 사라진 칸의 값은 양식이 그대로 들고 있다가 저장할 때 지워 보낸다(`updateOf`).
// 그래서 저장하기 전에 다시 켜면 칸에 지난 값이 그대로 남아 있고, 저장한 뒤에 다시 켜면 빈 칸이다.
import { TextField } from "@agent-os/ui";
import {
  ASSURANCE_CHOICES,
  EXAMPLE_QUESTIONS_STYLE_CHOICES,
  EXPIRY_NOTICE_STYLE_CHOICES,
  LOGIN_PROMPT_STYLE_CHOICES,
  LOGOUT_METHOD_CHOICES,
  MODE_CHOICES,
  NOTICE_FULL_STYLE_CHOICES,
  THEME_CHOICES,
} from "../../lib/site-form/choices";
import {
  EXAMPLE_QUESTIONS_MAX_COUNT,
  hasLoginServerField,
  textPatch,
  URL_KEYS,
  type FieldKey,
  type LoginServerChoices,
  type SiteForm,
  type TextKey,
} from "../../lib/site-form/form";
import { HELP, withUrlHelp } from "../../lib/site-form/help";
import type { TabId } from "../../lib/site-form/layout";
import type { EditorKind } from "../../lib/site-form/state";
import type { FieldErrors } from "../../lib/site-form/violations";
import type { SketchKind } from "../atoms/ChoiceSketch";
import { CheckField } from "../molecules/CheckField";
import { ChoiceCards } from "../molecules/ChoiceCards";
import { ExampleQuestionsField } from "../molecules/ExampleQuestionsField";
import { LoginServerField } from "../molecules/LoginServerField";
import { RadioGroup } from "../molecules/RadioGroup";
import { SiteTextField } from "../molecules/SiteTextField";

interface SitePanelsProps {
  readonly tab: TabId;
  /**
   * `register`면 사이트를 등록하는 중이다. 사이트 이름 칸을 쓸 수 있고 고지 전문의 도움말이 처음 값을 말한다. `edit`이면 이름은
   * 읽기만 하는 칸이다(등록한 뒤에는 고치지 못한다).
   */
  readonly kind: EditorKind;
  readonly form: SiteForm;
  readonly changed: ReadonlySet<FieldKey>;
  /** 저장을 보내는 동안이다. 칸의 값이 바뀌지 않는다. */
  readonly locked: boolean;
  /** 칸 아래에 보이는 오류. */
  readonly errors: FieldErrors;
  /** 로그인 서버 칸이 고를 수 있는 것. */
  readonly loginServers: LoginServerChoices;
  readonly onEdit: (patch: Partial<SiteForm>) => void;
  /** 주소인 칸을 떠났다. 형식을 보는 때다. */
  readonly onAddressBlur: (field: TextKey, value: string) => void;
}

// 고르기 카드마다 그리는 도식 그림. 선택지의 값에서 그림의 이름을 찾는다.
const SKETCH = {
  example: { list: "example-list", pills: "example-pills", band: "example-band" },
  login: {
    card: "login-card",
    input_button: "login-input-button",
    intro_button: "login-intro-button",
  },
  expiry: { card: "expiry-card", overlay: "expiry-overlay", banner: "expiry-banner" },
  notice: { inline: "notice-inline", overlay: "notice-overlay", card: "notice-card" },
} satisfies Record<string, Record<string, SketchKind>>;

export function SitePanels({
  tab,
  kind,
  form,
  changed,
  locked,
  errors,
  loginServers,
  onEdit,
  onAddressBlur,
}: SitePanelsProps) {
  const registering = kind === "register";
  const is = (field: FieldKey) => changed.has(field);
  const text = (field: TextKey, label: string, value: string, help?: string, rows?: number) => (
    <SiteTextField
      field={field}
      label={label}
      value={value}
      changed={is(field)}
      locked={locked}
      help={help}
      error={errors.fields.get(field) ?? null}
      rows={rows}
      onChange={(next) => {
        onEdit(textPatch(field, next));
      }}
      onBlur={
        URL_KEYS.includes(field)
          ? () => {
              onAddressBlur(field, value);
            }
          : undefined
      }
    />
  );

  switch (tab) {
    case "basic":
      return (
        <>
          {registering ? (
            text("name", "사이트 이름", form.name, HELP.siteNameNew)
          ) : (
            <TextField
              label="사이트 이름"
              value={form.name}
              disabled
              readOnly
              help={HELP.siteName}
            />
          )}
          {text("agent", "에이전트", form.agent, HELP.agent)}
        </>
      );
    case "text":
      return (
        <>
          {text("heading", "위젯의 이름", form.heading, HELP.heading)}
          {text("intro", "소개 한 줄", form.intro, HELP.intro)}
          {text("placeholder", "입력창 안내 문구", form.placeholder, HELP.placeholder)}
          <ExampleQuestionsField
            field="example_questions"
            label="예시 질문"
            values={form.example_questions}
            max={EXAMPLE_QUESTIONS_MAX_COUNT}
            changed={is("example_questions")}
            locked={locked}
            help={HELP.exampleQuestions}
            errors={errors.questions}
            onChange={(values) => {
              onEdit({ example_questions: values });
            }}
          />
          <ChoiceCards
            field="example_questions_style"
            legend="예시 질문의 모양"
            choices={EXAMPLE_QUESTIONS_STYLE_CHOICES}
            value={form.example_questions_style}
            changed={is("example_questions_style")}
            locked={locked}
            sketch={(value) => SKETCH.example[value]}
            onChange={(value) => {
              onEdit({ example_questions_style: value });
            }}
          />
          {text("contact_url", "문의 링크", form.contact_url, withUrlHelp(HELP.contactUrl))}
        </>
      );
    case "look":
      return (
        <>
          <RadioGroup
            field="theme"
            legend="색 테마"
            choices={THEME_CHOICES}
            value={form.theme}
            changed={is("theme")}
            locked={locked}
            sample={(value) => (
              <span
                aria-hidden="true"
                data-theme={value}
                className="mt-1 size-4 shrink-0 rounded-full bg-primary"
              />
            )}
            onChange={(value) => {
              onEdit({ theme: value });
            }}
          />
          <RadioGroup
            field="mode"
            legend="처음 밝기"
            choices={MODE_CHOICES}
            value={form.mode}
            changed={is("mode")}
            locked={locked}
            onChange={(value) => {
              onEdit({ mode: value });
            }}
          />
          <CheckField
            field="hide_mode_switch"
            label="위젯에서 밝기 스위치를 숨긴다"
            checked={form.hide_mode_switch}
            changed={is("hide_mode_switch")}
            locked={locked}
            help={HELP.hideModeSwitch}
            onChange={(checked) => {
              onEdit({ hide_mode_switch: checked });
            }}
          />
        </>
      );
    case "login":
      return (
        <>
          <p className="text-body text-text-muted">{HELP.loginTab}</p>
          {text("login_url", "로그인 주소", form.login_url, withUrlHelp(null))}
          {text("login_label", "로그인 단추의 문구", form.login_label, HELP.loginLabel)}
          {text("logout_url", "로그아웃 주소", form.logout_url, withUrlHelp(null))}
          <RadioGroup
            field="logout_method"
            legend="로그아웃을 부르는 방법"
            choices={LOGOUT_METHOD_CHOICES}
            value={form.logout_method}
            changed={is("logout_method")}
            locked={locked}
            onChange={(value) => {
              onEdit({ logout_method: value });
            }}
          />
          <ChoiceCards
            field="login_prompt_style"
            legend="로그인 전 모양"
            help={HELP.loginPromptStyle}
            choices={LOGIN_PROMPT_STYLE_CHOICES}
            value={form.login_prompt_style}
            changed={is("login_prompt_style")}
            locked={locked}
            sketch={(value) => SKETCH.login[value]}
            onChange={(value) => {
              onEdit({ login_prompt_style: value });
            }}
          />
          <ChoiceCards
            field="expiry_notice_style"
            legend="로그인 시간이 끝났을 때 알림의 모양"
            choices={EXPIRY_NOTICE_STYLE_CHOICES}
            value={form.expiry_notice_style}
            changed={is("expiry_notice_style")}
            locked={locked}
            sketch={(value) => SKETCH.expiry[value]}
            onChange={(value) => {
              onEdit({ expiry_notice_style: value });
            }}
          />
        </>
      );
    case "notice":
      return (
        <>
          {text("notice_summary", "고지의 짧은 줄", form.notice_summary, HELP.noticeSummary)}
          {text(
            "notice_full",
            "고지 전문",
            form.notice_full,
            registering ? HELP.noticeFullNew : HELP.noticeFull,
            6,
          )}
          <ChoiceCards
            field="notice_full_style"
            legend="고지 전문을 보이는 법"
            choices={NOTICE_FULL_STYLE_CHOICES}
            value={form.notice_full_style}
            changed={is("notice_full_style")}
            locked={locked}
            sketch={(value) => SKETCH.notice[value]}
            onChange={(value) => {
              onEdit({ notice_full_style: value });
            }}
          />
        </>
      );
    case "window":
      return <>{text("tab_title", "탭 제목", form.tab_title, HELP.tabTitle)}</>;
    case "portal":
      return (
        <>
          <CheckField
            field="portal_enabled"
            label="위젯 테스트 페이지에 담는다"
            checked={form.portal_enabled}
            changed={is("portal_enabled")}
            locked={locked}
            onChange={(checked) => {
              onEdit({ portal_enabled: checked });
            }}
          />
          {form.portal_enabled ? (
            <>
              {text("issuer", "발급자", form.issuer, HELP.issuer)}
              <RadioGroup
                field="assurance"
                legend="신원 확인 방식"
                choices={ASSURANCE_CHOICES}
                value={form.assurance}
                changed={is("assurance")}
                locked={locked}
                error={errors.fields.get("assurance") ?? null}
                onChange={(value) => {
                  onEdit({ assurance: value });
                }}
              />
              {hasLoginServerField(form) ? (
                <LoginServerField
                  choices={loginServers}
                  value={form.login_server}
                  changed={is("login_server")}
                  locked={locked}
                  error={errors.fields.get("login_server") ?? null}
                  onChange={(value) => {
                    onEdit({ login_server: value });
                  }}
                />
              ) : null}
              {text("report_url", "보고서 링크", form.report_url, withUrlHelp(null))}
            </>
          ) : null}
        </>
      );
  }
}
