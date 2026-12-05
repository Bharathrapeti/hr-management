export type Role = 'employee' | 'hr' | 'manager';
export type LoginMode = 'login' | 'signup' | 'reset';
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: 'EMPLOYEE' | 'HR_ADMIN';
  effectiveRoles?: string[];
  permissions?: string[];
  employeeId?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
};
export type AuthMessage = { message: string };

export const authBaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:8080';

let inMemoryCsrfToken: string | null = null;
let csrfInFlight: Promise<string | null> | null = null;

export function getInMemoryCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export function setInMemoryCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function resetCsrfState(): void {
  inMemoryCsrfToken = null;
  csrfInFlight = null;
}

export function csrfCookie(): string | undefined {
  if (typeof document === 'undefined' || !document.cookie) return undefined;
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
    ?.split('=')[1];
}

export async function ensureCsrf(force = false): Promise<string | null> {
  if (!force && inMemoryCsrfToken) return inMemoryCsrfToken;
  if (csrfInFlight) return csrfInFlight;

  csrfInFlight = (async () => {
    try {
      const data = await authRequest<{ token?: string }>('/api/auth/csrf');
      if (data?.token) {
        inMemoryCsrfToken = data.token;
      }
      return inMemoryCsrfToken;
    } finally {
      csrfInFlight = null;
    }
  })();

  return csrfInFlight;
}

