import { useEffect, useState } from "react";
import { apiRequest, saveToken } from "./api";

export default function Login({ onLogin, sessionExpired }) {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    sessionExpired
      ? { type: "error", text: "Your session expired. Please log in again." }
      : null
  );

  useEffect(() => {
    document.body.classList.add("MemoryLoop_login_body");

    return () => {
      document.body.classList.remove("MemoryLoop_login_body");
    };
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setMessage(null);
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);

    setBusy(true);
    setMessage(null);

    try {
      const data = await apiRequest("/login", {
        method: "POST",
        auth: false,
        body: {
          email: String(form.get("email")).trim(),
          password: String(form.get("password")),
        },
      });

      if (typeof data?.access_token !== "string" || !data.access_token) {
        throw new Error("The login response did not contain a valid token.");
      }

      saveToken(data.access_token);
      onLogin();
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup(event) {
    event.preventDefault();
    if (busy) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const fullName = String(form.get("full_name")).trim();
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const confirmPassword = String(form.get("confirm_password"));

    if (!fullName) {
      setMessage({ type: "error", text: "Please enter your full name." });
      return;
    }

    if (password !== confirmPassword) {
      setMessage({ type: "error", text: "Passwords do not match." });
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      await apiRequest("/signup", {
        method: "POST",
        auth: false,
        body: {
          full_name: fullName,
          email,
          password,
        },
      });

      formElement.reset();
      setMode("login");
      setMessage({
        type: "success",
        text: "Account created successfully. You can now log in.",
      });
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  }

  function feedback() {
    if (!message) return null;

    return (
      <p
        className={`MemoryLoop_auth_feedback ${message.type}`}
        role={message.type === "error" ? "alert" : "status"}
      >
        {message.text}
      </p>
    );
  }

  return (
    <div className="MemoryLoop_login_parent0" id="MemoryLoop_login_parent0">
      <div className="MemoryLoop_login_container1">
        <section id="MemoryLoop_login_section1">
          <img
            src="/ML_img/LOGO.png"
            id="MemoryLoop_login_logo"
            alt="MemoryLoop Logo"
          />
          <h2>MemoryLoop</h2>
        </section>

        <section id="MemoryLoop_login_section2">
          <img
            src="/ML_img/img1.png"
            id="MemoryLoop_login_img1"
            alt="MemoryLoop Owl"
          />
        </section>

        <section id="MemoryLoop_login_section3">
          <h1 id="MemoryLoop_login_heading1">Build memories that last.</h1>
          <p id="MemoryLoop_login_para1">
            Your personal AI-powered learning and revision companion.
          </p>
        </section>
      </div>

      <div className="MemoryLoop_login_container2">
        <input
          type="radio"
          name="MemoryLoop_auth"
          id="MemoryLoop_login_option"
          checked={mode === "login"}
          onChange={() => switchMode("login")}
          disabled={busy}
        />

        <input
          type="radio"
          name="MemoryLoop_auth"
          id="MemoryLoop_signup_option"
          checked={mode === "signup"}
          onChange={() => switchMode("signup")}
          disabled={busy}
        />

        <div className="MemoryLoop_login_switch">
          <label htmlFor="MemoryLoop_login_option">Login</label>
          <label htmlFor="MemoryLoop_signup_option">Sign Up</label>
        </div>

        <form
          className="MemoryLoop_login_form"
          id="MemoryLoop_login_form"
          onSubmit={handleLogin}
        >
          <h1 id="MemoryLoop_login_heading2">Welcome back.</h1>
          <p className="MemoryLoop_auth_description">
            Continue your learning journey.
          </p>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_login_input1">Email Address</label>
            <input
              type="email"
              id="MemoryLoop_login_input1"
              name="email"
              placeholder="Enter your email"
              autoComplete="email"
              required
            />
          </section>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_login_input2">Password</label>
            <input
              type="password"
              id="MemoryLoop_login_input2"
              name="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </section>

          {mode === "login" && feedback()}

          <button
            type="submit"
            id="MemoryLoop_login_btn1"
            className="MemoryLoop_auth_btn"
            disabled={busy}
          >
            {busy ? "Logging in..." : "Login →"}
          </button>

          <p className="MemoryLoop_auth_footer">
            New to MemoryLoop?{" "}
            <label htmlFor="MemoryLoop_signup_option">Sign Up</label>
          </p>
        </form>

        <form
          className="MemoryLoop_signup_form"
          id="MemoryLoop_signup_form"
          onSubmit={handleSignup}
        >
          <h1 id="MemoryLoop_signup_heading1">A new beginning.</h1>
          <p className="MemoryLoop_auth_description">
            Create your personal learning space.
          </p>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_signup_input1">Full Name</label>
            <input
              type="text"
              id="MemoryLoop_signup_input1"
              name="full_name"
              placeholder="Enter your full name"
              autoComplete="name"
              required
            />
          </section>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_signup_input2">Email Address</label>
            <input
              type="email"
              id="MemoryLoop_signup_input2"
              name="email"
              placeholder="Enter your email"
              autoComplete="email"
              required
            />
          </section>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_signup_input3">Password</label>
            <input
              type="password"
              id="MemoryLoop_signup_input3"
              name="password"
              placeholder="Create a password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </section>

          <section className="MemoryLoop_auth_field">
            <label htmlFor="MemoryLoop_signup_input4">Confirm Password</label>
            <input
              type="password"
              id="MemoryLoop_signup_input4"
              name="confirm_password"
              placeholder="Confirm your password"
              autoComplete="new-password"
              required
            />
          </section>

          {mode === "signup" && feedback()}

          <button
            type="submit"
            id="MemoryLoop_signup_btn1"
            className="MemoryLoop_auth_btn"
            disabled={busy}
          >
            {busy ? "Creating account..." : "Create Account →"}
          </button>

          <p className="MemoryLoop_auth_footer">
            Already have an account?{" "}
            <label htmlFor="MemoryLoop_login_option">Login</label>
          </p>
        </form>
      </div>
    </div>
  );
}
