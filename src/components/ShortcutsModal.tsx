import { Keyboard, X } from "lucide-react";

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; desc: string }>;
}> = [
  {
    title: "Dedicated Pages",
    items: [
      { keys: ["1"], desc: "Forecast — Live Polls, Consensus & Social Pulse" },
      { keys: ["2"], desc: "Jan Chaupal — Public Wall & Masked Rooms" },
      { keys: ["3"], desc: "City & Geo — Constituency & Regional Pulse" },
      { keys: ["4"], desc: "Debate & Rank — Arguments & Superforecaster League" },
      { keys: ["5"], desc: "Pro Desk — Live Stream, Analytics & Ops" },
    ],
  },
  {
    title: "Pro Terminal & Research Actions",
    items: [
      { keys: ["J", "K"], desc: "Next / Previous market in directory" },
      { keys: ["/"], desc: "Focus market search bar" },
      { keys: ["E"], desc: "Export current market consensus CSV" },
      { keys: ["T"], desc: "Toggle Forecast / Pro Desk" },
      { keys: ["?"], desc: "Open or close this shortcuts guide" },
      { keys: ["Esc"], desc: "Close active modal, drawer, or search focus" },
    ],
  },
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-line bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="size-4 text-primary" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
              Pro Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-md p-1 text-muted hover:bg-bg hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                {group.title}
              </p>
              <div className="mt-2 space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between gap-3 rounded-md border border-line/70 bg-bg/70 px-3 py-1.5 text-xs"
                  >
                    <span className="text-fg">{item.desc}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="min-w-[24px] rounded border border-line bg-surface px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-primary shadow-2xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 border-t border-line pt-3 font-mono text-[10px] text-muted">
          Single-key shortcuts pause automatically while typing in inputs, search fields, or forms. Press <kbd className="rounded border border-line bg-bg px-1 py-0.5 font-bold text-fg">Esc</kbd> anytime to dismiss overlays.
        </p>
      </div>
    </div>
  );
}
