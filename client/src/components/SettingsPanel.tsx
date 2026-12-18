import { useState, useEffect } from "react";
import { Save, CheckCircle, XCircle, Link } from "lucide-react";
import { api, type ModelInfo } from "../api";
import {
  DEFAULT_LLM_PROVIDER,
  PROVIDER_PANELS,
  buildConfigUpdates,
  isLlmProvider,
  type ProviderFieldValues,
} from "./provider-config";
import ApiTokenCard from "./settings/ApiTokenCard";
import GithubSettings from "./settings/GithubSettings";
import OllamaSettings from "./settings/OllamaSettings";
import OpenRouterSettings from "./settings/OpenRouterSettings";
import PrivacySection from "./settings/PrivacySection";
import ProviderPicker from "./settings/ProviderPicker";
import SamplingFields from "./settings/SamplingFields";
import type { SetField } from "./settings/types";

/** Field values shown until GET /api/config answers: every provider's defaults. */
const INITIAL_FIELDS: ProviderFieldValues = {
  // Matches the server-side default in server/db.ts / server/ai.ts — GitHub
  // Models retires 2026-07-30, so a fresh install must not land on it.
  llmProvider: DEFAULT_LLM_PROVIDER,
  model: PROVIDER_PANELS.github.defaultModel,
  endpoint: PROVIDER_PANELS.github.defaultEndpoint,
  ollamaModel: PROVIDER_PANELS.ollama.defaultModel,
  ollamaEndpoint: PROVIDER_PANELS.ollama.defaultEndpoint,
  openrouterModel: PROVIDER_PANELS.openrouter.defaultModel,
  openrouterEndpoint: PROVIDER_PANELS.openrouter.defaultEndpoint,
  temperature: "0.2",
  maxTokens: "2000",
  githubPat: "",
  openrouterApiKey: "",
};

/**
 * Settings tab. This component owns the state, loading and Save/Test; each
 * provider's cards live in ./settings/, and the provider → config-key mapping
 * lives in ./provider-config.ts.
 */
export default function SettingsPanel() {
  const [config, setConfig] = useState<Record<string, string>>({});
  // Every editable field in one object: Save writes all providers' values at
  // once (see buildConfigUpdates), so they share one piece of state.
  const [fields, setFields] = useState<ProviderFieldValues>(INITIAL_FIELDS);
  const [apiToken, setApiToken] = useState(
    // Pre-fill from localStorage so the field shows the current stored value.
    () => { try { return localStorage.getItem("app_api_token") ?? ""; } catch { return ""; } }
  );
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelSource, setModelSource] = useState<"catalog" | "fallback" | "">("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const setField: SetField = (key, value) => setFields((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    api.getConfig().then((c) => {
      setConfig(c);
      setFields((f) => ({
        ...f,
        // Narrow the stored value: anything the server wouldn't accept falls
        // back to the default rather than rendering an empty provider panel.
        llmProvider: isLlmProvider(c.llm_provider) ? c.llm_provider : DEFAULT_LLM_PROVIDER,
        model: c.model || PROVIDER_PANELS.github.defaultModel,
        endpoint: c.endpoint || PROVIDER_PANELS.github.defaultEndpoint,
        ollamaModel: c.ollama_model || PROVIDER_PANELS.ollama.defaultModel,
        ollamaEndpoint: c.ollama_endpoint || PROVIDER_PANELS.ollama.defaultEndpoint,
        openrouterModel: c.openrouter_model || PROVIDER_PANELS.openrouter.defaultModel,
        openrouterEndpoint: c.openrouter_endpoint || PROVIDER_PANELS.openrouter.defaultEndpoint,
        temperature: c.temperature || "0.2",
        maxTokens: c.max_tokens || "2000",
      }));
    });
    // Populate the model picker from the live GitHub Models catalog (server
    // degrades to a curated fallback when the catalog is unreachable, so this
    // resolves to a usable list even offline / before a token is configured).
    api
      .getModels()
      .then((r) => {
        setModels(r.models);
        setModelSource(r.source);
      })
      .catch(() => setModelSource("fallback"));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);

    // Persist the API token to localStorage so all subsequent requests include
    // the x-app-token header (see client/src/api.ts getApiToken).
    // This must happen BEFORE api.updateConfig() because that call itself
    // requires the token to be present in the header.
    if (apiToken.trim()) {
      try { localStorage.setItem("app_api_token", apiToken.trim()); } catch { /* ignore */ }
    }

    // Provider → config-key mapping lives in provider-config.ts so it is
    // covered by a unit test; see __tests__/provider-config.test.ts.
    await api.updateConfig(buildConfigUpdates(fields));
    setSaving(false);
    setSaved(true);
    // Clear both secret inputs: the value is stored server-side now and only
    // ever comes back masked, so leaving it in the box would be misleading.
    setFields((f) => ({ ...f, githubPat: "", openrouterApiKey: "" }));
    // Refresh config display
    api.getConfig().then(setConfig);
    setTimeout(() => setSaved(false), 3000);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await api.runScenarioV3("What is the current burn rate?");
      if (result.error) {
        setTestResult({ ok: false, message: result.error });
      } else if (result.content) {
        setTestResult({ ok: true, message: `Connected to ${result.model}` });
      }
    } catch (e: unknown) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  };

  // Temperature and Max Tokens sit at the end of every provider's model card.
  const sampling = (
    <SamplingFields temperature={fields.temperature} maxTokens={fields.maxTokens} setField={setField} />
  );

  return (
    <div className="max-w-2xl space-y-6">
      <ProviderPicker provider={fields.llmProvider} onSelect={(p) => setField("llmProvider", p)} />

      {fields.llmProvider === "github" && (
        <GithubSettings
          config={config} fields={fields} setField={setField}
          models={models} modelSource={modelSource}
        >
          {sampling}
        </GithubSettings>
      )}
      {fields.llmProvider === "openrouter" && (
        <OpenRouterSettings config={config} fields={fields} setField={setField}>
          {sampling}
        </OpenRouterSettings>
      )}
      {fields.llmProvider === "ollama" && (
        <OllamaSettings fields={fields} setField={setField}>
          {sampling}
        </OllamaSettings>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
          <Save size={14} />
          {saving ? "Saving..." : "Save Settings"}
        </button>
        <button onClick={handleTest} disabled={testing} className="btn-secondary flex items-center gap-2 text-sm">
          <Link size={14} />
          {testing ? "Testing..." : "Test Connection"}
        </button>
        {saved && (
          <span className="text-xs text-emerald-600 flex items-center gap-1">
            <CheckCircle size={14} /> Saved
          </span>
        )}
      </div>

      {testResult && (
        <div className={`card p-4 flex items-start gap-3 ${testResult.ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
          {testResult.ok
            ? <CheckCircle size={18} className="text-emerald-600 mt-0.5 flex-shrink-0" />
            : <XCircle size={18} className="text-red-600 mt-0.5 flex-shrink-0" />}
          <div>
            <p className={`text-sm font-medium ${testResult.ok ? "text-emerald-800" : "text-red-800"}`}>
              {testResult.ok ? "Connection Successful" : "Connection Failed"}
            </p>
            <p className="text-xs mt-0.5 text-steel-500 break-all">{testResult.message}</p>
          </div>
        </div>
      )}

      <ApiTokenCard value={apiToken} onChange={setApiToken} />

      <PrivacySection provider={fields.llmProvider} />
    </div>
  );
}
