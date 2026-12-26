import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignUp } from "./SignUp";
import * as AuthApi from "#api/AuthApi";
import { useAuth } from "#contexts/AuthContext";

const mockNavigate = vi.fn();

vi.mock("react-router", async () => {
  const actual =
    await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("#api/AuthApi", () => ({
  signUpUser: vi.fn(),
}));

vi.mock("#contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

describe("SignUp", () => {
  const mockRefreshCurrentUser = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      currentUser: null,
      refreshCurrentUser: mockRefreshCurrentUser,
    } as unknown as ReturnType<typeof useAuth>);
  });

  const renderSignUp = () =>
    render(
      <MemoryRouter>
        <SignUp />
      </MemoryRouter>,
    );

  it("creates account, refreshes user, and navigates home on valid submit", async () => {
    const user = userEvent.setup();
    vi.mocked(AuthApi.signUpUser).mockResolvedValue({
      id: 1,
      email: "user@example.com",
      username: "user",
    } as never);
    mockRefreshCurrentUser.mockResolvedValue(undefined);

    renderSignUp();

    await user.type(screen.getByLabelText("Email"), "  User@Example.COM ");
    await user.type(screen.getByLabelText("Username"), "  User ");
    await user.type(screen.getByLabelText("Password"), "testpassword1");
    await user.type(screen.getByLabelText("Confirm password"), "testpassword1");
    await user.click(screen.getByRole("button", { name: /sign up/i }));

    await waitFor(() => {
      expect(AuthApi.signUpUser).toHaveBeenCalledWith({
        email: "user@example.com",
        username: "User",
        password: "testpassword1",
      });
      expect(mockRefreshCurrentUser).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });

  it("shows error when passwords do not match", async () => {
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Username"), "user");
    await user.type(screen.getByLabelText("Password"), "testpassword1");
    await user.type(screen.getByLabelText("Confirm password"), "different1");
    await user.click(screen.getByRole("button", { name: /sign up/i }));

    expect(
      await screen.findByText("Passwords do not match."),
    ).toBeInTheDocument();
    expect(AuthApi.signUpUser).not.toHaveBeenCalled();
  });

  it("shows error when password is shorter than 8 characters", async () => {
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Username"), "user");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Confirm password"), "short");
    await user.click(screen.getByRole("button", { name: /sign up/i }));

    expect(
      await screen.findByText("Password must be at least 8 characters long."),
    ).toBeInTheDocument();
    expect(AuthApi.signUpUser).not.toHaveBeenCalled();
  });

  it("displays API error message when signup fails", async () => {
    const user = userEvent.setup();
    vi.mocked(AuthApi.signUpUser).mockRejectedValue(
      new Error("Email already registered"),
    );

    renderSignUp();

    await user.type(screen.getByLabelText("Email"), "taken@example.com");
    await user.type(screen.getByLabelText("Username"), "user");
    await user.type(screen.getByLabelText("Password"), "testpassword1");
    await user.type(screen.getByLabelText("Confirm password"), "testpassword1");
    await user.click(screen.getByRole("button", { name: /sign up/i }));

    expect(
      await screen.findByText("Email already registered"),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
