
import { z } from "zod";

/* ==========================================
   Authentication Validation Configuration
========================================== */

export const AUTH_FORM_VALIDATION =
  Object.freeze({
    FULL_NAME_MIN_LENGTH: 2,

    FULL_NAME_MAX_LENGTH: 120,

    EMAIL_MAX_LENGTH: 255,

    PASSWORD_MIN_LENGTH: 12,

    PASSWORD_MAX_LENGTH: 72,

    PASSWORD_MAX_BYTES: 72,

    OTP_LENGTH: 8,
  });

/* ==========================================
   UTF-8 Byte Length
========================================== */

export function getUtf8ByteLength(
  value: string,
): number {
  return new TextEncoder()
    .encode(value)
    .byteLength;
}

/* ==========================================
   Full Name Validation
========================================== */

export const fullNameSchema = z
  .string()
  .trim()
  .min(
    AUTH_FORM_VALIDATION.FULL_NAME_MIN_LENGTH,
    "Full name must contain at least 2 characters.",
  )
  .max(
    AUTH_FORM_VALIDATION.FULL_NAME_MAX_LENGTH,
    "Full name cannot exceed 120 characters.",
  );

/* ==========================================
   Email Validation
========================================== */

export const emailSchema = z
  .string()
  .trim()
  .min(
    1,
    "Email address is required.",
  )
  .max(
    AUTH_FORM_VALIDATION.EMAIL_MAX_LENGTH,
    "Email address cannot exceed 255 characters.",
  )
  .pipe(
    z.email({
      error:
        "Please enter a valid email address.",
    }),
  );

/* ==========================================
   New Password Validation
========================================== */

export const passwordSchema = z
  .string()
  .min(
    AUTH_FORM_VALIDATION.PASSWORD_MIN_LENGTH,
    "Password must contain at least 12 characters.",
  )
  .max(
    AUTH_FORM_VALIDATION.PASSWORD_MAX_LENGTH,
    "Password cannot exceed 72 characters.",
  )
  .refine(
    (password) =>
      getUtf8ByteLength(password) <=
      AUTH_FORM_VALIDATION.PASSWORD_MAX_BYTES,
    {
      message:
        "Password cannot exceed 72 UTF-8 bytes.",
    },
  );

/* ==========================================
   Existing Password Validation
========================================== */

export const loginPasswordSchema = z
  .string()
  .min(
    1,
    "Password is required.",
  );

/* ==========================================
   Confirm Password Validation
========================================== */

export const confirmPasswordSchema = z
  .string()
  .min(
    1,
    "Please confirm your password.",
  );

/* ==========================================
   User Role Validation
========================================== */

export const userRoleSchema = z.enum(
  [
    "mentor",
    "student",
  ],
  {
    error:
      "Please select Mentor or Student.",
  },
);

/* ==========================================
   OTP Validation
========================================== */

export const otpSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9]{8}$/,
    "Please enter the 8-digit verification code.",
  );

/* ==========================================
   Login Form Schema
========================================== */

export const loginSchema = z.object({
  email: emailSchema,

  password: loginPasswordSchema,
});

/* ==========================================
   Registration Form Schema
========================================== */

export const registerSchema = z
  .object({
    full_name: fullNameSchema,

    email: emailSchema,

    password: passwordSchema,

    confirm_password:
      confirmPasswordSchema,

    role: userRoleSchema,
  })
  .refine(
    (values) =>
      values.password ===
      values.confirm_password,
    {
      message:
        "Passwords do not match.",

      path: [
        "confirm_password",
      ],
    },
  );

/* ==========================================
   Forgot Password Form Schema
========================================== */

export const forgotPasswordSchema =
  z.object({
    email: emailSchema,
  });

/* ==========================================
   Reset Password Form Schema
========================================== */

export const resetPasswordSchema = z
  .object({
    email: emailSchema,

    otp: otpSchema,

    new_password: passwordSchema,

    confirm_password:
      confirmPasswordSchema,
  })
  .refine(
    (values) =>
      values.new_password ===
      values.confirm_password,
    {
      message:
        "Passwords do not match.",

      path: [
        "confirm_password",
      ],
    },
  );

/* ==========================================
   Change Password Form Schema
========================================== */

export const changePasswordSchema = z
  .object({
    current_password:
      loginPasswordSchema,

    new_password:
      passwordSchema,

    confirm_password:
      confirmPasswordSchema,
  })
  .refine(
    (values) =>
      values.new_password ===
      values.confirm_password,
    {
      message:
        "Passwords do not match.",

      path: [
        "confirm_password",
      ],
    },
  );

/* ==========================================
   Authentication Form Types
========================================== */

export type LoginFormValues =
  z.infer<typeof loginSchema>;

export type RegisterFormValues =
  z.infer<typeof registerSchema>;

export type ForgotPasswordFormValues =
  z.infer<typeof forgotPasswordSchema>;

export type ResetPasswordFormValues =
  z.infer<typeof resetPasswordSchema>;

export type ChangePasswordFormValues =
  z.infer<typeof changePasswordSchema>;

export type UserRoleFormValue =
  z.infer<typeof userRoleSchema>;

/* ==========================================
   Default Login Form Values
========================================== */

export const LOGIN_DEFAULT_VALUES:
  LoginFormValues = {
    email: "",

    password: "",
  };

/* ==========================================
   Default Registration Form Values
========================================== */

export const REGISTER_DEFAULT_VALUES:
  RegisterFormValues = {
    full_name: "",

    email: "",

    password: "",

    confirm_password: "",

    role: "student",
  };

/* ==========================================
   Default Forgot Password Form Values
========================================== */

export const FORGOT_PASSWORD_DEFAULT_VALUES:
  ForgotPasswordFormValues = {
    email: "",
  };

/* ==========================================
   Default Reset Password Form Values
========================================== */

export const RESET_PASSWORD_DEFAULT_VALUES:
  ResetPasswordFormValues = {
    email: "",

    otp: "",

    new_password: "",

    confirm_password: "",
  };

/* ==========================================
   Default Change Password Form Values
========================================== */

export const CHANGE_PASSWORD_DEFAULT_VALUES:
  ChangePasswordFormValues = {
    current_password: "",

    new_password: "",

    confirm_password: "",
  };