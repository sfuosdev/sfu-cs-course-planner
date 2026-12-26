import { useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router";
import { cleanString } from "#utils/strings";
import { loginUser } from "#api/AuthApi";
import { useAuth } from "#contexts/AuthContext";
import styles from "./Login.module.css";

export const Login = () => {
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const navigate = useNavigate();
  const { refreshCurrentUser } = useAuth();

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = cleanString(email);

    if (cleanEmail === "" || password === "") {
      setError("Please enter email and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      await loginUser({ email: cleanEmail, password });
      await refreshCurrentUser();

      navigate("/");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Error logging in");
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <header className={styles.header}>
          <h1>Welcome back</h1>
          <p>Log in to your account</p>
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
                autoComplete="current-password"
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

          <button
            type="submit"
            className={styles.submit_button}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Logging in..." : "Log in"}
          </button>
        </form>
        <footer className={styles.footer}>
          Sign up here:{" "}
          <Link className={styles.footer_link} to="/signup">
            Sign up
          </Link>
        </footer>
      </div>
    </div>
  );
};
