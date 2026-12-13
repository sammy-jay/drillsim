"use client";

import { useId, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { cn } from "@/components/ui/Panel";

const box =
  "flex items-center rounded-lg border bg-panel-2 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-[var(--focus)]";

export function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <ul id={id} className="mt-1.5 space-y-0.5 text-[12px] text-critical">
      {/* One message at a time keeps the form calm; the next shows once this is fixed. */}
      <li>{errors[0]}</li>
    </ul>
  );
}

export function Input({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
  placeholder,
  errors,
  hint,
  required = true,
  action,
}: {
  label: string;
  name: string;
  type?: "text" | "email" | "password";
  defaultValue?: string;
  autoComplete?: string;
  placeholder?: string;
  errors?: string[];
  hint?: ReactNode;
  required?: boolean;
  action?: ReactNode;
}) {
  const id = useId();
  const [reveal, setReveal] = useState(false);
  const invalid = Boolean(errors?.length);
  const isPassword = type === "password";
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12.5px] font-medium text-ink-2">
          {label}
        </label>
        {action}
      </div>
      <div className={cn(box, invalid ? "border-critical" : "border-line hover:border-line-strong")}>
        <input
          id={id}
          name={name}
          type={isPassword && reveal ? "text" : type}
          defaultValue={defaultValue}
          autoComplete={autoComplete}
          placeholder={placeholder}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-err` : undefined}
          className="h-10 w-full min-w-0 bg-transparent px-3 text-[14px] text-ink outline-none placeholder:text-ink-3"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="mr-1 grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:text-ink"
          >
            {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
      {hint && !invalid && <p className="mt-1.5 text-[12px] text-ink-3">{hint}</p>}
      <FieldError id={`${id}-err`} errors={errors} />
    </div>
  );
}

export function Select({
  label,
  name,
  options,
  defaultValue,
  errors,
  hint,
}: {
  label: string;
  name: string;
  options: { code: string; name: string }[];
  defaultValue?: string;
  errors?: string[];
  hint?: ReactNode;
}) {
  const id = useId();
  const invalid = Boolean(errors?.length);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium text-ink-2">
        {label}
      </label>
      <select
        // Remount when the server echoes a value back, since React resets forms after an action.
        key={defaultValue ?? ""}
        id={id}
        name={name}
        defaultValue={defaultValue ?? ""}
        required
        aria-invalid={invalid || undefined}
        className={cn(
          "h-10 w-full rounded-lg border bg-panel-2 px-3 text-[14px] text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--focus)]",
          invalid ? "border-critical" : "border-line hover:border-line-strong",
        )}
      >
        <option value="" disabled>
          Select…
        </option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.name}
          </option>
        ))}
      </select>
      {hint && !invalid && <p className="mt-1.5 text-[12px] text-ink-3">{hint}</p>}
      <FieldError id={`${id}-err`} errors={errors} />
    </div>
  );
}

export function SubmitButton({
  children,
  pending,
  variant = "primary",
  className,
}: {
  children: ReactNode;
  pending: boolean;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-[14px] font-semibold transition disabled:cursor-wait disabled:opacity-70",
        variant === "primary" && "bg-accent text-accent-ink hover:brightness-110",
        variant === "secondary" && "border border-line bg-panel-2 text-ink hover:border-line-strong",
        variant === "danger" && "border border-critical/50 text-critical hover:bg-critical/10",
        className,
      )}
    >
      {pending && <Loader2 size={15} className="animate-spin" />}
      {children}
    </button>
  );
}

export function FormMessage({ message, ok }: { message?: string; ok?: boolean }) {
  if (!message) return null;
  return (
    <div
      role={ok ? "status" : "alert"}
      className={cn(
        "flex items-start gap-2 rounded-lg px-3 py-2.5 text-[13px] ring-1 ring-inset",
        ok ? "bg-good/10 text-ink ring-good/30" : "bg-critical/10 text-ink ring-critical/30",
      )}
    >
      {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-good" /> : <AlertCircle size={15} className="mt-0.5 shrink-0 text-critical" />}
      {message}
    </div>
  );
}
