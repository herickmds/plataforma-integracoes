"use client";

import { useActionState } from "react";
import { sendScenarioAction, type ActionState } from "./actions";

export function ScenarioButtons({ scenarios }: { scenarios: { id: string; label: string; hint: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(sendScenarioAction, {});
  return (
    <form action={action}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {scenarios.map((scenario) => (
          <button
            key={scenario.id}
            type="submit"
            name="cenario"
            value={scenario.id}
            disabled={pending}
            className="rounded-lg bg-white p-4 text-left ring-1 ring-line transition-colors hover:ring-brand disabled:opacity-60"
          >
            <span className="block text-sm font-semibold text-ink">{scenario.label}</span>
            <span className="mt-0.5 block text-[13px] text-muted">{scenario.hint}</span>
          </button>
        ))}
      </div>
      {state.message && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
