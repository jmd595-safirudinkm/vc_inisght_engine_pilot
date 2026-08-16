if (typeof window !== "undefined") {
  throw new Error("A server-only module was imported into a browser runtime");
}

export const serverOnly = true;
