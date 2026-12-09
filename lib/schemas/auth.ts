import { z } from "zod";

export const LoginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email address.")
      .max(254, "Email is too long."),
    password: z
      .string()
      .min(1, "Enter your password.")
      .max(128, "Password is too long."),
  })
  .strict();

export const SignupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Enter your name.")
      .max(100, "Name must be 100 characters or fewer."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email address.")
      .max(254, "Email is too long."),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters.")
      .max(128, "Password is too long.")
      .refine(
        (value) => /[A-Za-z]/.test(value) && /[0-9]/.test(value),
        "Password must include at least one letter and one number."
      ),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type LoginInput = z.infer<typeof LoginSchema>;
export type SignupInput = z.infer<typeof SignupSchema>;
