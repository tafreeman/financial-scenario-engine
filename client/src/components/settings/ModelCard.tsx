import type { ReactNode } from "react";
import { Cpu } from "lucide-react";

interface ModelCardProps {
  /** The provider's panel heading (PROVIDER_PANELS[provider].heading). */
  heading: string;
  /** The provider's model and endpoint fields, then the shared sampling fields. */
  children: ReactNode;
}

/** The model-configuration card every provider section renders. */
export default function ModelCard({ heading, children }: ModelCardProps) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Cpu size={16} className="text-navy-700" />
        <h2 className="text-sm font-semibold text-navy-800">{heading}</h2>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}
