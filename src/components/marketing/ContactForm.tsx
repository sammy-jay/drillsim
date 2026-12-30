"use client";

import { useActionState, useId } from "react";
import { useSearchParams } from "next/navigation";
import { sendContact } from "@/app/actions/contact";
import { FieldError, FormMessage, Input, SubmitButton } from "@/components/account/FormFields";
import { TOPICS, isTopic } from "@/lib/site/contact";

export function ContactForm({ name, email }: { name?: string; email?: string }) {
  const [state, action, pending] = useActionState(sendContact, undefined);
  const sp = useSearchParams();
  const asked = sp.get("topic");
  const seats = Number(sp.get("seats"));
  const seatHint = Number.isInteger(seats) && seats > 0 && seats <= 5000 ? `${seats} people` : undefined;
  const topicId = useId();
  const msgId = useId();
  const v = state?.values;
  const topic = v?.topic || (isTopic(asked) ? asked : "team");
  if (state?.ok) return <FormMessage ok message={state.message} />;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage message={state?.message} />
      {/* Hidden from people; bots that fill it are ignored. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Your name" name="name" autoComplete="name" defaultValue={v?.name ?? name} errors={state?.errors?.name} />
        <Input label="Email" name="email" type="email" autoComplete="email" defaultValue={v?.email ?? email} errors={state?.errors?.email} />
      </div>
      <div>
        <label htmlFor={topicId} className="mb-1.5 block text-[12.5px] font-medium text-ink-2">
          What is it about?
        </label>
        <select
          key={topic}
          id={topicId}
          name="topic"
          defaultValue={topic}
          className="well-3d h-10 w-full rounded-lg border border-line bg-panel-2 px-3 text-[14px] text-ink outline-none transition hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--focus)]"
        >
          {TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <FieldError id={`${topicId}-err`} errors={state?.errors?.topic} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Company or institution" name="organisation" autoComplete="organization" required={false} defaultValue={v?.organisation} errors={state?.errors?.organisation} />
        <Input label="Team size" name="teamSize" required={false} placeholder="e.g. 25 trainees" defaultValue={v?.teamSize ?? seatHint} errors={state?.errors?.teamSize} />
      </div>
      <div>
        <label htmlFor={msgId} className="mb-1.5 block text-[12.5px] font-medium text-ink-2">
          Message
        </label>
        <textarea
          id={msgId}
          name="message"
          rows={6}
          defaultValue={v?.message}
          aria-invalid={state?.errors?.message ? true : undefined}
          placeholder="Tell us what you need. For a team licence: how many people, when you'd like to start and how you'd like to pay."
          className="well-3d w-full rounded-lg border border-line bg-panel-2 px-3 py-2.5 text-[14px] text-ink outline-none transition placeholder:text-ink-3 hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--focus)]"
        />
        <FieldError id={`${msgId}-err`} errors={state?.errors?.message} />
      </div>
      <SubmitButton pending={pending}>Send message</SubmitButton>
    </form>
  );
}
