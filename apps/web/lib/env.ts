function requiredPublicEnv(name: "NEXT_PUBLIC_APP_URL" | "NEXT_PUBLIC_API_URL"): string {
  const value = process.env[name];
  if (value && value.length > 0) {
    return value;
  }

  if (name === "NEXT_PUBLIC_APP_URL") {
    return "http://localhost:3000";
  }

  return "http://localhost:4000";
}

export const publicEnv = {
  appUrl: requiredPublicEnv("NEXT_PUBLIC_APP_URL"),
  apiUrl: requiredPublicEnv("NEXT_PUBLIC_API_URL"),
} as const;
