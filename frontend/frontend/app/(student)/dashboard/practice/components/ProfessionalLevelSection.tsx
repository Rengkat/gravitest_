import { Check, CircleDot, Info, Layers, Microscope, PenLine } from "lucide-react";
import { DELIVERY_LABEL } from "@/lib/constants/practice";
import type { ProfessionalFormat, ProfessionalLevel } from "@/lib/constants/practice";

const FORMAT_BADGE: Record<
  ProfessionalFormat,
  { label: string; icon: typeof CircleDot; className: string }
> = {
  MCQ: { label: "MCQ", icon: CircleDot, className: "bg-blue-50 text-blue-700" },
  THEORY: { label: "Theory", icon: PenLine, className: "bg-violet-50 text-violet-700" },
  PRACTICAL: { label: "Practical", icon: Microscope, className: "bg-teal-50 text-teal-700" },
};

export default function ProfessionalLevelSection({
  examName,
  levels,
  sittings,
  value,
  onChange,
}: {
  examName: string;
  levels: ProfessionalLevel[];
  sittings?: string;
  value?: string;
  onChange: (level: ProfessionalLevel) => void;
}) {
  const selected = levels.find((l) => l.id === value);
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-center gap-2.5 mb-5">
        <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
          <Layers size={16} className="text-green-700" />
        </div>
        <div>
          <h3 className="text-[15px] font-bold text-gray-800">{examName} Level</h3>
          <p className="text-[11px] text-gray-400">
            Each level is examined differently. Pick the one you&apos;re preparing for.
            {sittings ? ` Sittings: ${sittings}.` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {levels.map((level) => {
          const active = value === level.id;
          return (
            <button
              key={level.id}
              onClick={() => onChange(level)}
              className={`p-4 rounded-xl text-left border-2 transition-all duration-150 ${active ? "border-green-600 bg-green-50" : "border-gray-100 bg-gray-50 hover:border-gray-200"}`}>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[14px] font-bold text-gray-800">{level.label}</span>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${active ? "border-green-600 bg-green-600" : "border-gray-300"}`}>
                  {active && <Check size={11} className="text-white" />}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mb-2">{level.note}</p>
              <p className="text-[10px] font-semibold text-gray-400 mb-2.5">
                {DELIVERY_LABEL[level.delivery]}
                {level.paperCount
                  ? ` · ${level.paperCount} paper${level.paperCount > 1 ? "s" : ""}`
                  : ""}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {level.formats.map((f) => {
                  const badge = FORMAT_BADGE[f];
                  const Icon = badge.icon;
                  return (
                    <span
                      key={f}
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${badge.className}`}>
                      <Icon size={10} />
                      {badge.label}
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {selected?.alsoAssessed && selected.alsoAssessed.length > 0 && (
        <div className="mt-4 flex gap-2.5 rounded-xl bg-amber-50 border border-amber-100 p-3.5">
          <Info size={14} className="text-amber-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-[11px] font-bold text-amber-800 mb-1">
              Also assessed in the real exam (not practised here)
            </p>
            <ul className="text-[11px] text-amber-700 list-disc pl-4 space-y-0.5">
              {selected.alsoAssessed.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
