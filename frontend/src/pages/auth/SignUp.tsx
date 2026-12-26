import { signUpUser } from "#api/AuthApi";
import { cleanString } from "#utils/strings";
import { useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router";
import styles from "./SignUp.module.css";
import { useAuth } from "#contexts/AuthContext";

const MINIMUM_PASSWORD_LENGTH = 8;

export const SignUp = () => {
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [username, setUsername] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState<boolean>(false);
  const navigate = useNavigate();
  const { refreshCurrentUser } = useAuth();

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = cleanString(email);
    const trimmedUsername = username.trim();

    if (cleanEmail === "" || password === "" || trimmedUsername === "") {
      setError("Please enter email, username, and password.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < MINIMUM_PASSWORD_LENGTH) {
      setError(
        `Password must be at least ${MINIMUM_PASSWORD_LENGTH} characters long.`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await signUpUser({
        email: cleanEmail,
        password,
        username: trimmedUsername,
      });
      await refreshCurrentUser();

      navigate("/");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Error signing up");
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <header className={styles.header}>
          <h1>Welcome</h1>
          <p>Create an account</p>
        </header>
        {error !== "" && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}
        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.input_field}>
            <label htmlFor="email-input">Email</label>
            <input
              id="email-input"
              type="email"
              placeholder="user@example.com..."
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
              required
              autoComplete="email"
            />
          </div>

          <div className={styles.input_field}>
            <label htmlFor="username-input">Username</label>
            <input
              id="username-input"
              type="text"
              placeholder="Enter your username..."
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              required
              autoComplete="username"
            />
          </div>

          <div className={styles.input_field}>
            <label htmlFor="password-input">Password</label>
            <div className={styles.password_field}>
              <input
                id="password-input"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password..."
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                className={styles.toggle_password}
                onClick={() => {
                  setShowPassword(!showPassword);
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className={styles.input_field}>
            <label htmlFor="confirm-password-input">Confirm password</label>
            <div className={styles.password_field}>
              <input
                id="confirm-password-input"
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Confirm your password..."
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                }}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                className={styles.toggle_password}
                onClick={() => {
                  setShowConfirmPassword(!showConfirmPassword);
                }}
              >
                {showConfirmPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            className={styles.submit_button}
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating account..." : "Sign up"}
          </button>
        </form>

        <footer className={styles.footer}>
          Already have an account?{" "}
          <Link className={styles.footer_link} to="/login">
            Log in
          </Link>
        </footer>
      </div>
    </div>
  );
};
