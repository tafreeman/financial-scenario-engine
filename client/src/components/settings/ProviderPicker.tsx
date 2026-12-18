import { Server } from "lucide-react";
import { PROVIDER_PANELS, type LlmProvider } from "../provider-config";

/** Selected-state ring for a provider button; steel when unselected. */
const providerButtonClass = (selected: boolean, selectedClass: string) =>
  `p-3 rounded-lg border-2 text-left transition-colors ${
    selected ? selectedClass : "border-steel-200 hover:border-steel-300"
  }`;

interface ProviderPickerProps {
  provider: LlmProvider;
  onSelect: (provider: LlmProvider) => void;
}

/** The three provider buttons at the top of Settings. */
export default function ProviderPicker({ provider, onSelect }: ProviderPickerProps) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Server size={16} className="text-navy-700" />
        <h2 className="text-sm font-semibold text-navy-800">LLM Provider</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => onSelect("github")}
          className={providerButtonClass(provider === "github", "border-navy-700 bg-navy-50")}
        >
          <p className="text-sm font-semibold text-navy-800">{PROVIDER_PANELS.github.label}</p>
          <p className="text-[10px] text-steel-500 mt-0.5">Cloud API — needs a PAT, GITHUB_TOKEN or gh login</p>
          <p className="text-[10px] text-amber-600 mt-0.5">Anonymized context sent to cloud</p>
        </button>
        <button
          onClick={() => onSelect("ollama")}
          className={providerButtonClass(provider === "ollama", "border-emerald-500 bg-emerald-50")}
        >
          <p className="text-sm font-semibold text-navy-800">{PROVIDER_PANELS.ollama.label}</p>
          <p className="text-[10px] text-steel-500 mt-0.5">Local while the endpoint is localhost</p>
          <p className="text-[10px] text-emerald-600 mt-0.5">✓ Inference stays local on the default endpoint</p>
        </button>
        <button
          onClick={() => onSelect("openrouter")}
          className={providerButtonClass(provider === "openrouter", "border-navy-700 bg-navy-50")}
        >
          <p className="text-sm font-semibold text-navy-800">{PROVIDER_PANELS.openrouter.label}</p>
          <p className="text-[10px] text-steel-500 mt-0.5">Cloud API — requires an API key</p>
          <p className="text-[10px] text-amber-600 mt-0.5">Anonymized context sent to cloud</p>
        </button>
      </div>
    </div>
  );
}
