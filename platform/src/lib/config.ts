// Product-wide settings. Change the name here (or via NEXT_PUBLIC_APP_NAME).
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Baobab Code Map";

export function appUrl(path = "") {
  const base = (process.env.AUTH_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

export const enabledProviders = {
  github: Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
  google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
};
