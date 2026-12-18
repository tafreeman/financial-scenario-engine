import type { SetField } from "./types";

interface SamplingFieldsProps {
  temperature: string;
  maxTokens: string;
  setField: SetField;
}

/** Temperature and Max Tokens, shown under every provider's model fields. */
export default function SamplingFields({ temperature, maxTokens, setField }: SamplingFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className="text-xs font-medium text-steel-500 block mb-1">
          Temperature ({temperature})
        </label>
        <input
          type="range"
          min="0" max="1" step="0.1"
          value={temperature}
          onChange={(e) => setField("temperature", e.target.value)}
          className="w-full"
        />
        <p className="text-[10px] text-steel-500">Applies to the AI Analyst only. Intent parsing and narration always use 0.</p>
      </div>
      <div>
        <label className="text-xs font-medium text-steel-500 block mb-1">Max Tokens</label>
        <input
          type="number"
          className="input-field"
          value={maxTokens}
          onChange={(e) => setField("maxTokens", e.target.value)}
        />
        <p className="text-[10px] text-steel-500">Applies to the AI Analyst only: the reply limit for each step.</p>
      </div>
    </div>
  );
}
