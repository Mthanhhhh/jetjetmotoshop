const key = "motoshop.anonymousId";
export function anonymousId() {
  try {
    let id = localStorage.getItem(key);
    if (!id || !/^[-a-f0-9]{36}$/i.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return undefined;
  }
}
export function sessionId() {
  try {
    const now = Date.now(),
      last = Number(sessionStorage.getItem("motoshop.sessionAt") || 0);
    let id = sessionStorage.getItem("motoshop.sessionId");
    if (
      !id ||
      !/^[-a-f0-9]{36}$/i.test(id) ||
      !Number.isFinite(last) ||
      now - last > 30 * 60 * 1000
    ) {
      id = crypto.randomUUID();
      sessionStorage.setItem("motoshop.sessionId", id);
    }
    sessionStorage.setItem("motoshop.sessionAt", String(now));
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
export function trackingConsent() {
  try {
    return localStorage.getItem("motoshop.consent") === "yes";
  } catch {
    return false;
  }
}
export function rotateIdentity() {
  try {
    localStorage.removeItem(key);
    localStorage.removeItem("motoshop.consent");
    sessionStorage.removeItem("motoshop.sessionId");
    sessionStorage.removeItem("motoshop.sessionAt");
  } catch {
    /* Storage is optional. */
  }
  window.dispatchEvent(new Event("motoshop:consent"));
}
