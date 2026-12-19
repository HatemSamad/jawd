// True when the browser has already granted these permissions, so the custom permission screen can be skipped.
export async function alreadyGranted(kinds: ("microphone" | "camera")[]) {
  try {
    const r = await Promise.all(kinds.map((k) => navigator.permissions.query({ name: k as PermissionName })));
    return r.every((x) => x.state === "granted");
  } catch { return false; }
}
