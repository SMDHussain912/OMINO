"use client";
import { useOmino } from "./OminoProvider";
export function PincodeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { serviceability } = useOmino();
  if (!open) return null;
  return (
    <div className="omino-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="omino-modal-in w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#14181F]">Delivery location</h2>
          <button type="button" onClick={onClose} aria-label="Close delivery location" className="rounded-lg px-2 py-1 text-sm font-semibold text-zinc-500 hover:bg-zinc-100">✕</button>
        </div>
        <div className="mt-4 rounded-xl border border-[#BCEAD0] bg-[#ECFDF3] p-4">
          <p className="text-sm font-extrabold text-[#0C831F]">Kakinada, Andhra Pradesh</p>
          <p className="mt-1 text-2xl font-black tracking-wider text-[#14181F]">533001</p>
          <p className="mt-2 text-xs text-[#525C6A]">{serviceability?.serviceable ? "OMINO delivery is available in this area." : "OMINO is preparing delivery for this area."}</p>
        </div>
        <button type="button" onClick={onClose} className="mt-4 w-full rounded-xl bg-[#0C831F] py-2.5 text-sm font-extrabold text-white hover:bg-[#096B19]">Done</button>
      </div>
    </div>
  );
}