export async function authRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnCsrf = false
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');

  if (method !== 'GET') {
    let token = inMemoryCsrfToken || csrfCookie();
    if (!token && path !== '/api/auth/csrf') {
      token = (await ensureCsrf()) || undefined;
    }
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
  }

  let response: Response;
  try {
    response = await fetch(`${authBaseUrl}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new Error('Unable to connect to the authentication service. Please check that the backend is running.');
  }

  // Synchronize in-memory token from cookie if available
  const cookieToken = csrfCookie();
  if (cookieToken && cookieToken !== inMemoryCsrfToken) {
    inMemoryCsrfToken = cookieToken;
  }

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    const isExplicitCsrfFailure =
      response.status === 403 &&
      (body?.code === 'CSRF_ERROR' ||
        (method !== 'GET' && !body?.error && !body?.message) ||
        (method !== 'GET' && typeof body?.error === 'string' && body.error.toLowerCase().includes('csrf')));

    if (isExplicitCsrfFailure) {
      inMemoryCsrfToken = null;

      // Safe, single-retry mechanism:
      // Only retry when explicitly opted in (e.g. login), never on requests that create accounts or dispatch OTPs
      if (retryOnCsrf) {
        try {
          await ensureCsrf(true);
          return await authRequest<T>(path, options, false);
        } catch {
          // If retry fails, proceed to standard error throw below
        }
      }
    }

    if (body?.error && typeof body.error === 'string') {
      throw new Error(body.error);
    }
    if (body?.message && typeof body.message === 'string') {
      throw new Error(body.message);
    }

    if (response.status === 401) {
      throw new Error('Authentication is required or the session is no longer valid. Please sign in again.');
    }
    if (response.status === 403) {
      if (isExplicitCsrfFailure) {
        throw new Error('Security validation failed. Please refresh the page and try again.');
      }
      throw new Error('You do not have permission to perform this action.');
    }
    if (response.status === 400) {
      throw new Error('Invalid request. Please check the entered information.');
    }
    if (response.status === 429) {
      throw new Error('Too many requests. Please try again later.');
    }
    if (response.status >= 500) {
      throw new Error('Authentication service error. Please try again shortly.');
    }

    throw new Error('Authentication request failed.');
  }

  return body as T;
}

export type DirectoryStatus = 'Active' | 'Inactive';

export type DirectoryEmployee = {
  id: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joiningDate: string;
  status: DirectoryStatus;
};

export type BackendUserSummary = {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  employeeId?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
};

export type BackendManagerPayload = {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  employeeId?: string;
  assignedCount: number;
  permissions: string[];
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
};

export type ManagerDirectorySummary = {
  id: number | string;
  name: string;
  email: string;
  employeeId?: string | null;
  department?: string;
  role: string;
  status: DirectoryStatus;
  assignedCount: number;
  permissions: string[];
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
};

export const SEED_DEMO_EMAILS = new Set([
  'maya.chen@northstar.edu',
  'jon.bell@northstar.edu',
  'priya.nair@northstar.edu',
  'elliot.hart@northstar.edu',
  'marcus.vance@northstar.edu',
  'elena.rostova@northstar.edu',
]);

export function mapBackendUsersToEmployees(
  users: BackendUserSummary[],
  prev: DirectoryEmployee[],
  defaultDate: string
): DirectoryEmployee[] {
  const existingByEmail = new Map<string, DirectoryEmployee>();
  prev.forEach((e) => existingByEmail.set(e.email.toLowerCase(), e));

  return users
    .filter((u) => u.role === 'EMPLOYEE')
    .map((u) => {
      const existing = existingByEmail.get(u.email.toLowerCase());
      return {
        id: u.employeeId || existing?.id || `EMP-${1042 + u.id}`,
        name: u.name,
        email: u.email,
        phone: u.mobileNumber || existing?.phone || '—',
        department: existing?.department || 'Student Services',
        designation: u.jobRole || existing?.designation || 'Employee',
        joiningDate: existing?.joiningDate || defaultDate,
        status: u.status === 'ACTIVE' ? 'Active' : 'Inactive',
      };
    });
}

export function calculateAttendanceCheckout(
  checkInTime: string,
  workDate: string,
  checkInAt?: number,
  nowMs: number = Date.now()
): { workingHours: string; status: 'Present' | 'Half day' | 'Absent' } {
  let startMs = typeof checkInAt === 'number' && !Number.isNaN(checkInAt) ? checkInAt : NaN;
  if (Number.isNaN(startMs) && checkInTime && workDate) {
    const parsed = new Date(`${workDate}T${checkInTime}:00`).getTime();
    if (!Number.isNaN(parsed)) {
      startMs = parsed;
    }
  }
  const elapsedSeconds = Number.isNaN(startMs) ? 0 : Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  let workingHours: string;
  if (hours > 0) {
    workingHours = `${hours}h ${String(minutes).padStart(2, '0')}m`;
  } else if (minutes > 0) {
    workingHours = `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  } else {
    workingHours = `${seconds}s`;
  }

  let status: 'Present' | 'Half day' | 'Absent';
  if (elapsedSeconds >= 6 * 3600) {
    status = 'Present';
  } else if (elapsedSeconds >= 3 * 3600) {
    status = 'Half day';
  } else {
    status = 'Absent';
  }

  return { workingHours, status };
}

export function mapBackendManagersToSummaries(
  data: BackendManagerPayload[],
  prev: ManagerDirectorySummary[]
): ManagerDirectorySummary[] {
  const existingByEmail = new Map<string, ManagerDirectorySummary>();
  prev.forEach((m) => existingByEmail.set(m.email.toLowerCase(), m));

  return data.map((d) => {
    const existing = existingByEmail.get(d.email.toLowerCase());
    return {
      id: d.id,
      name: d.name,
      email: d.email,
      employeeId: d.employeeId || existing?.employeeId,
      department: existing?.department || 'Operations',
      role: d.jobRole || existing?.role || 'Manager',
      status: d.status === 'ACTIVE' ? 'Active' : 'Inactive',
      assignedCount: d.assignedCount,
      permissions: d.permissions && d.permissions.length > 0 ? d.permissions : existing?.permissions || [],
      firstName: d.firstName ?? existing?.firstName,
      lastName: d.lastName ?? existing?.lastName,
      jobRole: d.jobRole ?? existing?.jobRole,
      age: d.age ?? existing?.age,
      gender: d.gender ?? existing?.gender,
      resumeFileName: d.resumeFileName ?? existing?.resumeFileName,
      mobileNumber: d.mobileNumber ?? existing?.mobileNumber,
    };
  });
}
