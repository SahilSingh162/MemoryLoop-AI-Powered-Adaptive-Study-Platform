const TOKEN_KEY = "memoryloop_access_token";

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

function expireSession() {
  clearToken();
  window.dispatchEvent(new Event("memoryloop:auth-expired"));
}

export async function apiRequest(path, options = {}) {
  const {
    auth = true,
    body,
    headers: initialHeaders,
    ...requestOptions
  } = options;

  const headers = new Headers(initialHeaders);

  if (auth) {
    const token = getToken();

    if (!token) {
      expireSession();
      throw new Error("Please log in again.");
    }

    headers.set("Authorization", `Bearer ${token}`);
  }

  let requestBody;

  if (body !== undefined) {
    if (body instanceof FormData) {
      requestBody = body;
    } else {
      headers.set("Content-Type", "application/json");
      requestBody = JSON.stringify(body);
    }
  }

  let response;

  try {
    response = await fetch(`/api${path}`, {
      ...requestOptions,
      headers,
      body: requestBody,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;

    throw new Error(
      "Unable to connect to MemoryLoop. Check that the backend is running."
    );
  }

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      expireSession();
      throw new Error("Your session has expired. Please log in again.");
    }

    const message =
      typeof data?.detail === "string"
        ? data.detail
        : typeof data?.message === "string"
          ? data.message
          : `Request failed (${response.status})`;

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (text && data === null && !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Unexpected server response. Check that the Vite API proxy is configured.");
  }

  return data;
}
