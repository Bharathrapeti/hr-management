import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  Activity, AlertCircle, AlertTriangle, ArrowRight, BarChart3, Bell, Briefcase, CalendarCheck2,
  CalendarDays, Camera, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Download,
  ExternalLink, Eye, EyeOff, File, FileCheck, FilePlus, FileText, Filter, Heart, Home, LayoutDashboard, ListFilter, Lock, LogIn, LogOut, Mail, Menu,
  Paperclip, Pencil, Phone, Plane, Play, Plus, Search, Send, Settings, ShieldCheck, Trash2, UploadCloud, UserCheck, UserCog, UserPlus, UserRound, Users,
  X, XCircle
} from 'lucide-react';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';

const queryClient = new QueryClient();

import {
  type Role,
  type LoginMode,
  type AuthUser,
  type AuthMessage,
  type DirectoryStatus,
  type DirectoryEmployee,
  type BackendUserSummary,
  type BackendManagerPayload,
  type ManagerDirectorySummary,
  SEED_DEMO_EMAILS,
  calculateAttendanceCheckout,
  mapBackendUsersToEmployees,
  mapBackendManagersToSummaries,
  authBaseUrl,
  ensureCsrf,
  authRequest,
  csrfCookie,
} from '@/lib/auth-client';

type Status = DirectoryStatus;
type AttendanceStatus = 'Present' | 'Half day' | 'Late' | 'Absent' | 'On leave';
type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';
type User = { id: string; name: string; email: string; role: Role; status: Status };
type Employee = DirectoryEmployee;
type Attendance = { employeeId: string; workDate: string; checkIn: string; checkOut: string; status: AttendanceStatus; workingHours: string; checkInAt?: number };

type LeaveAttachment = {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  uploadedAt: string;
};

type LeaveRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  appliedDate: string;
  approvedBy: string;
  attachments?: LeaveAttachment[];
  managerRecommendation?: 'Recommended' | 'Flagged' | 'Pending';
  managerNote?: string;
  managerReviewedBy?: string;
  managerReviewedAt?: string;
  hrResolutionNote?: string;
};
type Department = { id: string; name: string; employeeCount: number };
type DemoAccount = { email: string; password: string; role: Role };

type PersonalDetails = {
  userId?: number;
  id?: number;
  employeeId?: string | null;
  name?: string;
  fullName?: string;
  email: string;
  gender: string | null;
  dateOfBirth: string | null;
  age: number | null;
  residentialAddress: string | null;
  mobileNumber: string | null;
  role: string;
  status: string;
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  resumeFileName?: string | null;
};

type CorrectionRequest = {
  id: number;
  userId: number;
  employeeName: string;
  employeeEmail: string;
  requestedChanges: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  submittedAt: string;
  resolvedByHrUserId?: number | null;
  resolverName?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
};

type EligibleManager = {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  employeeId?: string | null;
};

type BackendUser = BackendUserSummary;

type ManagerSummary = ManagerDirectorySummary;

function computeAge(dobStr: string | null | undefined): number | null {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

const demoAccounts: DemoAccount[] = [];

const today = new Date().toISOString().slice(0, 10);

function getActiveEmployee(
  currentUser: AuthUser | null | undefined,
  employees: Employee[]
): Employee | null {
  if (!currentUser) return null;
  const match = employees.find(
    (e) => e.email.toLowerCase() === currentUser.email.toLowerCase()
  );
  if (match) return match;

  const uniqueId = currentUser.employeeId || `EMP-${1040 + currentUser.id}`;
  return {
    id: uniqueId,
    name: currentUser.name,
    email: currentUser.email,
    phone: '—',
    department: 'Student Services',
    designation: currentUser.role === 'HR_ADMIN' ? 'HR Administrator' : 'Employee',
    joiningDate: today,
    status: 'Active',
  };
}
const seedAttendance: Attendance[] = [
  { employeeId: 'EMP-1042', workDate: today, checkIn: '08:47', checkOut: '', status: 'Present', workingHours: '—' },
  { employeeId: 'EMP-1037', workDate: today, checkIn: '08:56', checkOut: '', status: 'Present', workingHours: '—' },
  { employeeId: 'EMP-1028', workDate: today, checkIn: '09:18', checkOut: '', status: 'Late', workingHours: '—' },
  { employeeId: 'EMP-0991', workDate: today, checkIn: '', checkOut: '', status: 'Absent', workingHours: '—' },
  { employeeId: 'EMP-1042', workDate: '2025-03-18', checkIn: '08:51', checkOut: '17:12', status: 'Present', workingHours: '8h 21m' },
  { employeeId: 'EMP-1042', workDate: '2025-03-17', checkIn: '08:43', checkOut: '17:04', status: 'Present', workingHours: '8h 21m' },
  { employeeId: 'EMP-1042', workDate: '2025-03-14', checkIn: '09:06', checkOut: '17:20', status: 'Late', workingHours: '8h 14m' },
];
const sampleMedicalCertificateDataUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="780" viewBox="0 0 600 780" fill="none">
  <rect width="600" height="780" fill="#FFFFFF" rx="8"/>
  <rect x="20" y="20" width="560" height="740" fill="none" stroke="#2563EB" stroke-width="2" stroke-dasharray="4 4"/>
  <circle cx="80" cy="80" r="32" fill="#EFF6FF" stroke="#2563EB" stroke-width="2"/>
  <path d="M80 62 V98 M62 80 H98" stroke="#2563EB" stroke-width="4" stroke-linecap="round"/>
  <text x="130" y="70" font-family="sans-serif" font-size="20" font-weight="bold" fill="#1E293B">ST. JUDE MEDICAL CLINIC</text>
  <text x="130" y="90" font-family="sans-serif" font-size="12" fill="#64748B">450 University Ave, Suite 300 · Dept. of Internal Medicine</text>
  <text x="130" y="105" font-family="sans-serif" font-size="11" fill="#94A3B8">Tel: (555) 019-8234 · Reg No: MED-88421</text>
  <line x1="50" y1="130" x2="550" y2="130" stroke="#CBD5E1" stroke-width="1.5"/>
  <text x="300" y="170" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="#0F172A" text-decoration="underline">MEDICAL FITNESS &amp; SICK LEAVE CERTIFICATE</text>
  <text x="50" y="220" font-family="sans-serif" font-size="13" fill="#334155">Date of Examination: <tspan font-weight="bold">March 10, 2025</tspan></text>
  <text x="50" y="250" font-family="sans-serif" font-size="13" fill="#334155">Patient Name: <tspan font-weight="bold">Priya Nair (EMP-1028)</tspan></text>
  <text x="50" y="280" font-family="sans-serif" font-size="13" fill="#334155">Diagnosis: <tspan font-weight="bold">Acute Viral Gastritis &amp; Dehydration</tspan></text>
  <text x="50" y="320" font-family="sans-serif" font-size="13" fill="#334155">Clinical Advice &amp; Recommendation:</text>
  <rect x="50" y="335" width="500" height="120" fill="#F8FAFC" stroke="#E2E8F0" rx="6"/>
  <text x="70" y="365" font-family="sans-serif" font-size="12" fill="#475569">This is to certify that the patient mentioned above was examined and</text>
  <text x="70" y="388" font-family="sans-serif" font-size="12" fill="#475569">diagnosed with acute viral gastroenteritis with severe dehydration.</text>
  <text x="70" y="411" font-family="sans-serif" font-size="12" fill="#475569">Complete bed rest and prescribed intravenous hydration therapy were advised</text>
  <text x="70" y="434" font-family="sans-serif" font-size="12" font-weight="bold" fill="#2563EB">from March 10, 2025 for 1 to 2 days for recovery.</text>
  <text x="50" y="500" font-family="sans-serif" font-size="12" fill="#64748B">Prescribed Medications: Oral Rehydration Salts, Ondansetron, Probiotics.</text>
  <text x="50" y="525" font-family="sans-serif" font-size="12" fill="#64748B">Fitness to resume duty: <tspan font-weight="bold" fill="#059669">Expected March 11, 2025 upon follow-up.</tspan></text>
  <circle cx="460" cy="620" r="45" fill="none" stroke="#DC2626" stroke-width="2" stroke-dasharray="3 3"/>
  <text x="460" y="615" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="bold" fill="#DC2626">ST. JUDE CLINIC</text>
  <text x="460" y="628" text-anchor="middle" font-family="sans-serif" font-size="8" fill="#DC2626">OFFICIAL VERIFIED</text>
  <text x="460" y="640" text-anchor="middle" font-family="sans-serif" font-size="8" fill="#DC2626">MAR 10, 2025</text>
  <text x="460" y="690" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1E293B">Dr. Sarah Jenkins, M.D.</text>
  <text x="460" y="705" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#64748B">Attending Physician · Lic #84920</text>
</svg>
`);

function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const seedLeaves: LeaveRequest[] = [
  {
    id: 'LV-2208',
    employeeId: 'EMP-1037',
    employeeName: 'Jon Bell',
    leaveType: 'Personal leave',
    fromDate: '2025-03-24',
    toDate: '2025-03-24',
    reason: 'Family appointment',
    status: 'Pending',
    appliedDate: '2025-03-19',
    approvedBy: '—',
    managerRecommendation: 'Pending',
  },
  {
    id: 'LV-2207',
    employeeId: 'EMP-1042',
    employeeName: 'Maya Chen',
    leaveType: 'Annual leave',
    fromDate: '2025-04-03',
    toDate: '2025-04-04',
    reason: 'Personal travel',
    status: 'Approved',
    appliedDate: '2025-03-12',
    approvedBy: 'Avery Morgan',
    managerRecommendation: 'Recommended',
    managerNote: 'Travel schedule checked, team coverage confirmed.',
    managerReviewedBy: 'Jordan Reed (Manager)',
    managerReviewedAt: '2025-03-12',
  },
  {
    id: 'LV-2202',
    employeeId: 'EMP-1028',
    employeeName: 'Priya Nair',
    leaveType: 'Sick leave',
    fromDate: '2025-03-10',
    toDate: '2025-03-10',
    reason: 'Acute viral gastritis - medical rest advised',
    status: 'Approved',
    appliedDate: '2025-03-10',
    approvedBy: 'Avery Morgan',
    managerRecommendation: 'Recommended',
    managerNote: 'Valid clinic certificate submitted by employee and verified.',
    managerReviewedBy: 'Jordan Reed (Manager)',
    managerReviewedAt: '2025-03-10',
    attachments: [
      {
        id: 'att-seed-01',
        name: 'St_Jude_Medical_Certificate_Priya_Nair.svg',
        size: 14200,
        type: 'image/svg+xml',
        dataUrl: sampleMedicalCertificateDataUrl,
        uploadedAt: '2025-03-10T08:30:00Z',
      },
    ],
  },
];
const seedDepartments: Department[] = [
  { id: 'D-01', name: 'Student Services', employeeCount: 18 },
  { id: 'D-02', name: 'Admissions', employeeCount: 12 },
  { id: 'D-03', name: 'Academic Affairs', employeeCount: 9 },
  { id: 'D-04', name: 'Library Services', employeeCount: 7 },
];

function useLocalState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    try { return JSON.parse(saved) as T; } catch { return fallback; }
  });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)); }, [key, value]);
  return [value, setValue] as const;
}

function formatDate(value: string) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
}
function initials(name: string) {
  if (!name) return 'U';
  const parts = name.split(' ').filter(Boolean);
  return (parts.map((part) => part[0]).join('').slice(0, 2).toUpperCase()) || 'U';
}
function cx(...parts: Array<string | false | undefined>) { return parts.filter(Boolean).join(' '); }

type UserProfileData = {
  userId?: number;
  photo: string | null;
  about: string;
  displayName?: string;
  fullName?: string;
  gender?: string;
  country?: string;
  language?: string;
  timeZone?: string;
  mobileNumber?: string;
  residentialAddress?: string;
  secondaryEmails?: Array<{ email: string; addedAt?: string; label?: string }>;
  updatedAt?: number;
};

type WhatsAppProfileData = UserProfileData;

const ALL_PROFILES_KEY = 'meridian_all_user_profiles';

const PROFESSIONAL_STATUS_PRESETS = [
  { label: 'Available', emoji: '🟢' },
  { label: 'At work', emoji: '💼' },
  { label: 'In a meeting', emoji: '📅' },
  { label: 'Working remotely', emoji: '🏠' },
  { label: 'Focus mode', emoji: '⚡' },
  { label: 'On annual leave', emoji: '🌴' },
  { label: 'Urgent matters only', emoji: '📞' },
  { label: 'Business travel', emoji: '✈️' },
];

const WHATSAPP_PRESET_STATUSES = PROFESSIONAL_STATUS_PRESETS;

function loadAllUserProfiles(): Record<string, UserProfileData> {
  try {
    const raw = localStorage.getItem(ALL_PROFILES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function loadUserProfile(identifier?: string | number): UserProfileData {
  const defaultProfile: UserProfileData = {
    photo: null,
    about: 'Available',
    displayName: '',
    fullName: '',
    gender: '',
    country: 'United States',
    language: 'English (US)',
    timeZone: '(GMT-05:00) Eastern Time (US & Canada)',
    mobileNumber: '',
    residentialAddress: '',
    secondaryEmails: [],
  };
  if (!identifier) {
    return defaultProfile;
  }
  const clean = String(identifier).toLowerCase().trim();
  const all = loadAllUserProfiles();
  if (all[clean]) {
    return { ...defaultProfile, ...all[clean] };
  }
  try {
    const raw = localStorage.getItem(`meridian_profile_${clean}`);
    if (raw) return { ...defaultProfile, ...JSON.parse(raw) };
  } catch {}
  try {
    const rawOld = localStorage.getItem(`meridian_whatsapp_profile_${clean}`);
    if (rawOld) return { ...defaultProfile, ...JSON.parse(rawOld) };
  } catch {}
  return defaultProfile;
}

function saveUserProfile(
  userRef: { email?: string; id?: string | number; employeeId?: string; name?: string } | string | number | undefined,
  data: UserProfileData
) {
  try {
    const all = loadAllUserProfiles();
    const updatedData = { ...data, updatedAt: Date.now() };

    const keys: string[] = [];
    if (typeof userRef === 'object' && userRef !== null) {
      if (userRef.email) keys.push(userRef.email.toLowerCase().trim());
      if (userRef.employeeId) keys.push(userRef.employeeId.toLowerCase().trim());
      if (userRef.id !== undefined && userRef.id !== null) keys.push(String(userRef.id).toLowerCase().trim());
      if (userRef.name) keys.push(userRef.name.toLowerCase().trim());
    } else if (userRef) {
      keys.push(String(userRef).toLowerCase().trim());
    } else {
      keys.push('default');
    }

    for (const k of keys) {
      all[k] = updatedData;
      localStorage.setItem(`meridian_profile_${k}`, JSON.stringify(updatedData));
      localStorage.setItem(`meridian_whatsapp_profile_${k}`, JSON.stringify(updatedData));
    }
    localStorage.setItem(ALL_PROFILES_KEY, JSON.stringify(all));

    window.dispatchEvent(new CustomEvent('meridian-profile-updated', { detail: { keys, data: updatedData } }));
  } catch (e) {
    console.error('Failed to save profile in localStorage', e);
  }
}

function clearLocalUserData(userRef: {
  email?: string | null;
  employeeId?: string | null;
  userId?: string | number | null;
  name?: string | null;
}) {
  try {
    const keys: string[] = [];
    if (userRef.email) keys.push(userRef.email.toLowerCase().trim());
    if (userRef.employeeId) keys.push(userRef.employeeId.toLowerCase().trim());
    if (userRef.userId !== undefined && userRef.userId !== null) keys.push(String(userRef.userId).toLowerCase().trim());
    if (userRef.name) keys.push(userRef.name.toLowerCase().trim());

    const all = loadAllUserProfiles();
    for (const k of keys) {
      delete all[k];
      localStorage.removeItem(`meridian_profile_${k}`);
      localStorage.removeItem(`meridian_whatsapp_profile_${k}`);
      localStorage.removeItem(`meridian-profile-${k}`);
    }
    localStorage.setItem(ALL_PROFILES_KEY, JSON.stringify(all));

    if (userRef.employeeId) {
      const empIdLower = userRef.employeeId.toLowerCase().trim();
      try {
        const rawAtt = localStorage.getItem('meridian-attendance');
        if (rawAtt) {
          const parsed = JSON.parse(rawAtt) as Attendance[];
          localStorage.setItem(
            'meridian-attendance',
            JSON.stringify(parsed.filter((a) => a.employeeId.toLowerCase() !== empIdLower))
          );
        }
      } catch {}
      try {
        const rawLeaves = localStorage.getItem('meridian-leaves');
        if (rawLeaves) {
          const parsed = JSON.parse(rawLeaves) as LeaveRequest[];
          localStorage.setItem(
            'meridian-leaves',
            JSON.stringify(parsed.filter((l) => l.employeeId.toLowerCase() !== empIdLower))
          );
        }
      } catch {}
    }

    window.dispatchEvent(new CustomEvent('meridian-profile-updated', { detail: { keys, cleared: true } }));
  } catch (e) {
    console.error('Failed to clear local user data', e);
  }
}

const loadWhatsAppProfile = loadUserProfile;
const saveWhatsAppProfile = saveUserProfile;

function getUserPhoto(user?: { email?: string; id?: string | number; employeeId?: string; name?: string } | string | null): string | null {
  if (!user) return null;
  if (typeof user === 'string') {
    const direct = loadUserProfile(user);
    if (direct.photo) return direct.photo;
    const all = loadAllUserProfiles();
    return all[user.toLowerCase().trim()]?.photo || null;
  }
  if (user.email) {
    const byEmail = loadUserProfile(user.email);
    if (byEmail.photo) return byEmail.photo;
  }
  if (user.employeeId) {
    const byEmpId = loadUserProfile(user.employeeId);
    if (byEmpId.photo) return byEmpId.photo;
  }
  if (user.id !== undefined && user.id !== null) {
    const byId = loadUserProfile(user.id);
    if (byId.photo) return byId.photo;
  }
  if (user.name) {
    const byName = loadUserProfile(user.name);
    if (byName.photo) return byName.photo;
  }
  const all = loadAllUserProfiles();
  if (user.email && all[user.email.toLowerCase().trim()]?.photo) {
    return all[user.email.toLowerCase().trim()].photo;
  }
  if (user.employeeId && all[user.employeeId.toLowerCase().trim()]?.photo) {
    return all[user.employeeId.toLowerCase().trim()].photo;
  }
  if (user.name && all[user.name.toLowerCase().trim()]?.photo) {
    return all[user.name.toLowerCase().trim()].photo;
  }
  return null;
}

type ResumePayload = {
  fileName: string;
  contentType: string;
  fileSize: number;
  dataUrl: string;
};

function inferResumeMimeType(fileName: string, rawType?: string): string {
  if (rawType && rawType.trim() && rawType.trim().toLowerCase() !== 'application/octet-stream') {
    return rawType.trim();
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.doc')) {
    return 'application/msword';
  }
  return 'application/pdf';
}

function readResumeFile(file: File): Promise<ResumePayload> {
  return new Promise((resolve, reject) => {
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Resume file size must not exceed 10MB.'));
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase();
    const allowedExts = ['pdf', 'doc', 'docx'];
    if (!ext || !allowedExts.includes(ext)) {
      reject(new Error('Please upload a PDF or DOC/DOCX document.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      resolve({
        fileName: file.name,
        contentType: inferResumeMimeType(file.name, file.type),
        fileSize: file.size,
        dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read selected resume file.'));
    reader.readAsDataURL(file);
  });
}

async function fetchResumeBlob(
  endpoint: string,
  fallbackName?: string | null
): Promise<{ blob: Blob; name: string; type: string }> {
  const response = await fetch(`${authBaseUrl}${endpoint}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('No resume document was found for this account.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('You are not authorized to view this resume.');
    }
    throw new Error('Unable to load resume document.');
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const name = match?.[1] || fallbackName || 'resume.pdf';
  const type = inferResumeMimeType(name, response.headers.get('Content-Type') || blob.type);
  return { blob, name, type };
}

async function fetchResumeAttachment(endpoint: string, fallbackName?: string | null): Promise<LeaveAttachment> {
  const { blob, name, type } = await fetchResumeBlob(endpoint, fallbackName);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read resume file.'));
    reader.readAsDataURL(blob);
  });
  return {
    id: `resume-${Date.now()}`,
    name,
    size: blob.size,
    type,
    dataUrl,
    uploadedAt: new Date().toISOString(),
  };
}

