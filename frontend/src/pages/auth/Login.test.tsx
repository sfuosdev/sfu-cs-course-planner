import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Login } from "./Login";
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
  loginUser: vi.fn(),
}));

vi.mock("#contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

describe("Login", () => {
  const mockRefreshCurrentUser = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      currentUser: null,
      refreshCurrentUser: mockRefreshCurrentUser,
    } as unknown as ReturnType<typeof useAuth>);
  });

  const renderLogin = () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
  };

  it("logs in, refreshes user, and navigates home on valid submit", async () => {
    const user = userEvent.setup();
    vi.mocked(AuthApi.loginUser).mockResolvedValue({
      id: 1,
      email: "user@example.com",
      username: "user",
    } as never);
    mockRefreshCurrentUser.mockResolvedValue(undefined);

    renderLogin();

    await user.type(screen.getByLabelText("Email"), " User@Example.COM ");
    await user.type(screen.getByLabelText("Password"), "testpassword1");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(AuthApi.loginUser).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "testpassword1",
      });
      expect(mockRefreshCurrentUser).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });

  it("displays API error message and does not navigate on failure", async () => {
    const user = userEvent.setup();
    vi.mocked(AuthApi.loginUser).mockRejectedValue(
      new Error("Invalid credentials"),
    );

    renderLogin();

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByText("Invalid credentials")).toBeInTheDocument();
    expect(mockRefreshCurrentUser).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("disables submit button when request is being processed", async () => {
    const user = userEvent.setup();
    let resolveLogin!: () => void;
    vi.mocked(AuthApi.loginUser).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = () => resolve({} as never);
        }),
    );

    renderLogin();

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "testpassword1");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    const submittingButton = screen.getByRole("button", {
      name: "Logging in...",
    });
    expect(submittingButton).toBeDisabled();

    resolveLogin();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /log in/i })).toBeEnabled();
    });
  });

  it("toggles password visibility", async () => {
    const user = userEvent.setup();
    renderLogin();

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: /show/i }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: /hide/i }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });
});
