import { BACKEND_URL } from "../utils/constants";

// Helper to get access token from localStorage
const getAccessToken = () => {
  const saved = localStorage.getItem("brs_auth");
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      return parsed.access_token;
    } catch (e) {
      return null;
    }
  }
  return null;
};

// Exponential backoff sleep helper
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Enhanced fetch client with auto-authorization headers and exponential backoff retry.
 */
async function request(path, options = {}) {
  const url = path.startsWith("http") ? path : `${BACKEND_URL}${path}`;
  
  // Set headers
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  const token = getAccessToken();
  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const fetchOptions = {
    ...options,
    headers,
  };

  const maxRetries = options.maxRetries ?? 3;
  let attempt = 0;

  while (attempt < maxRetries) {
    try {
      const response = await fetch(url, fetchOptions);

      // Retry on transient server errors (502, 503, 504)
      if (response.status >= 502 && response.status <= 504) {
        attempt++;
        if (attempt >= maxRetries) return response;
        
        const backoffMs = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        console.warn(`[API Client] Transient error ${response.status}. Retrying in ${Math.round(backoffMs)}ms... (Attempt ${attempt}/${maxRetries})`);
        await delay(backoffMs);
        continue;
      }

      return response;
    } catch (error) {
      attempt++;
      if (attempt >= maxRetries) throw error;

      const backoffMs = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
      console.warn(`[API Client] Network error: ${error.message}. Retrying in ${Math.round(backoffMs)}ms... (Attempt ${attempt}/${maxRetries})`);
      await delay(backoffMs);
    }
  }
}

export const apiClient = {
  get: (path, options = {}) => request(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) => 
    request(path, { 
      ...options, 
      method: "POST", 
      body: typeof body === "string" ? body : JSON.stringify(body) 
    }),
  put: (path, body, options = {}) => 
    request(path, { 
      ...options, 
      method: "PUT", 
      body: typeof body === "string" ? body : JSON.stringify(body) 
    }),
  delete: (path, options = {}) => request(path, { ...options, method: "DELETE" }),
};
