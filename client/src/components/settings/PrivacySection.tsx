import { Shield } from "lucide-react";
import type { LlmProvider } from "../provider-config";

/**
 * Security & Privacy: where data and credentials go. The first and last items
 * hold for every provider; the middle ones describe the selected provider's
 * data flow.
 */
export default function PrivacySection({ provider }: { provider: LlmProvider }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-3">
        <Shield size={16} className="text-navy-700" />
        <h2 className="text-sm font-semibold text-navy-800">Security & Privacy</h2>
      </div>
      <ul className="space-y-2 text-xs text-steel-500">
        <li className="flex items-start gap-2">
          <span className="text-emerald-500 mt-0.5">●</span>
          All data stored locally in <code className="bg-steel-50 px-1 rounded">data/finimpact.db</code> (SQLite)
        </li>
        {provider === "ollama" && (
          <>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              <strong>Ollama mode: no data leaves your machine while the endpoint is localhost.</strong> A remote Ollama endpoint receives the same data as a cloud provider.
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              Suitable for restricted environments when the endpoint stays on localhost and no GitHub token is available
            </li>
          </>
        )}
        {provider === "github" && (
          <>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              PAT is sent over HTTPS to the endpoint configured above (default <code className="bg-steel-50 px-1 rounded">models.github.ai</code>), and to the GitHub model catalog when this page loads
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              Context sent to LLM — person names are replaced, but project names, figures and your question are sent as written
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-500 mt-0.5">●</span>
              For DoD environments: verify GitHub Models API is approved for your data classification level
            </li>
          </>
        )}
        {provider === "openrouter" && (
          <>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              API key is only transmitted to the endpoint configured above, over HTTPS
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 mt-0.5">●</span>
              Context sent to LLM — person names are replaced, but project names, figures and your question are sent as written
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-500 mt-0.5">●</span>
              For DoD environments: verify the model provider behind your endpoint is approved for
              your data classification level
            </li>
          </>
        )}
        <li className="flex items-start gap-2">
          <span className="text-emerald-500 mt-0.5">●</span>
          No telemetry, no external analytics, no cloud storage
        </li>
      </ul>
    </div>
  );
}
