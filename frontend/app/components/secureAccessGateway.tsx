
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import "./secure-access-gateway.css";

type GatewayStatus = "idle" | "checking" | "denied" | "granted";

export default function SecureAccessGateway() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<GatewayStatus>("idle");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("AUTHORIZED PERSONNEL ONLY");

  function playWarningBeep() {
    try {
      const AudioClass =
        window.AudioContext ||
        (window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }).webkitAudioContext;

      if (!AudioClass) return;

      const audio = new AudioClass();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();

      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(420, audio.currentTime);
      oscillator.frequency.setValueAtTime(260, audio.currentTime + 0.13);

      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.12,
        audio.currentTime + 0.02
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        audio.currentTime + 0.3
      );

      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + 0.3);
      oscillator.onended = () => void audio.close();
    } catch {
      // Browser audio unavailable.
    }
  }

  function resetDeniedState(delay = 1200) {
    window.setTimeout(() => {
      setStatus((current) => {
        if (current !== "denied") return current;
        setMessage("AUTHORIZED PERSONNEL ONLY");
        return "idle";
      });

      inputRef.current?.focus();
    }, delay);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!password.trim() || status === "checking" || status === "granted") {
      return;
    }

    setStatus("checking");
    setMessage("VERIFYING SECURITY CREDENTIALS");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setStatus("denied");
        setMessage("ACCESS DENIED — INVALID CREDENTIAL");
        setPassword("");
        setShowPassword(false);
        playWarningBeep();
        resetDeniedState();
        return;
      }

      setStatus("granted");
      setMessage("IDENTITY VERIFIED — ACCESS GRANTED");

      window.setTimeout(() => {
        router.refresh();
      }, 1300);
    } catch {
      setStatus("denied");
      setMessage("CONNECTION ERROR — PLEASE RETRY");
      setPassword("");
      playWarningBeep();
      resetDeniedState(1500);
    }
  }

  return (
    <main className={`stormx-gateway ${status}`}>
      {/* Animated world and atmospheric background */}
      <div className="gateway-background">
        <div className="gateway-world-grid" />
        <div className="gateway-radar" />
        <div className="gateway-earth-horizon" />
        <div className="gateway-atmosphere" />
        <div className="gateway-scanline" />
        <div className="gateway-vignette" />
      </div>

      {/* Brand header */}
      <header className="gateway-topbar">
        <div className="gateway-brand">
          <span className="brand-symbol">✦</span>
          <span className="brand-name">STORMX</span>
          <span className="brand-divider">/</span>
          <span className="brand-subtitle">
            GEOSPATIAL WEATHER INTELLIGENCE
          </span>
        </div>

        <div className="gateway-classification">
          <span className="status-light" />
          SECURE CONNECTION
        </div>
      </header>

      {/* Main access panel */}
      <section className="gateway-main">
        <div className="gateway-panel">
          <div className="panel-top-decoration" />

          <div className="gateway-shield">
            <svg viewBox="0 0 100 110" aria-hidden="true">
              <path
                d="M50 4 L91 20 V51 C91 78 73 96 50 106 C27 96 9 78 9 51 V20 Z"
                fill="rgba(0, 190, 255, 0.12)"
                stroke="currentColor"
                strokeWidth="5"
              />
              <rect
                x="34"
                y="46"
                width="32"
                height="25"
                rx="5"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
              />
              <path
                d="M40 46 V36 A10 10 0 0 1 60 36 V46"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
              />
              <circle cx="50" cy="57" r="4" fill="currentColor" />
            </svg>
          </div>

          <div className="gateway-heading">
            <div className="gateway-logo">STORMX</div>

            <h1>SECURE ACCESS GATEWAY</h1>

            <div className="gateway-heading-line" />

            <p className="gateway-description">
              AUTHORIZED PERSONNEL ONLY
            </p>
          </div>

          <form className="gateway-form" onSubmit={handleSubmit}>
            <label htmlFor="stormx-password">
              SECURITY CREDENTIAL
              <span>ENCRYPTED AUTHENTICATION</span>
            </label>

            <div className="gateway-input-wrap">
              <span className="input-lock" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="4" y="10" width="16" height="12" rx="2" />
                  <path d="M8 10 V7 A4 4 0 0 1 16 7 V10" />
                </svg>
              </span>

              <input
                ref={inputRef}
                id="stormx-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="ENTER PASSWORD..."
                autoComplete="current-password"
                maxLength={256}
                disabled={
                  status === "checking" || status === "granted"
                }
                autoFocus
              />

              <button
                type="button"
                className="password-visibility"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={status === "checking" || status === "granted"}
              >
                {showPassword ? "HIDE" : "SHOW"}
              </button>
            </div>

            <button
              type="submit"
              className="gateway-submit"
              disabled={
                !password || status === "checking" || status === "granted"
              }
            >
              <span>
                {status === "checking"
                  ? "VERIFYING ACCESS..."
                  : status === "granted"
                    ? "ACCESS GRANTED"
                    : "UNLOCK SYSTEM"}
              </span>

              <span className="button-arrow">
                {status === "granted" ? "✓" : "»"}
              </span>
            </button>
          </form>

          <div className="gateway-message" role="status" aria-live="polite">
            <span className="message-indicator" />
            {message}
          </div>

          <div className="panel-bottom-decoration">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      </section>

      {/* Minimal footer: no internal system information */}
      <footer className="gateway-footer">
        <span>STORMX INTELLIGENCE TERMINAL</span>
        <span>SECURE ACCESS PROTOCOL</span>
        <span>UNAUTHORIZED ACCESS PROHIBITED</span>
      </footer>
    </main>
  );
}
