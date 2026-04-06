const USER_KEY = "friends_chat_user";

export type SessionUser = { id: string; username: string };

export function loadUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SessionUser;
    if (v?.id && v?.username) return v;
    return null;
  } catch {
    return null;
  }
}

export function saveUser(user: SessionUser) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearUser() {
  localStorage.removeItem(USER_KEY);
}
