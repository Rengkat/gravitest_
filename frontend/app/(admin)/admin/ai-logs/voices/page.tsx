"use client";

import { Mic } from "lucide-react";
import { VoiceManager } from "../components/VoiceManager";

export default function VoicesPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-600 to-green-500 shadow-sm">
          <Mic size={20} className="text-white" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-serif text-2xl text-green-900">Sabi Video Voices</h1>
          <p className="-mt-0.5 text-[13px] text-text-muted">Choose who narrates the animated lessons — including your own custom voice</p>
        </div>
      </div>

      <VoiceManager />
    </div>
  );
}
