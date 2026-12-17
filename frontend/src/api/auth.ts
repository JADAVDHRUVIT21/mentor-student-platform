
import axios from "axios";

import { env } from "../config/env";
import apiClient from "./client";
import { API_ENDPOINTS } from "./endpoints";

import type {
  RegisterRequest,
  RegisterResponse,
  LoginRequest,
  AuthResponse,
  RefreshTokenRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  ChangePasswordRequest,
  MessageResponse,
  UserResponse,
} from "../types/auth";

/* ==========================================
   Public Authentication Client
========================================== */

const publicAuthClient = axios.create({
  baseURL: env.API_BASE_URL,

  timeout: env.API_TIMEOUT,

  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },

  withCredentials: false,
});

/* ==========================================
   Authentication API Service
========================================== */

class AuthService {
  /* ========================================
     Register User
  ======================================== */

  async register(
    payload: RegisterRequest,
  ): Promise<RegisterResponse> {
    const response =
      await publicAuthClient.post<RegisterResponse>(
        API_ENDPOINTS.AUTH.REGISTER,
        payload,
      );

    return response.data;
  }

  /* ========================================
     Login User
  ======================================== */

  async login(
    payload: LoginRequest,
  ): Promise<AuthResponse> {
    const response =
      await publicAuthClient.post<AuthResponse>(
        API_ENDPOINTS.AUTH.LOGIN,
        payload,
      );

    return response.data;
  }

  /* ========================================
     Logout User
  ======================================== */

  async logout(): Promise<MessageResponse> {
    const response =
      await apiClient.post<MessageResponse>(
        API_ENDPOINTS.AUTH.LOGOUT,
      );

    return response.data;
  }

  /* ========================================
     Refresh Authentication Tokens
  ======================================== */

  async refresh(
    refreshToken: string,
  ): Promise<AuthResponse> {
    const payload: RefreshTokenRequest = {
      refresh_token: refreshToken,
    };

    const response =
      await publicAuthClient.post<AuthResponse>(
        API_ENDPOINTS.AUTH.REFRESH,
        payload,
      );

    return response.data;
  }

  /* ========================================
     Get Current Authenticated User
  ======================================== */

  async getCurrentUser(): Promise<UserResponse> {
    const response =
      await apiClient.get<UserResponse>(
        API_ENDPOINTS.AUTH.ME,
      );

    return response.data;
  }

  /* ========================================
     Forgot Password
  ======================================== */

  async forgotPassword(
    payload: ForgotPasswordRequest,
  ): Promise<MessageResponse> {
    const response =
      await publicAuthClient.post<MessageResponse>(
        API_ENDPOINTS.AUTH.FORGOT_PASSWORD,
        payload,
      );

    return response.data;
  }

  /* ========================================
     Reset Password Using Email OTP
  ======================================== */

  async resetPassword(
    payload: ResetPasswordRequest,
  ): Promise<MessageResponse> {
    const response =
      await publicAuthClient.post<MessageResponse>(
        API_ENDPOINTS.AUTH.RESET_PASSWORD,
        payload,
      );

    return response.data;
  }

  /* ========================================
     Change Current Password
  ======================================== */

  async changePassword(
    payload: ChangePasswordRequest,
  ): Promise<MessageResponse> {
    const response =
      await apiClient.post<MessageResponse>(
        API_ENDPOINTS.AUTH.CHANGE_PASSWORD,
        payload,
      );

    return response.data;
  }
}

/* ==========================================
   Authentication Service Singleton
========================================== */

export const authService = new AuthService();

/* ==========================================
   Default Export
========================================== */

export default authService;