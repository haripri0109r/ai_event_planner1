"use client";

import React, { useEffect, useState } from "react";

const SEEN_KEY = "aep_splash_seen";
const SPLASH_MS = 1600;

/**
 * Brand splash shown once per browser session. Click, tap, or press any key to
 * skip. With reduced motion, it appears instantly and fades without animation.
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      // Deferred so the state change is not synchronous inside the effect body.
      const hide = window.setTimeout(() => setVisible(false), 0);
      return () => window.clearTimeout(hide);
    }

    const finish = () => {
      setLeaving(true);
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // Storage can be blocked. The splash simply shows again next time.
      }
      window.setTimeout(() => setVisible(false), 350);
    };

    const timer = window.setTimeout(finish, SPLASH_MS);
    const skip = () => finish();
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Loading AI Event Planner"
      className={`splash ${leaving ? "splash--leaving" : ""}`}
    >
      <div className="splash__inner">
        <svg className="splash__mark" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
          <rect x="18" y="26" width="84" height="74" rx="10" className="doodle-stroke" fill="none" />
          <path d="M18 48 H102" className="doodle-stroke" fill="none" />
          <path d="M40 16 V34 M80 16 V34" className="doodle-stroke" fill="none" />
          <path d="M36 74 L52 88 L84 62" className="doodle-stroke" fill="none" />
        </svg>
        <h2 className="splash__title">AI Event Planner</h2>
        <p className="splash__tagline">Plan smarter. Spend better. Execute perfectly.</p>
        <div className="splash__bar" aria-hidden="true">
          <span />
        </div>
        <p className="splash__hint">Press any key to skip</p>
      </div>
    </div>
  );
}
