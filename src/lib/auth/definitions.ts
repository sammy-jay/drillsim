import * as z from "zod";
import { isCountryCode } from "./countries";

const password = z
  .string()
  .min(8, { error: "Use at least 8 characters." })
  .max(128, { error: "Use at most 128 characters." })
  .regex(/[a-zA-Z]/, { error: "Include at least one letter." })
  .regex(/[0-9]/, { error: "Include at least one number." });

const name = z.string().trim().min(2, { error: "Enter your name (at least 2 characters)." }).max(80, { error: "Keep your name under 80 characters." });

const country = z.string().refine(isCountryCode, { error: "Choose your country." });

export const SignupSchema = z.object({
  name,
  email: z.email({ error: "Enter a valid email address." }).trim().max(254),
  password,
  country,
});

export const LoginSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim(),
  password: z.string().min(1, { error: "Enter your password." }),
});

export const ProfileSchema = z.object({ name, country });

export const ForgotSchema = z.object({ email: z.email({ error: "Enter a valid email address." }).trim().max(254) });

export const ResetSchema = z
  .object({ token: z.string().min(1), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: "Passwords don't match.", path: ["confirm"] });

export const DeleteAccountSchema = z.object({
  password: z.string().min(1, { error: "Enter your password to confirm." }),
  confirm: z.literal("on", { error: "Tick the box to confirm you understand." }),
});

export const PasswordChangeSchema = z
  .object({
    current: z.string().min(1, { error: "Enter your current password." }),
    next: password,
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { error: "Passwords don't match.", path: ["confirm"] });

export type FieldErrors = Partial<Record<string, string[]>>;

export type FormState =
  | {
      errors?: FieldErrors;
      message?: string;
      ok?: boolean;
      /** Echo back non-secret fields so the form keeps them after an error. */
      values?: Record<string, string>;
    }
  | undefined;

/** Only same-site relative paths are allowed as post-login destinations. */
export function safeNext(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.startsWith("/api/") || ["/login", "/register", "/forgot-password", "/reset-password"].includes(value.split("?")[0])) return fallback;
  return value;
}
