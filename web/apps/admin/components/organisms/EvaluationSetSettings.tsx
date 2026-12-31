// 평가 세트 화면의 설정(answer-eval 티켓 17·18, 그림 set-settings): 읽는 법의 칸과 판정 지시문. 고칠 수 있으면 이름과 함께 입력
// 칸이고, 아니면 읽기만 한다. 지시문을 비우면 제품의 기본 글을 쓰므로 그 글을 펴 볼 수 있다. 어느 글인지는 읽는 법이 있는지를
// 따른다(명세 "판정 모델을 부르는 법"). 응답의 모양은 제품이 지시문 뒤에 붙인다.

import { Button, TextField } from "@agent-os/ui";
import { useState } from "react";
import type { EvaluationSetSettings, EvaluationSetVersion } from "../../api/evaluations";
import { READING_FIELDS } from "./setFile";

type ReadingKey = (typeof READING_FIELDS)[number]["key"];

/** 도움말이 있는 칸. */
const HELP: Partial<Record<ReadingKey, string>> = {
  tool: "이 도구의 결과에서 문서를 읽는다.",
  source_line: "중괄호 안이 읽을 값이다. 제목과 갱신일만 검색 결과와 대 본다.",
};

const READING_USE = "문서 근거 검사가 검색 결과와 답의 출처 줄을 이대로 읽는다.";

const READING_NOTE = `${READING_USE} 도구나 스킬이 모양을 바꾸면 여기도 고친다.`;

const JUDGING_NOTE =
  "답을 어떻게 판정할지 판정 모델에게 알려 주는 글이다. 응답의 모양은 제품이 뒤에 붙인다. 비워 두면 제품에 든 기본 지시문을 쓴다.";

/** 읽는 법의 칸이 모두 비었는가. */
function isEmptyReading(settings: EvaluationSetSettings): boolean {
  return READING_FIELDS.every(({ key }) => settings.reading[key] === "");
}

export function SettingsView({ set }: { readonly set: EvaluationSetVersion }) {
  const { reading, judging_instructions: instructions } = set.settings;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="evaluation-set-reading" className="flex flex-col gap-3">
        <h2 id="evaluation-set-reading" className="text-body font-semibold">
          읽는 법
        </h2>
        <p className="text-body text-text-muted">{READING_USE}</p>
        {isEmptyReading(set.settings) ? (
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
          <>
            <p className="text-body text-text-muted">비어 있어 기본 지시문을 쓴다.</p>
            <DefaultInstructions set={set} settings={set.settings} />
          </>
        ) : (
          <p className="text-body whitespace-pre-wrap wrap-anywhere">{instructions}</p>
        )}
      </section>
    </div>
  );
}

interface SettingsFormProps {
  /** 제품의 기본 지시문을 든 판. */
  readonly set: EvaluationSetVersion;
  readonly name: string;
  readonly settings: EvaluationSetSettings;
  /** 저장이 가는 중이다. 이 동안 칸은 고치지 못한다. */
  readonly disabled: boolean;
  readonly onNameChange: (name: string) => void;
  readonly onSettingsChange: (settings: EvaluationSetSettings) => void;
}

export function SettingsForm({
  set,
  name,
  settings,
  disabled,
  onNameChange,
  onSettingsChange,
}: SettingsFormProps) {
  return (
    <div className="flex max-w-content flex-col gap-6">
      <TextField
        label="이름"
        value={name}
        maxLength={100}
        disabled={disabled}
        error={name.trim() === "" ? "이름을 적는다" : null}
        onChange={onNameChange}
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="text-body font-semibold">읽는 법</legend>
        <p className="text-small text-text-muted">{READING_NOTE}</p>
        {READING_FIELDS.map(({ key, label }) => (
          <TextField
            key={key}
            label={label}
            value={settings.reading[key]}
            disabled={disabled}
            help={HELP[key] ?? null}
            onChange={(value) => {
              onSettingsChange({ ...settings, reading: { ...settings.reading, [key]: value } });
            }}
          />
        ))}
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="text-body font-semibold">판정 지시문</legend>
        <p className="text-small text-text-muted">{JUDGING_NOTE}</p>
        <TextField
          label="판정 지시문"
          hideLabel
          optional
          variant="multi"
          rows={8}
          placeholder="비어 있어 기본 지시문을 쓴다."
          disabled={disabled}
          value={settings.judging_instructions}
          onChange={(value) => {
            onSettingsChange({ ...settings, judging_instructions: value });
          }}
        />
        <DefaultInstructions set={set} settings={settings} />
      </fieldset>
    </div>
  );
}

function DefaultInstructions({
  set,
  settings,
}: {
  readonly set: EvaluationSetVersion;
  readonly settings: EvaluationSetSettings;
}) {
  const [open, setOpen] = useState(false);
  const { with_reading: withReading, without_reading: withoutReading } = set.default_instructions;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button
          variant="secondary"
          aria-expanded={open}
          onClick={() => {
            setOpen((shown) => !shown);
          }}
        >
          {open ? "기본 지시문 닫기" : "기본 지시문 보기"}
        </Button>
      </div>
      {open ? (
        <p className="rounded-m border border-border p-3 text-body whitespace-pre-wrap wrap-anywhere">
          {isEmptyReading(settings) ? withoutReading : withReading}
        </p>
      ) : null}
    </div>
  );
}
