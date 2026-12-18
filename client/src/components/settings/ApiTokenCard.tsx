import { CheckCircle, Shield } from "lucide-react";

interface ApiTokenCardProps {
  value: string;
  onChange: (value: string) => void;
}

/** API Token — required for mutating routes (config PUT, scenario POST). */
export default function ApiTokenCard({ value, onChange }: ApiTokenCardProps) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Shield size={16} className="text-navy-700" />
        <h2 className="text-sm font-semibold text-navy-800">API Token</h2>
      </div>
      <p className="text-xs text-steel-500 mb-3">
        The server prints a token to its console on startup. Paste it here once;
        it is stored in <code className="bg-steel-50 px-1 rounded">localStorage</code> and
        sent automatically on every settings update and scenario request.
      </p>
      <input
        type="password"
        className="input-field w-full font-mono text-xs"
        placeholder="Paste token from server console…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <p className="text-[10px] text-emerald-600 mt-1.5 flex items-center gap-1">
          <CheckCircle size={10} /> Token stored in localStorage
        </p>
      )}
    </div>
  );
}
