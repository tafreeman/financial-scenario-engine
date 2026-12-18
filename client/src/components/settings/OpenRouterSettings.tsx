import type { ReactNode } from "react";
import { CheckCircle, Key } from "lucide-react";
import { PROVIDER_PANELS, type ProviderFieldValues } from "../provider-config";
import ModelCard from "./ModelCard";
import type { SetField } from "./types";

interface OpenRouterSettingsProps {
  config: Record<string, string>;
  fields: ProviderFieldValues;
  setField: SetField;
  /** Shared fields rendered at the end of the model card. */
  children: ReactNode;
}

/**
 * The generic OpenAI-compatible provider (named "openrouter" in config): the
 * API key card, then the model card with free-text model and endpoint fields.
 */
export default function OpenRouterSettings({
  config, fields, setField, children,
}: OpenRouterSettingsProps) {
  const { openrouterApiKey: openrouterKey, openrouterModel, openrouterEndpoint } = fields;
  return (
    <>
      {/* API key card. Mirrors the GitHub PAT card: the key is stored in the
          local SQLite DB, and GET /api/config only ever returns it masked
          (server/routes.ts). */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Key size={16} className="text-navy-700" />
          <h2 className="text-sm font-semibold text-navy-800">OpenRouter API Key</h2>
        </div>
        <p className="text-xs text-steel-500 mb-3">
          Create a key at{" "}
          <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer"
             className="text-navy-700 underline">
            openrouter.ai/keys
          </a>
          . The key is stored in the local SQLite database and only transmitted to the
          endpoint configured below over HTTPS.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            className="input-field flex-1 font-mono text-xs"
            placeholder={
              config.openrouter_api_key_masked
                ? `Current: ${config.openrouter_api_key_masked}`
                : "sk-or-v1-..."
            }
            value={openrouterKey}
            onChange={(e) => setField("openrouterApiKey", e.target.value)}
          />
        </div>
        {config.openrouter_api_key_masked && (
          <p className="text-[10px] text-emerald-600 mt-1.5 flex items-center gap-1">
            <CheckCircle size={10} /> API key configured ({config.openrouter_api_key_masked})
          </p>
        )}
        {/* Unlike the GitHub PAT there is no token-source field to report on:
            resolveOpenRouterKey() falls back to the OPENROUTER_API_KEY env
            var, but GET /api/config does not expose whether that is set — so
            this says "stored", which is all the UI can actually attest to. */}
        {!config.openrouter_api_key_masked && !openrouterKey && (
          <p className="text-[10px] text-amber-600 mt-1.5">
            No API key stored. Paste one above, or set{" "}
            <code className="text-[10px] bg-steel-50 px-1 py-0.5 rounded">OPENROUTER_API_KEY</code>{" "}
            in the server environment.
          </p>
        )}
      </div>

      <ModelCard heading={PROVIDER_PANELS.openrouter.heading}>
        <div>
          <label className="text-xs font-medium text-steel-500 block mb-1">OpenRouter Model</label>
          {/* Free text, not a <select>: the /api/models catalog is the
              GitHub Models list, and OpenRouter exposes thousands of
              model ids. Browse them at openrouter.ai/models. */}
          <input
            className="input-field font-mono text-xs"
            value={openrouterModel}
            onChange={(e) => setField("openrouterModel", e.target.value)}
          />
          <p className="text-[10px] text-steel-500 mt-1">
            A <code className="bg-steel-50 px-1 rounded">:free</code> suffix means no-charge
            inference (rate-limited). Browse ids at{" "}
            <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer"
               className="text-navy-700 underline">
              openrouter.ai/models
            </a>.
          </p>
        </div>
        <div>
          <label className="text-xs font-medium text-steel-500 block mb-1">OpenRouter Endpoint</label>
          <input
            className="input-field font-mono text-xs"
            value={openrouterEndpoint}
            onChange={(e) => setField("openrouterEndpoint", e.target.value)}
          />
          <p className="text-[10px] text-steel-500 mt-1">
            Any OpenAI-compatible endpoint works here. Must be https, and the server
            rejects hosts that resolve to a loopback or private-range address.
          </p>
        </div>
        {children}
      </ModelCard>
    </>
  );
}
