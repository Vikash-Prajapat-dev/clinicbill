/** Runs once when the server starts. */
export async function register() {
  // The demo resets itself instead (Phase 6).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DEMO_MODE !== "true") {
    const { retentionDays, runRetention } = await import("@/lib/retention");
    const days = retentionDays(process.env.RETENTION_DAYS);
    if (days === null) {
      console.warn("Retention is off: RETENTION_DAYS must be a whole number of 30 or more.");
      return;
    }

    const run = async () => {
      try {
        const count = await runRetention(days);
        if (count > 0) console.log(`Retention: anonymised ${count} patients.`);
      } catch (error) {
        console.error("Retention failed", error);
      }
    };
    // Every few hours rather than at a set time, since a clinic PC is often off at night.
    setTimeout(run, 60_000).unref();
    setInterval(run, 6 * 60 * 60 * 1000).unref();
  }
}
