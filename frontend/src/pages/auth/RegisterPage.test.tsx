import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
} from "react-router-dom";
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import RegisterPage from "./RegisterPage";
import { APP_ROUTES } from "../../config/navigation";
import { useAuthStore } from "../../stores/authStore";

import type {
  LoginRequest,
  RegisterRequest,
  RegisterResponse,
  UserResponse,
} from "../../types/auth";

const registerAccount = vi.fn<
  (payload: RegisterRequest) => Promise<RegisterResponse>
>();

const loginAccount = vi.fn<
  (payload: LoginRequest) => Promise<void>
>();

const registeredMentor: UserResponse = {
  id: "mentor-user-id",
  full_name: "Mentor Example",
  email: "mentor@example.test",
  role: "mentor",
  avatar_url: null,
  bio: null,
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function renderRegisterPage() {
  return render(
    <MemoryRouter initialEntries={[APP_ROUTES.REGISTER]}>
      <Routes>
        <Route
          path={APP_ROUTES.REGISTER}
          element={<RegisterPage />}
        />
        <Route
          path={APP_ROUTES.MENTOR.DASHBOARD}
          element={<p>Mentor dashboard</p>}
        />
        <Route
          path={APP_ROUTES.STUDENT.DASHBOARD}
          element={<p>Student dashboard</p>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

function fillRegistrationForm() {
  fireEvent.change(
    screen.getByLabelText("Full name"),
    { target: { value: "Mentor Example" } },
  );
  fireEvent.change(
    screen.getByLabelText("Email address"),
    { target: { value: "mentor@example.test" } },
  );
  fireEvent.change(
    screen.getByLabelText("Password"),
    { target: { value: "MentorPass123!" } },
  );
  fireEvent.change(
    screen.getByLabelText("Confirm password"),
    { target: { value: "MentorPass123!" } },
  );
  fireEvent.click(
    screen.getByRole("radio", {
      name: /^MentorGuide and support students\./,
    }),
  );
}

describe("RegisterPage", () => {
  beforeEach(() => {
    registerAccount.mockReset();
    loginAccount.mockReset();
    useAuthStore.setState({
      user: null,
      session: null,
      status: "unauthenticated",
      isLoading: false,
      isRefreshing: false,
      error: null,
      register: registerAccount,
      login: loginAccount,
    });
  });

  it("automatically signs in and routes a mentor when signup returns a session", async () => {
    registerAccount.mockResolvedValue({
      message: "Account created. Signing you in.",
      email: "mentor@example.test",
      email_confirmation_required: false,
    });
    loginAccount.mockImplementation(async () => {
      useAuthStore.setState({
        user: registeredMentor,
        status: "authenticated",
      });
    });

    renderRegisterPage();
    fillRegistrationForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Create mentor account",
      }),
    );

    await waitFor(() => {
      expect(registerAccount).toHaveBeenCalledWith({
        full_name: "Mentor Example",
        email: "mentor@example.test",
        password: "MentorPass123!",
        role: "mentor",
      });
    });
    expect(loginAccount).toHaveBeenCalledWith({
      email: "mentor@example.test",
      password: "MentorPass123!",
    });
    expect(
      await screen.findByText("Mentor dashboard"),
    ).toBeInTheDocument();
  });

  it("explains when a development account already exists", async () => {
    registerAccount.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          detail: "An account with this email already exists.",
        },
        headers: {},
      },
    });

    renderRegisterPage();
    fillRegistrationForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Create mentor account",
      }),
    );

    expect(
      await screen.findByText(
        /An account with this email already exists in your development project/,
      ),
    ).toBeInTheDocument();
  });

  it("keeps the confirmation screen when signup has no session", async () => {
    registerAccount.mockResolvedValue({
      message: "Check your email.",
      email: "mentor@example.test",
      email_confirmation_required: true,
    });

    renderRegisterPage();
    fillRegistrationForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Create mentor account",
      }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Check your email",
      }),
    ).toBeInTheDocument();
    expect(loginAccount).not.toHaveBeenCalled();
  });
});
