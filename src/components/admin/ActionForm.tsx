"use client";

import { useActionState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { FormState } from "@/lib/auth/definitions";
import { cn } from "@/components/ui/Panel";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

const variants = {
  primary: "btn-3d",
  secondary: "btn-glass",
  danger: "border border-critical/50 text-critical hover:bg-critical/10",
  quiet: "text-ink-2 ring-1 ring-inset ring-line hover:bg-panel-2 hover:text-ink",
} as const;

/**
 * One admin change: hidden ids, optional fields (rendered by the page) and a submit button.
 * Shows the server's reply under the form, and can ask for confirmation first.
 */
export function ActionForm({
  action,
  fields = {},
  submit,
  variant = "secondary",
  confirm,
  children,
  className,
  inline = false,
}: {
  action: Action;
  fields?: Record<string, string>;
  submit: string;
  variant?: keyof typeof variants;
  confirm?: string;
  children?: ReactNode;
  className?: string;
  inline?: boolean;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form
      action={run}
      className={cn(inline ? "inline-flex flex-wrap items-center gap-2" : "space-y-2.5", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition disabled:cursor-wait disabled:opacity-70",
          inline ? "h-8 px-2.5 text-[12.5px]" : "h-9 px-3.5 text-[13px]",
          variants[variant],
        )}
      >
        {pending && <Loader2 size={13} className="animate-spin" />}
        {submit}
      </button>
      {state?.message && (
        <p role={state.ok ? "status" : "alert"} className={cn("flex items-start gap-1.5 break-all text-[12.5px]", state.ok ? "text-good-ink" : "text-critical")}>
          {state.ok ? <CheckCircle2 size={13} className="mt-0.5 shrink-0" /> : <AlertCircle size={13} className="mt-0.5 shrink-0" />}
          <span className="select-all break-words [word-break:break-word]">{state.message}</span>
        </p>
      )}
    </form>
  );
}
