export function getRoomFromUrl(defaultCode: string) {
  if (typeof window === "undefined") return defaultCode;
  const params = new URLSearchParams(window.location.search);
  const r = params.get("room");
  return (r ? r : defaultCode).toUpperCase().slice(0, 8);
}
