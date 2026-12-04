import { API_BASE_URL } from "./api-base";

type RegisterPayload = {
  email: string;
  password: string;
  displayName: string;
  phoneNumber?: string;
  role: "pet-owner" | "veterinarian" | "admin";
  mustChangePassword?: boolean;
  // Veterinarian profile fields, persisted by auth-service when an admin
  // provisions the account so the roster survives outside this browser.
  doctorRegistrationNumber?: string;
  age?: string;
  gender?: string;
  dateOfBirth?: string;
  specialization?: string;
  address?: string;
  photoURL?: string;
  /** Optional VCSL certificate photo (vet self sign-up). */
  vcslCertificate?: string;
};

export type ManagedUser = {
  id: string;
  doctorRegistrationNumber: string;
  name: string;
  age: string;
  email: string;
  phone: string;
  gender: string;
  dateOfBirth: string;
  specialization: string;
  address: string;
  photoDataUrl?: string;
  // pending/rejected: a vet who signed up themselves, awaiting or refused approval.
  status: "pending" | "active" | "inactive" | "rejected";
  /** Matched the VCSL public register at sign-up, so no admin approval was needed. */
  vcslVerified?: boolean;
  vcslVerifiedAt?: string;
  vcslRegisteredName?: string;
  hasVcslCertificate?: boolean;
  createdAt: string;
};

type LoginPayload = {
  email: string;
  password: string;
};

type AuthResponse = {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  token: string;
  mustChangePassword?: boolean;
};

// A self-registered veterinarian gets status "pending" and no token: they can't
// sign in until an administrator approves the account.
// One whose VCSL number and name match the register comes back "active".
type RegisterResponse = Omit<AuthResponse, "token"> & { token?: string; status?: "pending" | "active"; vcslVerified?: boolean };

/** Auth failure carrying the server's machine-readable reason, e.g. "account_pending". */
export class AuthError extends Error {
  constructor(message: string, readonly code?: string, readonly detail?: string) {
    super(message);
    this.name = "AuthError";
  }
}

export type AuthProfile = {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  phoneNumber?: string;
  address?: string;
  photoURL?: string;
  dateOfBirth?: string;
  specialization?: string;
  bio?: string;
  /** ISO time of the latest sign-in (profile "Last login"). */
  lastLoginAt?: string;
};

export type UpdateAuthProfilePayload = {
  displayName?: string;
  phoneNumber?: string;
  address?: string;
  photoURL?: string;
  dateOfBirth?: string;
  specialization?: string;
  bio?: string;
  preferredLanguage?: "en" | "si" | "ta";
};

export type ResetPasswordPayload = {
  token: string;
  password: string;
};

export type ForgotPasswordPayload = {
  email: string;
};

async function authFetch<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/auth${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new AuthError(data.message || "Request failed", data.code, typeof data.detail === "string" ? data.detail : undefined);
  }
  return data.data as T;
}

export type VcslCheck = { status: "match" | "name_mismatch" | "not_found" | "in_use"; qualification?: string };

/** Live sign-up check against the VCSL register (status only, never the registered name). */
export async function checkVcsl(regNo: string, name: string, signal?: AbortSignal): Promise<VcslCheck> {
  const response = await fetch(`${API_BASE_URL}/api/auth/vcsl/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ regNo, name }),
    signal,
  });
  if (!response.ok) throw new Error(`VCSL check failed (${response.status})`);
  return ((await response.json()) as { data: VcslCheck }).data;
}

export async function registerUser(payload: RegisterPayload): Promise<RegisterResponse> {
  // Admin-provisioned accounts (veterinarians) require the admin's token
  const { getAccessToken } = await import("./session");
  const callerToken = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(callerToken ? { Authorization: `Bearer ${callerToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new AuthError(data.message || "Request failed", data.code, typeof data.detail === "string" ? data.detail : undefined);
  }
  return data.data as RegisterResponse;
}

export type VcslRegisterStatus = { lastSyncAt: string | null; count: number; lastError: string | null; running: boolean };

async function adminAuthRequest<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T> {
  const { getAccessToken } = await import("./session");
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/auth${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || "Request failed");
  return data.data as T;
}

/** The local copy of the VCSL register used for automatic vet verification. */
export const getVcslStatus = () => adminAuthRequest<VcslRegisterStatus>("/vcsl/status");
export const refreshVcslRegister = () => adminAuthRequest<VcslRegisterStatus>("/vcsl/sync", "POST");
export const getVcslCertificate = (uid: string) =>
  adminAuthRequest<{ image: string }>(`/users/${encodeURIComponent(uid)}/vcsl-certificate`).then((d) => d.image);

export async function changePassword(token: string, currentPassword: string, newPassword: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new AuthError(data.message || "Password change failed", data.code);
  }
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return authFetch<AuthResponse>("/login", payload);
}

/** "Continue with Google": auth-service verifies Google's ID token and signs in (or creates a pet-owner account). */
export async function googleLogin(idToken: string, role?: string, preferredLanguage?: string): Promise<AuthResponse & { created?: boolean }> {
  return authFetch<AuthResponse & { created?: boolean }>("/google", { idToken, role, preferredLanguage });
}

export async function verifyToken(token: string) {
  const response = await fetch(`${API_BASE_URL}/api/auth/verify`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Token verification failed");
  }
  return data.data;
}

/** Admin roster, server-backed. Replaces the localStorage vet list. */
export async function listUsersByRole(role: "veterinarian" | "pet-owner" | "admin"): Promise<ManagedUser[]> {
  const { getAccessToken } = await import("./session");
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/auth/users?role=${encodeURIComponent(role)}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to fetch users");
  }
  return data.data as ManagedUser[];
}

export async function updateManagedUser(uid: string, payload: Partial<ManagedUser>): Promise<ManagedUser> {
  const { getAccessToken } = await import("./session");
  const token = getAccessToken();
  // Map the roster shape back onto the auth-service field names.
  const body: Record<string, unknown> = {
    displayName: payload.name,
    phoneNumber: payload.phone,
    address: payload.address,
    photoURL: payload.photoDataUrl,
    dateOfBirth: payload.dateOfBirth,
    specialization: payload.specialization,
    doctorRegistrationNumber: payload.doctorRegistrationNumber,
    age: payload.age,
    gender: payload.gender,
    status: payload.status,
  };
  Object.keys(body).forEach((key) => body[key] === undefined && delete body[key]);
  const response = await fetch(`${API_BASE_URL}/api/auth/users/${encodeURIComponent(uid)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to update user");
  }
  return data.data as ManagedUser;
}

export async function deleteManagedUser(uid: string): Promise<void> {
  const { getAccessToken } = await import("./session");
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/auth/users/${encodeURIComponent(uid)}`, {
    method: "DELETE",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to delete user");
  }
}

export async function getMyProfile(token: string): Promise<AuthProfile> {
  const response = await fetch(`${API_BASE_URL}/api/auth/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to fetch profile");
  }
  return data.data as AuthProfile;
}

export async function updateMyProfile(token: string, payload: UpdateAuthProfilePayload): Promise<AuthProfile> {
  const response = await fetch(`${API_BASE_URL}/api/auth/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to update profile");
  }
  return data.data as AuthProfile;
}

export async function resetPassword(payload: ResetPasswordPayload): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to reset password");
  }
}

export async function forgotPassword(payload: ForgotPasswordPayload): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to request password reset");
  }
}
