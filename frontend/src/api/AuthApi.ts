import type {
  AuthErrorResponse,
  LoginRequest,
  SignUpRequest,
} from "#types/Auth";
import type { CurrentUser, CurrentUserResponse } from "#types/CurrentUser";

const GET_ME_ENDPOINT = "/api/auth/me";
const LOGIN_ENDPOINT = "/api/auth/login";
const LOGOUT_ENDPOINT = "/api/auth/logout";
const SIGNUP_ENDPOINT = "/api/auth/register";

const getErrorMessage = async (
  response: Response,
  fallbackErrorMessage: string,
): Promise<string> => {
  const body: AuthErrorResponse | null = await response
    .json()
    .catch(() => null);
  const detail = body?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return fallbackErrorMessage;
};

const sendAuthenticationRequest = async (
  endpoint: string,
  requestBody: SignUpRequest | LoginRequest,
  fallbackErrorMessage: string,
): Promise<CurrentUser> => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(requestBody),
  });
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, fallbackErrorMessage));
  }
  const data: CurrentUserResponse = await response.json();
  return data;
};

export const requestCurrentUser = async (): Promise<CurrentUser | null> => {
  const response = await fetch(GET_ME_ENDPOINT, {
    credentials: "include",
  });
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Error with ${GET_ME_ENDPOINT}, requesting current user`);
  }
  const data: CurrentUserResponse = await response.json();
  return data;
};

export const loginUser = async (
  loginRequest: LoginRequest,
): Promise<CurrentUser> => {
  return sendAuthenticationRequest(
    LOGIN_ENDPOINT,
    loginRequest,
    "Failed to login",
  );
};

export const logoutUser = async (): Promise<void> => {
  const response = await fetch(LOGOUT_ENDPOINT, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to logout");
  }
};

export const signUpUser = async (
  signUpRequest: SignUpRequest,
): Promise<CurrentUser> => {
  return sendAuthenticationRequest(
    SIGNUP_ENDPOINT,
    signUpRequest,
    "Failed to signup",
  );
};
