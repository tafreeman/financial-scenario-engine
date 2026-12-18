import type { ReactNode } from "react";
import { PROVIDER_PANELS, type ProviderFieldValues } from "../provider-config";
import ModelCard from "./ModelCard";
import type { SetField } from "./types";

interface OllamaSettingsProps {
  fields: ProviderFieldValues;
  setField: SetField;
  /** Shared fields rendered at the end of the model card. */
  children: ReactNode;
}

/** Ollama needs no credential, so it renders only the model card. */
export default function OllamaSettings({ fields, setField, children }: OllamaSettingsProps) {
  const { ollamaModel, ollamaEndpoint } = fields;
  return (
    <ModelCard heading={PROVIDER_PANELS.ollama.heading}>
      <div>
        <label className="text-xs font-medium text-steel-500 block mb-1">Ollama Model</label>
        <select className="input-field" value={ollamaModel} onChange={(e) => setField("ollamaModel", e.target.value)}>
          <option value="llama3.2">llama3.2 (recommended, 3B)</option>
          <option value="llama3.1">llama3.1 (8B)</option>
          <option value="llama3.3">llama3.3 (70B, if available)</option>
          <option value="mistral">mistral (7B)</option>
          <option value="phi3">phi3 (3.8B, fast)</option>
          <option value="qwen2.5-coder">qwen2.5-coder (7B, code-focused)</option>
          <option value="deepseek-r1">deepseek-r1 (if available)</option>
        </select>
        <p className="text-[10px] text-steel-500 mt-1">
          Install models with: <code className="bg-steel-50 px-1 rounded">ollama pull {ollamaModel}</code>
        </p>
      </div>
      <div>
        <label className="text-xs font-medium text-steel-500 block mb-1">Ollama Endpoint</label>
        <input
          className="input-field font-mono text-xs"
          value={ollamaEndpoint}
          onChange={(e) => setField("ollamaEndpoint", e.target.value)}
        />
        <p className="text-[10px] text-steel-500 mt-1">
          Start Ollama with: <code className="bg-steel-50 px-1 rounded">ollama serve</code>
        </p>
      </div>
      {children}
    </ModelCard>
  );
}
