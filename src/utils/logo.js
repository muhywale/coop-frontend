const base = (process.env.REACT_APP_API_URL || "/api").replace(/\/api\/?$/, "");

export const logoSrc = (url) =>
  url && url.startsWith("/api/") ? `${base}${url}` : url;
