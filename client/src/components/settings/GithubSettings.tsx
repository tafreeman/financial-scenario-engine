import type { ReactNode } from "react";
import { CheckCircle, Key } from "lucide-react";
import type { ModelInfo } from "../../api";
import { PROVIDER_PANELS, type ProviderFieldValues } from "../provider-config";
import ModelCard from "./ModelCard";
import type { SetField } from "./types";

/** Default model highlighted in the picker. Matches the DB seed in server/db.ts. */
const RECOMMENDED_MODEL = "openai/gpt-4.1";

interface GithubSettingsProps {
  config: Record<string, string>;
  fields: ProviderFieldValues;
  setField: SetField;
  models: ModelInfo[];
  modelSource: "catalog" | "fallback" | "";
  /** Shared fields rendered at the end of the model card. */
  children: ReactNode;
}

/** GitHub Models: the PAT card, then the model card with the live catalog picker. */
export default function GithubSettings({
  config, fields, setField, models, modelSource, children,
}: GithubSettingsProps) {
  const { githubPat: pat, model, endpoint } = fields;
  return (
    <>
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Key size={16} className="text-navy-700" />
          <h2 className="text-sm font-semibold text-navy-800">GitHub Personal Access Token</h2>
        </div>
        <p className="text-xs text-steel-500 mb-3">
          Create a fine-grained PAT at{" "}
          <a href="https://github.com/settings/tokens?type=beta" target="_blank" rel="noreferrer"
             className="text-navy-700 underline">
            github.com/settings/tokens
          </a>{" "}
          with <code className="text-[10px] bg-steel-50 px-1 py-0.5 rounded">models:read</code> permission.
          The token is stored in the local SQLite database and sent over HTTPS to the configured endpoint.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            className="input-field flex-1 font-mono text-xs"
            placeholder={config.github_pat_masked ? `Current: ${config.github_pat_masked}` : "github_pat_..."}
            value={pat}
            onChange={(e) => setField("githubPat", e.target.value)}
          />
        </div>
        {config.github_pat_masked && (
          <p className="text-[10px] text-emerald-600 mt-1.5 flex items-center gap-1">
            <CheckCircle size={10} /> PAT configured ({config.github_pat_masked})
          </p>
        )}
        {/* No stored PAT: surface where the effective token actually comes from
            (env var or the local gh login) so the user isn't told "no PAT" when
            the GitHub provider will in fact work. github_token_source is set by
            GET /api/config and never contains the token itself. */}
        {!config.github_pat_masked && !pat && config.github_token_source === "env" && (
          <p className="text-[10px] text-emerald-600 mt-1.5 flex items-center gap-1">
            <CheckCircle size={10} /> Using GITHUB_TOKEN from the environment
          </p>
        )}
        {!config.github_pat_masked && !pat && config.github_token_source === "gh" && (
          <p className="text-[10px] text-emerald-600 mt-1.5 flex items-center gap-1">
            <CheckCircle size={10} /> Using your GitHub CLI login (gh auth token) — paste a PAT above to override
          </p>
        )}
        {!config.github_pat_masked &&
          !pat &&
          config.github_token_source !== "env" &&
          config.github_token_source !== "gh" && (
            <p className="text-[10px] text-amber-600 mt-1.5">
              No GitHub token found. Paste a PAT above, set GITHUB_TOKEN, or run{" "}
              <code className="text-[10px] bg-steel-50 px-1 py-0.5 rounded">gh auth login</code>.
            </p>
          )}
      </div>

      <ModelCard heading={PROVIDER_PANELS.github.heading}>
        <div>
          <label className="text-xs font-medium text-steel-500 block mb-1">Model</label>
          <select className="input-field" value={model} onChange={(e) => setField("model", e.target.value)}>
            {/* Keep the current value selectable even if the live catalog
                omits it (a custom entry, or a model GitHub has since removed). */}
            {model && !models.some((m) => m.id === model) && (
              <option value={model}>{model} (current)</option>
            )}
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === RECOMMENDED_MODEL ? `${m.id} (recommended)` : m.id}
              </option>
            ))}
          </select>
          <p className="text-[10px] text-steel-500 mt-1">
            {modelSource === "catalog"
              ? `${models.length} models from the live GitHub Models catalog`
              : modelSource === "fallback"
                ? "Built-in fallback list — live catalog unavailable (check token/network)"
                : "Loading models…"}
          </p>
        </div>
        <div>
          <label className="text-xs font-medium text-steel-500 block mb-1">Endpoint</label>
          <input
            className="input-field font-mono text-xs"
            value={endpoint}
            onChange={(e) => setField("endpoint", e.target.value)}
          />
        </div>
        {children}
      </ModelCard>
    </>
  );
}
