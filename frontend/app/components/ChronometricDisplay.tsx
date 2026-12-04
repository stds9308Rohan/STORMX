
"use client";

import { useEffect, useState } from "react";
import "./chronometric-display.css";

function getTime(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export default function ChronometricDisplay() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());

    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const utc = now ? getTime(now, "UTC") : "--:--:--";
  const ist = now ? getTime(now, "Asia/Kolkata") : "--:--:--";

  const utcDate = now
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC",
        weekday: "long",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(now)
    : "SYNCHRONIZING";

  const utcParts = utc.split(":");
  const istParts = ist.split(":");

  return (
    <section className="chrono-shell">
      <div className="chrono-grid" />

      <div className="chrono-heading">
        <div>
          <span className="chrono-eyebrow">
            STORMX / CHRONOMETRIC COMMAND SYSTEM
          </span>
          <h2>GLOBAL TIME SYNCHRONIZATION</h2>
        </div>

        <div className="chrono-sync">
          <span className="chrono-pulse" />
          LIVE CLOCK
          <span className="chrono-sync-divider">/</span>
          UTC REFERENCE
        </div>
      </div>

      <div className="chrono-stage">
        <div className="chrono-orbit chrono-orbit-one" />
        <div className="chrono-orbit chrono-orbit-two" />

        <div className="chrono-earth">
          <div className="chrono-earth-sphere" />
          <div className="chrono-earth-atmosphere" />
        </div>

        <div className="chrono-center">
          <div className="chrono-main-label">
            UNIVERSAL COORDINATED TIME
          </div>

          <div className="chrono-utc">
            {utcParts.map((part, index) => (
              <span key={index}>
                {part}
                {index < 2 && <i>:</i>}
              </span>
            ))}
          </div>

          <div className="chrono-utc-offset">
            UTC <strong>+00:00</strong>
          </div>

          <div className="chrono-divider" />

          <div className="chrono-secondary">
            <div className="chrono-secondary-label">
              INDIA STANDARD TIME
            </div>

            <div className="chrono-ist">
              {istParts.map((part, index) => (
                <span key={index}>
                  {part}
                  {index < 2 && <i>:</i>}
                </span>
              ))}
            </div>

            <div className="chrono-ist-offset">
              UTC <strong>+05:30</strong>
            </div>
          </div>
        </div>

        <div className="chrono-side-data chrono-left">
          <span>REFERENCE</span>
          <strong>EARTH / UTC</strong>
          <span>ROTATION MODEL</span>
          <strong>CONTINUOUS</strong>
        </div>

        <div className="chrono-side-data chrono-right">
          <span>DATE / UTC</span>
          <strong>{utcDate}</strong>
          <span>TIME STANDARD</span>
          <strong>24 HOUR</strong>
        </div>
      </div>

      <div className="chrono-footer">
        <span>
          <i className="chrono-footer-dot" />
          CHRONOMETRIC ENGINE ACTIVE
        </span>
        <span>UTC OFFSET: +00:00</span>
        <span>IST OFFSET: +05:30</span>
        <span>UPDATE INTERVAL: 1 SEC</span>
      </div>
    </section>
  );
}