async function downloadResumeAttachment(endpoint: string, fallbackName?: string | null): Promise<void> {
  const sep = endpoint.includes('?') ? '&' : '?';
  const { blob, name } = await fetchResumeBlob(`${endpoint}${sep}download=true`, fallbackName);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function DocumentViewerModal({
  doc,
  onClose,
}: {
  doc: LeaveAttachment | null;
  onClose: () => void;
}) {
  if (!doc) return null;

  const isImage = doc.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(doc.name);
  const isPdf = doc.type.includes('pdf') || /\.pdf$/i.test(doc.name);

  return (
    <FixedModal>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      >
      <div
        className="relative max-w-3xl w-full rounded-2xl bg-white dark:bg-card border border-border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4 bg-muted/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground truncate">{doc.name}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {formatFileSize(doc.size)} · Uploaded {doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString() : 'recently'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={doc.dataUrl}
              download={doc.name}
              data-testid="button-download-doc"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Download size={14} /> Download
            </a>
            <button
              type="button"
              data-testid="button-close-doc-modal"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Viewer */}
        <div className="flex-1 overflow-auto p-5 bg-slate-50 dark:bg-muted/10 flex items-center justify-center min-h-[360px]">
          {isImage ? (
            <img
              src={doc.dataUrl}
              alt={doc.name}
              className="max-h-[65vh] max-w-full rounded-lg object-contain shadow-md border border-slate-200 dark:border-border"
            />
          ) : isPdf ? (
            <div className="w-full h-[65vh] flex flex-col">
              <iframe
                src={doc.dataUrl}
                title={doc.name}
                className="w-full flex-1 rounded-lg border border-border bg-white shadow-xs"
              />
              <p className="text-center text-xs text-muted-foreground mt-2">
                If the document does not render directly in your browser,{' '}
                <a href={doc.dataUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                  open in new tab
                </a>{' '}
                or use Download above.
              </p>
            </div>
          ) : (
            <div className="text-center p-8 max-w-md">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary mx-auto mb-4">
                <FileText size={32} />
              </div>
              <h4 className="text-base font-bold text-foreground">{doc.name}</h4>
              <p className="text-xs text-muted-foreground mt-1 mb-5">
                This document ({formatFileSize(doc.size)}) can be saved and viewed locally on your device.
              </p>
              <a
                href={doc.dataUrl}
                download={doc.name}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
              >
                <Download size={16} /> Download {doc.name}
              </a>
            </div>
          )}
        </div>
      </div>
      </div>
    </FixedModal>
  );
}

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (confirmationWord: string) => Promise<void>;
  title?: string;
  accountName?: string;
  accountEmail?: string;
  accountRole?: string;
}

function DeleteConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  accountName,
  accountEmail,
  accountRole,
}: DeleteConfirmationModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [confirmationInput, setConfirmationInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setConfirmationInput('');
      setBusy(false);
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFinalConfirm = async () => {
    if (confirmationInput !== 'Delete') return;
    setBusy(true);
    setError('');
    try {
      await onConfirm('Delete');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete account deletion.';
      setError(
        msg === 'Not Found'
          ? 'Unable to reach the deletion endpoint. Please verify the backend service is running and updated.'
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  const displayName = accountName ? (accountEmail ? `${accountName} (${accountEmail})` : accountName) : 'your account';

  return (
    <FixedModal>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={busy ? undefined : onClose}
      >
        <div
          className="relative max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-card border border-border p-6 shadow-2xl space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
        {step === 1 ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  {title || 'Delete account?'}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                  Are you absolutely sure you want to permanently delete{' '}
                  <span className="font-semibold text-foreground">{displayName}</span>?
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/80 dark:bg-rose-950/30 p-3.5 text-xs leading-relaxed text-rose-900 dark:text-rose-200">
              <p className="font-semibold mb-1">Warning: Permanent Deletion</p>
              This action cannot be undone. The account, login access, and all associated personal records and relationships will be permanently removed from the website and database.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                testId="button-cancel-delete-step1"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                testId="button-confirm-delete-step1"
                disabled={busy}
                onClick={() => {
                  setStep(2);
                  setError('');
                }}
              >
                Yes, Delete
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  Confirm permanent deletion
                </h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                  To confirm permanent deletion, please type the exact word{' '}
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-100/70 dark:bg-rose-950/50 px-1.5 py-0.5 rounded">
                    Delete
                  </span>{' '}
                  in the box below:
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Type Delete to confirm
              </label>
              <input
                data-testid="input-delete-confirmation"
                type="text"
                autoFocus
                value={confirmationInput}
                onChange={(e) => setConfirmationInput(e.target.value)}
                placeholder="Delete"
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-200 dark:focus:ring-rose-950"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                testId="button-cancel-delete-step2"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                testId="button-confirm-delete-final"
                disabled={confirmationInput !== 'Delete' || busy}
                onClick={handleFinalConfirm}
              >
                {busy ? 'Deleting account…' : 'Delete permanently'}
              </Button>
            </div>
          </div>
        )}
      </div>
      </div>
    </FixedModal>
  );
}

function FixedModal({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  if (typeof document === 'undefined') return <>{children}</>;
  return createPortal(children, document.body);
}

function UserAvatar({
  user,
  name,
  className = "h-9 w-9",
  textClassName = "text-xs",
  bordered = false,
}: {
  user?: { email?: string; id?: string | number; employeeId?: string; name?: string } | string | null;
  name?: string;
  className?: string;
  textClassName?: string;
  bordered?: boolean;
}) {
  const effectiveName = name || (typeof user === 'object' && user ? user.name : '') || 'User';
  const [photo, setPhoto] = useState<string | null>(() => getUserPhoto(user || name));

  useEffect(() => {
    setPhoto(getUserPhoto(user || name));
    const handleUpdate = () => {
      setPhoto(getUserPhoto(user || name));
    };
    window.addEventListener('meridian-profile-updated', handleUpdate);
    return () => window.removeEventListener('meridian-profile-updated', handleUpdate);
  }, [user, name]);

  if (photo) {
    return (
      <img
        src={photo}
        alt={effectiveName}
        className={cx(
          "object-cover shrink-0 rounded-full",
          bordered && "border border-border/80 shadow-xs",
          className
        )}
      />
    );
  }

  const hasCustomBg = /\bbg-/.test(className);
  const hasCustomText = /\btext-/.test(className);

  return (
    <div
      className={cx(
        "grid place-items-center font-bold shrink-0 rounded-full",
        !hasCustomBg && "bg-primary/10",
        !hasCustomText && "text-primary",
        textClassName,
        bordered && "border border-border/60",
        className
      )}
    >
      {initials(effectiveName)}
    </div>
  );
}

function formatGender(value?: string | null): string {
  if (!value) return 'Not specified';
  const canonical = value.trim().toUpperCase().replace(/-/g, '_').replace(/\s+/g, '_');
  const labels: Record<string, string> = {
    MALE: 'Male',
    FEMALE: 'Female',
    NON_BINARY: 'Non-binary',
    PREFER_NOT_TO_SAY: 'Prefer not to say',
    OTHER: 'Other',
  };
  return labels[canonical] || value;
}

function normalizeGenderValue(value?: string | null): string {
  if (!value) return '';
  const canonical = value.trim().toUpperCase().replace(/-/g, '_').replace(/\s+/g, '_');
  const valid = ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY', 'OTHER'];
  return valid.includes(canonical) ? canonical : value;
}

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide', tone === 'success' && 'border-emerald-200 bg-emerald-50 text-emerald-700', tone === 'warning' && 'border-amber-200 bg-amber-50 text-amber-700', tone === 'danger' && 'border-rose-200 bg-rose-50 text-rose-700', tone === 'info' && 'border-sky-200 bg-sky-50 text-sky-700', tone === 'neutral' && 'border-slate-200 bg-slate-50 text-slate-600')}>{children}</span>;
}
function statusTone(status: string): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  const s = status.toLowerCase();
  if (s === 'approved' || s === 'present' || s === 'active') return 'success';
  if (s === 'pending' || s === 'pending_approval' || s === 'late' || s === 'half day') return 'warning';
  if (s === 'rejected' || s === 'absent' || s === 'inactive') return 'danger';
  return 'neutral';
}
function Button({ children, variant = 'primary', className, onClick, type = 'button', disabled, testId }: { children: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; className?: string; onClick?: () => void; type?: 'button' | 'submit'; disabled?: boolean; testId: string }) {
  return <button type={type} onClick={onClick} disabled={disabled} data-testid={testId} className={cx('inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50', variant === 'primary' && 'bg-primary text-primary-foreground shadow-sm hover:-translate-y-0.5 hover:shadow-md', variant === 'secondary' && 'border border-border bg-card text-foreground hover:bg-muted', variant === 'ghost' && 'text-muted-foreground hover:bg-muted hover:text-foreground', variant === 'danger' && 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100', className)}>{children}</button>;
}
function SectionTitle({ eyebrow, title, detail, action }: { eyebrow?: string; title: string; detail?: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><div className="mono mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-primary">{eyebrow}</div><h1 className="text-2xl font-bold tracking-[-.03em] text-foreground md:text-3xl">{title}</h1>{detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}</div>{action}</div>;
}
function StatCard({ label, value, detail, icon: Icon, accent = 'teal' }: { label: string; value: string; detail: string; icon: typeof Activity; accent?: 'teal' | 'amber' | 'sky' | 'rose' }) {
  const colors = { teal: 'bg-teal-50 text-teal-700', amber: 'bg-amber-50 text-amber-700', sky: 'bg-sky-50 text-sky-700', rose: 'bg-rose-50 text-rose-700' };
  return <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm transition-transform duration-200 hover:-translate-y-0.5"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold tracking-[-.04em]">{value}</p></div><div className={cx('rounded-xl p-2.5', colors[accent])}><Icon size={19} /></div></div><p className="mt-4 text-xs text-muted-foreground">{detail}</p></div>;
}

function LogoMark({ lightBackground = false, round = false, titleCaseSubtitle = false }: { lightBackground?: boolean; round?: boolean; titleCaseSubtitle?: boolean } = {}) {
  return (
    <div className="flex items-center gap-3">
      <div className={cx('grid h-11 w-11 place-items-center bg-[#0d8b5d] text-white shadow-[0_6px_18px_-4px_rgba(13,139,93,0.65)]', round ? 'rounded-full' : 'rounded-xl bg-primary text-primary-foreground')}>
        <Clock3 size={22} strokeWidth={2.3} />
      </div>
      <div>
        <p className={cx('text-[19px] font-bold leading-none tracking-tight', lightBackground ? 'text-slate-900' : 'text-white')}>Meridian</p>
        <p className={cx(
          'mt-1 text-[11.5px] font-normal',
          titleCaseSubtitle ? 'tracking-normal' : 'text-[10px] font-semibold uppercase tracking-[.18em]',
          lightBackground ? 'text-slate-500' : 'text-[#a8cfc2]'
        )}>
          {titleCaseSubtitle ? 'People Operations' : 'People operations'}
        </p>
      </div>
    </div>
  );
}

function Shell({ role, setRole, onSignOut, currentUser, children }: { role: Role; setRole: (role: Role) => void; onSignOut: () => void; currentUser?: AuthUser | null; children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const userMenuRef = useRef<HTMLDivElement>(null);

  const employeeNav = [
    { href: '/employee/dashboard', label: 'Overview', icon: Home },
    { href: '/employee/attendance', label: 'My Attendance', icon: CalendarCheck2 },
    { href: '/employee/leave', label: 'Leave', icon: Plane },
    { href: '/employee/profile', label: 'Profile', icon: UserRound }
  ];
  const hrNav = [
    { href: '/hr/dashboard', label: 'Overview', icon: LayoutDashboard },
    { href: '/hr/registrations', label: 'Registrations', icon: UserCheck },
    { href: '/hr/employees', label: 'Employees', icon: Users },
    { href: '/hr/managers', label: 'Managers', icon: UserCog },
    { href: '/hr/access', label: 'Access control', icon: ShieldCheck },
    { href: '/hr/leave-requests', label: 'Leave requests', icon: FileText },
    { href: '/hr/attendance', label: 'Attendance', icon: CalendarCheck2 },
    { href: '/hr/reports', label: 'Reports', icon: BarChart3 }
  ];
  const managerNav = [
    { href: '/manager/dashboard', label: 'Assigned employees', icon: Users },
    { href: '/manager/leave-review', label: 'Team leave & proofs', icon: FileText },
    { href: '/employee/profile', label: 'My profile', icon: UserRound }
  ];
  const nav = role === 'hr' ? hrNav : role === 'manager' ? managerNav : employeeNav;
  const active = (href: string) => location === href;
  const navigate = (href: string) => { setLocation(href); setMenuOpen(false); setUserMenuOpen(false); };

  const userIdentifier = currentUser?.email || (role === 'hr' ? 'hr' : 'employee');
  const [userProfile, setUserProfile] = useState(() => loadUserProfile(userIdentifier));

  useEffect(() => {
    setUserProfile(loadUserProfile(userIdentifier));
    const handleUpdate = () => {
      setUserProfile(loadUserProfile(userIdentifier));
    };
    window.addEventListener('meridian-profile-updated', handleUpdate);
    return () => window.removeEventListener('meridian-profile-updated', handleUpdate);
  }, [userIdentifier]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [userMenuOpen]);

  const defaultName = role === 'hr' ? 'Avery Morgan' : 'Maya Chen';
  const displayName = userProfile.displayName || currentUser?.name || defaultName;
  const roleTitle = role === 'hr'
    ? 'HR Administrator'
    : role === 'manager'
    ? (currentUser?.jobRole || 'Manager')
    : (currentUser?.jobRole || 'Employee');

  const handleHeaderSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const allTargets = [...nav, { href: '/employee/profile', label: 'My Profile' }, { href: '/settings', label: 'Settings' }];
    const match = allTargets.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.href);
      setSearchQuery('');
    }
  };

  return <div className="min-h-[100dvh] bg-[#f4f8f7]">
    <aside
      className={cx('fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col overflow-x-hidden overflow-y-auto bg-[#052d21] px-4 py-5 text-white transition-transform duration-300 lg:translate-x-0', menuOpen ? 'translate-x-0' : '-translate-x-full')}
      style={{
        backgroundImage:
          'radial-gradient(circle at 22% 8%, rgba(20, 128, 89, 0.34), transparent 44%), linear-gradient(180deg, #063527 0%, #052c20 55%, #04241a 100%)',
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 260 440" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] w-full">
        <defs>
          <linearGradient id="sidebarWaveA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#198c63" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#0f6446" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#073b2a" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sidebarWaveB" x1="0%" y1="30%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#20a072" stopOpacity="0.28" />
            <stop offset="65%" stopColor="#0e5b40" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#052d20" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 110 C 85 165, 165 65, 260 135 L 260 440 L 0 440 Z" fill="url(#sidebarWaveA)" />
        <path d="M0 240 C 75 180, 180 285, 260 215 L 260 440 L 0 440 Z" fill="url(#sidebarWaveB)" />
        <path d="M0 325 C 95 275, 175 365, 260 315 L 260 440 L 0 440 Z" fill="url(#sidebarWaveA)" />
      </svg>
      <div className="relative z-10 flex flex-1 flex-col">
      <LogoMark round titleCaseSubtitle />
      <div
        className="mt-6 flex items-center gap-3 rounded-2xl border border-[#247257]/65 bg-gradient-to-r from-[#0a4130]/95 to-[#0d4d39]/85 px-3 py-2.5 cursor-pointer hover:brightness-110 transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
        onClick={() => navigate('/employee/profile')}
        title="View profile"
      >
        <UserAvatar
          user={{ email: userIdentifier, name: displayName }}
          className="h-9 w-9 bg-[#0c7f56] text-white ring-1 ring-[#35c991]/55"
        />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold leading-tight text-white">{displayName}</p>
          <p className="mt-0.5 truncate text-[11px] leading-tight text-[#9ac6b7]">{roleTitle}</p>
        </div>
        <ChevronDown size={15} className="ml-auto shrink-0 text-[#a8d1c2]" />
      </div>
      <nav className="mt-6 space-y-1.5">
        {nav.map(({ href, label, icon: Icon }) => {
          const isCurrent = active(href);
          return (
            <Link
              key={href}
              href={href}
              data-testid={`link-${label.toLowerCase().replaceAll(' ', '-')}`}
              className={cx(
                'group flex items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-medium transition-all',
                isCurrent
                  ? 'bg-gradient-to-r from-[#1cb07a] via-[#138f62] to-[#0d6e4b] text-white shadow-[inset_3px_0_0_#92fcd0,inset_10px_0_18px_-8px_rgba(146,252,208,0.55),0_8px_18px_-6px_rgba(11,110,74,0.6)]'
                  : 'text-[#e3f2ec]/90 hover:bg-white/[0.07] hover:text-white'
              )}
            >
              <Icon size={18} className={cx(isCurrent && label === 'Overview' && 'fill-white')} />
              <span>{label}</span>
              {label === 'Leave requests' && (
                <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">1</span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="mb-2 mt-7 px-3 text-[10.5px] font-semibold uppercase tracking-[.14em] text-[#8cb5a6]">Account</div>
      <nav className="space-y-1">
        <Link
          href="/employee/profile"
          data-testid="link-my-profile"
          className={cx(
            'flex items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-medium transition-all',
            active('/employee/profile')
              ? 'bg-gradient-to-r from-[#1cb07a] via-[#138f62] to-[#0d6e4b] text-white shadow-[inset_3px_0_0_#92fcd0,inset_10px_0_18px_-8px_rgba(146,252,208,0.55),0_8px_18px_-6px_rgba(11,110,74,0.6)]'
              : 'text-[#e3f2ec]/90 hover:bg-white/[0.07] hover:text-white'
          )}
        >
          <UserRound size={18} />
          <span>My Profile</span>
        </Link>
        <Link
          href="/settings"
          data-testid="link-settings"
          className={cx(
            'flex items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-medium transition-all',
            active('/settings')
              ? 'bg-gradient-to-r from-[#1cb07a] via-[#138f62] to-[#0d6e4b] text-white shadow-[inset_3px_0_0_#92fcd0,inset_10px_0_18px_-8px_rgba(146,252,208,0.55),0_8px_18px_-6px_rgba(11,110,74,0.6)]'
              : 'text-[#e3f2ec]/90 hover:bg-white/[0.07] hover:text-white'
          )}
        >
          <Settings size={18} />
          <span>Settings</span>
        </Link>
      </nav>

      <div className="relative mt-auto pt-7">
        <div className="relative rounded-[18px] border border-[#2d926d]/45 bg-gradient-to-br from-[#137453]/90 via-[#0d583f]/90 to-[#09422f]/95 p-4 shadow-[0_12px_28px_-12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]">
          <svg aria-hidden="true" viewBox="0 0 64 64" className="pointer-events-none absolute -top-6 right-1 h-16 w-16 drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]">
            <defs>
              <linearGradient id="rocketBody" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="65%" stopColor="#dbeafe" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
              <linearGradient id="rocketNose" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#67e8f9" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
              <linearGradient id="rocketFlame" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="55%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#ea580c" />
              </linearGradient>
            </defs>
            <path d="M18 39 C11 43, 8 49, 7 55 C13 54, 19 51, 23 44 Z" fill="url(#rocketFlame)" />
            <path d="M21 41 C16 44, 14 48, 13 51 C16 50, 20 48, 23 43 Z" fill="#fef08a" />
            <path d="M22 25 L11 28 L16 36 Z" fill="#f97316" />
            <path d="M39 42 L36 53 L28 48 Z" fill="#ea580c" />
            <path d="M51 11 C40 12, 28 20, 20 33 L31 44 C44 36, 52 24, 51 11 Z" fill="url(#rocketBody)" />
            <path d="M51 11 C45 11.5, 40 13.5, 36 17 L47 28 C50.5 24, 52.5 18, 51 11 Z" fill="url(#rocketNose)" />
            <circle cx="35" cy="29" r="5.2" fill="#0f4c64" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="35" cy="29" r="3.2" fill="#38bdf8" />
            <circle cx="33.8" cy="27.8" r="1.1" fill="#e0f2fe" />
            <path d="M19 35 L29 45 L26 48 L16 38 Z" fill="#475569" />
          </svg>
          <p className="pr-8 text-[13px] font-bold leading-snug text-white">Grow Your Career</p>
          <p className="mt-1 text-[11px] leading-snug text-[#bce0d3]">Learn. Share. Excel.</p>
          <button
            type="button"
            onClick={() => navigate('/employee/profile')}
            className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#b4f5d5] px-4 py-2 text-[12px] font-bold text-[#053b29] shadow-sm transition-colors hover:bg-[#c8f9e1] cursor-pointer"
          >
            Explore Skills <ArrowRight size={13} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      <button
        data-testid="button-sign-out"
        onClick={() => { onSignOut(); navigate('/'); }}
        className="mt-3.5 flex items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-medium text-[#e3f2ec]/90 transition-colors hover:bg-white/[0.07] hover:text-white cursor-pointer"
      >
        <LogOut size={18} /> Sign out
      </button>
      </div>
    </aside>
    {menuOpen && <button aria-label="Close menu" data-testid="button-close-menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" />}
    <div className="flex min-h-[100dvh] flex-col lg:pl-[252px]">
      <header className="sticky top-0 z-20 flex h-[70px] items-center justify-between border-b border-slate-200/70 bg-white/95 px-5 backdrop-blur-md md:px-8">
        <button data-testid="button-open-menu" onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"><Menu size={21} /></button>
        <form onSubmit={handleHeaderSearch} className="hidden sm:flex items-center flex-1 max-w-md">
          <div className="relative w-full">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search anything..."
              aria-label="Search navigation"
              className="h-10 w-full rounded-full border border-slate-200/60 bg-[#eef3f7] pl-10 pr-4 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </form>
        <div className="ml-auto flex items-center gap-3">
          <button
            data-testid="button-notifications"
            onClick={() => window.alert('No new notifications.')}
            className="relative rounded-full p-2 text-slate-600 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <Bell size={19} />
            <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
              2
            </span>
          </button>

          {/* Interactive Top-Right User Profile Avatar & Dropdown */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              data-testid="button-user-menu"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              aria-expanded={userMenuOpen}
              aria-haspopup="true"
              className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
            >
              <UserAvatar
                user={{ email: userIdentifier, name: displayName }}
                className="h-9 w-9 rounded-full ring-2 ring-emerald-500/20 shadow-xs"
              />
            </button>

            {userMenuOpen && (
              <div
                data-testid="user-dropdown-menu"
                className="absolute right-0 top-full mt-2 w-72 rounded-2xl border border-border bg-card p-2 shadow-xl ring-1 ring-black/5 z-50 animate-in fade-in zoom-in-95 duration-100"
              >
                {/* Profile Preview Card */}
                <div className="rounded-xl bg-muted/60 p-3 mb-1">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      user={{ email: userIdentifier, name: displayName }}
                      className="h-11 w-11 rounded-full ring-2 ring-background"
                      textClassName="text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-foreground">{displayName}</p>
                      <p className="truncate text-xs text-muted-foreground">{currentUser?.email || (role === 'hr' ? 'hr@northstar.edu' : 'employee@northstar.edu')}</p>
                      <div className="mt-1">
                        <Badge tone={role === 'hr' ? 'info' : role === 'manager' ? 'warning' : 'success'}>
                          {roleTitle}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  {/* Status Preview */}
                  <div className="mt-2.5 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-xs text-muted-foreground flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="truncate italic">"{userProfile.about || 'Available'}"</span>
                  </div>
                </div>

                {/* Quick Status Selector */}
                <div className="px-2 py-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Quick status</p>
                  <div className="grid grid-cols-2 gap-1">
                    {PROFESSIONAL_STATUS_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          saveUserProfile(userIdentifier, { ...userProfile, about: `${preset.emoji} ${preset.label}` });
                        }}
                        className={cx(
                          "flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-left transition-colors cursor-pointer",
                          userProfile.about?.includes(preset.label) ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <span>{preset.emoji}</span>
                        <span className="truncate">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="my-1 border-t border-border" />

                {/* Navigation Items */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    data-testid="dropdown-link-profile"
                    onClick={() => {
                      navigate('/employee/profile');
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
                  >
                    <UserRound size={15} className="text-muted-foreground" />
                    <div className="text-left">
                      <p className="font-semibold leading-none">My Profile</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Edit photo, name & status</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="dropdown-link-settings"
                    onClick={() => {
                      navigate('/settings');
                      setUserMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
                  >
                    <Settings size={15} className="text-muted-foreground" />
                    <div className="text-left">
                      <p className="font-semibold leading-none">Settings</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">System preferences & theme</p>
                    </div>
                  </button>
                </div>

                <div className="my-1 border-t border-border" />

                {/* Sign Out */}
                <button
                  type="button"
                  data-testid="dropdown-button-sign-out"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSignOut();
                    navigate('/');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:hover:bg-rose-950/20 cursor-pointer"
                >
                  <LogOut size={15} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-5 md:p-7">{children}</main>
      <footer className="mt-auto border-t border-slate-200/70 bg-white/80 px-6 py-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5">
          <strong className="font-semibold text-slate-700">Meridian HR</strong>
          <Heart size={12} className="fill-rose-400 text-rose-400" />
          <span>Empowering People, Building Tomorrow</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
        </span>
      </footer>
    </div>
  </div>;
}

function SignIn({ setRole, onSignIn }: { setRole: (role: Role) => void; onSignIn: () => void }) {
  const [, setLocation] = useLocation();
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleMessage, setGoogleMessage] = useState('');
  const [mode, setMode] = useState<LoginMode>('login');
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [selectedRole, setSelectedRole] = useState<Role>('employee');
  const [loginMessage, setLoginMessage] = useState('');
  const enter = (role: Role) => { setRole(role); onSignIn(); setLocation(role === 'hr' ? '/hr/dashboard' : '/employee/dashboard'); };
  const getAccounts = (): DemoAccount[] => [];
  const saveAccounts = (_accounts: DemoAccount[]) => undefined;
  const submitLogin = (event: FormEvent) => {
    event.preventDefault();
    const account = getAccounts().find((item) => item.email.toLowerCase() === credentials.email.trim().toLowerCase() && item.password === credentials.password);
    if (!account) {
      setLoginMessage('Invalid email or password. Use one of the demo accounts below.');
      return;
    }
    setLoginMessage('');
    enter(account.role);
  };
  const submitSignup = (event: FormEvent) => {
    event.preventDefault();
    const email = credentials.email.trim().toLowerCase();
    if (getAccounts().some((account) => account.email.toLowerCase() === email)) {
      setLoginMessage('An account with this email already exists.');
      return;
    }
    if (credentials.password.length < 8) {
      setLoginMessage('Password must be at least 8 characters.');
      return;
    }
    saveAccounts([]);
    setLoginMessage('');
    enter(selectedRole);
  };
  const submitReset = (event: FormEvent) => {
    event.preventDefault();
    const email = credentials.email.trim().toLowerCase();
    const account = getAccounts().find((item) => item.email.toLowerCase() === email);
    if (!account) {
      setLoginMessage('No account was found for that email address.');
      return;
    }
    if (credentials.password.length < 8) {
      setLoginMessage('Enter a new password with at least 8 characters.');
      return;
    }
    saveAccounts([]);
    setLoginMessage('Password updated. You can now sign in.');
    setMode('login');
    setCredentials({ email, password: '' });
  };
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setGoogleMessage('Google Sign-In is not configured. Add VITE_GOOGLE_CLIENT_ID to your .env file.');
      return;
    }

    const renderGoogleButton = () => {
      if (!window.google || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          try {
            const payload = response.credential.split('.')[1];
            const profile = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
            if (!profile.email || !profile.name) throw new Error('Google did not return a usable profile.');
            localStorage.setItem('meridian-google-profile', JSON.stringify({
              name: profile.name,
              email: profile.email,
              picture: profile.picture || '',
            }));
            enter(profile.email.toLowerCase() === 'hr@northstar.edu' ? 'hr' : 'employee');
          } catch (error) {
            console.error('Google Sign-In response could not be read.', error);
            setGoogleMessage('Google Sign-In could not be completed. Please try again.');
          }
        },
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 408,
        text: 'continue_with',
      });
    };

    if (window.google) {
      renderGoogleButton();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    script.onerror = () => setGoogleMessage('Google Sign-In could not load. Check your network connection.');
    document.head.appendChild(script);
    return () => { script.onload = null; };
  }, []);
  return <div className="grain min-h-[100dvh] bg-[#eff4f0]"><div className="mx-auto grid min-h-[100dvh] max-w-[1440px] lg:grid-cols-[1.05fr_.95fr]">
    <div className="relative hidden overflow-hidden bg-sidebar p-10 lg:flex lg:flex-col lg:justify-between"><div><LogoMark /><div className="mt-28 max-w-lg"><div className="mono mb-5 text-xs font-bold uppercase tracking-[.2em] text-sidebar-primary">A better rhythm for work</div><h1 className="text-6xl font-bold leading-[.96] tracking-[-.065em] text-white">Every hour,<br /><span className="text-sidebar-primary">accounted for.</span></h1><p className="mt-7 max-w-md text-base leading-7 text-slate-400">A clear, human way to keep attendance, leave, and people records moving together.</p></div></div><div className="flex items-center justify-between text-xs text-slate-500"><span>Meridian HR · Local prototype</span><span className="flex items-center gap-2"><ShieldCheck size={14} /> Private by design</span></div><div className="absolute -right-28 top-40 h-72 w-72 rounded-full border border-sidebar-primary/20" /><div className="absolute -right-10 top-58 h-52 w-52 rounded-full border border-sidebar-primary/10" /></div>
    <div className="flex items-center justify-center p-6 sm:p-12"><div className="w-full max-w-[440px]"><div className="mb-12 lg:hidden"><LogoMark /></div><div className="mb-9"><Badge tone="info"><Activity size={12} /> Secure sign in</Badge><h2 className="mt-5 text-3xl font-bold tracking-[-.04em]">{mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password'}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{mode === 'login' ? 'Sign in with Google or your Meridian account.' : mode === 'signup' ? 'Create a local employee or HR prototype account.' : 'Set a new password for your local account.'}</p></div>{mode === 'login' && <><div ref={googleButtonRef} className="flex min-h-10 justify-center" />{googleMessage && <p className="mt-2 text-center text-xs text-muted-foreground">{googleMessage}</p>}<div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>or sign in with email</span><span className="h-px flex-1 bg-border" /></div></>}<form onSubmit={mode === 'login' ? submitLogin : mode === 'signup' ? submitSignup : submitReset} className="space-y-4"><label className="block text-sm font-medium">Email address<input data-testid="input-login-email" required type="email" autoComplete="email" value={credentials.email} onChange={(event) => setCredentials({ ...credentials, email: event.target.value })} placeholder="you@northstar.edu" className="mt-2 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10" /></label>{mode === 'signup' && <label className="block text-sm font-medium">Account type<select data-testid="select-login-role" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value as Role)} className="mt-2 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"><option value="employee">Employee</option><option value="hr">HR administrator</option></select></label>}<label className="block text-sm font-medium">{mode === 'reset' ? 'New password' : 'Password'}<input data-testid="input-login-password" required type="password" autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} value={credentials.password} onChange={(event) => setCredentials({ ...credentials, password: event.target.value })} placeholder={mode === 'reset' ? 'At least 8 characters' : 'Enter your password'} className="mt-2 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10" /></label><button data-testid="button-login-submit" type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">{mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Update password'} <ArrowRight size={16} /></button>{loginMessage && <p role="alert" className={cx('text-xs font-semibold', loginMessage.includes('updated') ? 'text-emerald-700' : 'text-rose-700')}>{loginMessage}</p>}</form><div className="mt-4 flex justify-between text-xs font-semibold text-primary"><button type="button" data-testid="button-signup" onClick={() => { setMode('signup'); setLoginMessage(''); }}>Create account</button><button type="button" data-testid="button-forgot-password" onClick={() => { setMode('reset'); setLoginMessage(''); }}>Forgot password?</button></div>{mode !== 'login' && <button type="button" data-testid="button-back-to-login" onClick={() => { setMode('login'); setLoginMessage(''); }} className="mt-3 w-full text-xs text-muted-foreground hover:text-foreground">Back to sign in</button>}<div className="mt-5 rounded-xl border border-border bg-muted/50 p-4 text-xs text-muted-foreground"><p className="font-semibold text-foreground">Demo accounts</p><p className="mt-2"><span className="font-medium">Employee:</span> employee@northstar.edu / Employee@123</p><p className="mt-1"><span className="font-medium">HR:</span> hr@northstar.edu / HrAdmin@123</p></div><div className="mt-5 border-t border-border pt-5"><div className="flex items-start gap-3 text-xs leading-5 text-muted-foreground"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" /><span><strong className="font-semibold text-foreground">Prototype authentication.</strong> Demo credentials are local-only. Production use requires server-side password hashing, Google token verification, and account role mapping.</span></div></div></div></div>
  </div></div>;
}

function BackendSignIn({ setRole, onSignIn }: { setRole: (role: Role) => void; onSignIn: (user: AuthUser) => void }) {
  const [, setLocation] = useLocation();
  const [mode, setMode] = useState<LoginMode>('login');
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [loginType, setLoginType] = useState<'EMPLOYEE' | 'HR' | 'MANAGER'>('EMPLOYEE');
  const [signupType, setSignupType] = useState<'EMPLOYEE' | 'MANAGER'>('EMPLOYEE');
  const [form, setForm] = useState({
    name: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    jobRole: '',
    age: '',
    gender: 'Male',
    mobileNumber: '',
    otp: '',
  });
  const [resume, setResume] = useState<{
    fileName: string;
    contentType: string;
    fileSize: number;
    dataUrl: string;
  } | null>(null);
  const [resumeError, setResumeError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const showError = (error: unknown) => setMessage(error instanceof Error ? error.message : 'Authentication request failed.');

  const handleResumeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeError('');
    try {
      const payload = await readResumeFile(file);
      setResume(payload);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Failed to read selected resume file.');
      e.target.value = '';
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await ensureCsrf();
      if (mode === 'login') {
        const user = await authRequest<AuthUser>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email: form.email, password: form.password, loginType }),
          },
          true
        );
        onSignIn(user);
        const effectiveManager = user.effectiveRoles?.includes('MANAGER') && loginType === 'MANAGER';
        setRole(user.role === 'HR_ADMIN' ? 'hr' : effectiveManager ? 'manager' : 'employee');
        setLocation(user.role === 'HR_ADMIN' ? '/hr/dashboard' : effectiveManager ? '/manager/dashboard' : '/employee/dashboard');
      } else if (mode === 'signup' && step === 'form') {
        const first = form.firstName.trim();
        const last = form.lastName.trim();
        const fullName = `${first} ${last}`.trim() || form.name.trim();
        if (!first) {
          setMessage('First name is required.');
          setBusy(false);
          return;
        }
        if (!last) {
          setMessage('Last name is required.');
          setBusy(false);
          return;
        }
        if (!form.jobRole.trim()) {
          setMessage('Job role / designation is required.');
          setBusy(false);
          return;
        }
        if (!form.age) {
          setMessage('Age is required.');
          setBusy(false);
          return;
        }
        const ageNum = parseInt(form.age, 10);
        if (isNaN(ageNum) || ageNum < 18 || ageNum > 99) {
          setMessage('Age must be between 18 and 99.');
          setBusy(false);
          return;
        }
        const cleanedPhone = form.mobileNumber.trim();
        if (!cleanedPhone || cleanedPhone.replace(/\D/g, '').length < 7) {
          setMessage('Please enter a valid phone number.');
          setBusy(false);
          return;
        }
        if (!form.password || form.password.length < 8) {
          setMessage('Password must be at least 8 characters long.');
          setBusy(false);
          return;
        }
        if (form.password !== form.confirmPassword) {
          setMessage('Passwords do not match.');
          setBusy(false);
          return;
        }
        if (!resume) {
          setMessage('Please upload your resume before submitting.');
          setBusy(false);
          return;
        }

        await authRequest<AuthMessage>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({
            name: fullName,
            firstName: first,
            lastName: last,
            email: form.email.trim(),
            password: form.password,
            confirmPassword: form.confirmPassword,
            accountType: signupType,
            jobRole: form.jobRole.trim(),
            age: ageNum,
            gender: form.gender,
            mobileNumber: cleanedPhone,
            resumeFileName: resume.fileName,
            resumeContentType: resume.contentType,
            resumeFileSize: resume.fileSize,
            resumeData: resume.dataUrl,
          }),
        });
        setStep('otp');
        setCooldown(60);
        setMessage('A verification code was sent to your email address.');
      } else if (mode === 'signup') {
        const res = await authRequest<AuthMessage>('/api/auth/signup/verify', {
          method: 'POST',
          body: JSON.stringify({ email: form.email, otp: form.otp }),
        });
        setMode('login');
        setStep('form');
        setCooldown(0);
        if (signupType === 'MANAGER') {
          setLoginType('MANAGER');
        }
        setMessage(
          res?.message ||
            (signupType === 'MANAGER'
              ? 'Email verified successfully. Your manager registration is pending HR administrator approval before you can sign in.'
              : 'Email verified successfully. Your account is pending HR administrator approval before you can sign in.')
        );
        setForm((current) => ({ ...current, password: '', confirmPassword: '', otp: '' }));
      } else if (step === 'form') {
        await authRequest<AuthMessage>(
          '/api/auth/password/forgot',
          {
            method: 'POST',
            body: JSON.stringify({ email: form.email }),
          },
          true
        );
        setStep('otp');
        setCooldown(60);
        setMessage('If the account exists, a password reset code has been sent.');
      } else {
        await authRequest<AuthMessage>(
          '/api/auth/password/reset',
          {
            method: 'POST',
            body: JSON.stringify({
              email: form.email,
              otp: form.otp,
              newPassword: form.password,
              confirmPassword: form.confirmPassword,
            }),
          },
          true
        );
        setMode('login');
        setStep('form');
        setCooldown(0);
        setMessage('Password updated. You can now sign in.');
        setForm((current) => ({ ...current, password: '', confirmPassword: '', otp: '' }));
      }
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setMessage('');
    try {
      await ensureCsrf();
      const path = mode === 'signup' ? '/api/auth/signup' : '/api/auth/password/forgot';
      const body = mode === 'signup'
        ? {
            name: `${form.firstName.trim()} ${form.lastName.trim()}`.trim() || form.name.trim(),
            firstName: form.firstName.trim() || undefined,
            lastName: form.lastName.trim() || undefined,
            email: form.email.trim(),
            password: form.password,
            confirmPassword: form.confirmPassword,
            accountType: signupType,
            jobRole: form.jobRole.trim() || undefined,
            age: form.age ? parseInt(form.age, 10) : undefined,
            gender: form.gender,
            mobileNumber: form.mobileNumber.trim() || undefined,
            resumeFileName: resume?.fileName,
            resumeContentType: resume?.contentType,
            resumeFileSize: resume?.fileSize,
            resumeData: resume?.dataUrl,
          }
        : { email: form.email };
      await authRequest<AuthMessage>(path, { method: 'POST', body: JSON.stringify(body) }, mode === 'reset');
      setCooldown(60);
      setMessage('A new verification code has been requested.');
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  const title = mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password';
  const detail = mode === 'login'
    ? 'Sign in with your Meridian account.'
    : mode === 'signup'
    ? signupType === 'MANAGER'
      ? 'Create a manager account and verify your email. HR approval is required before sign in.'
      : 'Create an employee account and verify your email. HR approval is required before sign in.'
    : 'Verify your email before setting a new password.';
  return (
    <div className="min-h-[100dvh] bg-[#f4f9f7] lg:grid lg:grid-cols-[1.08fr_.92fr]">
      {/* Left Hero Panel matching Meridian Login Design */}
      <div className="relative hidden overflow-hidden bg-[#081f24] px-10 py-8 text-white lg:flex lg:flex-col lg:justify-between xl:px-14 xl:py-10">
        <img
          src="/login-team-hero.jpg"
          alt="Meridian collaboration"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,28,33,0.92) 0%, rgba(8,40,41,0.72) 45%, rgba(7,26,31,0.35) 75%, rgba(6,22,27,0.88) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(90,228,168,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(90,228,168,0.18) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        {/* Curved organic edge transitioning to the light right panel */}
        <svg
          aria-hidden="true"
          viewBox="0 0 90 900"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-y-0 -right-px z-10 h-full w-16 xl:w-20"
        >
          <path
            d="M 48 0 C 6 190, 86 380, 32 570 C 4 680, 62 790, 28 900 L 90 900 L 90 0 Z"
            fill="#f4f9f7"
          />
        </svg>

        <div className="relative z-10 pr-10">
          <LogoMark round />
          <div className="mt-10 max-w-lg xl:mt-12">
            <div className="mb-4 flex items-center gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e7af41]">
                A better rhythm for work
              </span>
              <span className="h-px flex-1 max-w-[140px] bg-gradient-to-r from-[#e7af41]/70 to-transparent" />
            </div>
            <h1 className="text-5xl font-bold leading-[1.04] tracking-[-0.03em] text-white xl:text-[54px]">
              Every hour,
              <br />
              <span className="text-[#5ae4a8]">accounted for.</span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-6 text-slate-200/90">
              A clear, human way to keep attendance, leave, and people records moving together.
            </p>
            <div className="mt-6 space-y-2.5">
              {[
                { icon: CalendarCheck2, label: 'Track Attendance' },
                { icon: Send, label: 'Manage Leave' },
                { icon: Users, label: 'People Records' },
              ].map(({ icon: ItemIcon, label }) => (
                <div key={label} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-300/20 bg-emerald-400/15 text-[#5ae4a8] backdrop-blur-sm">
                    <ItemIcon size={15} />
                  </span>
                  <span className="text-sm font-medium text-white/95">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 pt-6 text-xs text-slate-200/85">
          <ShieldCheck size={15} className="text-[#5ae4a8]" />
          <span>Secure</span>
          <span className="text-slate-400">•</span>
          <span>Reliable</span>
          <span className="text-slate-400">•</span>
          <span>Built for People</span>
        </div>
      </div>

      {/* Right Sign-in Card Panel */}
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#f4f9f7] px-5 py-8 sm:px-10">
        <div
          className={cx(
            'relative w-full overflow-hidden rounded-[26px] border border-emerald-950/[0.06] bg-white p-7 shadow-[0_22px_60px_-15px_rgba(10,45,35,0.14)] transition-all sm:p-9',
            mode === 'signup' && step === 'form' ? 'max-w-[500px]' : 'max-w-[440px]'
          )}
        >
          {/* Decorative top-right mint corner accent */}
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-400/15" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full bg-emerald-300/20" />

          <div className="relative z-10 mb-6 lg:hidden">
            <LogoMark lightBackground round />
          </div>

          <div className="relative z-10 mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-[#e9f8f0] px-3 py-1 text-xs font-semibold text-[#0c7a56]">
              <Lock size={12} /> Secure sign in
            </span>
            <h2 className="mt-4 text-[30px] font-bold leading-tight tracking-[-0.03em] text-[#111827]">{title}</h2>
            <p className="mt-1.5 text-sm text-[#5b666d]">{detail}</p>
          </div>

          <form onSubmit={submit} className="relative z-10 space-y-4">
            {mode === 'login' && (
              <label className="block text-[13px] font-semibold text-slate-700">
                Sign in as
                <div className="relative mt-1.5 flex h-11 w-full items-center rounded-xl border border-slate-200 bg-[#fbfdfc] pl-10 pr-9 text-sm font-medium text-slate-800 transition-colors focus-within:border-[#0f8b64] focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <Briefcase size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <span className="truncate">
                    {loginType === 'HR' ? 'HR administrator' : loginType === 'MANAGER' ? 'Manager' : 'Employee'}
                  </span>
                  <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    data-testid="select-login-type"
                    value={loginType}
                    onChange={(event) => setLoginType(event.target.value as 'EMPLOYEE' | 'HR' | 'MANAGER')}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="HR">HR administrator</option>
                    <option value="MANAGER">Manager</option>
                  </select>
                </div>
              </label>
            )}
            {mode === 'signup' && step === 'form' && (
              <label className="block text-[13px] font-semibold text-slate-700">
                Account type
                <select
                  data-testid="select-signup-account-type"
                  value={signupType}
                  onChange={(event) => setSignupType(event.target.value as 'EMPLOYEE' | 'MANAGER')}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="MANAGER">Manager</option>
                </select>
              </label>
            )}
            {mode === 'signup' && step === 'form' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-[13px] font-semibold text-slate-700">
                  First name <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-first-name"
                    required
                    value={form.firstName}
                    onChange={(event) => update('firstName', event.target.value)}
                    placeholder="e.g. Maya"
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Last name <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-last-name"
                    required
                    value={form.lastName}
                    onChange={(event) => update('lastName', event.target.value)}
                    placeholder="e.g. Chen"
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
              </div>
            )}
            <label className="block text-[13px] font-semibold text-slate-700">
              Email address <span className="text-rose-500">*</span>
              <div className="relative mt-1.5">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) => update('email', event.target.value)}
                  placeholder={signupType === 'MANAGER' && mode === 'signup' ? 'manager@northstar.edu' : 'you@northstar.edu'}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] pl-10 pr-3 text-sm text-slate-800 outline-none transition-colors focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
            </label>
            {mode === 'signup' && step === 'form' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-[13px] font-semibold text-slate-700">
                  Job role / Designation <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-job-role"
                    required
                    value={form.jobRole}
                    onChange={(event) => update('jobRole', event.target.value)}
                    placeholder={signupType === 'MANAGER' ? 'e.g. Operations Manager' : 'e.g. Software Developer'}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Age <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-age"
                    required
                    type="number"
                    min={18}
                    max={99}
                    value={form.age}
                    onChange={(event) => update('age', event.target.value)}
                    placeholder="18 - 99"
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
              </div>
            )}
            {mode === 'signup' && step === 'form' && (
              <label className="block text-[13px] font-semibold text-slate-700">
                Phone number <span className="text-rose-500">*</span>
                <input
                  data-testid="input-signup-mobile"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={form.mobileNumber}
                  onChange={(event) => update('mobileNumber', event.target.value)}
                  placeholder="e.g. +1 (555) 234-5678"
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                />
              </label>
            )}
            {mode === 'signup' && step === 'form' && (
              <div>
                <span className="block text-[13px] font-semibold text-slate-700 mb-1.5">Gender <span className="text-rose-500">*</span></span>
                <div className="grid grid-cols-2 gap-3">
                  <label className={cx(
                    'flex items-center gap-2.5 rounded-xl border p-2.5 cursor-pointer text-sm font-medium transition-all',
                    form.gender === 'Male' ? 'border-[#0f8b64] bg-emerald-50/70 text-[#0b6f4f]' : 'border-slate-200 bg-[#fbfdfc] text-slate-600 hover:text-slate-900'
                  )}>
                    <input
                      type="radio"
                      name="gender"
                      value="Male"
                      checked={form.gender === 'Male'}
                      onChange={() => update('gender', 'Male')}
                      className="accent-[#0f8b64]"
                    />
                    Male
                  </label>
                  <label className={cx(
                    'flex items-center gap-2.5 rounded-xl border p-2.5 cursor-pointer text-sm font-medium transition-all',
                    form.gender === 'Female' ? 'border-[#0f8b64] bg-emerald-50/70 text-[#0b6f4f]' : 'border-slate-200 bg-[#fbfdfc] text-slate-600 hover:text-slate-900'
                  )}>
                    <input
                      type="radio"
                      name="gender"
                      value="Female"
                      checked={form.gender === 'Female'}
                      onChange={() => update('gender', 'Female')}
                      className="accent-[#0f8b64]"
                    />
                    Female
                  </label>
                </div>
              </div>
            )}
            {mode === 'signup' && step === 'form' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-[13px] font-semibold text-slate-700">
                  Password <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-password"
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={form.password}
                    onChange={(event) => update('password', event.target.value)}
                    placeholder="Min 8 characters"
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Confirm password <span className="text-rose-500">*</span>
                  <input
                    data-testid="input-signup-confirm-password"
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={form.confirmPassword}
                    onChange={(event) => update('confirmPassword', event.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </label>
              </div>
            ) : (
              (mode === 'login' || (mode === 'reset' && step === 'otp')) && (
                <label className="block text-[13px] font-semibold text-slate-700">
                  {mode === 'reset' ? 'New password' : 'Password'}
                  <div className="relative mt-1.5">
                    <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      minLength={mode !== 'login' ? 8 : undefined}
                      value={form.password}
                      onChange={(event) => update('password', event.target.value)}
                      placeholder="At least 8 characters"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] pl-10 pr-10 text-sm text-slate-800 outline-none transition-colors focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
              )
            )}
            {mode === 'reset' && step === 'otp' && (
              <label className="block text-[13px] font-semibold text-slate-700">
                Confirm new password
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={form.confirmPassword}
                  onChange={(event) => update('confirmPassword', event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                />
              </label>
            )}
            {mode === 'signup' && step === 'form' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="block text-[13px] font-semibold text-slate-700">Resume (PDF, DOC, DOCX - max 10MB) <span className="text-rose-500">*</span></span>
                  {resume && (
                    <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                      <Check size={12} /> Ready
                    </span>
                  )}
                </div>
                {!resume ? (
                  <label
                    data-testid="dropzone-signup-resume"
                    className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 hover:border-[#0f8b64] bg-[#fbfdfc] p-3.5 transition-colors cursor-pointer text-center group"
                  >
                    <UploadCloud size={24} className="text-slate-400 group-hover:text-[#0f8b64] transition-colors mb-1.5" />
                    <span className="text-xs font-semibold text-slate-800">Click to upload your resume</span>
                    <span className="text-[11px] text-slate-500 mt-0.5">Supports PDF or DOCX up to 10MB</span>
                    <input
                      data-testid="input-signup-resume-file"
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="hidden"
                      onChange={handleResumeChange}
                    />
                  </label>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <FileText size={18} className="text-emerald-700 shrink-0" />
                      <div className="truncate">
                        <p className="text-xs font-bold text-slate-800 truncate" data-testid="text-resume-filename">{resume.fileName}</p>
                        <p className="text-[11px] text-slate-500">{(resume.fileSize / 1024).toFixed(1)} KB</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="button-remove-resume"
                      onClick={() => setResume(null)}
                      className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                      title="Remove resume"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
                {resumeError && <p className="text-xs text-rose-600 font-medium">{resumeError}</p>}
              </div>
            )}
            {step === 'otp' && (
              <label className="block text-[13px] font-semibold text-slate-700">
                Verification code
                <input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={form.otp}
                  onChange={(event) => update('otp', event.target.value)}
                  placeholder="6-digit code"
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3 text-sm text-slate-800 outline-none focus:border-[#0f8b64] focus:ring-2 focus:ring-emerald-500/15"
                />
              </label>
            )}
            <button
              disabled={busy}
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0b815b] to-[#23c483] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-6px_rgba(16,163,115,0.5)] transition-all hover:brightness-105 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none cursor-pointer"
            >
              {mode === 'login' && <LogIn size={16} />}
              <span>{busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : step === 'otp' ? 'Verify code' : mode === 'signup' ? 'Create account' : 'Send reset code'}</span>
              <ArrowRight size={16} />
            </button>
            {message && (
              <p role="alert" className={cx('text-xs font-semibold', message.includes('successfully') || message.includes('updated') ? 'text-emerald-700' : 'text-rose-700')}>
                {message}
              </p>
            )}
          </form>

          {step === 'otp' && (
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={resend}
              className="relative z-10 mt-4 w-full text-xs font-semibold text-[#0c7a56] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {cooldown > 0 ? `Resend verification code (${cooldown}s)` : 'Resend verification code'}
            </button>
          )}

          <div className="relative z-10 mt-5 flex items-center justify-between text-xs font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => { setMode('signup'); setStep('form'); setMessage(''); setCooldown(0); setSignupType('EMPLOYEE'); ensureCsrf().catch(() => {}); }}
              className="inline-flex items-center gap-1.5 hover:text-[#0c7a56] transition-colors cursor-pointer"
            >
              <UserPlus size={14} className="text-[#0f8b64]" /> Create account
            </button>
            <button
              type="button"
              onClick={() => { setMode('reset'); setStep('form'); setMessage(''); setCooldown(0); ensureCsrf(true).catch(() => {}); }}
              className="inline-flex items-center gap-1.5 hover:text-[#0c7a56] transition-colors cursor-pointer"
            >
              <Lock size={13} className="text-slate-400" /> Forgot password?
            </button>
          </div>

          {mode === 'login' && (
            <div className="relative z-10 mt-5">
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>or continue with</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="mt-3.5 flex items-center justify-center gap-3">
                {[
                  {
                    name: 'Google',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                        <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
                        <path fill="#34A853" d="M3.3 7.3l3.2 2.3C7.4 7.5 9.5 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2c-3.8 0-7.1 2.1-8.7 5.1z" />
                        <path fill="#FBBC05" d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.6 3.2 5 5.5 8.8 5.5z" />
                        <path fill="#4285F4" d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.3-1 2.4-2 3.1l3 2.5c1.8-1.6 3-4.1 3-7.9z" />
                      </svg>
                    ),
                  },
                  {
                    name: 'Microsoft',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                        <rect x="2" y="2" width="9.2" height="9.2" fill="#F25022" />
                        <rect x="12.8" y="2" width="9.2" height="9.2" fill="#7FBA00" />
                        <rect x="2" y="12.8" width="9.2" height="9.2" fill="#00A4EF" />
                        <rect x="12.8" y="12.8" width="9.2" height="9.2" fill="#FFB900" />
                      </svg>
                    ),
                  },
                  {
                    name: 'Apple',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-slate-900" aria-hidden="true">
                        <path d="M16.37 12.87c-.02-2.11 1.72-3.13 1.8-3.18-.98-1.43-2.51-1.63-3.05-1.65-1.29-.13-2.53.77-3.19.77-.66 0-1.67-.75-2.75-.73-1.41.02-2.72.83-3.44 2.09-1.48 2.56-.38 6.35 1.05 8.43.7 1.01 1.53 2.15 2.63 2.11 1.06-.04 1.46-.68 2.74-.68 1.27 0 1.64.68 2.75.66 1.14-.02 1.86-1.02 2.55-2.04.81-1.18 1.14-2.32 1.16-2.38-.03-.01-2.23-.86-2.25-3.4zM14.28 6.66c.58-.71.97-1.69.86-2.66-.84.03-1.85.56-2.45 1.26-.53.62-1 1.62-.88 2.57.94.07 1.89-.47 2.47-1.17z" />
                      </svg>
                    ),
                  },
                ].map(({ name, icon }) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={`Continue with ${name}`}
                    onClick={() => setMessage(`${name} single sign-on is not enabled on this server. Please sign in with your Meridian email and password.`)}
                    className="grid h-10 w-12 place-items-center rounded-xl border border-slate-200 bg-white shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer"
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode !== 'login' && (
            <button
              type="button"
              onClick={() => { setMode('login'); setStep('form'); setMessage(''); setCooldown(0); ensureCsrf().catch(() => {}); }}
              className="relative z-10 mt-3 w-full text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Back to sign in
            </button>
          )}

          <div className="relative z-10 mt-5 rounded-xl border border-[#c7efe0] bg-[#eefaf5] p-3.5">
            <div className="flex items-start gap-2.5 text-xs leading-5 text-slate-600">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#0f855f]" />
              <div>
                <p className="font-semibold text-slate-800">Secure authentication.</p>
                <p className="text-slate-600">Passwords and sessions are managed by the Spring Boot backend.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ManagerAccessCard() {
  const [requests, setRequests] = useState<Array<{ id: number; status: string; reviewReason?: string }>>([]);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = () => authRequest<typeof requests>('/api/manager-access/me').then(setRequests).catch(() => undefined);
  useEffect(() => { refresh(); }, []);
  const requestAccess = async () => {
    setBusy(true); setMessage('');
    try {
      await ensureCsrf();
      await authRequest('/api/manager-access/requests', {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() || undefined })
      });
      setMessage('Manager-access request submitted for HR review.');
      setReason('');
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit request.');
    } finally {
      setBusy(false);
    }
  };
  const current = requests[0];
  return (
    <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">Manager access</h2>
          <p className="mt-1 text-xs text-muted-foreground">Request access for HR to review.</p>
        </div>
        {current && (
          <Badge tone={statusTone(current.status === 'APPROVED' ? 'Approved' : current.status === 'PENDING' ? 'Pending' : current.status === 'REJECTED' ? 'Rejected' : 'Inactive')}>
            {current.status}
          </Badge>
        )}
      </div>
      {current?.reviewReason && (
        <p className="mt-3 text-xs text-muted-foreground">
          <strong className="text-foreground">Review note:</strong> {current.reviewReason}
        </p>
      )}
      {(!current || current.status === 'REJECTED' || current.status === 'REVOKED') && (
        <div className="mt-4 space-y-3">
          <label className="block text-xs font-medium text-muted-foreground">
            Reason / Purpose for requesting manager access (optional)
            <textarea
              data-testid="input-manager-request-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Coordinating department workflows and supervising team attendance..."
              rows={2}
              className="mt-1.5 w-full rounded-lg border border-input bg-background p-2.5 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
          </label>
          <Button testId="button-request-manager-access" onClick={requestAccess} disabled={busy}>
            {busy ? 'Submitting…' : 'Request manager access'}
          </Button>
        </div>
      )}
      {message && <p className="mt-3 text-xs font-semibold text-emerald-700">{message}</p>}
    </div>
  );
}

function EmployeeResumeCard({
  currentUser,
  onResumeUpdated,
  compact = false,
}: {
  currentUser?: AuthUser | null;
  onResumeUpdated?: (fileName: string) => void;
  compact?: boolean;
}) {
  const [resumeName, setResumeName] = useState<string | null>(currentUser?.resumeFileName || null);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [busyAction, setBusyAction] = useState<'view' | 'download' | 'upload' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentUser?.resumeFileName) {
      setResumeName(currentUser.resumeFileName);
      return;
    }
    if (!currentUser?.id) return;
    authRequest<{ resumeFileName?: string | null }>('/api/employee/personal-details')
      .then((details) => {
        if (details?.resumeFileName) {
          setResumeName(details.resumeFileName);
          onResumeUpdated?.(details.resumeFileName);
        }
      })
      .catch(() => undefined);
  }, [currentUser?.id, currentUser?.resumeFileName]);

  const targetEndpoint = currentUser?.id ? `/api/auth/users/${currentUser.id}/resume` : '/api/employee/resume';

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction('upload');
    setFeedback(null);
    try {
      const payload = await readResumeFile(file);
      await ensureCsrf();
      const res = await authRequest<{ resumeFileName: string }>('/api/employee/resume', {
        method: 'POST',
        body: JSON.stringify({
          resumeFileName: payload.fileName,
          resumeContentType: payload.contentType,
          resumeFileSize: payload.fileSize,
          resumeData: payload.dataUrl,
        }),
      });
      const savedName = res?.resumeFileName || payload.fileName;
      setResumeName(savedName);
      onResumeUpdated?.(savedName);
      setFeedback({ type: 'success', text: 'Resume uploaded and saved to your profile.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to upload resume.' });
    } finally {
      setBusyAction(null);
      e.target.value = '';
    }
  };

  const handleView = async () => {
    setBusyAction('view');
    setFeedback(null);
    try {
      const doc = await fetchResumeAttachment(targetEndpoint, resumeName);
      setViewingResume(doc);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load resume.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    setBusyAction('download');
    setFeedback(null);
    try {
      await downloadResumeAttachment(targetEndpoint, resumeName);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to download resume.' });
    } finally {
      setBusyAction(null);
    }
  };

  if (compact) {
    return (
      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm" data-testid="card-employee-resume">
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          data-testid="input-dashboard-upload-resume"
          onChange={handleUpload}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative grid h-11 w-10 shrink-0 place-items-center rounded-lg border border-rose-200 bg-rose-50/70">
              <FileText size={20} className="text-rose-500" />
              <span className="absolute -bottom-1 rounded bg-rose-600 px-1 py-[1px] text-[8px] font-bold tracking-wider text-white">
                PDF
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 leading-tight">Resume</p>
              <p className="text-xs text-slate-500 truncate mt-0.5" title={resumeName || undefined} data-testid="text-dashboard-resume-name">
                {resumeName ? 'Your latest resume is available.' : 'No resume uploaded yet.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {resumeName ? (
              <button
                type="button"
                disabled={busyAction !== null}
                data-testid="button-dashboard-view-resume"
                onClick={handleView}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download size={13} /> {busyAction === 'view' ? 'Opening…' : 'View / Download'}
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction !== null}
                data-testid="button-dashboard-upload-resume"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                <UploadCloud size={13} /> {busyAction === 'upload' ? 'Uploading…' : 'Upload Resume'}
              </button>
            )}
          </div>
        </div>
        {feedback && (
          <p className={cx('mt-2 text-xs font-semibold', feedback.type === 'success' ? 'text-emerald-700' : 'text-rose-600')}>
            {feedback.text}
          </p>
        )}
        <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm" data-testid="card-employee-resume">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-primary/10 p-2 text-primary"><FileText size={17} /></div>
          <div>
            <h2 className="font-bold text-foreground">My resume</h2>
            <p className="text-[11px] text-muted-foreground">PDF, DOC, or DOCX (max 10MB)</p>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          data-testid="input-dashboard-upload-resume"
          onChange={handleUpload}
        />
        <Button
          type="button"
          variant="secondary"
          className="px-2.5 py-1.5 text-xs shrink-0"
          disabled={busyAction !== null}
          testId="button-dashboard-upload-resume"
          onClick={() => fileRef.current?.click()}
        >
          <UploadCloud size={14} /> {busyAction === 'upload' ? 'Uploading…' : resumeName ? 'Replace' : 'Upload'}
        </Button>
      </div>

      <div className="mt-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-foreground" data-testid="text-dashboard-resume-name">
          {resumeName || 'No resume uploaded yet'}
        </span>
      </div>

      {resumeName && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            className="flex-1 px-3 py-1.5 text-xs"
            disabled={busyAction !== null}
            testId="button-dashboard-view-resume"
            onClick={handleView}
          >
            <Eye size={13} /> {busyAction === 'view' ? 'Opening…' : 'View'}
          </Button>
          <Button
            type="button"
            className="flex-1 px-3 py-1.5 text-xs"
            disabled={busyAction !== null}
            testId="button-dashboard-download-resume"
            onClick={handleDownload}
          >
            <Download size={13} /> {busyAction === 'download' ? 'Downloading…' : 'Download'}
          </Button>
        </div>
      )}

      {feedback && (
        <p className={cx('mt-3 text-xs font-semibold', feedback.type === 'success' ? 'text-emerald-700' : 'text-rose-600')}>
          {feedback.text}
        </p>
      )}
      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

function EmployeeDashboard({
  employees,
  attendance,
  setAttendance,
  leaves,
  currentUser,
  onResumeUpdated,
}: {
  employees: Employee[];
  attendance: Attendance[];
  setAttendance?: (value: Attendance[] | ((prev: Attendance[]) => Attendance[])) => void;
  leaves: LeaveRequest[];
  currentUser?: AuthUser | null;
  onResumeUpdated?: (fileName: string) => void;
}) {
  const [details, setDetails] = useState<PersonalDetails | null>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!currentUser?.id) return;
    authRequest<PersonalDetails>('/api/employee/personal-details')
      .then((d) => setDetails(d))
      .catch(() => undefined);
  }, [currentUser?.id]);

  const employee = getActiveEmployee(currentUser, employees);
  if (!employee) {
    return (
      <div className="page-enter p-8 text-center">
        <EmptyState
          title="Account not linked"
          detail="No employee profile was found for your account. Please contact HR administration."
        />
      </div>
    );
  }

  const displayFirstName = details?.firstName || currentUser?.firstName || employee.name.split(' ')[0] || '—';
  const displayLastName = details?.lastName || currentUser?.lastName || employee.name.split(' ').slice(1).join(' ') || '—';
  const displayJobRole = details?.jobRole || currentUser?.jobRole || employee.designation || 'Employee';
  const rawGender = details?.gender || currentUser?.gender || null;
  const displayGender = rawGender
    ? rawGender.toUpperCase() === 'FEMALE'
      ? 'Female'
      : rawGender.toUpperCase() === 'MALE'
      ? 'Male'
      : rawGender.replace(/_/g, ' ')
    : '—';
  const displayAge = details?.age ?? currentUser?.age ?? null;
  const displayPhone = details?.mobileNumber || currentUser?.mobileNumber || (employee.phone && employee.phone !== '—' ? employee.phone : '—');
  const effectiveEmpId = details?.employeeId || currentUser?.employeeId || employee.id;

  const todayRecord = attendance.find((item) => item.employeeId === employee.id && item.workDate === today);
  const checkIn = () => {
    if (!employee.id || todayRecord?.checkIn || !setAttendance) return;
    const nowMs = Date.now();
    setAttendance((prev) => [
      {
        employeeId: employee.id,
        workDate: today,
        checkIn: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
        checkOut: '',
        status: 'Present',
        workingHours: '—',
        checkInAt: nowMs,
      },
      ...prev,
    ]);
    setNotice('Check-in saved locally.');
  };
  const checkOut = () => {
    if (!employee.id || !todayRecord?.checkIn || todayRecord.checkOut || !setAttendance) return;
    const nowMs = Date.now();
    const time = new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    setAttendance((prev) =>
      prev.map((item) => {
        if (item.employeeId === employee.id && item.workDate === today) {
          const { workingHours, status } = calculateAttendanceCheckout(item.checkIn, item.workDate, item.checkInAt, nowMs);
          return { ...item, checkOut: time, workingHours, status };
        }
        return item;
      })
    );
    setNotice('Check-out saved locally.');
  };
  const approvedLeaves = leaves.filter((item) => item.employeeId === employee.id && item.status === 'Approved');
  const approvedDays = approvedLeaves.reduce((acc, leave) => {
    try {
      const from = new Date(leave.fromDate).getTime();
      const to = new Date(leave.toDate).getTime();
      const diff = Math.max(1, Math.round((to - from) / (1000 * 60 * 60 * 24)) + 1);
      return acc + (isNaN(diff) ? 1 : diff);
    } catch {
      return acc + 1;
    }
  }, 0);
  const annualAllowance = 25;
  const leaveBalance = Math.max(0, annualAllowance - approvedDays);
  const completedChecks = [
    displayFirstName !== '—',
    displayLastName !== '—',
    Boolean(currentUser?.email || employee.email),
    Boolean(displayJobRole && displayJobRole !== '—'),
    Boolean(displayPhone && displayPhone !== '—'),
    Boolean(rawGender),
    displayAge !== null,
    Boolean(details?.resumeFileName || currentUser?.resumeFileName),
  ];
  const profilePercent = Math.round((completedChecks.filter(Boolean).length / completedChecks.length) * 100);
  const todayDateObj = new Date(`${today}T00:00:00`);
  const monthLabel = isNaN(todayDateObj.getTime()) ? 'Dec' : todayDateObj.toLocaleDateString('en-US', { month: 'short' });
  const dayLabel = isNaN(todayDateObj.getTime()) ? '16' : String(todayDateObj.getDate());
  const weekdayLabel = isNaN(todayDateObj.getTime()) ? 'Tue' : todayDateObj.toLocaleDateString('en-US', { weekday: 'short' });
  const userProfileLocal = loadUserProfile(currentUser?.email || employee.email);
  const recentEmployeeLeaves = leaves.filter((item) => item.employeeId === employee.id).slice(0, 2);
  const pastAttendance = attendance.filter((item) => item.employeeId === employee.id && item.workDate !== today).slice(0, 2);

  return (
    <div className="page-enter space-y-5">
      {/* Mint Hero Greeting Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-r from-[#e6faef] via-[#daf6e8] to-[#bcebd5] px-5 py-5 shadow-[0_8px_28px_-12px_rgba(16,80,60,0.12)] sm:px-7 sm:py-6">
        <img
          src="/dashboard-hero-worker.jpg"
          alt="Workday illustration"
          className="pointer-events-none hidden sm:block absolute right-0 -bottom-[8%] h-[126%] w-auto max-w-none object-contain object-right-bottom"
          style={{
            WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.55) 28%, rgba(0,0,0,1) 46%)',
            maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.55) 28%, rgba(0,0,0,1) 46%)',
          }}
        />
        <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-5 max-w-2xl">
          <div className="flex h-[84px] min-w-[74px] flex-col items-center justify-center rounded-2xl border border-emerald-100/90 bg-white/95 px-4 py-2.5 shadow-sm">
            <span className="text-xs font-semibold text-[#139b6c]">{monthLabel}</span>
            <span className="text-3xl font-bold leading-none text-[#0b252c] my-0.5">{dayLabel}</span>
            <span className="text-[11px] font-medium text-slate-500">{weekdayLabel}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#081c24] sm:text-[28px]">
              Good morning, {displayFirstName !== '—' ? displayFirstName : employee.name.split(' ')[0]}! <span aria-hidden="true">👋</span>
            </h1>
            <p className="mt-0.5 text-sm text-[#35544d]">Here&apos;s what&apos;s happening with your work today.</p>
            <div className="mt-3 inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c6f3dc] px-3 py-1 text-xs font-semibold text-[#0d5e42]">
                <span className="h-2 w-2 rounded-full bg-[#0e8a5c]" /> Active Employee
              </span>
              <span aria-hidden="true" className="text-[#78b39a] text-xs">|</span>
              <span
                data-testid="text-dashboard-job-role"
                className="inline-flex items-center rounded-full bg-[#c6f3dc]/85 px-3 py-1 text-xs font-medium text-[#0d5e42]"
              >
                {displayJobRole}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Top 3 KPI Summary Cards */}
      <div className="grid gap-5 md:grid-cols-3">
        {/* Card 1: Today's Attendance */}
        <div className="relative overflow-hidden rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_8px_24px_-12px_rgba(15,40,35,0.08)]">
          <div aria-hidden="true" className="pointer-events-none -right-8 -bottom-8 absolute h-28 w-28 rounded-full bg-[#9de3c5]/70" />
          <div aria-hidden="true" className="pointer-events-none right-3 top-4 absolute grid h-20 w-20 place-items-center rounded-full border-4 border-slate-100/90 text-slate-100">
            <Clock3 size={48} />
          </div>
          <div className="relative z-10 flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#daf5e8]">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#0e875c] text-white shadow-xs">
                <CalendarCheck2 size={18} />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#16373e]">Today&apos;s Attendance</p>
              <p className="mt-1 text-xl font-bold tracking-tight text-[#081c24]">
                {todayRecord?.checkOut
                  ? `Checked Out`
                  : todayRecord?.checkIn
                  ? `Checked In · ${todayRecord.checkIn}`
                  : 'Not Checked In'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {todayRecord?.checkOut
                  ? `Worked ${todayRecord.workingHours} · ${todayRecord.status}`
                  : todayRecord?.checkIn
                  ? 'Workday in progress'
                  : "Let's get started for today!"}
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                {!todayRecord?.checkIn ? (
                  <button
                    type="button"
                    data-testid="button-check-in"
                    disabled={!employee.id}
                    onClick={checkIn}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0a7a53] to-[#129b6b] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-105 cursor-pointer disabled:opacity-50"
                  >
                    Check In <Play size={11} className="fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="button-check-out"
                    disabled={!employee.id || Boolean(todayRecord?.checkOut)}
                    onClick={checkOut}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    {todayRecord?.checkOut ? `Checked Out (${todayRecord.checkOut})` : 'Check Out'}
                  </button>
                )}
              </div>
              {notice && (
                <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 size={13} /> {notice}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Leave Balance */}
        <div className="relative overflow-hidden rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_8px_24px_-12px_rgba(15,40,35,0.08)]">
          <CalendarDays aria-hidden="true" size={84} className="pointer-events-none absolute right-3 top-4 text-sky-100/90" />
          <div className="relative z-10 flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#e6f2fe] text-[#1c84e3]">
              <Plane size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">Leave Balance</p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
                {leaveBalance} <span className="text-base font-medium text-slate-600">days</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">{annualAllowance} days annual allowance</p>
            </div>
          </div>
        </div>

        {/* Card 3: Your Profile */}
        <div className="relative overflow-hidden rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_8px_24px_-12px_rgba(15,40,35,0.08)]">
          <div aria-hidden="true" className="pointer-events-none right-3 top-4 absolute grid h-20 w-20 place-items-center rounded-full bg-sky-50 text-sky-200/80">
            <UserRound size={50} />
          </div>
          <div className="relative z-10 flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#efeafd] text-[#6c3ce9]">
              <Users size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-500">Your Profile</p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{profilePercent}%</p>
              <p className="mt-1 text-xs text-slate-500">
                {profilePercent === 100 ? 'Profile Complete' : 'Profile completion'}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0e8b62] to-[#23c483] transition-all"
                    style={{ width: `${profilePercent}%` }}
                  />
                </div>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0e7a57] text-white shadow-xs">
                  <Check size={13} strokeWidth={3} />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 2-Column Activity + Account Details/Resume */}
      <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
        {/* Left: Your Activity */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-[0_8px_24px_-12px_rgba(15,40,35,0.08)]">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#e4f6ee] text-[#118f62]">
                <Activity size={17} />
              </span>
              <h2 className="text-base font-bold text-[#0f2830]">Your Activity</h2>
            </div>
            <Link href="/employee/attendance" data-testid="link-go-attendance" className="inline-flex items-center gap-1 text-xs font-semibold text-[#118f62] hover:underline">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <div className="relative space-y-5 pl-5 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[#bfe7d5]">
            {/* Today's check-in row */}
            <div className="relative flex items-center justify-between gap-3">
              <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border-[2.5px] border-[#118f62] bg-white" />
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-20 shrink-0 text-xs font-medium text-slate-500">Today</span>
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e7f1ff] text-[#2267d6]">
                  <Clock3 size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0f2830]">
                    {todayRecord?.checkIn ? 'Attendance Recorded' : 'Check-in Pending'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {todayRecord?.checkOut
                      ? `Checked in at ${todayRecord.checkIn} · Checked out at ${todayRecord.checkOut}`
                      : todayRecord?.checkIn
                      ? `Checked in at ${todayRecord.checkIn}`
                      : "Please check in for today's work"}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#dff5eb] px-3 py-1 text-xs font-semibold text-[#0e7a57]">
                {todayRecord?.checkIn || '9:00 AM'}
              </span>
            </div>

            {/* Recent Attendance Rows */}
            {pastAttendance.map((item) => (
              <div key={item.workDate} className="relative flex items-center justify-between gap-3">
                <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border-[2.5px] border-[#118f62] bg-white" />
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-20 shrink-0 text-xs font-medium text-slate-500">{formatDate(item.workDate)}</span>
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e8f0fe] text-[#2466d1]">
                    <CalendarCheck2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0f2830]">Attendance Recorded</p>
                    <p className="text-xs text-slate-500 truncate">
                      Checked in at {item.checkIn || '—'}{item.workingHours && item.workingHours !== '—' ? ` · ${item.workingHours}` : ''}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#eef2f6] px-3 py-1 text-xs font-semibold text-slate-600">
                  {item.checkIn || item.status}
                </span>
              </div>
            ))}

            {/* Recent Leave Requests */}
            {recentEmployeeLeaves.length > 0 ? (
              recentEmployeeLeaves.map((leave) => (
                <div key={leave.id} className="relative flex items-center justify-between gap-3">
                  <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border-[2.5px] border-[#118f62] bg-white" />
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-20 shrink-0 text-xs font-medium text-slate-500">{formatDate(leave.fromDate)}</span>
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-600">
                      <Plane size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Leave Request</p>
                      <p className="text-xs text-slate-500 truncate">
                        {leave.leaveType} • {leave.status}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                </div>
              ))
            ) : (
              <div className="relative flex items-center justify-between gap-3">
                <span className="absolute -left-5 top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-slate-300" />
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-20 shrink-0 text-xs font-medium text-slate-500">Leave</span>
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-600">
                    <Plane size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Leave Balance Ready</p>
                    <p className="text-xs text-slate-500 truncate">{leaveBalance} days available · Submit requests anytime</p>
                  </div>
                </div>
                <Link href="/employee/leave" className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                  Apply
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right: My Account Details + Compact Resume */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm" data-testid="card-employee-account-details">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-50 text-[#139b6c]">
                  <UserRound size={15} />
                </span>
                <h2 className="text-base font-bold text-slate-900">My Account Details</h2>
              </div>
              <Link
                href="/employee/profile"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
              >
                <Pencil size={12} /> Edit Profile
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <div className="relative shrink-0">
                {userProfileLocal.photo ? (
                  <img
                    src={userProfileLocal.photo}
                    alt={employee.name}
                    className="h-24 w-24 rounded-full object-cover ring-4 ring-[#d5f2e5] shadow-sm"
                  />
                ) : (
                  <UserAvatar
                    user={{ email: currentUser?.email || employee.email, name: employee.name, id: currentUser?.id, employeeId: effectiveEmpId }}
                    className="h-24 w-24 ring-4 ring-[#d5f2e5] shadow-sm"
                    textClassName="text-2xl"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <p className="text-lg font-bold text-slate-900 truncate">
                  <span data-testid="text-dashboard-first-name">{displayFirstName}</span>{' '}
                  <span data-testid="text-dashboard-last-name">{displayLastName !== '—' ? displayLastName : ''}</span>
                </p>
                <p className="text-xs font-medium text-slate-500">{displayJobRole}</p>
                <div className="mt-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 size={11} /> Employee
                  </span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center justify-center sm:justify-start gap-2 truncate">
                    <Mail size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{currentUser?.email || employee.email}</span>
                  </p>
                  <p className="flex items-center justify-center sm:justify-start gap-2 truncate">
                    <Phone size={13} className="text-slate-400 shrink-0" />
                    <span data-testid="text-dashboard-phone">{displayPhone}</span>
                  </p>
                  <p className="flex items-center justify-center sm:justify-start gap-2 truncate">
                    <UserRound size={13} className="text-slate-400 shrink-0" />
                    <span data-testid="text-dashboard-gender">
                      {displayGender}{displayAge !== null ? ` • ${displayAge} yrs` : ''}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <EmployeeResumeCard compact currentUser={currentUser} onResumeUpdated={onResumeUpdated} />
        </div>
      </div>
    </div>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) { return <div className="rounded-xl border border-dashed border-border py-10 text-center"><div className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-muted text-muted-foreground"><FileText size={18} /></div><p className="mt-3 text-sm font-semibold">{title}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>; }

function EmployeeAttendance({
  attendance,
  leaves = [],
  currentUser,
  employees,
}: {
  attendance: Attendance[];
  setAttendance?: (value: Attendance[] | ((prev: Attendance[]) => Attendance[])) => void;
  leaves?: LeaveRequest[];
  currentUser?: AuthUser | null;
  employees: Employee[];
}) {
  const [activeTab, setActiveTab] = useState<'history' | 'leaves'>('history');
  const currentEmployee = getActiveEmployee(currentUser, employees);
  const me = currentEmployee?.id || '';
  const recentLeaves = me ? leaves.filter((item) => item.employeeId === me).slice(0, 3) : [];
  const myHistory = me ? attendance.filter((item) => item.employeeId === me).slice(0, 8) : [];
  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="My workspace"
        title="Attendance"
        detail="Record your workday and review your attendance history."
        action={
          <Badge tone="info">
            <CalendarCheck2 size={12} /> {formatDate(today)}
          </Badge>
        }
      />
      <div className="mb-5 flex gap-2 border-b border-border pb-3">
        <button
          type="button"
          data-testid="tab-attendance-history"
          onClick={() => setActiveTab('history')}
          className={cx(
            'rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'history'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted'
          )}
        >
          Attendance history
        </button>
        <button
          type="button"
          data-testid="tab-recent-leaves"
          onClick={() => setActiveTab('leaves')}
          className={cx(
            'rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
            activeTab === 'leaves'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted'
          )}
        >
          Recent leaves
        </button>
      </div>
      {activeTab === 'history' ? (
        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-bold">Attendance history</h2>
              <p className="mt-1 text-xs text-muted-foreground">Your most recent workdays</p>
            </div>
            <Button testId="button-attendance-filter" variant="ghost" className="px-2">
              <Filter size={16} /> Filter
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="pb-3 font-medium">Date</th>
                  <th className="pb-3 font-medium">Check in</th>
                  <th className="pb-3 font-medium">Check out</th>
                  <th className="pb-3 font-medium">Hours</th>
                  <th className="pb-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {myHistory.length > 0 ? (
                  myHistory.map((item) => (
                    <tr key={item.workDate} data-testid={`row-attendance-${item.workDate}`}>
                      <td className="py-3.5 font-medium">{formatDate(item.workDate)}</td>
                      <td className="mono py-3.5 text-xs">{item.checkIn || '—'}</td>
                      <td className="mono py-3.5 text-xs">{item.checkOut || '—'}</td>
                      <td className="py-3.5 text-muted-foreground">{item.workingHours}</td>
                      <td className="py-3.5">
                        <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                      No attendance records found yet. Click &quot;Check in&quot; to begin your workday.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-bold">Recent leave</h2>
              <p className="mt-1 text-xs text-muted-foreground">Your latest requests and decisions</p>
            </div>
            <Link href="/employee/leave" data-testid="link-view-all-leave" className="text-xs font-semibold text-primary hover:underline">
              View all
            </Link>
          </div>
          {recentLeaves.length ? (
            <div className="divide-y divide-border">
              {recentLeaves.map((leave) => (
                <div key={leave.id} data-testid={`row-recent-leave-${leave.id}`} className="flex items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <FileText size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{leave.leaveType}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDate(leave.fromDate)} {leave.fromDate !== leave.toDate && `— ${formatDate(leave.toDate)}`}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No leave requests yet" detail="Your submitted requests will appear here." />
          )}
        </div>
      )}
    </div>
  );
}

function EmployeeLeave({
  leaves,
  setLeaves,
  currentUser,
  employees,
}: {
  leaves: LeaveRequest[];
  setLeaves: (value: LeaveRequest[] | ((prev: LeaveRequest[]) => LeaveRequest[])) => void;
  currentUser?: AuthUser | null;
  employees: Employee[];
}) {
  const currentEmployee = getActiveEmployee(currentUser, employees);
  const [form, setForm] = useState({ leaveType: 'Sick leave', fromDate: '', toDate: '', reason: '' });
  const [attachments, setAttachments] = useState<LeaveAttachment[]>([]);
  const [notice, setNotice] = useState('');
  const [viewingDoc, setViewingDoc] = useState<LeaveAttachment | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        window.alert(`File "${file.name}" exceeds the 10MB limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        const newAtt: LeaveAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          dataUrl,
          uploadedAt: new Date().toISOString(),
        };
        setAttachments((prev) => [...prev, newAtt]);
      };
      reader.readAsDataURL(file);
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.fromDate || !form.toDate || !form.reason || !currentEmployee) return;
    const item: LeaveRequest = {
      id: `LV-${Math.floor(2209 + Math.random() * 90)}`,
      employeeId: currentEmployee.id,
      employeeName: currentEmployee.name,
      ...form,
      status: 'Pending',
      appliedDate: today,
      approvedBy: '—',
      attachments: attachments.length > 0 ? attachments : undefined,
      managerRecommendation: 'Pending',
    };
    setLeaves((prev) => [item, ...prev]);
    setForm({ leaveType: 'Sick leave', fromDate: '', toDate: '', reason: '' });
    setAttachments([]);
    setNotice(
      attachments.length > 0
        ? `Request submitted with ${attachments.length} proof document(s) for manager & HR review.`
        : 'Request submitted for review.'
    );
    window.setTimeout(() => setNotice(''), 5000);
  };

  const mine = currentEmployee ? leaves.filter((item) => item.employeeId === currentEmployee.id) : [];

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="My workspace"
        title="Leave"
        detail="Plan time away, submit medical or travel proof, and keep track of your requests."
        action={
          <Button
            testId="button-scroll-leave"
            onClick={() => document.getElementById('leave-form')?.scrollIntoView({ behavior: 'smooth' })}
          >
            <Plus size={16} /> New request
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
        <form id="leave-form" onSubmit={submit} className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="font-bold text-foreground">Apply for leave</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Your manager and HR administration will review this request and examine any attached proof documents.
            </p>
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-medium text-foreground">
              Leave type
              <select
                data-testid="select-leave-type"
                value={form.leaveType}
                onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
                className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
              >
                <option value="Sick leave">Sick leave (Requires medical certificate)</option>
                <option value="Annual leave">Annual leave</option>
                <option value="Personal leave">Personal leave</option>
                <option value="Study leave">Study leave</option>
              </select>
            </label>

            {form.leaveType === 'Sick leave' && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/30 p-3.5 text-xs text-blue-900 dark:text-blue-300 flex items-start gap-2.5">
                <AlertCircle size={17} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-950 dark:text-blue-200">Medical Proof Required for Sick Leave</p>
                  <p className="mt-0.5 text-blue-800/80 dark:text-blue-300/80 leading-relaxed">
                    Please upload a doctor's certificate, clinic note, or prescription in the document upload section below. The manager and HR will inspect the proof before approving.
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-foreground">
                From
                <input
                  data-testid="input-leave-from"
                  required
                  type="date"
                  value={form.fromDate}
                  onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="block text-sm font-medium text-foreground">
                To
                <input
                  data-testid="input-leave-to"
                  required
                  type="date"
                  value={form.toDate}
                  onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-foreground">
              Reason
              <textarea
                data-testid="input-leave-reason"
                required
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                rows={3}
                placeholder="Explain the reason for your leave request (e.g., Fever and acute flu, recovery advice from doctor)"
                className="mt-2 w-full resize-none rounded-lg border border-input bg-background p-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
              />
            </label>

            {/* Downside Proof Documents Upload Section */}
            <div className="rounded-xl border border-dashed border-border/90 bg-muted/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <Paperclip size={14} className="text-primary" />
                    Proof & Supporting Documents
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {form.leaveType === 'Sick leave'
                      ? 'Upload doctor’s medical certificate, clinic bill, or prescription proof.'
                      : 'Upload travel tickets, proof documents, or supporting files (optional).'}
                  </p>
                </div>
                {form.leaveType === 'Sick leave' && (
                  <span className="rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold px-2.5 py-0.5">
                    Doctor Proof
                  </span>
                )}
              </div>

              {/* Drag & Drop Upload Zone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFileUpload(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cx(
                  "border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors",
                  isDragging ? "border-primary bg-primary/10" : "border-slate-300 dark:border-border hover:border-primary/60 hover:bg-muted/40"
                )}
              >
                <UploadCloud size={24} className="mx-auto text-muted-foreground mb-1" />
                <p className="text-xs font-semibold text-foreground">
                  Click to select files or drag & drop proof documents here
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Accepts PDF, PNG, JPG, or DOC up to 10MB per file
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.doc,.docx"
                  data-testid="input-leave-document"
                  className="hidden"
                  onChange={(e) => {
                    handleFileUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Attached Files List */}
              {attachments.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold text-foreground">
                    Attached documents ready to submit ({attachments.length}):
                  </p>
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText size={16} className="text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">{att.name}</p>
                          <p className="text-[10px] text-muted-foreground">{formatFileSize(att.size)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid="button-preview-attachment"
                          onClick={(e) => { e.stopPropagation(); setViewingDoc(att); }}
                          className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                          title="Preview document"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          data-testid="button-remove-attachment"
                          onClick={(e) => { e.stopPropagation(); setAttachments((prev) => prev.filter((a) => a.id !== att.id)); }}
                          className="rounded p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
                          title="Remove document"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button type="submit" testId="button-submit-leave" className="w-full">
              Submit leave request {attachments.length > 0 && `with ${attachments.length} proof document(s)`} <ArrowRight size={16} />
            </Button>

            {notice && (
              <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 size={15} className="shrink-0" /> {notice}
              </p>
            )}
          </div>
        </form>

        {/* Leave History on the Right */}
        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Leave history</h2>
              <p className="mt-1 text-xs text-muted-foreground">{mine.length} requests on record</p>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 px-3 py-2 text-center">
              <p className="text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-400">Available</p>
              <p className="mt-0.5 text-lg font-bold text-amber-800 dark:text-amber-300">14d</p>
            </div>
          </div>

          <div className="space-y-3.5">
            {mine.map((leave) => (
              <div key={leave.id} data-testid={`card-leave-${leave.id}`} className="rounded-xl border border-border p-4 transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-foreground">{leave.leaveType}</p>
                      {leave.leaveType === 'Sick leave' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Medical
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(leave.fromDate)} — {formatDate(leave.toDate)}
                    </p>
                  </div>
                  <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                </div>

                <p className="mt-2.5 text-sm text-muted-foreground">{leave.reason}</p>

                {/* Proof Documents in Leave History */}
                {leave.attachments && leave.attachments.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-border/60">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                        <Paperclip size={13} className="text-primary" />
                        Submitted proof documents ({leave.attachments.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {leave.attachments.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            data-testid={`button-view-doc-${doc.id}`}
                            onClick={() => setViewingDoc(doc)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Eye size={12} /> {doc.name.length > 20 ? doc.name.slice(0, 18) + '…' : doc.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Manager & HR Status Notes */}
                {(leave.managerRecommendation || leave.approvedBy !== '—') && (
                  <div className="mt-2.5 flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                    {leave.managerRecommendation && (
                      <span className={cx(
                        "font-medium",
                        leave.managerRecommendation === 'Recommended' ? "text-emerald-700 dark:text-emerald-400" : leave.managerRecommendation === 'Flagged' ? "text-rose-700 dark:text-rose-400" : "text-amber-700 dark:text-amber-400"
                      )}>
                        Manager: {leave.managerRecommendation}
                      </span>
                    )}
                    {leave.approvedBy !== '—' && (
                      <span>· Decided by {leave.approvedBy}</span>
                    )}
                  </div>
                )}

                <p className="mono mt-2.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Applied {formatDate(leave.appliedDate)} · {leave.id}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Document Viewer Lightbox Modal */}
      <DocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}

function EmployeeProfile({ role, employees, setEmployees, currentUser, onResumeUpdated, onProfileUpdated }: { role?: Role; employees: Employee[]; setEmployees?: (value: Employee[] | ((prev: Employee[]) => Employee[])) => void; currentUser?: AuthUser | null; onResumeUpdated?: (fileName: string) => void; onProfileUpdated?: (patch: Partial<AuthUser>) => void }) {
  const currentEmployee = getActiveEmployee(currentUser, employees);
  const [details, setDetails] = useState<PersonalDetails | null>(null);
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [requestedChanges, setRequestedChanges] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  // Role detection
  const isHr = role === 'hr' || currentUser?.role === 'HR_ADMIN' || details?.role === 'HR_ADMIN';
  const isManager = role === 'manager' || details?.role === 'MANAGER';
  const roleDisplay = isHr ? 'HR Administrator' : isManager ? 'Manager' : 'Active Employee';
  const fallbackName = isHr ? 'Avery Morgan' : isManager ? 'Jordan Reed' : (currentEmployee?.name || currentUser?.name || 'Employee');
  const userIdentifier = currentUser?.email || details?.email || currentEmployee?.email || 'employee@northstar.edu';

  const [profileData, setProfileData] = useState<UserProfileData>(() => loadUserProfile(userIdentifier));
  const [isEditing, setIsEditing] = useState(false);

  // Form states matching the exact layout of the user's reference design
  const [formFullName, setFormFullName] = useState('');
  const [formNickName, setFormNickName] = useState('');
  const [formGender, setFormGender] = useState('MALE');
  const [formCountry, setFormCountry] = useState('United States');
  const [formLanguage, setFormLanguage] = useState('English (US)');
  const [formTimeZone, setFormTimeZone] = useState('(GMT-05:00) Eastern Time (US & Canada)');
  const [formMobile, setFormMobile] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formAbout, setFormAbout] = useState('Available');

  // Secondary email state
  const [addEmailOpen, setAddEmailOpen] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');

  // Photo modal & resume viewer modal
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeStatus, setResumeStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    try {
      const data = await authRequest<PersonalDetails>('/api/employee/personal-details');
      setDetails(data);
      if (data?.resumeFileName) {
        onResumeUpdated?.(data.resumeFileName);
      }
    } catch {
      setDetails({
        userId: currentUser?.id || 1,
        id: currentUser?.id || 1,
        employeeId: currentUser?.employeeId || currentEmployee?.id || null,
        name: currentUser?.name || currentEmployee?.name || fallbackName,
        fullName: currentUser?.name || currentEmployee?.name || fallbackName,
        email: currentUser?.email || currentEmployee?.email || userIdentifier,
        gender: currentUser?.gender || null,
        dateOfBirth: null,
        age: currentUser?.age || null,
        residentialAddress: null,
        mobileNumber: currentUser?.mobileNumber || (currentEmployee?.phone && currentEmployee.phone !== '—' ? currentEmployee.phone : null),
        role: isHr ? 'HR_ADMIN' : isManager ? 'MANAGER' : 'EMPLOYEE',
        status: 'ACTIVE',
        firstName: currentUser?.firstName || null,
        lastName: currentUser?.lastName || null,
        jobRole: currentUser?.jobRole || null,
        resumeFileName: currentUser?.resumeFileName || null,
      });
    }

    try {
      const reqs = await authRequest<CorrectionRequest[]>('/api/employee/correction-requests');
      setCorrections(reqs);
    } catch {
      setCorrections([]);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id]);

  // Sync profile data on load or when userIdentifier / details change
  useEffect(() => {
    if (userIdentifier) {
      let p = loadUserProfile(userIdentifier);
      if (p.userId && currentUser?.id && p.userId !== currentUser.id) {
        clearLocalUserData({
          email: userIdentifier,
          employeeId: currentUser.employeeId,
          userId: p.userId,
          name: currentUser.name,
        });
        p = loadUserProfile(userIdentifier);
      }
      if (currentUser?.id && p.userId !== currentUser.id) {
        p = { ...p, userId: currentUser.id };
        saveUserProfile(userIdentifier, p);
      }
      setProfileData(p);
      const baseFullName = details?.name || details?.fullName || currentUser?.name || p.fullName || fallbackName;
      setFormFullName(baseFullName);
      setFormNickName(p.displayName || details?.firstName || currentUser?.firstName || baseFullName.split(' ')[0] || '');
      setFormGender(normalizeGenderValue(details?.gender || currentUser?.gender || p.gender) || 'MALE');
      setFormCountry(p.country || 'United States');
      setFormLanguage(p.language || 'English (US)');
      setFormTimeZone(p.timeZone || '(GMT-05:00) Eastern Time (US & Canada)');
      setFormMobile(details?.mobileNumber || currentUser?.mobileNumber || p.mobileNumber || (currentEmployee?.phone && currentEmployee.phone !== '—' ? currentEmployee.phone : ''));
      setFormAddress(details?.residentialAddress || p.residentialAddress || '');
      setFormAbout(p.about || 'Available');
    }
  }, [userIdentifier, details, currentUser, fallbackName]);

  const handleSaveAll = async () => {
    setSavingProfile(true);
    setError('');
    setSuccessMessage('');
    const updated: UserProfileData = {
      ...profileData,
      userId: currentUser?.id,
      fullName: formFullName.trim(),
      displayName: formNickName.trim(),
      gender: formGender,
      country: formCountry,
      language: formLanguage,
      timeZone: formTimeZone,
      mobileNumber: formMobile.trim(),
      residentialAddress: formAddress.trim(),
      about: formAbout.trim() || 'Available',
    };
    try {
      await ensureCsrf();
      const savedDetails = await authRequest<PersonalDetails>('/api/employee/personal-details', {
        method: 'PUT',
        body: JSON.stringify({
          name: updated.fullName,
          gender: updated.gender,
          mobileNumber: updated.mobileNumber,
          residentialAddress: updated.residentialAddress,
        }),
      });
      setDetails(savedDetails);
      onProfileUpdated?.({
        name: savedDetails.name || updated.fullName,
        firstName: savedDetails.firstName ?? null,
        lastName: savedDetails.lastName ?? null,
        gender: savedDetails.gender ?? updated.gender,
        mobileNumber: savedDetails.mobileNumber ?? updated.mobileNumber,
      });
      if (setEmployees && currentUser?.email) {
        setEmployees((prev) =>
          prev.map((emp) =>
            emp.email.toLowerCase() === currentUser.email.toLowerCase()
              ? {
                  ...emp,
                  name: savedDetails.name || updated.fullName || emp.name,
                  phone: savedDetails.mobileNumber || updated.mobileNumber || emp.phone,
                }
              : emp
          )
        );
      }
      setProfileData(updated);
      saveUserProfile(userIdentifier, updated);
      setIsEditing(false);
      setSuccessMessage('Profile details saved successfully.');
      window.setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelEdit = () => {
    const baseFullName = details?.name || details?.fullName || currentUser?.name || profileData.fullName || fallbackName;
    setFormFullName(baseFullName);
    setFormNickName(profileData.displayName || details?.firstName || currentUser?.firstName || baseFullName.split(' ')[0] || '');
    setFormGender(normalizeGenderValue(details?.gender || currentUser?.gender || profileData.gender) || 'MALE');
    setFormCountry(profileData.country || 'United States');
    setFormLanguage(profileData.language || 'English (US)');
    setFormTimeZone(profileData.timeZone || '(GMT-05:00) Eastern Time (US & Canada)');
    setFormMobile(details?.mobileNumber || currentUser?.mobileNumber || profileData.mobileNumber || (currentEmployee?.phone && currentEmployee.phone !== '—' ? currentEmployee.phone : ''));
    setFormAddress(details?.residentialAddress || profileData.residentialAddress || '');
    setFormAbout(profileData.about || 'Available');
    setIsEditing(false);
  };

  const handleAddSecondaryEmail = (e: FormEvent) => {
    e.preventDefault();
    const emailToAdd = newEmailInput.trim().toLowerCase();
    if (!emailToAdd || !emailToAdd.includes('@')) {
      setError('Please provide a valid email address.');
      return;
    }
    setError('');
    const currentList = profileData.secondaryEmails || [];
    if (currentList.some((item) => item.email.toLowerCase() === emailToAdd) || emailToAdd === userIdentifier.toLowerCase()) {
      setError('This email address is already associated with your account.');
      return;
    }
    const updatedEmails = [...currentList, { email: emailToAdd, addedAt: 'Just now', label: 'Secondary' }];
    const updated: UserProfileData = {
      ...profileData,
      secondaryEmails: updatedEmails,
    };
    setProfileData(updated);
    saveUserProfile(userIdentifier, updated);
    setNewEmailInput('');
    setAddEmailOpen(false);
    setSuccessMessage('Secondary email address added successfully.');
    window.setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleRemoveSecondaryEmail = (emailToRemove: string) => {
    if (!window.confirm(`Are you sure you want to remove the email address "${emailToRemove}"?`)) {
      return;
    }
    const updatedEmails = (profileData.secondaryEmails || []).filter((item) => item.email !== emailToRemove);
    const updated: UserProfileData = {
      ...profileData,
      secondaryEmails: updatedEmails,
    };
    setProfileData(updated);
    saveUserProfile(userIdentifier, updated);
    setSuccessMessage(`Email address ${emailToRemove} removed.`);
    window.setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handlePhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file (PNG, JPG, WebP, etc.).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Selected image is too large. Please select an image under 10MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 400;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          }
        } else {
          if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const optimizedUrl = canvas.toDataURL('image/jpeg', 0.88);
        const updated = { ...profileData, photo: optimizedUrl };
        setProfileData(updated);
        saveUserProfile(userIdentifier, updated);
        setSuccessMessage('Profile photo updated successfully.');
        window.setTimeout(() => setSuccessMessage(''), 4000);
      };
      img.onerror = () => {
        setError('Unable to process the selected image.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setError('Failed to read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    const updated = { ...profileData, photo: null };
    setProfileData(updated);
    saveUserProfile(userIdentifier, updated);
    setShowPhotoModal(false);
    setSuccessMessage('Profile photo removed.');
    window.setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleCorrectionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!requestedChanges.trim()) return;
    setSubmittingCorrection(true);
    setError('');
    setSuccessMessage('');
    try {
      await ensureCsrf();
      await authRequest('/api/employee/correction-requests', {
        method: 'POST',
        body: JSON.stringify({ requestedChanges: requestedChanges.trim() }),
      });
      setSuccessMessage('Correction request submitted to HR.');
      setRequestedChanges('');
      setCorrectionModalOpen(false);
      const reqs = await authRequest<CorrectionRequest[]>('/api/employee/correction-requests');
      setCorrections(reqs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit correction request.');
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const baseName = details?.name || details?.fullName || currentUser?.name || fallbackName;
  const effectiveName = profileData.displayName || formFullName || baseName;
  const effectiveResumeName = details?.resumeFileName || currentUser?.resumeFileName || null;
  const effectiveAge = details?.age ?? currentUser?.age ?? null;

  const handleOpenMyResume = async () => {
    setLoadingResume(true);
    setError('');
    try {
      const targetUrl = currentUser?.id ? `/api/auth/users/${currentUser.id}/resume` : '/api/employee/resume';
      const doc = await fetchResumeAttachment(targetUrl, effectiveResumeName);
      setViewingResume(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load resume document.');
    } finally {
      setLoadingResume(false);
    }
  };

  const handleDownloadMyResume = async () => {
    setDownloadingResume(true);
    setError('');
    try {
      const targetUrl = currentUser?.id ? `/api/auth/users/${currentUser.id}/resume` : '/api/employee/resume';
      await downloadResumeAttachment(targetUrl, effectiveResumeName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download resume document.');
    } finally {
      setDownloadingResume(false);
    }
  };

  const handleUploadMyResume = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    setError('');
    setSuccessMessage('');
    setResumeStatus(null);
    try {
      const payload = await readResumeFile(file);
      await ensureCsrf();
      const res = await authRequest<{ resumeFileName: string }>('/api/employee/resume', {
        method: 'POST',
        body: JSON.stringify({
          resumeFileName: payload.fileName,
          resumeContentType: payload.contentType,
          resumeFileSize: payload.fileSize,
          resumeData: payload.dataUrl,
        }),
      });
      const savedName = res?.resumeFileName || payload.fileName;
      setDetails((prev) =>
        prev
          ? { ...prev, resumeFileName: savedName }
          : {
              userId: currentUser?.id || 0,
              employeeId: currentUser?.employeeId || currentEmployee?.id || null,
              name: currentUser?.name || currentEmployee?.name || fallbackName,
              email: currentUser?.email || userIdentifier,
              gender: currentUser?.gender || null,
              dateOfBirth: null,
              age: currentUser?.age ?? null,
              residentialAddress: null,
              mobileNumber: currentUser?.mobileNumber || null,
              role: currentUser?.role || 'EMPLOYEE',
              status: 'ACTIVE',
              firstName: currentUser?.firstName || null,
              lastName: currentUser?.lastName || null,
              jobRole: currentUser?.jobRole || null,
              resumeFileName: savedName,
            }
      );
      onResumeUpdated?.(savedName);
      loadData();
      setResumeStatus({ type: 'success', text: `Resume "${savedName}" uploaded and saved.` });
      setSuccessMessage('Resume uploaded and saved to your profile.');
      window.setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload resume.';
      setResumeStatus({ type: 'error', text: msg });
      setError(msg);
    } finally {
      setUploadingResume(false);
      e.target.value = '';
    }
  };

  return (
    <div className="page-enter -mx-5 -mt-5 md:-mx-8 md:-mt-8 min-h-screen pb-16 bg-[#f8fafc]/60 dark:bg-background">
      {/* Ambient Pastel Gradient Top Banner */}
      <div className="h-44 sm:h-56 w-full bg-gradient-to-r from-[#d8e5ff] via-[#e8efff] via-50% to-[#feefdd] relative overflow-hidden">
        <div className="absolute inset-0 bg-white/20 backdrop-blur-[1px]" />
      </div>

      {/* Main Floating Profile Card matching the uploaded reference design */}
      <div className="max-w-4xl mx-auto px-4 sm:px-8 relative -mt-24 sm:-mt-28">
        {successMessage && (
          <div role="alert" className="mb-4 rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm font-semibold text-emerald-800 shadow-sm flex items-center justify-between">
            <span className="flex items-center gap-2"><CheckCircle2 size={17} className="text-emerald-600" /> {successMessage}</span>
            <button type="button" onClick={() => setSuccessMessage('')} className="text-emerald-600 hover:text-emerald-800 p-1"><X size={15} /></button>
          </div>
        )}
        {error && (
          <div role="alert" className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-sm font-semibold text-rose-800 shadow-sm flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-rose-600 hover:text-rose-800 p-1"><X size={15} /></button>
          </div>
        )}

        <div className="rounded-[2rem] bg-white dark:bg-card border border-slate-100/90 dark:border-border p-6 sm:p-10 shadow-xl shadow-slate-200/50 dark:shadow-none">
          {/* Header Row: Avatar, Name, Email, Edit Button */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 pb-8 border-b border-slate-100 dark:border-border/60">
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Profile Avatar with Hover & Camera Action */}
              <div className="relative group cursor-pointer shrink-0" onClick={() => setShowPhotoModal(true)}>
                {profileData.photo ? (
                  <img
                    src={profileData.photo}
                    alt={effectiveName}
                    data-testid="img-profile-photo"
                    className="h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover ring-4 ring-white dark:ring-card shadow-md transition-transform group-hover:scale-105"
                    title="Click to view full photo"
                  />
                ) : (
                  <div
                    data-testid="avatar-profile-initials"
                    className="grid h-20 w-20 sm:h-24 sm:w-24 place-items-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-2xl sm:text-3xl font-bold text-white ring-4 ring-white dark:ring-card shadow-md transition-transform group-hover:scale-105"
                    title="Click to change photo"
                  >
                    {initials(effectiveName)}
                  </div>
                )}
                <button
                  type="button"
                  data-testid="button-change-photo"
                  title="Change profile photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full bg-[#2563eb] text-white shadow-md hover:bg-blue-700 active:scale-95 transition-all border-2 border-white dark:border-card cursor-pointer"
                >
                  <Camera size={14} />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                data-testid="input-photo-file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePhotoFile(file);
                  e.target.value = '';
                }}
              />

              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight truncate">{formFullName || effectiveName}</h1>
                  <Badge tone={isHr ? 'info' : isManager ? 'warning' : 'success'}>
                    {roleDisplay}
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 truncate">{userIdentifier}</p>
                {formAbout && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic mt-1.5 flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="truncate">"{formAbout}"</span>
                  </p>
                )}
              </div>
            </div>

            {/* Blue Edit Button matching the screenshot */}
            <div className="flex items-center gap-2.5 self-start sm:self-center">
              {!isEditing ? (
                <button
                  type="button"
                  data-testid="button-edit-profile"
                  onClick={() => setIsEditing(true)}
                  className="rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white font-medium text-sm px-6 py-2.5 shadow-sm transition-all duration-150 cursor-pointer active:scale-95"
                >
                  Edit
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="button-cancel-edit"
                    onClick={handleCancelEdit}
                    className="rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-muted dark:hover:bg-muted/80 text-foreground font-medium text-sm px-4 py-2.5 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="button-save-profile"
                    disabled={savingProfile}
                    onClick={handleSaveAll}
                    className="rounded-xl bg-[#2563eb] hover:bg-blue-700 disabled:opacity-60 text-white font-medium text-sm px-5 py-2.5 shadow-sm transition-all duration-150 flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Check size={15} /> {savingProfile ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Form Fields: 2 Columns Grid exactly like screenshot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 mt-8 sm:mt-10">
            {/* 1. Full Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Full Name
              </label>
              <input
                type="text"
                data-testid="input-profile-fullname"
                placeholder="Your First Name"
                value={formFullName}
                disabled={!isEditing}
                onChange={(e) => setFormFullName(e.target.value)}
                className={cx(
                  "h-12 w-full rounded-xl px-4 text-sm font-medium transition-all outline-none",
                  isEditing
                    ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30"
                    : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                )}
              />
            </div>

            {/* 2. Nick Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Nick Name
              </label>
              <input
                type="text"
                data-testid="input-profile-nickname"
                placeholder="Your First Name"
                value={formNickName}
                disabled={!isEditing}
                onChange={(e) => setFormNickName(e.target.value)}
                className={cx(
                  "h-12 w-full rounded-xl px-4 text-sm font-medium transition-all outline-none",
                  isEditing
                    ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30"
                    : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                )}
              />
            </div>

            {/* 3. Gender */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Gender
              </label>
              <div className="relative">
                <select
                  data-testid="select-profile-gender"
                  value={formGender}
                  disabled={!isEditing}
                  onChange={(e) => setFormGender(e.target.value)}
                  className={cx(
                    "h-12 w-full appearance-none rounded-xl px-4 pr-10 text-sm font-medium transition-all outline-none",
                    isEditing
                      ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer"
                      : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                  )}
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="NON_BINARY">Non-binary</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
                  <ChevronDown size={17} />
                </div>
              </div>
            </div>

            {/* 4. Country */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Country
              </label>
              <div className="relative">
                <select
                  data-testid="select-profile-country"
                  value={formCountry}
                  disabled={!isEditing}
                  onChange={(e) => setFormCountry(e.target.value)}
                  className={cx(
                    "h-12 w-full appearance-none rounded-xl px-4 pr-10 text-sm font-medium transition-all outline-none",
                    isEditing
                      ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer"
                      : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                  )}
                >
                  <option value="United States">United States</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="Canada">Canada</option>
                  <option value="Australia">Australia</option>
                  <option value="India">India</option>
                  <option value="Germany">Germany</option>
                  <option value="France">France</option>
                  <option value="Japan">Japan</option>
                  <option value="Singapore">Singapore</option>
                  <option value="Netherlands">Netherlands</option>
                  <option value="Ireland">Ireland</option>
                  <option value="Sweden">Sweden</option>
                  <option value="New Zealand">New Zealand</option>
                  <option value="Brazil">Brazil</option>
                  <option value="Other">Other</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
                  <ChevronDown size={17} />
                </div>
              </div>
            </div>

            {/* 5. Language */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Language
              </label>
              <div className="relative">
                <select
                  data-testid="select-profile-language"
                  value={formLanguage}
                  disabled={!isEditing}
                  onChange={(e) => setFormLanguage(e.target.value)}
                  className={cx(
                    "h-12 w-full appearance-none rounded-xl px-4 pr-10 text-sm font-medium transition-all outline-none",
                    isEditing
                      ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer"
                      : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                  )}
                >
                  <option value="English (US)">English (US)</option>
                  <option value="English (UK)">English (UK)</option>
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                  <option value="Mandarin">Mandarin</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Japanese">Japanese</option>
                  <option value="Portuguese">Portuguese</option>
                  <option value="Arabic">Arabic</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
                  <ChevronDown size={17} />
                </div>
              </div>
            </div>

            {/* 6. Time Zone */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Time Zone
              </label>
              <div className="relative">
                <select
                  data-testid="select-profile-timezone"
                  value={formTimeZone}
                  disabled={!isEditing}
                  onChange={(e) => setFormTimeZone(e.target.value)}
                  className={cx(
                    "h-12 w-full appearance-none rounded-xl px-4 pr-10 text-sm font-medium transition-all outline-none",
                    isEditing
                      ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer"
                      : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                  )}
                >
                  <option value="(GMT-08:00) Pacific Time (US & Canada)">(GMT-08:00) Pacific Time</option>
                  <option value="(GMT-07:00) Mountain Time (US & Canada)">(GMT-07:00) Mountain Time</option>
                  <option value="(GMT-06:00) Central Time (US & Canada)">(GMT-06:00) Central Time</option>
                  <option value="(GMT-05:00) Eastern Time (US & Canada)">(GMT-05:00) Eastern Time</option>
                  <option value="(GMT+00:00) UTC / London">(GMT+00:00) UTC / London</option>
                  <option value="(GMT+01:00) Central European Time">(GMT+01:00) Central European Time</option>
                  <option value="(GMT+02:00) Eastern European Time">(GMT+02:00) Eastern European Time</option>
                  <option value="(GMT+05:30) India Standard Time">(GMT+05:30) India Standard Time</option>
                  <option value="(GMT+08:00) Singapore / Beijing">(GMT+08:00) Singapore / Beijing</option>
                  <option value="(GMT+09:00) Tokyo / Seoul">(GMT+09:00) Tokyo / Seoul</option>
                  <option value="(GMT+10:00) Australian Eastern Time">(GMT+10:00) Australian Eastern Time</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
                  <ChevronDown size={17} />
                </div>
              </div>
            </div>
          </div>

          {/* Section: My email Address (matching the uploaded screenshot) */}
          <div className="mt-10 pt-8 border-t border-slate-100 dark:border-border/60">
            <h2 className="text-base font-bold text-foreground">My email Address</h2>

            {/* Primary Email Item */}
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-full bg-blue-100/70 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Mail size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{userIdentifier}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">1 month ago</p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 px-2.5 py-0.5 rounded-full">
                Primary
              </span>
            </div>

            {/* Secondary Emails */}
            {profileData.secondaryEmails?.map((item) => (
              <div key={item.email} className="mt-3 flex items-center justify-between gap-3 pt-3 border-t border-slate-100/60 dark:border-border/40">
                <div className="flex items-center gap-3.5">
                  <div className="h-11 w-11 rounded-full bg-slate-100 dark:bg-muted text-slate-500 flex items-center justify-center shrink-0">
                    <Mail size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{item.email}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Added {item.addedAt || 'recently'}</p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`button-remove-email-${item.email}`}
                  onClick={() => handleRemoveSecondaryEmail(item.email)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                  title={`Remove ${item.email}`}
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}

            {/* + Add Email Address Form / Button */}
            {!addEmailOpen ? (
              <button
                type="button"
                data-testid="button-add-email"
                onClick={() => setAddEmailOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-50/80 hover:bg-blue-100 dark:bg-blue-950/30 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-semibold text-xs px-4 py-2.5 transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Email Address
              </button>
            ) : (
              <form onSubmit={handleAddSecondaryEmail} className="mt-4 p-4 rounded-2xl border border-blue-200 bg-blue-50/40 dark:bg-muted/30 max-w-md space-y-3">
                <label className="block text-xs font-semibold text-foreground">
                  New email address
                </label>
                <input
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white dark:bg-card px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                  >
                    Add email
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddEmailOpen(false); setNewEmailInput(''); }}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Secondary Card: Contact & Status / Bio */}
        <div className="mt-6 rounded-[2rem] bg-white dark:bg-card border border-slate-100/90 dark:border-border p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-bold text-foreground">Contact & Professional Status</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Customize your communication details and status bio shown across the workplace.</p>
            </div>
            {!isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer"
              >
                Edit Details
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Mobile Number
              </label>
              <input
                type="text"
                data-testid="input-profile-mobile"
                placeholder="+1 (555) 019-3456"
                value={formMobile}
                disabled={!isEditing}
                onChange={(e) => setFormMobile(e.target.value)}
                className={cx(
                  "h-12 w-full rounded-xl px-4 text-sm font-medium transition-all outline-none",
                  isEditing
                    ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30"
                    : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                )}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Residential Address
              </label>
              <input
                type="text"
                data-testid="input-profile-address"
                placeholder="Street address, City, State, ZIP"
                value={formAddress}
                disabled={!isEditing}
                onChange={(e) => setFormAddress(e.target.value)}
                className={cx(
                  "h-12 w-full rounded-xl px-4 text-sm font-medium transition-all outline-none",
                  isEditing
                    ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30"
                    : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                )}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Professional Status & Bio
              </label>
              <input
                type="text"
                data-testid="input-profile-about"
                placeholder="Available"
                value={formAbout}
                disabled={!isEditing}
                onChange={(e) => setFormAbout(e.target.value)}
                className={cx(
                  "h-12 w-full rounded-xl px-4 text-sm font-medium transition-all outline-none",
                  isEditing
                    ? "bg-[#f8fafc] dark:bg-muted/40 border border-slate-200/80 dark:border-border text-foreground focus:bg-white dark:focus:bg-card focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30"
                    : "bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground cursor-default"
                )}
              />
              {isEditing && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 items-center">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mr-1">Quick presets:</span>
                  {PROFESSIONAL_STATUS_PRESETS.slice(0, 5).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setFormAbout(`${preset.emoji} ${preset.label}`)}
                      className="rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-border dark:bg-muted px-2.5 py-1 text-xs text-foreground transition-colors cursor-pointer"
                    >
                      {preset.emoji} {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* First Name & Last Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                First Name
              </label>
              <div
                data-testid="text-profile-first-name"
                className="h-12 w-full rounded-xl px-4 flex items-center text-sm font-medium bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground"
              >
                {details?.firstName || currentUser?.firstName || (formFullName ? formFullName.split(' ')[0] : '—')}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Last Name
              </label>
              <div
                data-testid="text-profile-last-name"
                className="h-12 w-full rounded-xl px-4 flex items-center text-sm font-medium bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground"
              >
                {details?.lastName || currentUser?.lastName || (formFullName.includes(' ') ? formFullName.split(' ').slice(1).join(' ') : '—')}
              </div>
            </div>

            {/* Job Role / Designation */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Job Role / Designation
              </label>
              <div
                data-testid="text-profile-job-role"
                className="h-12 w-full rounded-xl px-4 flex items-center text-sm font-medium bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground"
              >
                {details?.jobRole || currentUser?.jobRole || currentEmployee?.designation || (isHr ? 'HR Administrator' : isManager ? 'Manager' : 'Employee')}
              </div>
            </div>

            {/* Age */}
            {effectiveAge !== null && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Age
                </label>
                <div
                  data-testid="text-profile-age"
                  className="h-12 w-full rounded-xl px-4 flex items-center text-sm font-medium bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40 text-foreground"
                >
                  {effectiveAge} years
                </div>
              </div>
            )}

            {/* Resume Document */}
            <div className={effectiveAge === null ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Resume Document (PDF, DOC, DOCX - max 10MB)
              </label>
              <div className="min-h-12 w-full rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-sm bg-[#f8fafc]/70 dark:bg-muted/20 border border-slate-100 dark:border-border/40">
                <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-400" data-testid="text-profile-resume-name">
                  {effectiveResumeName || 'No resume uploaded'}
                </span>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={resumeInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    data-testid="input-upload-my-resume"
                    onChange={handleUploadMyResume}
                  />
                  {effectiveResumeName && (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenMyResume}
                        disabled={loadingResume || downloadingResume || uploadingResume}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer shrink-0"
                        data-testid="button-view-my-resume"
                      >
                        <Eye size={13} /> {loadingResume ? 'Opening…' : 'View'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadMyResume}
                        disabled={loadingResume || downloadingResume || uploadingResume}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer shrink-0"
                        data-testid="button-download-my-resume"
                      >
                        <Download size={13} /> {downloadingResume ? 'Downloading…' : 'Download'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => resumeInputRef.current?.click()}
                    disabled={loadingResume || downloadingResume || uploadingResume}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted disabled:opacity-60 text-foreground text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer shrink-0"
                    data-testid="button-upload-my-resume"
                  >
                    <UploadCloud size={13} /> {uploadingResume ? 'Uploading…' : effectiveResumeName ? 'Replace Resume' : 'Upload Resume'}
                  </button>
                </div>
              </div>
              {resumeStatus && (
                <p
                  data-testid="text-profile-resume-status"
                  className={cx(
                    'mt-1.5 text-xs font-medium',
                    resumeStatus.type === 'success' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {resumeStatus.text}
                </p>
              )}
            </div>
          </div>
          {isEditing && (
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 dark:border-border pt-4">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-muted dark:hover:bg-muted/80 text-foreground font-medium text-xs px-4 py-2 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingProfile}
                onClick={handleSaveAll}
                className="rounded-xl bg-[#2563eb] hover:bg-blue-700 disabled:opacity-60 text-white font-medium text-xs px-4 py-2 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} /> {savingProfile ? 'Saving…' : 'Save Details'}
              </button>
            </div>
          )}
        </div>

        {/* Institutional Record & HR Correction Requests History */}
        {!isHr && !isManager && (
          <div className="mt-8 rounded-[2rem] bg-white dark:bg-card border border-slate-100 dark:border-border p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="font-bold text-foreground text-sm sm:text-base">Official Personnel Record</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Institutional HR records are protected. Need to submit formal changes for payroll or official files?
                </p>
              </div>
              <Button
                testId="button-open-correction-modal"
                variant="secondary"
                className="shrink-0 text-xs"
                onClick={() => { setCorrectionModalOpen(true); setError(''); setSuccessMessage(''); }}
              >
                <FileText size={14} /> Request HR Correction
              </Button>
            </div>

            {/* Correction Requests Table if any exist */}
            {corrections.length > 0 && (
              <div className="mt-6 pt-6 border-t border-slate-100 dark:border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Submitted Correction Requests</h4>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="pb-2.5 font-medium">Submitted</th>
                        <th className="pb-2.5 font-medium">Requested changes</th>
                        <th className="pb-2.5 font-medium">Status</th>
                        <th className="pb-2.5 font-medium">HR resolution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {corrections.map((req) => (
                        <tr key={req.id}>
                          <td className="py-2.5 text-muted-foreground">{req.submittedAt ? new Date(req.submittedAt).toLocaleDateString() : '—'}</td>
                          <td className="py-2.5 font-medium text-foreground max-w-xs">{req.requestedChanges}</td>
                          <td className="py-2.5"><Badge tone={statusTone(req.status === 'RESOLVED' ? 'Approved' : req.status === 'PENDING' ? 'Pending' : 'Rejected')}>{req.status}</Badge></td>
                          <td className="py-2.5 text-muted-foreground">{req.resolutionNote || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
        {!isHr && !isManager && (
          <div className="mt-6">
            <ManagerAccessCard />
          </div>
        )}
      </div>

      {/* Lightbox / Modal for Full Photo Preview */}
      {showPhotoModal && (
        <FixedModal>
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowPhotoModal(false)}
          >
            <div
              className="relative max-w-sm w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-card border border-border p-6 shadow-2xl text-center"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-foreground text-sm">Profile Photo</h3>
              <button
                type="button"
                data-testid="button-close-photo-modal"
                onClick={() => setShowPhotoModal(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <div className="my-5 flex justify-center">
              {profileData.photo ? (
                <img
                  src={profileData.photo}
                  alt={effectiveName}
                  className="h-48 w-48 rounded-full object-cover shadow-xl border-4 border-blue-500/30"
                />
              ) : (
                <div className="grid h-48 w-48 place-items-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-5xl font-bold text-white shadow-xl">
                  {initials(effectiveName)}
                </div>
              )}
            </div>

            <div className="mb-5">
              <p className="text-base font-bold text-foreground">{effectiveName}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{userIdentifier}</p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                testId="button-modal-change-photo"
                onClick={() => {
                  setShowPhotoModal(false);
                  fileInputRef.current?.click();
                }}
              >
                <Camera size={14} /> Change
              </Button>
              {profileData.photo && (
                <Button
                  type="button"
                  variant="danger"
                  testId="button-modal-remove-photo"
                  onClick={handleRemovePhoto}
                >
                  <Trash2 size={14} /> Remove
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                testId="button-modal-close-photo"
                onClick={() => setShowPhotoModal(false)}
              >
                Close
              </Button>
            </div>
          </div>
          </div>
        </FixedModal>
      )}

      {/* Modal for Submitting HR Correction Requests */}
      {correctionModalOpen && (
        <FixedModal>
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setCorrectionModalOpen(false)}
          >
            <div
              className="relative max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-card border border-border p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="font-bold text-foreground text-sm sm:text-base">Request Official HR Record Update</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Describe the personal details changes you need HR Administration to update.</p>
              </div>
              <button
                type="button"
                data-testid="button-close-correction-modal"
                onClick={() => setCorrectionModalOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleCorrectionSubmit} className="mt-4 space-y-4">
              <label className="block text-xs font-semibold text-foreground">
                Requested changes & reason
                <textarea
                  data-testid="input-correction-changes"
                  required
                  rows={4}
                  value={requestedChanges}
                  onChange={(e) => setRequestedChanges(e.target.value)}
                  placeholder="e.g., Please update my official surname to Rawles and mobile number to +1-555-0199 for payroll and tax documentation."
                  className="mt-2 w-full resize-none rounded-xl border border-input bg-card p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  variant="ghost"
                  testId="button-cancel-correction"
                  onClick={() => setCorrectionModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  testId="button-submit-correction"
                  disabled={submittingCorrection || !requestedChanges.trim()}
                >
                  {submittingCorrection ? 'Submitting…' : 'Submit to HR'}
                </Button>
              </div>
            </form>
            </div>
          </div>
        </FixedModal>
      )}

      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

function HRDashboard({ employees, attendance, leaves }: { employees: Employee[]; attendance: Attendance[]; leaves: LeaveRequest[] }) {
  const active = employees.filter((e) => e.status === 'Active').length; const present = attendance.filter((a) => a.workDate === today && a.status === 'Present').length; const late = attendance.filter((a) => a.workDate === today && a.status === 'Late').length; const pending = leaves.filter((l) => l.status === 'Pending').length;
  return <div className="page-enter"><SectionTitle eyebrow={`People operations / ${formatDate(today)}`} title="Good morning, Avery." detail="A compact read on attendance and people activity." action={<Badge tone="info"><ShieldCheck size={12} /> HR administrator</Badge>} /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Active employees" value={String(active)} detail="+2 since last month" icon={Users} accent="teal" /><StatCard label="Present today" value={`${present + late}/${active}`} detail={`${late} late arrival${late === 1 ? '' : 's'} to review`} icon={CalendarCheck2} accent="sky" /><StatCard label="Pending leave" value={String(pending)} detail="Needs your attention" icon={FileText} accent="amber" /><StatCard label="Attendance rate" value="94.6%" detail="Rolling 30-day average" icon={Activity} accent="rose" /></div><div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_.8fr]"><div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold">Today’s attendance</h2><p className="mt-1 text-xs text-muted-foreground">Live view across your active team</p></div><Link href="/hr/attendance" data-testid="link-full-attendance" className="text-xs font-semibold text-primary hover:underline">Full view</Link></div><div className="space-y-2">{employees.slice(0, 4).map((employee) => { const record = attendance.find((item) => item.employeeId === employee.id && item.workDate === today); return <div key={employee.id} data-testid={`row-dashboard-attendance-${employee.id}`} className="flex items-center gap-3 rounded-xl border border-border/70 p-3"><UserAvatar user={{ id: employee.id, name: employee.name, email: employee.email }} className="h-9 w-9 rounded-lg" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{employee.name}</p><p className="text-xs text-muted-foreground">{employee.department}</p></div><span className="mono hidden text-xs text-muted-foreground sm:block">{record?.checkIn || '—'}</span><Badge tone={statusTone(record?.status || employee.status)}>{record?.status || 'Absent'}</Badge></div>; })}</div></div><div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-bold">Leave inbox</h2><p className="mt-1 text-xs text-muted-foreground">Requests awaiting review</p></div><Link href="/hr/leave-requests" data-testid="link-review-leave" className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><ArrowRight size={17} /></Link></div><div className="mt-5 space-y-4">{leaves.filter((l) => l.status === 'Pending').map((leave) => <div key={leave.id} className="flex items-start gap-3"><UserAvatar name={leave.employeeName} className="h-9 w-9 rounded-lg" /><div><p className="text-sm font-semibold">{leave.employeeName}</p><p className="mt-0.5 text-xs text-muted-foreground">{leave.leaveType} · {formatDate(leave.fromDate)}</p></div></div>)}{pending === 0 && <EmptyState title="Inbox is clear" detail="No leave requests need review." />}</div></div></div></div>;
}

function HREmployees({ employees, setEmployees }: { employees: Employee[]; setEmployees: (value: Employee[] | ((prev: Employee[]) => Employee[])) => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | Status>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [newEmployee, setNewEmployee] = useState({ name: '', email: '', department: 'Student Services', designation: '' });
  const [backendUsers, setBackendUsers] = useState<BackendUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<BackendUser | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewedDetails, setViewedDetails] = useState<PersonalDetails | null>(null);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [selectedUserResumeName, setSelectedUserResumeName] = useState<string | null>(null);

  const loadBackendUsers = () => {
    authRequest<BackendUser[]>('/api/hr/users')
      .then((users) => {
        setBackendUsers(users);
        setEmployees((prev) => mapBackendUsersToEmployees(users, prev, today));
      })
      .catch(() => setBackendUsers([]));
  };

  useEffect(() => {
    loadBackendUsers();
  }, []);

  const openViewDetails = async (employee: Employee) => {
    setDetailsMessage('');
    setDetailsError('');
    const match = backendUsers.find((u) => u.email.toLowerCase() === employee.email.toLowerCase());

    if (match) {
      try {
        const details = await authRequest<PersonalDetails>(`/api/hr/employees/${match.id}/personal-details`);
        const resolvedId = details.userId ?? details.id ?? match.id;
        const resolvedName = details.name || details.fullName || match.name || employee.name;
        const resolvedResume = details.resumeFileName || match.resumeFileName || null;
        setSelectedUserResumeName(resolvedResume);
        setSelectedUser({
          ...match,
          id: resolvedId,
          name: resolvedName,
          email: details.email || match.email,
          role: details.role || match.role,
          status: details.status || match.status,
          employeeId: details.employeeId || match.employeeId,
          firstName: details.firstName ?? match.firstName,
          lastName: details.lastName ?? match.lastName,
          jobRole: details.jobRole ?? match.jobRole,
          age: details.age ?? match.age,
          gender: details.gender ?? match.gender,
          resumeFileName: resolvedResume,
        });
        setViewedDetails(details);
        setViewModalOpen(true);
        return;
      } catch {
        // Fall back to user summary from /api/hr/users
      }
    }

    setSelectedUserResumeName(match?.resumeFileName || null);
    setSelectedUser(
      match || {
        id: 0,
        name: employee.name,
        email: employee.email,
        role: 'EMPLOYEE',
        status: employee.status.toUpperCase(),
        employeeId: employee.id,
        jobRole: employee.designation,
      }
    );
    setViewedDetails({
      userId: match?.id || 0,
      employeeId: match?.employeeId || employee.id,
      name: employee.name,
      email: employee.email,
      gender: match?.gender || null,
      dateOfBirth: null,
      age: match?.age ?? null,
      residentialAddress: null,
      mobileNumber: employee.phone !== '—' ? employee.phone : match?.mobileNumber || null,
      role: match?.role || 'EMPLOYEE',
      status: match?.status || employee.status.toUpperCase(),
      firstName: match?.firstName || null,
      lastName: match?.lastName || null,
      jobRole: match?.jobRole || employee.designation,
      resumeFileName: match?.resumeFileName || null,
    });
    setViewModalOpen(true);
  };

  const handleOpenEmployeeResume = async (userId: number, fileName?: string | null) => {
    if (!userId) return;
    setLoadingResume(true);
    setDetailsError('');
    try {
      const doc = await fetchResumeAttachment(`/api/hr/users/${userId}/resume`, fileName);
      setViewingResume(doc);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Unable to load employee resume.');
    } finally {
      setLoadingResume(false);
    }
  };

  const handleDownloadEmployeeResume = async (userId: number, fileName?: string | null) => {
    if (!userId) return;
    setLoadingResume(true);
    setDetailsError('');
    try {
      await downloadResumeAttachment(`/api/hr/users/${userId}/resume`, fileName);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Unable to download employee resume.');
    } finally {
      setLoadingResume(false);
    }
  };

  const filtered = employees.filter((employee) => (filter === 'All' || employee.status === filter) && `${employee.name} ${employee.department} ${employee.email}`.toLowerCase().includes(query.toLowerCase()));
  const toggle = async (id: string) => {
    const emp = employees.find((e) => e.id === id);
    if (!emp) return;
    const isDeactivating = emp.status === 'Active';
    const actionLabel = isDeactivating ? 'deactivate' : 'activate';
    if (isDeactivating && !window.confirm(`Are you sure you want to deactivate ${emp.name}? Their login access will be removed while preserving all historical records.`)) {
      return;
    }
    const match = backendUsers.find((u) => u.email.toLowerCase() === emp.email.toLowerCase());
    if (match) {
      try {
        await ensureCsrf();
        await authRequest(`/api/hr/employees/${match.id}/${actionLabel}`, { method: 'POST', body: '{}' });
        setDetailsMessage(`Employee ${emp.name} has been ${actionLabel}d successfully.`);
        window.setTimeout(() => setDetailsMessage(''), 4000);
      } catch (err) {
        setDetailsError(err instanceof Error ? err.message : `Unable to ${actionLabel} employee.`);
        window.setTimeout(() => setDetailsError(''), 4000);
        return;
      }
    }
    setEmployees((prev) =>
      prev.map((employee) =>
        employee.id === id ? { ...employee, status: isDeactivating ? 'Inactive' : 'Active' } : employee
      )
    );
    loadBackendUsers();
  };

  const handleConfirmDeleteEmployee = async (confirmationWord: string) => {
    if (!deleteTarget) return;
    const match = backendUsers.find(
      (u) =>
        u.email.toLowerCase() === deleteTarget.email.toLowerCase() ||
        (u.employeeId && u.employeeId.toLowerCase() === deleteTarget.id.toLowerCase()) ||
        String(u.id) === deleteTarget.id
    );
    const identifier = match ? String(match.id) : (deleteTarget.id || deleteTarget.email);
    await ensureCsrf();
    await authRequest(`/api/hr/employees/${encodeURIComponent(identifier)}/delete`, {
      method: 'POST',
      body: JSON.stringify({ confirmation: confirmationWord }),
    });
    clearLocalUserData({
      email: deleteTarget.email,
      employeeId: match?.employeeId || deleteTarget.id,
      userId: match?.id,
      name: deleteTarget.name,
    });
    setEmployees((prev) =>
      prev.filter((e) => e.id !== deleteTarget.id && e.email.toLowerCase() !== deleteTarget.email.toLowerCase())
    );
    loadBackendUsers();
    setDetailsMessage(`Employee ${deleteTarget.name} has been permanently deleted.`);
    window.setTimeout(() => setDetailsMessage(''), 4000);
  };
  const addEmployee = (event: FormEvent) => {
    event.preventDefault();
    if (!newEmployee.name || !newEmployee.email || !newEmployee.designation) return;
    setEmployees((prev) => {
      let highest = 1042;
      prev.forEach((e) => {
        if (e.id.startsWith('EMP-')) {
          const num = parseInt(e.id.slice(4), 10);
          if (!isNaN(num) && num > highest) highest = num;
        }
      });
      const nextId = `EMP-${highest + 1}`;
      return [...prev, { id: nextId, ...newEmployee, phone: '—', joiningDate: today, status: 'Active' }];
    });
    setNewEmployee({ name: '', email: '', department: 'Student Services', designation: '' });
    setAddOpen(false);
  };

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="People operations"
        title="Employees & managers"
        detail={`${employees.length} people in your directory. View employee profiles, designations, and uploaded resumes.`}
        action={
          <Button testId="button-add-employee" variant="secondary" onClick={() => setAddOpen((value) => !value)}>
            <Plus size={16} /> Add employee
          </Button>
        }
      />

      {!viewModalOpen && detailsMessage && (
        <p role="alert" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-700">
          {detailsMessage}
        </p>
      )}
      {!viewModalOpen && detailsError && (
        <p role="alert" className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
          {detailsError}
        </p>
      )}

      {viewModalOpen && selectedUser && viewedDetails && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-card p-6 shadow-md" data-testid="modal-view-employee-details">
          <div className="flex items-center justify-between border-b border-border/70 pb-4">
            <div className="flex items-center gap-3">
              <UserAvatar user={{ id: selectedUser.id, name: selectedUser.name, email: selectedUser.email }} className="h-12 w-12" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-bold">Employee details: {selectedUser.name}</h3>
                  <Badge tone="info">Read-only</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Account role: <span className="font-semibold">{selectedUser.role}</span> · Email: {selectedUser.email}
                  {viewedDetails.employeeId ? ` · ID: ${viewedDetails.employeeId}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="button-close-details-modal"
              onClick={() => setViewModalOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>

          {detailsError && (
            <p role="alert" className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
              {detailsError}
            </p>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">First Name</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.firstName || selectedUser.name.split(' ')[0] || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Last Name</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.lastName || selectedUser.name.split(' ').slice(1).join(' ') || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Job Role / Designation</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.jobRole || selectedUser.jobRole || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Age</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.age !== null && viewedDetails.age !== undefined ? `${viewedDetails.age} years` : '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Gender</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.gender || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Mobile Number</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.mobileNumber || '—'}</p>
            </div>
            {viewedDetails.dateOfBirth && (
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Date of Birth</p>
                <p className="mt-1 font-medium text-foreground">{viewedDetails.dateOfBirth}</p>
              </div>
            )}
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Residential Address</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.residentialAddress || '—'}</p>
            </div>

            <div className="sm:col-span-2 rounded-xl border border-border bg-muted/20 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <FileText size={18} className="text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">Employee Resume</p>
                  <p className="text-[11px] text-muted-foreground truncate" data-testid="text-employee-resume-name">
                    {selectedUserResumeName || 'No resume uploaded'}
                  </p>
                </div>
              </div>
              {selectedUserResumeName && selectedUser.id > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={loadingResume}
                    onClick={() => handleOpenEmployeeResume(selectedUser.id, selectedUserResumeName)}
                    data-testid="link-employee-resume"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Eye size={13} /> {loadingResume ? 'Opening…' : 'View Resume'}
                  </button>
                  <button
                    type="button"
                    disabled={loadingResume}
                    onClick={() => handleDownloadEmployeeResume(selectedUser.id, selectedUserResumeName)}
                    data-testid="button-download-employee-details-resume"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Download size={13} /> Download
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex justify-end pt-2 border-t border-border/60">
            <Button
              variant="secondary"
              type="button"
              testId="button-close-view-details"
              onClick={() => setViewModalOpen(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {addOpen && (
        <form onSubmit={addEmployee} className="mb-5 rounded-2xl border border-primary/25 bg-primary/5 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold">Add employee</h2>
              <p className="mt-1 text-xs text-muted-foreground">Create a local directory record.</p>
            </div>
            <button
              type="button"
              data-testid="button-close-add-employee"
              onClick={() => setAddOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <input
              data-testid="input-new-employee-name"
              required
              placeholder="Full name"
              value={newEmployee.name}
              onChange={(e) => setNewEmployee({ ...newEmployee, name: e.target.value })}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <input
              data-testid="input-new-employee-email"
              required
              type="email"
              placeholder="Email address"
              value={newEmployee.email}
              onChange={(e) => setNewEmployee({ ...newEmployee, email: e.target.value })}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <input
              data-testid="input-new-employee-role"
              required
              placeholder="Designation"
              value={newEmployee.designation}
              onChange={(e) => setNewEmployee({ ...newEmployee, designation: e.target.value })}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <Button type="submit" testId="button-save-employee">
              <Check size={16} /> Save employee
            </Button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-card-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              data-testid="input-search-employees"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, team, or email"
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(['All', 'Active', 'Inactive'] as const).map((item) => (
              <button
                key={item}
                data-testid={`button-filter-${item.toLowerCase()}`}
                onClick={() => setFilter(item)}
                className={cx(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  filter === item ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="py-3 font-medium">Department</th>
                <th className="py-3 font-medium">Role</th>
                <th className="py-3 font-medium">Joined</th>
                <th className="py-3 font-medium">Status</th>
                <th className="py-3 font-medium">Resume</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((employee) => {
                const backendMatch = backendUsers.find((u) => u.email.toLowerCase() === employee.email.toLowerCase());
                return (
                <tr key={employee.id} data-testid={`row-employee-${employee.id}`} className="transition-colors hover:bg-muted/30">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <UserAvatar user={{ id: employee.id, name: employee.name, email: employee.email }} />
                      <div>
                        <p className="font-semibold">{employee.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{employee.email}</p>
                        {(backendMatch?.mobileNumber || (employee.phone && employee.phone !== '—')) && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {backendMatch?.mobileNumber || employee.phone}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-muted-foreground">{employee.department}</td>
                  <td className="py-4 text-muted-foreground">{employee.designation}</td>
                  <td className="py-4 text-muted-foreground">{formatDate(employee.joiningDate)}</td>
                  <td className="py-4">
                    <Badge tone={statusTone(employee.status)}>{employee.status}</Badge>
                  </td>
                  <td className="py-4">
                    {backendMatch?.resumeFileName ? (
                      <div className="flex flex-col gap-1 items-start">
                        <span className="max-w-[150px] truncate text-xs font-medium text-foreground" title={backendMatch.resumeFileName}>
                          {backendMatch.resumeFileName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`button-view-resume-${employee.id}`}
                            disabled={loadingResume}
                            onClick={() => handleOpenEmployeeResume(backendMatch.id, backendMatch.resumeFileName)}
                            className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Eye size={11} /> View
                          </button>
                          <button
                            type="button"
                            data-testid={`button-download-resume-${employee.id}`}
                            disabled={loadingResume}
                            onClick={() => handleDownloadEmployeeResume(backendMatch.id, backendMatch.resumeFileName)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Download size={11} /> Download
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">No resume</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        testId={`button-view-details-${employee.id}`}
                        variant="secondary"
                        className="px-2.5 text-xs"
                        onClick={() => openViewDetails(employee)}
                      >
                        <Eye size={13} /> View details
                      </Button>
                      <Button
                        testId={`button-toggle-${employee.id}`}
                        variant="ghost"
                        className="px-2.5 text-xs"
                        onClick={() => toggle(employee.id)}
                      >
                        {employee.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        testId={`button-delete-employee-${employee.id}`}
                        variant="danger"
                        className="px-2.5 text-xs"
                        onClick={() => setDeleteTarget(employee)}
                      >
                        <Trash2 size={13} /> Delete
                      </Button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <EmptyState title="No employees found" detail="Try a different search or status filter." />
          )}
        </div>
      </div>

      <DeleteConfirmationModal
        isOpen={!!deleteTarget}
        title={`Delete employee: ${deleteTarget?.name}`}
        accountName={deleteTarget?.name}
        accountEmail={deleteTarget?.email}
        accountRole="Employee"
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteEmployee}
      />

      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

const AVAILABLE_PERMISSIONS: { code: string; label: string; desc: string }[] = [
  { code: 'VIEW_ASSIGNED_EMPLOYEES', label: 'View team roster', desc: 'Inspect assigned direct reports and their profiles' },
  { code: 'REVIEW_ASSIGNED_LEAVE', label: 'Review leave requests', desc: 'Review leave applications and verify uploaded medical proofs' },
  { code: 'VIEW_ASSIGNED_ATTENDANCE', label: 'View attendance logs', desc: 'Monitor check-in, check-out, and team working hours' },
  { code: 'UPDATE_ASSIGNED_EMPLOYEE_PROFILE', label: 'Update team profile', desc: 'Update contact information and profile details for assigned team' },
];

function HRManagers({ employees, setEmployees }: { employees: Employee[]; setEmployees: (value: Employee[] | ((prev: Employee[]) => Employee[])) => void }) {
  const [managers, setManagers] = useLocalState<ManagerSummary[]>('meridian-managers', []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | Status>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'promote' | 'new'>('promote');
  const [selectedEmployeeEmail, setSelectedEmployeeEmail] = useState('');
  const [newManager, setNewManager] = useState({ name: '', email: '', department: 'Admissions' });

  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedManager, setSelectedManager] = useState<ManagerSummary | null>(null);
  const [viewedDetails, setViewedDetails] = useState<PersonalDetails | null>(null);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);
  const [selectedManagerResumeName, setSelectedManagerResumeName] = useState<string | null>(null);

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [activeTeamManager, setActiveTeamManager] = useState<ManagerSummary | null>(null);
  const [teamAssignments, setTeamAssignments] = useState<Array<{ id: number; name: string; email: string; department?: string; employeeId?: string }>>([]);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [teamLoading, setTeamLoading] = useState(false);

  const [permsModalOpen, setPermsModalOpen] = useState(false);
  const [activePermsManager, setActivePermsManager] = useState<ManagerSummary | null>(null);
  const [managerPerms, setManagerPerms] = useState<string[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ManagerSummary | null>(null);
  const [backendUsers, setBackendUsers] = useState<Array<{ id: number; email: string }>>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadBackendManagers = async () => {
    try {
      const [data, usersData] = await Promise.all([
        authRequest<BackendManagerPayload[]>('/api/hr/managers'),
        authRequest<Array<{ id: number; email: string }>>('/api/hr/users').catch(() => []),
      ]);
      if (Array.isArray(usersData)) {
        setBackendUsers(usersData);
      }
      if (Array.isArray(data)) {
        setManagers((prev) => mapBackendManagersToSummaries(data, prev));
      }
    } catch {
      // Preserve current state only if backend request fails
    }
  };

  useEffect(() => {
    loadBackendManagers();
  }, []);

  const openViewDetails = async (mgr: ManagerSummary) => {
    setSelectedManager(mgr);
    setSelectedManagerResumeName(mgr.resumeFileName || null);
    setViewedDetails({
      userId: typeof mgr.id === 'number' ? mgr.id : 0,
      employeeId: mgr.employeeId || null,
      name: mgr.name,
      email: mgr.email,
      gender: mgr.gender || null,
      dateOfBirth: null,
      age: mgr.age ?? null,
      residentialAddress: null,
      mobileNumber: mgr.mobileNumber || null,
      role: mgr.role,
      status: mgr.status.toUpperCase(),
      firstName: mgr.firstName || null,
      lastName: mgr.lastName || null,
      jobRole: mgr.jobRole || mgr.role,
      resumeFileName: mgr.resumeFileName || null,
    });
    setViewModalOpen(true);
    setError('');
    setMessage('');

    if (typeof mgr.id === 'number' || /^\d+$/.test(String(mgr.id))) {
      try {
        const details = await authRequest<PersonalDetails>(`/api/hr/employees/${mgr.id}/personal-details`);
        if (details) {
          setSelectedManagerResumeName(details.resumeFileName || mgr.resumeFileName || null);
          setViewedDetails(details);
        }
      } catch {
        // Use summary fields already loaded
      }
    }
  };

  const handleOpenManagerResume = async (managerId: number | string, fileName?: string | null) => {
    setLoadingResume(true);
    setError('');
    try {
      const doc = await fetchResumeAttachment(`/api/hr/users/${managerId}/resume`, fileName);
      setViewingResume(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load manager resume.');
    } finally {
      setLoadingResume(false);
    }
  };

  const handleDownloadManagerResume = async (managerId: number | string, fileName?: string | null) => {
    setLoadingResume(true);
    setError('');
    try {
      await downloadResumeAttachment(`/api/hr/users/${managerId}/resume`, fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download manager resume.');
    } finally {
      setLoadingResume(false);
    }
  };

  const openTeamModal = async (mgr: ManagerSummary) => {
    setActiveTeamManager(mgr);
    setTeamModalOpen(true);
    setTeamLoading(true);
    setSelectedAssigneeId('');
    try {
      const assignments = await authRequest<Array<{ id: number; name: string; email: string; department?: string; employeeId?: string }>>(`/api/hr/managers/${mgr.id}/assignments`);
      setTeamAssignments(assignments || []);
    } catch {
      const localMatches = employees.slice(0, mgr.assignedCount).map((e, i) => ({
        id: i + 1,
        name: e.name,
        email: e.email,
        department: e.department,
        employeeId: e.id,
      }));
      setTeamAssignments(localMatches);
    } finally {
      setTeamLoading(false);
    }
  };

  const handleAssignEmployee = async () => {
    if (!activeTeamManager || !selectedAssigneeId) return;
    const emp = employees.find((e) => e.id === selectedAssigneeId || e.email === selectedAssigneeId);
    const matchedBackendUser = emp
      ? backendUsers.find((u) => u.email.toLowerCase() === emp.email.toLowerCase())
      : backendUsers.find((u) => String(u.id) === selectedAssigneeId || u.email.toLowerCase() === selectedAssigneeId.toLowerCase());
    const numericId = matchedBackendUser?.id ?? (/^\d+$/.test(selectedAssigneeId.trim()) ? Number(selectedAssigneeId.trim()) : null);
    if (!numericId || !Number.isInteger(numericId) || numericId <= 0) {
      setError('Unable to assign team member: selected employee is not linked to a backend user account.');
      setTimeout(() => setError(''), 4000);
      return;
    }
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/managers/${activeTeamManager.id}/assignments`, {
        method: 'POST',
        body: JSON.stringify({ employeeId: numericId }),
      });
      if (emp) {
        setTeamAssignments((prev) => [
          ...prev,
          { id: numericId, name: emp.name, email: emp.email, department: emp.department, employeeId: emp.id },
        ]);
      }
      setManagers((prev) =>
        prev.map((m) =>
          m.id === activeTeamManager.id
            ? { ...m, assignedCount: m.assignedCount + 1 }
            : m
        )
      );
      setSelectedAssigneeId('');
      setMessage('Team member assigned successfully.');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign employee.');
      setTimeout(() => setError(''), 3000);
    }
  };

  const handleUnassignEmployee = async (empId: number, empEmail?: string) => {
    if (!activeTeamManager) return;
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/managers/${activeTeamManager.id}/assignments/${empId}`, {
        method: 'DELETE',
      });
      setTeamAssignments((prev) => prev.filter((a) => a.id !== empId && (!empEmail || a.email !== empEmail)));
      setManagers((prev) =>
        prev.map((m) =>
          m.id === activeTeamManager.id
            ? { ...m, assignedCount: Math.max(0, m.assignedCount - 1) }
            : m
        )
      );
      setMessage('Team member assignment removed.');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove assignment.');
      setTimeout(() => setError(''), 3000);
    }
  };

  const openPermsModal = async (mgr: ManagerSummary) => {
    setActivePermsManager(mgr);
    setPermsModalOpen(true);
    setManagerPerms(mgr.permissions || []);
    try {
      const perms = await authRequest<string[]>(`/api/hr/managers/${mgr.id}/permissions`);
      if (perms && Array.isArray(perms)) {
        setManagerPerms(perms);
      }
    } catch {
      // Keep existing
    }
  };

  const togglePermission = async (permCode: string) => {
    if (!activePermsManager) return;
    setSavingPerms(true);
    const hasPerm = managerPerms.includes(permCode);
    try {
      await ensureCsrf();
      if (hasPerm) {
        await authRequest(`/api/hr/managers/${activePermsManager.id}/permissions/${permCode}`, {
          method: 'DELETE',
        });
        const updated = managerPerms.filter((p) => p !== permCode);
        setManagerPerms(updated);
        setManagers((prev) =>
          prev.map((m) => (m.id === activePermsManager.id ? { ...m, permissions: updated } : m))
        );
      } else {
        await authRequest(`/api/hr/managers/${activePermsManager.id}/permissions`, {
          method: 'POST',
          body: JSON.stringify({ permission: permCode }),
        });
        const updated = [...managerPerms, permCode];
        setManagerPerms(updated);
        setManagers((prev) =>
          prev.map((m) => (m.id === activePermsManager.id ? { ...m, permissions: updated } : m))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission.');
      setTimeout(() => setError(''), 3000);
    } finally {
      setSavingPerms(false);
    }
  };

  const toggleStatus = async (mgr: ManagerSummary) => {
    const isDeactivating = mgr.status === 'Active';
    const actionLabel = isDeactivating ? 'deactivate' : 'activate';
    if (isDeactivating && !window.confirm(`Are you sure you want to deactivate ${mgr.name}? Their manager access and permissions will be suspended while keeping records intact.`)) {
      return;
    }
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/employees/${mgr.id}/${actionLabel}`, { method: 'POST', body: '{}' });
      setMessage(`Manager ${mgr.name} has been ${actionLabel}d successfully.`);
      setTimeout(() => setMessage(''), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${actionLabel} manager.`);
      setTimeout(() => setError(''), 4000);
    }
    setManagers((prev) =>
      prev.map((m) => (m.id === mgr.id ? { ...m, status: isDeactivating ? 'Inactive' : 'Active' } : m))
    );
  };

  const handleConfirmDeleteManager = async (confirmationWord: string) => {
    if (!deleteTarget) return;
    await ensureCsrf();
    await authRequest(`/api/hr/users/${encodeURIComponent(String(deleteTarget.id))}/delete`, {
      method: 'POST',
      body: JSON.stringify({ confirmation: confirmationWord }),
    });
    clearLocalUserData({
      email: deleteTarget.email,
      employeeId: deleteTarget.employeeId,
      userId: deleteTarget.id,
      name: deleteTarget.name,
    });
    setManagers((prev) => prev.filter((m) => m.id !== deleteTarget.id));
    setMessage(`Manager ${deleteTarget.name} has been permanently deleted.`);
    setTimeout(() => setMessage(''), 4000);
  };

  const handleAddOrPromote = async (e: FormEvent) => {
    e.preventDefault();
    let name = '';
    let email = '';
    let dept = '';

    if (addMode === 'promote') {
      const emp = employees.find((e) => e.email.toLowerCase() === selectedEmployeeEmail.toLowerCase());
      if (!emp) return;
      name = emp.name;
      email = emp.email;
      dept = emp.department;
    } else {
      if (!newManager.name || !newManager.email) return;
      name = newManager.name;
      email = newManager.email;
      dept = newManager.department;
    }

    try {
      await ensureCsrf();
      await authRequest('/api/hr/managers', {
        method: 'POST',
        body: JSON.stringify({ name, email, department: dept }),
      });
      await loadBackendManagers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add or promote manager.');
      setTimeout(() => setError(''), 4000);
      return;
    }

    setAddOpen(false);
    setSelectedEmployeeEmail('');
    setNewManager({ name: '', email: '', department: 'Admissions' });
    setMessage(`Manager ${name} has been added and configured.`);
    setTimeout(() => setMessage(''), 4000);
  };

  const filtered = managers.filter(
    (mgr) =>
      (filter === 'All' || mgr.status === filter) &&
      `${mgr.name} ${mgr.department || ''} ${mgr.email} ${mgr.employeeId || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  const totalAssignedTeam = managers.reduce((sum, m) => sum + (m.assignedCount || 0), 0);
  const activeCount = managers.filter((m) => m.status === 'Active').length;

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="People operations"
        title="Managers"
        detail={`${managers.length} managers in your organization. Supervise manager permissions, oversee assigned teams, and view manager profiles.`}
        action={
          <Button testId="button-add-manager" variant="secondary" onClick={() => setAddOpen((v) => !v)}>
            <Plus size={16} /> Add manager
          </Button>
        }
      />

      {/* KPI Overview Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total managers" value={String(managers.length)} detail="Configured in directory" icon={UserCog} accent="teal" />
        <StatCard label="Active managers" value={String(activeCount)} detail={`${managers.length - activeCount} inactive`} icon={Users} accent="sky" />
        <StatCard label="Supervised team" value={String(totalAssignedTeam)} detail="Direct reports assigned" icon={CalendarCheck2} accent="amber" />
        <StatCard label="Permission coverage" value="100%" detail="Active operational scopes" icon={ShieldCheck} accent="rose" />
      </div>

      {message && (
        <p role="alert" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-700">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}

      {/* Add / Promote Manager Modal */}
      {addOpen && (
        <div className="mb-6 rounded-2xl border border-primary/25 bg-primary/5 p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Add or Promote Manager</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Promote an existing employee to manager or configure a new manager account.
              </p>
            </div>
            <button
              type="button"
              data-testid="button-close-add-manager"
              onClick={() => setAddOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>

          <div className="mb-4 flex gap-2 border-b border-border/70 pb-3">
            <button
              type="button"
              onClick={() => setAddMode('promote')}
              className={cx(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                addMode === 'promote' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              Promote existing employee
            </button>
            <button
              type="button"
              onClick={() => setAddMode('new')}
              className={cx(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                addMode === 'new' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              Create new manager
            </button>
          </div>

          <form onSubmit={handleAddOrPromote} className="space-y-4">
            {addMode === 'promote' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Select employee to promote *
                  <select
                    data-testid="select-promote-employee"
                    required
                    value={selectedEmployeeEmail}
                    onChange={(e) => setSelectedEmployeeEmail(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                  >
                    <option value="">Choose an employee...</option>
                    {employees.map((emp) => (
                      <option key={emp.email} value={emp.email}>
                        {emp.name} ({emp.email}) — {emp.department}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  data-testid="input-new-manager-name"
                  required
                  placeholder="Manager full name"
                  value={newManager.name}
                  onChange={(e) => setNewManager({ ...newManager, name: e.target.value })}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                />
                <input
                  data-testid="input-new-manager-email"
                  required
                  type="email"
                  placeholder="manager@northstar.edu"
                  value={newManager.email}
                  onChange={(e) => setNewManager({ ...newManager, email: e.target.value })}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                />
                <input
                  data-testid="input-new-manager-department"
                  required
                  placeholder="Department (e.g. Admissions)"
                  value={newManager.department}
                  onChange={(e) => setNewManager({ ...newManager, department: e.target.value })}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                />
              </div>
            )}
            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" testId="button-save-manager">
                <Check size={16} /> Save manager configuration
              </Button>
              <Button type="button" variant="ghost" testId="button-cancel-add-manager" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Read-Only Manager Details Modal */}
      {viewModalOpen && selectedManager && viewedDetails && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-card p-6 shadow-md" data-testid="modal-view-manager-details">
          <div className="flex items-center justify-between border-b border-border/70 pb-4">
            <div className="flex items-center gap-3">
              <UserAvatar user={{ id: selectedManager.id, name: selectedManager.name, email: selectedManager.email }} className="h-12 w-12" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-bold">Manager details: {viewedDetails.name || viewedDetails.fullName || selectedManager.name}</h3>
                  <Badge tone="info">Read-only</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Manager Email: <span className="font-semibold text-foreground">{selectedManager.email}</span> · Dept: {selectedManager.department}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="button-close-manager-details-modal"
              onClick={() => setViewModalOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">First Name</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.firstName || selectedManager.name.split(' ')[0] || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Last Name</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.lastName || selectedManager.name.split(' ').slice(1).join(' ') || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Job Role / Designation</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.jobRole || selectedManager.jobRole || selectedManager.role || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Age</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.age !== null && viewedDetails.age !== undefined ? `${viewedDetails.age} years` : '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Gender</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.gender || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Mobile Number</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.mobileNumber || '—'}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Residential Address</p>
              <p className="mt-1 font-medium text-foreground">{viewedDetails.residentialAddress || '—'}</p>
            </div>

            <div className="sm:col-span-2 rounded-xl border border-border bg-muted/20 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <FileText size={18} className="text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">Manager Resume</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {selectedManagerResumeName || 'No resume uploaded'}
                  </p>
                </div>
              </div>
              {selectedManagerResumeName && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={loadingResume}
                    onClick={() => handleOpenManagerResume(selectedManager.id, selectedManagerResumeName)}
                    data-testid="link-manager-resume"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Eye size={13} /> {loadingResume ? 'Opening…' : 'View Resume'}
                  </button>
                  <button
                    type="button"
                    disabled={loadingResume}
                    onClick={() => handleDownloadManagerResume(selectedManager.id, selectedManagerResumeName)}
                    data-testid="button-download-manager-details-resume"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Download size={13} /> Download
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex justify-end pt-2 border-t border-border/60">
            <Button
              variant="secondary"
              type="button"
              testId="button-close-manager-details"
              onClick={() => setViewModalOpen(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* Team Assignments Modal */}
      {teamModalOpen && activeTeamManager && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-card p-6 shadow-md">
          <div className="flex items-center justify-between border-b border-border/70 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Users size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold">Manage Supervised Team: {activeTeamManager.name}</h3>
                <p className="text-xs text-muted-foreground">
                  Assign or remove employees reporting directly to this manager.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="button-close-team-modal"
              onClick={() => setTeamModalOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>

          {/* Assign New Employee Form */}
          <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4">
            <p className="text-xs font-semibold text-foreground uppercase tracking-wider mb-2">
              Assign employee to {activeTeamManager.name}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                data-testid="select-assign-team-employee"
                value={selectedAssigneeId}
                onChange={(e) => setSelectedAssigneeId(e.target.value)}
                className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
              >
                <option value="">Select employee to assign...</option>
                {employees
                  .filter((emp) => !teamAssignments.some((a) => a.email.toLowerCase() === emp.email.toLowerCase()))
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.email}) — {emp.department}
                    </option>
                  ))}
              </select>
              <Button
                type="button"
                testId="button-submit-team-assign"
                disabled={!selectedAssigneeId}
                onClick={handleAssignEmployee}
                className="shrink-0"
              >
                <Plus size={15} /> Assign to team
              </Button>
            </div>
          </div>

          {/* Currently Assigned Roster */}
          <div className="mt-5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Currently Supervised Team Members ({teamAssignments.length})
            </p>
            {teamLoading ? (
              <p className="text-xs text-muted-foreground py-4">Loading assigned team members…</p>
            ) : teamAssignments.length === 0 ? (
              <p className="text-xs italic text-muted-foreground py-3">No direct reports currently assigned to this manager.</p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {teamAssignments.map((assignee) => (
                  <div
                    key={assignee.id}
                    data-testid={`row-assigned-employee-${assignee.id}`}
                    className="flex items-center justify-between p-3.5 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar user={{ name: assignee.name, email: assignee.email }} className="h-9 w-9" />
                      <div>
                        <p className="text-sm font-semibold text-foreground">{assignee.name}</p>
                        <p className="text-xs text-muted-foreground">{assignee.email} · {assignee.department || 'Department'}</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      testId={`button-unassign-${assignee.id}`}
                      className="text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => handleUnassignEmployee(assignee.id, assignee.email)}
                    >
                      Remove from team
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex justify-end">
            <Button variant="secondary" testId="button-done-team-modal" onClick={() => setTeamModalOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      )}

      {/* Permissions Modal */}
      {permsModalOpen && activePermsManager && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-card p-6 shadow-md">
          <div className="flex items-center justify-between border-b border-border/70 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold">Configure Permissions: {activePermsManager.name}</h3>
                <p className="text-xs text-muted-foreground">
                  Grant or revoke granular administrative capabilities for this manager.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="button-close-perms-modal"
              onClick={() => setPermsModalOpen(false)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X size={17} />
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {AVAILABLE_PERMISSIONS.map((p) => {
              const active = managerPerms.includes(p.code);
              return (
                <div
                  key={p.code}
                  data-testid={`perm-row-${p.code}`}
                  className={cx(
                    'flex items-center justify-between rounded-xl border p-4 transition-all',
                    active ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'
                  )}
                >
                  <div className="pr-4">
                    <p className="text-sm font-semibold text-foreground">{p.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{p.desc}</p>
                    <span className="mono mt-1 inline-block text-[10px] text-slate-400">{p.code}</span>
                  </div>
                  <button
                    type="button"
                    data-testid={`button-toggle-perm-${p.code}`}
                    disabled={savingPerms}
                    onClick={() => togglePermission(p.code)}
                    className={cx(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
                      active ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
                    )}
                  >
                    <span
                      className={cx(
                        'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out',
                        active ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex justify-end">
            <Button variant="secondary" testId="button-done-perms-modal" onClick={() => setPermsModalOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      )}

      {/* Managers Directory Table */}
      <div className="rounded-2xl border border-card-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              data-testid="input-search-managers"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, team, or email"
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(['All', 'Active', 'Inactive'] as const).map((item) => (
              <button
                key={item}
                data-testid={`button-filter-${item.toLowerCase()}`}
                onClick={() => setFilter(item)}
                className={cx(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  filter === item ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Manager</th>
                <th className="py-3 font-medium">Department</th>
                <th className="py-3 font-medium">Supervised Team</th>
                <th className="py-3 font-medium">Active Permissions</th>
                <th className="py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((mgr) => (
                <tr key={mgr.id} data-testid={`row-manager-${mgr.id}`} className="transition-colors hover:bg-muted/30">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <UserAvatar user={{ id: mgr.id, name: mgr.name, email: mgr.email }} />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-foreground">{mgr.name}</p>
                          {mgr.employeeId && (
                            <span className="mono rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {mgr.employeeId}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {mgr.email}
                          {mgr.mobileNumber ? ` · ${mgr.mobileNumber}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-muted-foreground font-medium">{mgr.jobRole || mgr.department || 'Operations'}</td>
                  <td className="py-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                        {mgr.assignedCount} direct report{mgr.assignedCount === 1 ? '' : 's'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        testId={`button-manage-team-${mgr.id}`}
                        className="h-7 px-2 text-xs"
                        onClick={() => openTeamModal(mgr)}
                      >
                        Manage team
                      </Button>
                    </div>
                  </td>
                  <td className="py-4">
                    <div className="flex flex-wrap items-center gap-1.5 max-w-[260px]">
                      {mgr.permissions && mgr.permissions.length > 0 ? (
                        mgr.permissions.slice(0, 2).map((p) => (
                          <span key={p} className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                            {p.replace('VIEW_ASSIGNED_', '').replace('REVIEW_ASSIGNED_', '').replace('UPDATE_ASSIGNED_', '').toLowerCase()}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground italic">None</span>
                      )}
                      {mgr.permissions && mgr.permissions.length > 2 && (
                        <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                          +{mgr.permissions.length - 2}
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        testId={`button-manage-permissions-${mgr.id}`}
                        className="h-6 px-1.5 text-[11px] text-primary"
                        onClick={() => openPermsModal(mgr)}
                      >
                        Edit
                      </Button>
                    </div>
                  </td>
                  <td className="py-4">
                    <Badge tone={statusTone(mgr.status)}>{mgr.status}</Badge>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {mgr.resumeFileName && (
                        <>
                          <Button
                            testId={`button-view-resume-${mgr.id}`}
                            variant="ghost"
                            className="px-2.5 text-xs text-primary"
                            onClick={() => handleOpenManagerResume(mgr.id, mgr.resumeFileName)}
                          >
                            <Eye size={13} /> View
                          </Button>
                          <Button
                            testId={`button-download-resume-${mgr.id}`}
                            variant="ghost"
                            className="px-2.5 text-xs text-emerald-700 dark:text-emerald-300"
                            onClick={() => handleDownloadManagerResume(mgr.id, mgr.resumeFileName)}
                          >
                            <Download size={13} /> Download
                          </Button>
                        </>
                      )}
                      <Button
                        testId={`button-view-details-${mgr.id}`}
                        variant="secondary"
                        className="px-2.5 text-xs"
                        onClick={() => openViewDetails(mgr)}
                      >
                        <Eye size={13} /> View details
                      </Button>
                      <Button
                        testId={`button-team-${mgr.id}`}
                        variant="ghost"
                        className="px-2 text-xs"
                        onClick={() => openTeamModal(mgr)}
                      >
                        <Users size={13} /> Team
                      </Button>
                      <Button
                        testId={`button-permissions-${mgr.id}`}
                        variant="ghost"
                        className="px-2 text-xs"
                        onClick={() => openPermsModal(mgr)}
                      >
                        <ShieldCheck size={13} /> Perms
                      </Button>
                      <Button
                        testId={`button-toggle-manager-${mgr.id}`}
                        variant="ghost"
                        className="px-2.5 text-xs"
                        onClick={() => toggleStatus(mgr)}
                      >
                        {mgr.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        testId={`button-delete-manager-${mgr.id}`}
                        variant="danger"
                        className="px-2 text-xs"
                        onClick={() => setDeleteTarget(mgr)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <EmptyState title="No managers found" detail="Try a different search query or status filter." />
          )}
        </div>
      </div>

      <DeleteConfirmationModal
        isOpen={!!deleteTarget}
        title={`Delete manager: ${deleteTarget?.name}`}
        accountName={deleteTarget?.name}
        accountEmail={deleteTarget?.email}
        accountRole="Manager"
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteManager}
      />

      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

function HRLeaveRequests({ leaves, setLeaves }: { leaves: LeaveRequest[]; setLeaves: (value: LeaveRequest[] | ((prev: LeaveRequest[]) => LeaveRequest[])) => void }) {
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Sick leave' | 'Approved' | 'Rejected'>('All');
  const [viewingDoc, setViewingDoc] = useState<LeaveAttachment | null>(null);

  const update = (id: string, status: LeaveStatus, hrResolutionNote?: string) =>
    setLeaves((prev) =>
      prev.map((leave) =>
        leave.id === id
          ? {
              ...leave,
              status,
              approvedBy: 'Avery Morgan (HR Admin)',
              hrResolutionNote: hrResolutionNote || leave.hrResolutionNote,
            }
          : leave
      )
    );

  const pending = leaves.filter((l) => l.status === 'Pending');

  const filteredLeaves = leaves.filter((leave) => {
    if (filter === 'Pending') return leave.status === 'Pending';
    if (filter === 'Approved') return leave.status === 'Approved';
    if (filter === 'Rejected') return leave.status === 'Rejected';
    if (filter === 'Sick leave') return leave.leaveType === 'Sick leave';
    return true;
  });

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="People operations"
        title="Leave requests"
        detail="Review employee leave applications, verify medical & proof documents, and issue formal decisions."
        action={
          <Badge tone={pending.length ? 'warning' : 'success'}>
            {pending.length} pending HR review
          </Badge>
        }
      />

      {/* Filter Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(['All', 'Pending', 'Sick leave', 'Approved', 'Rejected'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={cx(
              "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              filter === tab
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {tab}
            {tab === 'Pending' && pending.length > 0 && ` (${pending.length})`}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filteredLeaves.length === 0 ? (
          <EmptyState
            title="No leave requests found"
            detail="There are no leave requests matching the selected filter."
          />
        ) : (
          filteredLeaves.map((leave) => (
            <div
              key={leave.id}
              data-testid={`card-request-${leave.id}`}
              className="rounded-2xl border border-card-border bg-card p-5 shadow-sm transition-all"
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  {/* Employee & Type */}
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UserAvatar name={leave.employeeName} className="h-11 w-11 rounded-xl shadow-xs" textClassName="text-sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-foreground">{leave.employeeName}</p>
                        <Badge tone={leave.leaveType === 'Sick leave' ? 'info' : 'neutral'}>
                          {leave.leaveType}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Applied {formatDate(leave.appliedDate)} · Request ID: {leave.id}
                      </p>
                    </div>
                  </div>

                  {/* Dates & Reason */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm md:w-1/2">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Leave Dates</p>
                      <p className="mt-1 font-medium text-foreground">
                        {formatDate(leave.fromDate)}{leave.fromDate !== leave.toDate && ` — ${formatDate(leave.toDate)}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Reason for Absence</p>
                      <p className="mt-1 text-foreground font-medium">{leave.reason}</p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 md:ml-4 shrink-0">
                    {leave.status === 'Pending' ? (
                      <>
                        <Button
                          testId={`button-approve-${leave.id}`}
                          onClick={() => update(leave.id, 'Approved')}
                          className="px-3"
                        >
                          <Check size={15} /> Approve
                        </Button>
                        <Button
                          testId={`button-reject-${leave.id}`}
                          variant="danger"
                          onClick={() => update(leave.id, 'Rejected')}
                          className="px-3"
                        >
                          <X size={15} /> Reject
                        </Button>
                      </>
                    ) : (
                      <Badge tone={statusTone(leave.status)}>
                        {leave.status} {leave.approvedBy !== '—' && `· ${leave.approvedBy}`}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Proof Documents & Verification Inspection Area */}
                <div className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Paperclip size={14} className="text-primary" />
                        Proof Documents
                      </span>
                      {leave.attachments && leave.attachments.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 size={12} /> {leave.attachments.length} document(s) attached
                        </span>
                      ) : leave.leaveType === 'Sick leave' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 rounded-full">
                          <AlertCircle size={12} /> No medical certificate uploaded
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">None attached</span>
                      )}
                    </div>

                    {/* Manager Recommendation Badge */}
                    {leave.managerRecommendation && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[11px] text-muted-foreground font-medium">Manager review:</span>
                        <span
                          className={cx(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-bold border",
                            leave.managerRecommendation === 'Recommended'
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                              : leave.managerRecommendation === 'Flagged'
                              ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
                              : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800"
                          )}
                        >
                          {leave.managerRecommendation === 'Recommended' ? '✓ Recommended by Manager' : leave.managerRecommendation === 'Flagged' ? '⚠ Flagged Questionable by Manager' : 'Pending Manager Review'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Document Cards */}
                  {leave.attachments && leave.attachments.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                      {leave.attachments.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-2xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground truncate" title={doc.name}>{doc.name}</p>
                              <p className="text-[10px] text-muted-foreground">{formatFileSize(doc.size)}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid={`button-hr-inspect-${doc.id}`}
                            onClick={() => setViewingDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-md bg-primary/10 hover:bg-primary/20 text-primary px-2 py-1 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                          >
                            <Eye size={12} /> Inspect
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Manager Review Notes if present */}
                  {leave.managerNote && (
                    <p className="text-xs text-muted-foreground italic bg-card border border-border/60 rounded-lg p-2.5">
                      <span className="font-semibold not-italic text-foreground">Manager Note:</span> "{leave.managerNote}"
                      {leave.managerReviewedBy && ` — ${leave.managerReviewedBy}`}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Document Viewer Modal */}
      <DocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}

function HRAttendance({ attendance, employees }: { attendance: Attendance[]; employees: Employee[] }) {
  const [date, setDate] = useState(today); const records = employees.map((employee) => ({ employee, record: attendance.find((item) => item.employeeId === employee.id && item.workDate === date) }));
  return <div className="page-enter"><SectionTitle eyebrow="People operations" title="Attendance" detail="Daily presence, punctuality, and working hours." action={<div className="flex items-center gap-2"><input data-testid="input-attendance-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary" /><Button testId="button-attendance-export" variant="secondary" onClick={() => window.print()}><Download size={15} /> Export</Button></div>} /><div className="grid gap-4 sm:grid-cols-3"><StatCard label="Present" value={String(records.filter((x) => x.record?.status === 'Present').length)} detail="On time today" icon={CheckCircle2} accent="teal" /><StatCard label="Late arrivals" value={String(records.filter((x) => x.record?.status === 'Late').length)} detail="Review patterns over time" icon={Clock3} accent="amber" /><StatCard label="Not recorded" value={String(records.filter((x) => !x.record || x.record.status === 'Absent').length)} detail="Could require follow-up" icon={CircleHelp} accent="rose" /></div><div className="mt-6 rounded-2xl border border-card-border bg-card p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><CalendarDays size={18} className="text-primary" /><h2 className="font-bold">Daily register · {formatDate(date)}</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="pb-3 font-medium">Employee</th><th className="pb-3 font-medium">Team</th><th className="pb-3 font-medium">Check in</th><th className="pb-3 font-medium">Check out</th><th className="pb-3 font-medium">Hours</th><th className="pb-3 font-medium">Status</th></tr></thead><tbody className="divide-y divide-border">{records.map(({ employee, record }) => <tr key={employee.id} data-testid={`row-hr-attendance-${employee.id}`}><td className="py-4"><div className="flex items-center gap-2.5"><UserAvatar user={{ id: employee.id, name: employee.name, email: employee.email }} className="h-8 w-8" /><span className="font-semibold">{employee.name}</span></div></td><td className="py-4 text-muted-foreground">{employee.department}</td><td className="mono py-4 text-xs">{record?.checkIn || '—'}</td><td className="mono py-4 text-xs">{record?.checkOut || '—'}</td><td className="py-4 text-muted-foreground">{record?.workingHours || '—'}</td><td className="py-4"><Badge tone={statusTone(record?.status || 'Absent')}>{record?.status || 'Absent'}</Badge></td></tr>)}</tbody></table></div></div></div>;
}

function HRReports({ attendance, leaves }: { attendance: Attendance[]; leaves: LeaveRequest[] }) {
  const [range, setRange] = useState('This month'); const [report, setReport] = useState('Attendance summary'); const [notice, setNotice] = useState('');
  const exportReport = () => { setNotice(`${report} prepared for ${range}.`); window.setTimeout(() => setNotice(''), 3500); };
  return <div className="page-enter"><SectionTitle eyebrow="People operations" title="Reports" detail="Build a focused view before exporting it for your records." action={<Badge tone="neutral"><Download size={12} /> Local export</Badge>} /><div className="grid gap-6 lg:grid-cols-[.75fr_1.25fr]"><div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm"><h2 className="font-bold">Report filters</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Choose a period and report lens.</p><div className="mt-6 space-y-4"><label className="block text-sm font-medium">Report<select data-testid="select-report-type" value={report} onChange={(e) => setReport(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"><option>Attendance summary</option><option>Leave activity</option><option>Employee directory</option></select></label><label className="block text-sm font-medium">Date range<select data-testid="select-report-range" value={range} onChange={(e) => setRange(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"><option>This month</option><option>Last month</option><option>Last 90 days</option></select></label><Button testId="button-export-report" onClick={exportReport} className="mt-3 w-full"><Download size={16} /> Prepare export</Button>{notice && <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700"><CheckCircle2 size={15} /> {notice}</p>}</div></div><div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm"><div className="flex items-start justify-between"><div><h2 className="font-bold">Preview</h2><p className="mt-1 text-xs text-muted-foreground">{report} · {range}</p></div><div className="rounded-lg bg-primary/10 p-2 text-primary"><BarChart3 size={18} /></div></div><div className="mt-6 grid grid-cols-2 gap-3"><div className="rounded-xl bg-muted/60 p-4"><p className="text-xs text-muted-foreground">Attendance rows</p><p className="mt-2 text-2xl font-bold">{attendance.length}</p></div><div className="rounded-xl bg-muted/60 p-4"><p className="text-xs text-muted-foreground">Leave requests</p><p className="mt-2 text-2xl font-bold">{leaves.length}</p></div></div><div className="mt-6 rounded-xl border border-dashed border-border p-5"><div className="flex items-center gap-2 text-sm font-semibold"><ListFilter size={16} className="text-primary" /> Export includes</div><ul className="mt-3 space-y-2 text-xs text-muted-foreground"><li>• Dates, status, and working hours</li><li>• Department and employee identifiers</li><li>• Review-ready CSV formatting</li></ul></div></div></div></div>;
}

function SettingsPage({
  role,
  currentUser,
  setEmployees,
}: {
  role: Role;
  currentUser?: AuthUser | null;
  setEmployees?: (value: Employee[] | ((prev: Employee[]) => Employee[])) => void;
}) {
  const [theme, setTheme] = useState(() => localStorage.getItem('meridian-theme') || 'light');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); localStorage.setItem('meridian-theme', theme); }, [theme]);

  const handleConfirmDelete = async (confirmationWord: string) => {
    setDeleteError('');
    await ensureCsrf();
    await authRequest('/api/employee/account/delete', {
      method: 'POST',
      body: JSON.stringify({ confirmation: confirmationWord }),
    });
    clearLocalUserData({
      email: currentUser?.email,
      employeeId: currentUser?.employeeId,
      userId: currentUser?.id,
      name: currentUser?.name,
    });
    if (currentUser?.email && setEmployees) {
      setEmployees((prev) => prev.filter((e) => e.email.toLowerCase() !== currentUser.email!.toLowerCase()));
    }
    ['meridian-role', 'meridian-authenticated', 'meridian-employees', 'meridian-managers'].forEach((key) =>
      localStorage.removeItem(key)
    );
    window.location.href = '/';
  };

  return (
    <div className="page-enter">
      <SectionTitle eyebrow="Account" title="Settings" detail="Your access level is managed by the server-side account." />
      <div className="max-w-3xl space-y-5">
        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-lg bg-primary/10 p-2 text-primary"><UserCog size={18} /></div>
            <div>
              <h2 className="font-bold">Current access</h2>
              <p className="mt-1 text-sm text-muted-foreground">{role === 'hr' ? 'HR administrator' : role === 'manager' ? 'Manager access' : 'Employee access'} is enforced by the authenticated backend session.</p>
              <p className="mt-3 text-xs font-semibold text-emerald-700">Role changes require an authorized server-side workflow.</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold">Appearance</h2>
              <p className="mt-1 text-sm text-muted-foreground">Choose the visual theme for this browser.</p>
            </div>
            <select data-testid="select-theme" value={theme} onChange={(e) => setTheme(e.target.value)} className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary">
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        {role === 'employee' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6">
            <h2 className="font-bold text-rose-900">Delete account</h2>
            <p className="mt-1 text-sm leading-6 text-rose-800/70">
              Permanently delete your employee account and remove all personal information and credentials.
            </p>
            {deleteError && <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">{deleteError}</p>}
            <Button
              testId="button-delete-account"
              variant="danger"
              className="mt-4"
              onClick={() => setDeleteModalOpen(true)}
            >
              Delete my account
            </Button>
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={deleteModalOpen}
        title="Delete your employee account?"
        accountName={currentUser?.name}
        accountEmail={currentUser?.email}
        accountRole="Employee"
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

function ManagerDashboard({
  leaves = seedLeaves,
  setLeaves,
  currentUser,
  onResumeUpdated,
}: {
  leaves?: LeaveRequest[];
  setLeaves?: (value: LeaveRequest[] | ((prev: LeaveRequest[]) => LeaveRequest[])) => void;
  currentUser?: AuthUser | null;
  onResumeUpdated?: (fileName: string) => void;
}) {
  const [employees, setEmployees] = useState<Array<{
    id: number;
    name: string;
    email: string;
    employeeId?: string;
    status: string;
    firstName?: string | null;
    lastName?: string | null;
    jobRole?: string | null;
    age?: number | null;
    gender?: string | null;
    resumeFileName?: string | null;
    mobileNumber?: string | null;
  }>>([]);
  const [pendingRegistrations, setPendingRegistrations] = useState<Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    status: string;
    createdAt: string;
    emailVerifiedAt: string;
    firstName?: string | null;
    lastName?: string | null;
    jobRole?: string | null;
    age?: number | null;
    gender?: string | null;
    resumeFileName?: string | null;
    mobileNumber?: string | null;
  }>>([]);
  const [myDetails, setMyDetails] = useState<PersonalDetails | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [viewingDoc, setViewingDoc] = useState<LeaveAttachment | null>(null);
  const [loadingResumeId, setLoadingResumeId] = useState<number | null>(null);
  const [managerNotes, setManagerNotes] = useState<Record<string, string>>({});

  const refresh = () => {
    authRequest<typeof employees>('/api/manager/employees')
      .then(setEmployees)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load assigned employees.'));
    authRequest<typeof pendingRegistrations>('/api/manager/pending-registrations')
      .then(setPendingRegistrations)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load pending registrations.'));
    authRequest<PersonalDetails>('/api/employee/personal-details')
      .then(setMyDetails)
      .catch(() => undefined);
  };

  useEffect(() => {
    refresh();
  }, [currentUser?.id]);

  const handleViewEmployeeResume = async (userId: number, fileName?: string | null) => {
    setLoadingResumeId(userId);
    setError('');
    try {
      const doc = await fetchResumeAttachment(`/api/auth/users/${userId}/resume`, fileName);
      setViewingDoc(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open resume.');
    } finally {
      setLoadingResumeId(null);
    }
  };

  const handleDownloadEmployeeResume = async (userId: number, fileName?: string | null) => {
    setLoadingResumeId(userId);
    setError('');
    try {
      await downloadResumeAttachment(`/api/auth/users/${userId}/resume`, fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download resume.');
    } finally {
      setLoadingResumeId(null);
    }
  };

  const handleApprove = async (reg: typeof pendingRegistrations[0]) => {
    if (!window.confirm(`Approve registration for ${reg.name} (${reg.email})? This will activate their employee account.`)) return;
    setBusyId(reg.id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/manager/pending-registrations/${reg.id}/approve`, { method: 'POST', body: '{}' });
      setMessage(`Registration for ${reg.name} approved and activated.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve registration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (reg: typeof pendingRegistrations[0]) => {
    setBusyId(reg.id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/manager/pending-registrations/${reg.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason || 'Registration not approved by assigned manager.' }),
      });
      setMessage(`Registration for ${reg.name} rejected.`);
      setRejectingId(null);
      setRejectReason('');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject registration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecommendLeave = (id: string, recommendation: 'Recommended' | 'Flagged') => {
    if (!setLeaves) return;
    const note = managerNotes[id] || (recommendation === 'Recommended' ? 'Medical proof & leave schedule verified.' : 'Proof document missing or unclear.');
    setLeaves((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              managerRecommendation: recommendation,
              managerNote: note,
              managerReviewedBy: 'Jordan Reed (Manager)',
              managerReviewedAt: new Date().toISOString(),
            }
          : l
      )
    );
    setMessage(`Leave request ${id} marked as "${recommendation}" for HR review.`);
    window.setTimeout(() => setMessage(''), 4000);
  };

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="Manager workspace"
        title="Manager operations"
        detail="Review employee registrations assigned to you, inspect leave proof documents, and manage your active team."
      />

      {message && (
        <p role="alert" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-700">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      {/* Manager Profile & Resume Summary */}
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm" data-testid="card-manager-account-details">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-bold">My account details</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Details registered on your manager profile.</p>
            </div>
            <Link href="/employee/profile" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              Edit profile <ArrowRight size={13} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">First &amp; Last Name</p>
              <p className="mt-0.5 font-semibold text-foreground truncate">
                {myDetails?.name || currentUser?.name || '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Job Role / Designation</p>
              <p className="mt-0.5 font-semibold text-foreground truncate">
                {myDetails?.jobRole || currentUser?.jobRole || 'Manager'}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Phone Number</p>
              <p className="mt-0.5 font-semibold text-foreground truncate">
                {myDetails?.mobileNumber || currentUser?.mobileNumber || '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Gender &amp; Age</p>
              <p className="mt-0.5 font-semibold text-foreground truncate">
                {formatGender(myDetails?.gender || currentUser?.gender)}
                {(myDetails?.age ?? currentUser?.age) != null ? ` · ${myDetails?.age ?? currentUser?.age} yrs` : ''}
              </p>
            </div>
          </div>
        </div>
        <EmployeeResumeCard
          currentUser={currentUser}
          onResumeUpdated={(fileName) => {
            onResumeUpdated?.(fileName);
            refresh();
          }}
        />
      </div>

      {/* Pending Registrations Assigned to Manager */}
      <div className="mb-8 rounded-2xl border border-card-border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold">Pending employee registrations</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              New employee signups assigned to you by HR. Approving activates their account.
            </p>
          </div>
          <Badge tone={pendingRegistrations.length ? 'warning' : 'success'}>
            {pendingRegistrations.length} awaiting review
          </Badge>
        </div>

        {rejectingId !== null && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <h3 className="text-sm font-bold text-rose-900">Reject registration</h3>
            <p className="mt-1 text-xs text-rose-700">Provide an optional reason for the rejection:</p>
            <input
              data-testid="input-manager-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Unrecognized department or invalid credentials"
              className="mt-3 h-10 w-full rounded-lg border border-rose-300 bg-white px-3 text-sm outline-none focus:border-rose-500"
            />
            <div className="mt-3 flex items-center gap-2">
              <Button
                testId="button-manager-confirm-reject"
                variant="danger"
                disabled={busyId !== null}
                onClick={() => {
                  const item = pendingRegistrations.find((r) => r.id === rejectingId);
                  if (item) handleReject(item);
                }}
              >
                {busyId === rejectingId ? 'Rejecting…' : 'Confirm rejection'}
              </Button>
              <Button
                testId="button-manager-cancel-reject"
                variant="ghost"
                onClick={() => { setRejectingId(null); setRejectReason(''); }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {pendingRegistrations.length === 0 ? (
          <EmptyState
            title="No registrations awaiting review"
            detail="You currently have no new employee registrations assigned to you for approval."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="py-3 font-medium">Role &amp; Profile</th>
                  <th className="py-3 font-medium">Registered</th>
                  <th className="py-3 font-medium">Email status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y border-border">
                {pendingRegistrations.map((reg) => (
                  <tr key={reg.id} data-testid={`row-manager-registration-${reg.id}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={{ id: reg.id, name: reg.name, email: reg.email }} />
                        <div>
                          <p className="font-semibold">{reg.name}</p>
                          <p className="text-xs text-muted-foreground">{reg.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">{reg.jobRole || 'Employee'}</p>
                      <p className="mt-0.5">
                        {formatGender(reg.gender)}
                        {reg.age != null ? ` · ${reg.age} yrs` : ''}
                        {reg.mobileNumber ? ` · ${reg.mobileNumber}` : ''}
                      </p>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">
                      {reg.createdAt ? new Date(reg.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 text-xs">
                      {reg.emailVerifiedAt ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Check size={13} /> Verified
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">Pending OTP</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {reg.resumeFileName && (
                          <>
                            <Button
                              testId={`button-manager-view-reg-resume-${reg.id}`}
                              variant="ghost"
                              className="px-2 text-xs text-primary"
                              disabled={loadingResumeId === reg.id}
                              onClick={() => handleViewEmployeeResume(reg.id, reg.resumeFileName)}
                            >
                              <Eye size={13} /> Resume
                            </Button>
                            <Button
                              testId={`button-manager-download-reg-resume-${reg.id}`}
                              variant="ghost"
                              className="px-2 text-xs text-emerald-700"
                              disabled={loadingResumeId === reg.id}
                              onClick={() => handleDownloadEmployeeResume(reg.id, reg.resumeFileName)}
                            >
                              <Download size={13} />
                            </Button>
                          </>
                        )}
                        <Button
                          testId={`button-manager-approve-${reg.id}`}
                          className="px-2.5 text-xs"
                          disabled={busyId === reg.id}
                          onClick={() => handleApprove(reg)}
                        >
                          Approve
                        </Button>
                        <Button
                          testId={`button-manager-reject-${reg.id}`}
                          variant="danger"
                          className="px-2.5 text-xs"
                          disabled={busyId === reg.id}
                          onClick={() => setRejectingId(reg.id)}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Team Leave Applications & Proof Documents */}
      <div className="mb-8 rounded-2xl border border-card-border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-foreground">Team leave applications & proof verification</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Examine medical certificates, inspect attached proof documents, and record manager recommendation for HR.
            </p>
          </div>
          <Link
            href="/manager/leave-review"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            Dedicated review page <ArrowRight size={13} />
          </Link>
        </div>

        <div className="space-y-3.5">
          {leaves.map((leave) => (
            <div
              key={leave.id}
              data-testid={`card-manager-leave-${leave.id}`}
              className="rounded-xl border border-border bg-background p-4 shadow-2xs"
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={leave.employeeName} className="h-10 w-10 rounded-xl" textClassName="text-xs" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-foreground text-sm">{leave.employeeName}</p>
                        <Badge tone={leave.leaveType === 'Sick leave' ? 'info' : 'neutral'}>
                          {leave.leaveType}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formatDate(leave.fromDate)}{leave.fromDate !== leave.toDate && ` — ${formatDate(leave.toDate)}`} · Applied {formatDate(leave.appliedDate)}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                </div>

                <p className="text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg">
                  <span className="font-semibold text-foreground">Reason: </span>{leave.reason}
                </p>

                {/* Attached Proof Documents */}
                <div className="flex items-center justify-between gap-2 flex-wrap border-t border-border/50 pt-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1">
                      <Paperclip size={13} className="text-primary" /> Proof Documents:
                    </span>
                    {leave.attachments && leave.attachments.length > 0 ? (
                      leave.attachments.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          data-testid={`button-manager-inspect-${doc.id}`}
                          onClick={() => setViewingDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Eye size={12} /> {doc.name} ({formatFileSize(doc.size)})
                        </button>
                      ))
                    ) : leave.leaveType === 'Sick leave' ? (
                      <span className="text-[11px] text-rose-600 font-medium">No medical certificate attached</span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">None</span>
                    )}
                  </div>

                  {/* Recommendation action */}
                  {leave.status === 'Pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`button-manager-recommend-${leave.id}`}
                        onClick={() => handleRecommendLeave(leave.id, 'Recommended')}
                        className={cx(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer shadow-2xs",
                          leave.managerRecommendation === 'Recommended'
                            ? "bg-emerald-600 text-white"
                            : "bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        )}
                      >
                        ✓ Recommend HR Approval
                      </button>
                      <button
                        type="button"
                        data-testid={`button-manager-flag-${leave.id}`}
                        onClick={() => handleRecommendLeave(leave.id, 'Flagged')}
                        className={cx(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer shadow-2xs",
                          leave.managerRecommendation === 'Flagged'
                            ? "bg-rose-600 text-white"
                            : "bg-rose-50 text-rose-800 border border-rose-300 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                        )}
                      >
                        ⚠ Flag Questionable
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Assigned Employees */}
      <div className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-bold">Assigned active employees</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Employees assigned to you by HR administration.
          </p>
        </div>

        {employees.length === 0 ? (
          <EmptyState
            title="No assigned employees"
            detail="HR has not assigned active employees to your team yet."
          />
        ) : (
          <div className="divide-y divide-border">
            {employees.map((employee) => (
              <div key={employee.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <UserAvatar user={{ id: employee.id, name: employee.name, email: employee.email, employeeId: employee.employeeId }} />
                  <div>
                    <p className="text-sm font-semibold">{employee.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {employee.email}
                      {employee.jobRole ? ` · ${employee.jobRole}` : ''}
                      {employee.mobileNumber ? ` · ${employee.mobileNumber}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {employee.resumeFileName && (
                    <>
                      <Button
                        testId={`button-manager-view-emp-resume-${employee.id}`}
                        variant="ghost"
                        className="px-2 text-xs text-primary"
                        disabled={loadingResumeId === employee.id}
                        onClick={() => handleViewEmployeeResume(employee.id, employee.resumeFileName)}
                      >
                        <Eye size={13} /> View resume
                      </Button>
                      <Button
                        testId={`button-manager-download-emp-resume-${employee.id}`}
                        variant="ghost"
                        className="px-2 text-xs text-emerald-700"
                        disabled={loadingResumeId === employee.id}
                        onClick={() => handleDownloadEmployeeResume(employee.id, employee.resumeFileName)}
                      >
                        <Download size={13} />
                      </Button>
                    </>
                  )}
                  <Badge tone={statusTone(employee.status)}>{employee.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}

function ManagerLeaveReview({
  leaves,
  setLeaves,
}: {
  leaves: LeaveRequest[];
  setLeaves: (value: LeaveRequest[] | ((prev: LeaveRequest[]) => LeaveRequest[])) => void;
}) {
  const [viewingDoc, setViewingDoc] = useState<LeaveAttachment | null>(null);
  const [managerNotes, setManagerNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  const handleRecommend = (id: string, recommendation: 'Recommended' | 'Flagged') => {
    const note = managerNotes[id] || (recommendation === 'Recommended' ? 'Medical proof & schedule verified by manager.' : 'Proof document missing or unclear.');
    setLeaves((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              managerRecommendation: recommendation,
              managerNote: note,
              managerReviewedBy: 'Jordan Reed (Manager)',
              managerReviewedAt: new Date().toISOString(),
            }
          : l
      )
    );
    setNotice(`Leave request ${id} updated: marked as "${recommendation}".`);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const pendingCount = leaves.filter((l) => l.status === 'Pending').length;

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="Manager workspace"
        title="Team leave applications"
        detail="Review employee leave requests, inspect attached medical certificates and proof files, and record your assessment for HR review."
        action={<Badge tone={pendingCount ? 'warning' : 'success'}>{pendingCount} pending review</Badge>}
      />

      {notice && (
        <p role="alert" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={16} /> {notice}
        </p>
      )}

      <div className="space-y-4">
        {leaves.map((leave) => (
          <div
            key={leave.id}
            data-testid={`card-manager-leave-${leave.id}`}
            className="rounded-2xl border border-card-border bg-card p-5 shadow-sm"
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-3">
                  <UserAvatar name={leave.employeeName} className="h-11 w-11 rounded-xl shadow-xs" textClassName="text-sm" />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-foreground">{leave.employeeName}</p>
                      <Badge tone={leave.leaveType === 'Sick leave' ? 'info' : 'neutral'}>
                        {leave.leaveType}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Applied {formatDate(leave.appliedDate)} · Request ID: {leave.id}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs font-semibold text-foreground">
                      {formatDate(leave.fromDate)}{leave.fromDate !== leave.toDate && ` — ${formatDate(leave.toDate)}`}
                    </p>
                    <p className="text-[10px] text-muted-foreground">Scheduled duration</p>
                  </div>
                  <Badge tone={statusTone(leave.status)}>{leave.status}</Badge>
                </div>
              </div>

              <div className="rounded-xl bg-muted/30 p-3 text-xs text-foreground">
                <span className="font-semibold text-muted-foreground">Reason for leave: </span>
                {leave.reason}
              </div>

              {/* Attached Proof Documents Section */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Paperclip size={14} className="text-primary" />
                    Employee Proof Documents
                  </span>
                  {leave.attachments && leave.attachments.length > 0 ? (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 size={12} /> {leave.attachments.length} proof document(s) uploaded
                    </span>
                  ) : leave.leaveType === 'Sick leave' ? (
                    <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <AlertCircle size={12} /> No medical certificate attached
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">No documents attached</span>
                  )}
                </div>

                {leave.attachments && leave.attachments.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                    {leave.attachments.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-2xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate" title={doc.name}>{doc.name}</p>
                            <p className="text-[10px] text-muted-foreground">{formatFileSize(doc.size)}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`button-manager-inspect-${doc.id}`}
                          onClick={() => setViewingDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2 py-1 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                        >
                          <Eye size={12} /> View proof
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manager Verification & Endorsement Action */}
              <div className="pt-2 border-t border-border/60">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex-1 max-w-md">
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Manager verification note (sent to HR):
                    </label>
                    <input
                      data-testid={`input-manager-leave-note-${leave.id}`}
                      placeholder={leave.managerNote || "e.g., Medical certificate verified, recommended for approval."}
                      value={managerNotes[leave.id] !== undefined ? managerNotes[leave.id] : (leave.managerNote || '')}
                      onChange={(e) => setManagerNotes({ ...managerNotes, [leave.id]: e.target.value })}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs outline-none focus:border-primary"
                    />
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      data-testid={`button-manager-recommend-${leave.id}`}
                      onClick={() => handleRecommend(leave.id, 'Recommended')}
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
                        leave.managerRecommendation === 'Recommended'
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      )}
                    >
                      <CheckCircle2 size={14} /> Recommend for HR
                    </button>
                    <button
                      type="button"
                      data-testid={`button-manager-flag-${leave.id}`}
                      onClick={() => handleRecommend(leave.id, 'Flagged')}
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
                        leave.managerRecommendation === 'Flagged'
                          ? "bg-rose-600 text-white hover:bg-rose-700"
                          : "border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                      )}
                    >
                      <AlertCircle size={14} /> Flag Questionable
                    </button>
                  </div>
                </div>

                {leave.managerRecommendation && (
                  <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    Manager status: <span className="font-semibold text-foreground">{leave.managerRecommendation}</span>
                    {leave.managerReviewedBy && ` by ${leave.managerReviewedBy}`}
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <DocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />
    </div>
  );
}

type RegistrationItem = {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt?: string;
  emailVerifiedAt?: string;
  reviewedByHrUserId?: number;
  reviewerName?: string;
  reviewedAt?: string;
  reviewReason?: string;
  assignedManagerUserId?: number | null;
  assignedManagerName?: string | null;
  needsHrReview?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
};

function HRRegistrationsPage({
  setEmployees,
}: {
  setEmployees?: (value: Employee[] | ((prev: Employee[]) => Employee[])) => void;
} = {}) {
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [eligibleManagers, setEligibleManagers] = useState<EligibleManager[]>([]);
  const [correctionRequests, setCorrectionRequests] = useState<CorrectionRequest[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected' | 'Inactive'>('All');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [dismissingId, setDismissingId] = useState<number | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [deleteRegTarget, setDeleteRegTarget] = useState<RegistrationItem | null>(null);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);

  const refresh = () => {
    authRequest<RegistrationItem[]>('/api/hr/employee-registrations')
      .then(setRegistrations)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load registrations.'));
    authRequest<EligibleManager[]>('/api/hr/eligible-managers')
      .then(setEligibleManagers)
      .catch(() => setEligibleManagers([]));
    authRequest<CorrectionRequest[]>('/api/hr/correction-requests')
      .then(setCorrectionRequests)
      .catch(() => setCorrectionRequests([]));
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleApprove = async (item: RegistrationItem) => {
    if (!window.confirm(`Approve registration for ${item.name} (${item.email})?`)) return;
    setBusyId(item.id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/employee-registrations/${item.id}/approve`, { method: 'POST', body: '{}' });
      setMessage(`Registration for ${item.name} approved successfully.`);
      if (setEmployees) {
        setEmployees((prev) => {
          if (prev.some((e) => e.email.toLowerCase() === item.email.toLowerCase())) return prev;
          let highest = 1042;
          prev.forEach((e) => {
            if (e.id.startsWith('EMP-')) {
              const num = parseInt(e.id.slice(4), 10);
              if (!isNaN(num) && num > highest) highest = num;
            }
          });
          const nextId = `EMP-${highest + 1}`;
          return [
            ...prev,
            {
              id: nextId,
              name: item.name,
              email: item.email,
              phone: item.mobileNumber || '—',
              department: 'Student Services',
              designation: item.jobRole || 'Employee',
              joiningDate: today,
              status: 'Active',
            },
          ];
        });
      }
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve registration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: RegistrationItem) => {
    setBusyId(item.id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/employee-registrations/${item.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason || 'Registration not approved by HR.' }),
      });
      setMessage(`Registration for ${item.name} rejected.`);
      setRejectingId(null);
      setRejectReason('');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject registration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignManager = async (registrationId: number) => {
    if (!selectedManagerId) {
      setError('Please select an eligible manager.');
      return;
    }
    setBusyId(registrationId);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/employee-registrations/${registrationId}/assign-manager`, {
        method: 'POST',
        body: JSON.stringify({ managerUserId: Number(selectedManagerId) }),
      });
      setMessage('Manager successfully assigned to employee registration.');
      setAssigningId(null);
      setSelectedManagerId('');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign manager.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveCorrection = async (requestId: number) => {
    setBusyId(requestId);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/correction-requests/${requestId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ note: resolutionNote.trim() || 'Updated in HR records.' }),
      });
      setMessage('Correction request marked as resolved.');
      setResolvingId(null);
      setResolutionNote('');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve correction request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissCorrection = async (requestId: number) => {
    setBusyId(requestId);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/correction-requests/${requestId}/dismiss`, {
        method: 'POST',
        body: JSON.stringify({ note: resolutionNote.trim() || 'Dismissed by HR.' }),
      });
      setMessage('Correction request dismissed.');
      setDismissingId(null);
      setResolutionNote('');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dismiss correction request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleState = async (item: RegistrationItem, action: 'activate' | 'deactivate') => {
    const actionLabel = action === 'activate' ? 'activate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} ${item.name}?`)) return;
    setBusyId(item.id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/employees/${item.id}/${action}`, { method: 'POST', body: '{}' });
      setMessage(`Account ${actionLabel}d successfully.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${actionLabel} account.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteRegistration = async (confirmationWord: string) => {
    if (!deleteRegTarget) return;
    await ensureCsrf();
    await authRequest(`/api/hr/users/${encodeURIComponent(String(deleteRegTarget.id))}/delete`, {
      method: 'POST',
      body: JSON.stringify({ confirmation: confirmationWord }),
    });
    clearLocalUserData({
      email: deleteRegTarget.email,
      userId: deleteRegTarget.id,
      name: deleteRegTarget.name,
    });
    if (setEmployees) {
      setEmployees((prev) =>
        prev.filter((e) => e.email.toLowerCase() !== deleteRegTarget.email.toLowerCase())
      );
    }
    setMessage(`Registration for ${deleteRegTarget.name} has been permanently deleted.`);
    refresh();
  };

  const filtered = registrations.filter((item) => {
    const matchQuery = item.name.toLowerCase().includes(query.toLowerCase()) ||
      item.email.toLowerCase().includes(query.toLowerCase());
    if (!matchQuery) return false;
    if (filter === 'All') return true;
    if (filter === 'Pending') return item.status === 'PENDING_APPROVAL';
    if (filter === 'Approved') return item.status === 'ACTIVE';
    if (filter === 'Rejected') return item.status === 'REJECTED';
    if (filter === 'Inactive') return item.status === 'INACTIVE';
    return true;
  });

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="People operations"
        title="Employee registrations & approval"
        detail="Assign registrations to eligible managers, review pending signups, and handle profile corrections."
      />
      {message && <p role="alert" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm font-semibold text-rose-700">{error}</p>}

      {/* Registrations List */}
      <div className="mb-8 rounded-2xl border border-card-border bg-card p-6 shadow-sm">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              data-testid="input-search-registrations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or email"
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {(['All', 'Pending', 'Approved', 'Rejected', 'Inactive'] as const).map((item) => (
              <button
                key={item}
                data-testid={`button-filter-${item.toLowerCase()}`}
                onClick={() => setFilter(item)}
                className={cx(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  filter === item ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {rejectingId !== null && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <h3 className="text-sm font-bold text-rose-900">Reject registration</h3>
            <p className="mt-1 text-xs text-rose-700">Please provide an optional reason for the registration rejection:</p>
            <input
              data-testid="input-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Ineligible email address or unverified credentials"
              className="mt-3 h-10 w-full rounded-lg border border-rose-300 bg-white px-3 text-sm outline-none focus:border-rose-500"
            />
            <div className="mt-3 flex items-center gap-2">
              <Button
                testId="button-confirm-reject"
                variant="danger"
                disabled={busyId !== null}
                onClick={() => {
                  const item = registrations.find((r) => r.id === rejectingId);
                  if (item) handleReject(item);
                }}
              >
                {busyId === rejectingId ? 'Rejecting…' : 'Confirm rejection'}
              </Button>
              <Button
                testId="button-cancel-reject"
                variant="ghost"
                onClick={() => { setRejectingId(null); setRejectReason(''); }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="py-3 font-medium">Email verified</th>
                <th className="py-3 font-medium">Status & alerts</th>
                <th className="py-3 font-medium">Assigned manager</th>
                <th className="py-3 font-medium">Review history</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((item) => (
                <tr key={item.id} data-testid={`row-registration-${item.id}`} className="transition-colors hover:bg-muted/30">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <UserAvatar user={{ id: item.id, name: item.name, email: item.email }} />
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.email}</p>
                        {item.jobRole && (
                          <p className="mt-0.5 text-xs font-semibold text-primary">{item.jobRole}</p>
                        )}
                        {(item.age || item.gender || item.mobileNumber) && (
                          <p className="text-[11px] text-muted-foreground">
                            {item.age ? `${item.age} yrs` : ''}
                            {item.age && item.gender ? ' · ' : ''}
                            {item.gender || ''}
                            {(item.age || item.gender) && item.mobileNumber ? ' · ' : ''}
                            {item.mobileNumber || ''}
                          </p>
                        )}
                        {item.resumeFileName && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={loadingResume}
                              onClick={async () => {
                                setLoadingResume(true);
                                setError('');
                                try {
                                  const doc = await fetchResumeAttachment(`/api/hr/users/${item.id}/resume`, item.resumeFileName);
                                  setViewingResume(doc);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Unable to load resume.');
                                } finally {
                                  setLoadingResume(false);
                                }
                              }}
                              data-testid={`link-resume-${item.id}`}
                              className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <FileText size={12} /> {item.resumeFileName}
                            </button>
                            <button
                              type="button"
                              disabled={loadingResume}
                              onClick={async () => {
                                setLoadingResume(true);
                                setError('');
                                try {
                                  await downloadResumeAttachment(`/api/hr/users/${item.id}/resume`, item.resumeFileName);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Unable to download resume.');
                                } finally {
                                  setLoadingResume(false);
                                }
                              }}
                              data-testid={`button-download-registration-resume-${item.id}`}
                              className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Download size={11} /> Download
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-xs text-muted-foreground">
                    {item.emailVerifiedAt ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Check size={13} /> Verified
                      </span>
                    ) : (
                      <span className="text-amber-700">Pending OTP</span>
                    )}
                  </td>
                  <td className="py-4">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge tone={statusTone(item.status)}>
                        {item.status === 'PENDING_APPROVAL' ? 'Pending approval' :
                         item.status === 'ACTIVE' ? 'Approved' :
                         item.status === 'REJECTED' ? 'Rejected' :
                         item.status === 'INACTIVE' ? 'Inactive' : item.status}
                      </Badge>
                      {item.needsHrReview && (
                        <Badge tone="warning">⚠️ Needs HR Review</Badge>
                      )}
                    </div>
                  </td>
                  <td className="py-4 text-xs text-muted-foreground">
                    {assigningId === item.id ? (
                      <div className="flex flex-col gap-2 min-w-[200px]">
                        <select
                          data-testid={`select-manager-${item.id}`}
                          value={selectedManagerId}
                          onChange={(e) => setSelectedManagerId(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs outline-none focus:border-primary"
                        >
                          <option value="">Choose eligible manager...</option>
                          {eligibleManagers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.email})
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1">
                          <Button
                            testId={`button-confirm-assign-${item.id}`}
                            className="px-2 py-1 text-[11px] h-7 min-h-0"
                            disabled={busyId === item.id || !selectedManagerId}
                            onClick={() => handleAssignManager(item.id)}
                          >
                            Save
                          </Button>
                          <Button
                            testId={`button-cancel-assign-${item.id}`}
                            variant="ghost"
                            className="px-2 py-1 text-[11px] h-7 min-h-0"
                            onClick={() => { setAssigningId(null); setSelectedManagerId(''); }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        {item.assignedManagerName ? (
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">{item.assignedManagerName}</span>
                            {item.status === 'PENDING_APPROVAL' && (
                              <button
                                type="button"
                                data-testid={`button-reassign-${item.id}`}
                                onClick={() => { setAssigningId(item.id); setSelectedManagerId(item.assignedManagerUserId ? String(item.assignedManagerUserId) : ''); }}
                                className="text-[11px] text-primary hover:underline"
                              >
                                Reassign
                              </button>
                            )}
                          </div>
                        ) : item.status === 'PENDING_APPROVAL' ? (
                          <Button
                            testId={`button-assign-manager-${item.id}`}
                            variant="secondary"
                            className="px-2 text-xs h-8 min-h-0"
                            onClick={() => { setAssigningId(item.id); setSelectedManagerId(''); }}
                          >
                            Assign manager
                          </Button>
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="py-4 text-xs text-muted-foreground max-w-[200px]">
                    {item.reviewedAt ? (
                      <div>
                        <p className="font-medium text-foreground">Reviewed by {item.reviewerName || 'HR'}</p>
                        <p className="text-[11px]">{new Date(item.reviewedAt).toLocaleDateString()}</p>
                        {item.reviewReason && <p className="mt-1 italic text-slate-500 truncate" title={item.reviewReason}>{item.reviewReason}</p>}
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {item.status === 'PENDING_APPROVAL' && (
                        <>
                          <Button
                            testId={`button-approve-registration-${item.id}`}
                            className="px-2.5 text-xs"
                            disabled={busyId === item.id}
                            onClick={() => handleApprove(item)}
                          >
                            Approve
                          </Button>
                          <Button
                            testId={`button-reject-registration-${item.id}`}
                            variant="danger"
                            className="px-2.5 text-xs"
                            disabled={busyId === item.id}
                            onClick={() => setRejectingId(item.id)}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {item.status === 'ACTIVE' && (
                        <Button
                          testId={`button-deactivate-user-${item.id}`}
                          variant="ghost"
                          className="px-2.5 text-xs text-rose-600 hover:text-rose-700"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleState(item, 'deactivate')}
                        >
                          Deactivate
                        </Button>
                      )}
                      {(item.status === 'INACTIVE' || item.status === 'REJECTED') && (
                        <Button
                          testId={`button-activate-user-${item.id}`}
                          variant="ghost"
                          className="px-2.5 text-xs text-emerald-700 hover:text-emerald-800"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleState(item, 'activate')}
                        >
                          Activate
                        </Button>
                      )}
                      <Button
                        testId={`button-delete-registration-${item.id}`}
                        variant="danger"
                        className="px-2.5 text-xs"
                        disabled={busyId === item.id}
                        onClick={() => setDeleteRegTarget(item)}
                      >
                        <Trash2 size={13} /> Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <EmptyState
              title="No registrations found"
              detail="Try adjusting your search query or filter tab."
            />
          )}
        </div>
      </div>

      {/* Employee Correction Requests Inbox */}
      <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold">Employee details correction requests</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Review and act on profile change requests submitted by employees and managers.
            </p>
          </div>
          <Badge tone={correctionRequests.filter((c) => c.status === 'PENDING').length ? 'warning' : 'success'}>
            {correctionRequests.filter((c) => c.status === 'PENDING').length} pending
          </Badge>
        </div>

        {(resolvingId !== null || dismissingId !== null) && (
          <div className="mb-6 rounded-xl border border-primary/20 bg-muted/40 p-4">
            <h3 className="text-sm font-bold">
              {resolvingId !== null ? 'Resolve correction request' : 'Dismiss correction request'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">Add an optional resolution or dismissal note for the employee:</p>
            <input
              data-testid="input-correction-resolution-note"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="e.g., Records updated in directory or Details verified"
              className="mt-3 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
            />
            <div className="mt-3 flex items-center gap-2">
              <Button
                testId="button-confirm-correction-action"
                disabled={busyId !== null}
                onClick={() => {
                  if (resolvingId !== null) handleResolveCorrection(resolvingId);
                  else if (dismissingId !== null) handleDismissCorrection(dismissingId);
                }}
              >
                {busyId !== null ? 'Processing…' : resolvingId !== null ? 'Confirm resolve' : 'Confirm dismiss'}
              </Button>
              <Button
                variant="ghost"
                testId="button-cancel-correction-action"
                onClick={() => { setResolvingId(null); setDismissingId(null); setResolutionNote(''); }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {correctionRequests.length === 0 ? (
          <EmptyState
            title="No correction requests"
            detail="No pending profile correction requests from employees."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="py-3 font-medium">Requested changes</th>
                  <th className="py-3 font-medium">Submitted</th>
                  <th className="py-3 font-medium">Status</th>
                  <th className="py-3 font-medium">Resolution</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {correctionRequests.map((req) => (
                  <tr key={req.id} data-testid={`row-correction-${req.id}`}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{req.employeeName}</p>
                      <p className="text-xs text-muted-foreground">{req.employeeEmail}</p>
                    </td>
                    <td className="py-3 text-xs max-w-xs">{req.requestedChanges}</td>
                    <td className="py-3 text-xs text-muted-foreground">
                      {req.submittedAt ? new Date(req.submittedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3">
                      <Badge tone={statusTone(req.status === 'RESOLVED' ? 'Approved' : req.status === 'PENDING' ? 'Pending' : 'Rejected')}>
                        {req.status}
                      </Badge>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">
                      {req.resolutionNote ? (
                        <div>
                          <p className="font-medium text-foreground">{req.resolutionNote}</p>
                          {req.resolverName && <p className="text-[11px]">By {req.resolverName}</p>}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {req.status === 'PENDING' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            testId={`button-resolve-req-${req.id}`}
                            className="px-2 py-1 text-xs h-8 min-h-0"
                            disabled={busyId === req.id}
                            onClick={() => { setResolvingId(req.id); setDismissingId(null); setResolutionNote(''); }}
                          >
                            Resolve
                          </Button>
                          <Button
                            testId={`button-dismiss-req-${req.id}`}
                            variant="ghost"
                            className="px-2 py-1 text-xs h-8 min-h-0 text-slate-600 hover:text-slate-800"
                            disabled={busyId === req.id}
                            onClick={() => { setDismissingId(req.id); setResolvingId(null); setResolutionNote(''); }}
                          >
                            Dismiss
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={!!deleteRegTarget}
        title={`Delete registration: ${deleteRegTarget?.name}`}
        accountName={deleteRegTarget?.name}
        accountEmail={deleteRegTarget?.email}
        accountRole="Registration"
        onClose={() => setDeleteRegTarget(null)}
        onConfirm={handleConfirmDeleteRegistration}
      />

      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

interface ManagerAccessRequestItem {
  id: number;
  status: string;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewReason?: string | null;
  requesterUserId?: number | null;
  requesterName?: string | null;
  requesterEmail?: string | null;
  requesterEmployeeId?: string | null;
  reviewerHrUserId?: number | null;
  reviewerName?: string | null;
  requestType?: string | null;
  requestedPermissions?: string | null;
  jobRole?: string | null;
  age?: number | null;
  gender?: string | null;
  resumeFileName?: string | null;
  mobileNumber?: string | null;
}

function HRAccessPage() {
  const [requests, setRequests] = useState<ManagerAccessRequestItem[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteManagerTarget, setDeleteManagerTarget] = useState<ManagerAccessRequestItem | null>(null);
  const [viewingResume, setViewingResume] = useState<LeaveAttachment | null>(null);
  const [loadingResume, setLoadingResume] = useState(false);

  const refresh = () =>
    authRequest<ManagerAccessRequestItem[]>('/api/hr/manager-access/requests')
      .then((data) => {
        setRequests(data);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load access requests.'));

  useEffect(() => {
    refresh();
  }, []);

  const decide = async (id: number, action: 'approve' | 'reject') => {
    let reason = 'Reviewed by HR.';
    if (action === 'reject') {
      const entered = typeof window.prompt === 'function' ? window.prompt('Enter rejection reason (optional):', 'Application does not meet current criteria.') : null;
      if (entered === null && typeof window.prompt === 'function') {
        return;
      }
      if (entered && entered.trim()) {
        reason = entered.trim();
      }
    }
    setBusyId(id);
    setMessage('');
    setError('');
    try {
      await ensureCsrf();
      await authRequest(`/api/hr/manager-access/requests/${id}/${action}`, {
        method: 'POST',
        body: action === 'reject' ? JSON.stringify({ reason }) : '{}',
      });
      setMessage(`Request #${id} ${action}d successfully.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteManager = async (confirmationWord: string) => {
    if (!deleteManagerTarget) return;
    const targetId =
      deleteManagerTarget.requesterUserId ||
      deleteManagerTarget.requesterEmail ||
      deleteManagerTarget.id;
    await ensureCsrf();
    await authRequest(`/api/hr/users/${encodeURIComponent(String(targetId))}/delete`, {
      method: 'POST',
      body: JSON.stringify({ confirmation: confirmationWord }),
    });
    clearLocalUserData({
      email: deleteManagerTarget.requesterEmail,
      employeeId: deleteManagerTarget.requesterEmployeeId,
      userId: deleteManagerTarget.requesterUserId ?? deleteManagerTarget.id,
      name: deleteManagerTarget.requesterName,
    });
    setMessage(`Manager account for ${deleteManagerTarget.requesterName || 'manager'} permanently deleted.`);
    await refresh();
  };

  return (
    <div className="page-enter">
      <SectionTitle
        eyebrow="People operations"
        title="Access control"
        detail="Review manager access requests. Permissions and assignments remain separate HR actions."
      />
      {message && <p role="alert" className="mb-4 text-sm font-semibold text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mb-4 text-sm font-semibold text-rose-700">{error}</p>}

      <div className="space-y-4">
        {requests.length === 0 ? (
          <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
            <EmptyState title="No manager-access requests" detail="Pending and historical requests will appear here." />
          </div>
        ) : (
          requests.map((request) => {
            const requesterInitials = (request.requesterName || 'M')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <div
                key={request.id}
                data-testid={`card-access-request-${request.id}`}
                className="rounded-2xl border border-card-border bg-card p-5 shadow-sm transition-all hover:border-slate-300 dark:hover:border-slate-700"
              >
                {/* Header row: requester name, request type, date, status, actions */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border/70 pb-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-sm text-primary">
                      {requesterInitials}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-foreground text-base">
                          {request.requesterName || `User #${request.requesterUserId || request.id}`}
                        </h3>
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          {request.requestType || 'Manager Access Request'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Request #{request.id} • Submitted {new Date(request.submittedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <Badge tone={statusTone(request.status === 'APPROVED' ? 'Approved' : request.status === 'PENDING' ? 'Pending' : request.status === 'REJECTED' ? 'Rejected' : 'Inactive')}>
                      {request.status}
                    </Badge>
                    {request.status === 'PENDING' && (
                      <div className="flex items-center gap-2 ml-2">
                        <Button
                          testId={`button-approve-request-${request.id}`}
                          disabled={busyId === request.id}
                          onClick={() => decide(request.id, 'approve')}
                          className="px-3 py-1.5 text-xs"
                        >
                          {busyId === request.id ? 'Processing…' : 'Approve'}
                        </Button>
                        <Button
                          testId={`button-reject-request-${request.id}`}
                          variant="danger"
                          disabled={busyId === request.id}
                          onClick={() => decide(request.id, 'reject')}
                          className="px-3 py-1.5 text-xs"
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                    {request.requesterUserId && (
                      <Button
                        testId={`button-delete-manager-${request.id}`}
                        variant="danger"
                        className="px-2.5 py-1.5 text-xs ml-2"
                        onClick={() => setDeleteManagerTarget(request)}
                      >
                        <Trash2 size={13} /> Delete account
                      </Button>
                    )}
                  </div>
                </div>

                {/* Structured 3-column information grid */}
                <div className="mt-4 grid gap-4 sm:grid-cols-3 text-xs">
                  <div>
                    <p className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                      Requester Details
                    </p>
                    <p className="mt-1 text-foreground font-medium">{request.requesterEmail || '—'}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      Employee ID: <span className="font-semibold text-foreground">{request.requesterEmployeeId || 'Not assigned'}</span>
                    </p>
                    {request.jobRole && (
                      <p className="mt-0.5 text-primary font-semibold">{request.jobRole}</p>
                    )}
                    {(request.age || request.gender || request.mobileNumber) && (
                      <p className="mt-0.5 text-muted-foreground">
                        {request.age ? `${request.age} yrs` : ''}
                        {request.age && request.gender ? ' · ' : ''}
                        {request.gender || ''}
                        {(request.age || request.gender) && request.mobileNumber ? ' · ' : ''}
                        {request.mobileNumber || ''}
                      </p>
                    )}
                    {request.resumeFileName && request.requesterUserId && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={loadingResume}
                          onClick={async () => {
                            setLoadingResume(true);
                            setError('');
                            try {
                              const doc = await fetchResumeAttachment(`/api/hr/users/${request.requesterUserId}/resume`, request.resumeFileName);
                              setViewingResume(doc);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Unable to load resume.');
                            } finally {
                              setLoadingResume(false);
                            }
                          }}
                          data-testid={`button-view-manager-request-resume-${request.id}`}
                          className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <FileText size={12} /> {request.resumeFileName}
                        </button>
                        <button
                          type="button"
                          disabled={loadingResume}
                          onClick={async () => {
                            setLoadingResume(true);
                            setError('');
                            try {
                              await downloadResumeAttachment(`/api/hr/users/${request.requesterUserId}/resume`, request.resumeFileName);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Unable to download resume.');
                            } finally {
                              setLoadingResume(false);
                            }
                          }}
                          data-testid={`button-download-manager-request-resume-${request.id}`}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Download size={11} /> Download
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                      Requested Access
                    </p>
                    <p className="mt-1 text-foreground font-medium leading-relaxed">
                      {request.requestedPermissions || 'Standard Manager Access (View assigned employees, update profile, view attendance, review leave)'}
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                      Requester Reason / Explanation
                    </p>
                    <p className={cx("mt-1 leading-relaxed", request.reviewReason ? "text-foreground font-medium" : "text-muted-foreground italic")}>
                      {request.reviewReason || 'Not provided'}
                    </p>
                  </div>
                </div>

                {/* Review details footer if reviewed */}
                {(request.reviewedAt || request.reviewerName || request.status === 'APPROVED' || request.status === 'REJECTED') && (
                  <div className="mt-4 pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">HR Review:</span>
                      <span>Reviewed by <strong className="text-foreground">{request.reviewerName || 'HR Administrator'}</strong></span>
                      {request.reviewedAt && (
                        <span>on {new Date(request.reviewedAt).toLocaleString()}</span>
                      )}
                    </div>
                    {request.status === 'REJECTED' && request.reviewReason && (
                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                        Rejection reason: {request.reviewReason}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={!!deleteManagerTarget}
        title={`Delete manager: ${deleteManagerTarget?.requesterName || `Request #${deleteManagerTarget?.id}`}`}
        accountName={deleteManagerTarget?.requesterName || undefined}
        accountEmail={deleteManagerTarget?.requesterEmail || undefined}
        accountRole="Manager"
        onClose={() => setDeleteManagerTarget(null)}
        onConfirm={handleConfirmDeleteManager}
      />

      <DocumentViewerModal doc={viewingResume} onClose={() => setViewingResume(null)} />
    </div>
  );
}

function AppContent() {
  const [, setLocation] = useLocation();
  const [role, setRole] = useLocalState<Role>('meridian-role', 'employee');
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [employees, setEmployees] = useLocalState<Employee[]>('meridian-employees', []);
  const [attendance, setAttendance] = useLocalState<Attendance[]>('meridian-attendance', seedAttendance);
  const [leaves, setLeaves] = useLocalState<LeaveRequest[]>('meridian-leaves', seedLeaves);
  useEffect(() => { document.documentElement.classList.toggle('dark', localStorage.getItem('meridian-theme') === 'dark'); }, []);
  useEffect(() => {
    let active = true;

    async function initSession() {
      try {
        await ensureCsrf(true);
        if (!active) return;

        const user = await authRequest<AuthUser>('/api/auth/me');
        if (!active) return;

        setCurrentUser(user);
        setRole(user.role === 'HR_ADMIN' ? 'hr' : user.effectiveRoles?.includes('MANAGER') ? 'manager' : 'employee');
        setAuthenticated(true);
      } catch {
        if (active) {
          setCurrentUser(null);
          setAuthenticated(false);
        }
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    }

    initSession();

    return () => {
      active = false;
    };
  }, [setRole]);
  useEffect(() => {
    if (!authenticated || !currentUser) return;
    const cached = loadUserProfile(currentUser.email);
    if (cached.userId && currentUser.id && cached.userId !== currentUser.id) {
      clearLocalUserData({
        email: currentUser.email,
        employeeId: currentUser.employeeId,
        userId: cached.userId,
        name: currentUser.name,
      });
    }
    if (currentUser.role === 'HR_ADMIN') {
      let active = true;
      authRequest<BackendUser[]>('/api/hr/users')
        .then((users) => {
          if (active) {
            setEmployees((prev) => mapBackendUsersToEmployees(users, prev, today));
          }
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }
    if (currentUser.role === 'EMPLOYEE') {
      setEmployees((prev) => {
        const currentEmail = currentUser.email.toLowerCase();
        const cleaned = prev.filter(
          (e) => e.email.toLowerCase() === currentEmail || !SEED_DEMO_EMAILS.has(e.email.toLowerCase())
        );
        const match = cleaned.find((e) => e.email.toLowerCase() === currentEmail);
        if (match) {
          return cleaned.map((e) =>
            e.email.toLowerCase() === currentEmail
              ? {
                  ...e,
                  id: currentUser.employeeId || e.id,
                  name: currentUser.name || e.name,
                  phone: currentUser.mobileNumber || e.phone,
                  designation: currentUser.jobRole || e.designation,
                }
              : e
          );
        }
        let highest = 1042;
        cleaned.forEach((e) => {
          if (e.id.startsWith('EMP-')) {
            const num = parseInt(e.id.slice(4), 10);
            if (!isNaN(num) && num > highest) highest = num;
          }
        });
        const newEmpId = currentUser.employeeId || `EMP-${highest + 1}`;
        const newEmp: Employee = {
          id: newEmpId,
          name: currentUser.name,
          email: currentUser.email,
          phone: currentUser.mobileNumber || '—',
          department: 'Student Services',
          designation: currentUser.jobRole || 'Employee',
          joiningDate: today,
          status: 'Active',
        };
        return [...cleaned, newEmp];
      });
    }
  }, [authenticated, currentUser, setEmployees]);

  const signIn = (user: AuthUser) => {
    setCurrentUser(user);
    setRole(user.role === 'HR_ADMIN' ? 'hr' : user.effectiveRoles?.includes('MANAGER') ? 'manager' : 'employee');
    setAuthenticated(true);
  };
  const signOut = () => {
    ensureCsrf()
      .then(() => authRequest<AuthMessage>('/api/auth/logout', { method: 'POST' }))
      .catch(() => undefined)
      .finally(() => {
        setCurrentUser(null);
        setAuthenticated(false);
        setEmployees([]);
        ['meridian-employees', 'meridian-managers'].forEach((key) => localStorage.removeItem(key));
      });
  };
  if (authChecking) return <div className="grid min-h-[100dvh] place-items-center text-sm text-muted-foreground">Checking your session…</div>;
  const isHrAdmin = authenticated && currentUser?.role === 'HR_ADMIN';
  const isManager = authenticated && (currentUser?.effectiveRoles?.includes('MANAGER') || false);

  const page = (component: ReactNode) => authenticated
    ? <Shell role={role} setRole={setRole} onSignOut={signOut} currentUser={currentUser}>{component}</Shell>
    : <BackendSignIn setRole={setRole} onSignIn={signIn} />;

  const hrPage = (component: ReactNode) => {
    if (!authenticated) {
      return <BackendSignIn setRole={setRole} onSignIn={signIn} />;
    }
    if (!isHrAdmin) {
      return (
        <Shell role={role} setRole={setRole} onSignOut={signOut}>
          <div className="page-enter rounded-2xl border border-card-border bg-card p-8 shadow-sm text-center">
            <h2 className="text-xl font-bold text-foreground">Access Restricted</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              HR administrator access is required to view this page.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button
                testId="button-restricted-back"
                onClick={() => {
                  setLocation(isManager ? '/manager/dashboard' : '/employee/dashboard');
                }}
              >
                Return to dashboard
              </Button>
            </div>
          </div>
        </Shell>
      );
    }
    return <Shell role={role} setRole={setRole} onSignOut={signOut} currentUser={currentUser}>{component}</Shell>;
  };

  const handleCurrentUserResumeUpdated = (fileName: string) => {
    setCurrentUser((prev) => (prev ? { ...prev, resumeFileName: fileName } : prev));
  };

  const handleCurrentUserProfileUpdated = (patch: Partial<AuthUser>) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return <Switch><Route path="/"><BackendSignIn setRole={setRole} onSignIn={signIn} /></Route><Route path="/employee/dashboard">{page(<EmployeeDashboard employees={employees} attendance={attendance} setAttendance={setAttendance} leaves={leaves} currentUser={currentUser} onResumeUpdated={handleCurrentUserResumeUpdated} />)}</Route><Route path="/employee/attendance">{page(<EmployeeAttendance attendance={attendance} setAttendance={setAttendance} leaves={leaves} currentUser={currentUser} employees={employees} />)}</Route><Route path="/employee/leave">{page(<EmployeeLeave leaves={leaves} setLeaves={setLeaves} currentUser={currentUser} employees={employees} />)}</Route><Route path="/employee/profile">{page(<EmployeeProfile role={role} employees={employees} setEmployees={setEmployees} currentUser={currentUser} onResumeUpdated={handleCurrentUserResumeUpdated} onProfileUpdated={handleCurrentUserProfileUpdated} />)}</Route><Route path="/manager/dashboard">{page(<ManagerDashboard leaves={leaves} setLeaves={setLeaves} currentUser={currentUser} onResumeUpdated={handleCurrentUserResumeUpdated} />)}</Route><Route path="/manager/leave-review">{page(<ManagerLeaveReview leaves={leaves} setLeaves={setLeaves} />)}</Route><Route path="/hr/dashboard">{hrPage(<HRDashboard employees={employees} attendance={attendance} leaves={leaves} />)}</Route><Route path="/hr/registrations">{hrPage(<HRRegistrationsPage setEmployees={setEmployees} />)}</Route><Route path="/hr/employees">{hrPage(<HREmployees employees={employees} setEmployees={setEmployees} />)}</Route><Route path="/hr/managers">{hrPage(<HRManagers employees={employees} setEmployees={setEmployees} />)}</Route><Route path="/hr/access">{hrPage(<HRAccessPage />)}</Route><Route path="/hr/leave-requests">{hrPage(<HRLeaveRequests leaves={leaves} setLeaves={setLeaves} />)}</Route><Route path="/hr/attendance">{hrPage(<HRAttendance attendance={attendance} employees={employees} />)}</Route><Route path="/hr/reports">{hrPage(<HRReports attendance={attendance} leaves={leaves} />)}</Route><Route path="/settings">{page(<SettingsPage role={role} currentUser={currentUser} setEmployees={setEmployees} />)}</Route><Route><BackendSignIn setRole={setRole} onSignIn={signIn} /></Route></Switch>;
}
function Router() { return <ErrorBoundary resetKey={window.location.pathname}><AppContent /></ErrorBoundary>; }
function App() { return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>; }
export default App;