"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { 
  Building2, 
  Camera, 
  CheckCircle2, 
  Key, 
  Link2,
  LogOut, 
  Mail, 
  MapPin, 
  PencilLine, 
  ShieldCheck, 
  Smartphone, 
  Trash2, 
  Upload, 
  UserCircle2 
} from "lucide-react";

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/;

const initialForm = {
  firstName: "",
  lastName: "",
  email: "",
  company: "",
  newPassword: "",
  confirmPassword: "",
};

export default function MyProfilePage() {
  const router = useRouter();
  const formRef = useRef(null);
  const firstNameInputRef = useRef(null);
  const avatarMenuRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(initialForm);
  const [original, setOriginal] = useState(initialForm);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [originalAvatar, setOriginalAvatar] = useState("");
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);
  const [touched, setTouched] = useState({});
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  

  useEffect(() => {
    const onClickOutside = (event) => {
      if (!avatarMenuRef.current?.contains(event.target)) setShowAvatarMenu(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/profile");
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load profile.");
      const next = {
        firstName: data?.user?.firstName || "",
        lastName: data?.user?.lastName || "",
        email: data?.user?.email || "",
        company: data?.user?.company || "",
        newPassword: "",
        confirmPassword: "",
      };
      setForm(next);
      setOriginal(next);
      setAvatarPreview(data?.user?.avatar || "");
      setOriginalAvatar(data?.user?.avatar || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile.");
    } finally {
      setLoading(false);
    }
  };

  const [googleIntegration, setGoogleIntegration] = useState({
    connected: false,
    gmailAddress: "",
    connectedSince: "",
    status: "Disconnected",
  });
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const [linkedinIntegration, setLinkedinIntegration] = useState({
    connected: false,
    configured: true,
    displayName: "",
    emailAddress: "",
    connectedAt: null,
  });
  const [checkingLinkedin, setCheckingLinkedin] = useState(false);
  const [linkedinResult, setLinkedinResult] = useState(null);
  const [disconnectingLinkedin, setDisconnectingLinkedin] = useState(false);

  const loadLinkedinStatus = async () => {
    setCheckingLinkedin(true);
    try {
      const res = await fetch("/api/integrations/status", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data) {
        setLinkedinIntegration({
          connected: !!data?.connections?.linkedin?.connected,
          configured: data?.configured?.linkedin !== false,
          displayName: data?.connections?.linkedin?.displayName || "",
          emailAddress: data?.connections?.linkedin?.emailAddress || "",
          connectedAt: data?.connections?.linkedin?.connectedAt || null,
        });
      }
    } catch (e) {
      console.error("Failed to load LinkedIn status:", e);
    } finally {
      setCheckingLinkedin(false);
    }
  };

  const handleLinkedinConnect = () => {
    if (!linkedinIntegration.configured) {
      setLinkedinResult({
        success: false,
        message: "LinkedIn OAuth credentials are not configured in .env.local.",
      });
      return;
    }
    window.location.href = "/api/integrations/connect?provider=linkedin&returnTo=/my-profile";
  };

  const handleLinkedinDisconnect = async () => {
    setDisconnectingLinkedin(true);
    setLinkedinResult(null);
    try {
      const res = await fetch("/api/integrations/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "linkedin" }),
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        setLinkedinIntegration((prev) => ({
          ...prev,
          connected: false,
          displayName: "",
          emailAddress: "",
          connectedAt: null,
        }));
        setLinkedinResult({
          success: true,
          message: "LinkedIn account disconnected successfully.",
        });
      } else {
        setError(data?.error || "Failed to disconnect LinkedIn account.");
      }
    } catch {
      setError("Failed to disconnect LinkedIn account.");
    } finally {
      setDisconnectingLinkedin(false);
    }
  };

  const handleLinkedinCheckStatus = async () => {
    setLinkedinResult(null);
    setCheckingLinkedin(true);
    try {
      const res = await fetch("/api/integrations/status", { cache: "no-store" });
      const data = await res.json();
      const li = data?.connections?.linkedin;
      if (res.ok && li?.connected) {
        setLinkedinIntegration({
          connected: true,
          configured: data?.configured?.linkedin !== false,
          displayName: li.displayName || "",
          emailAddress: li.emailAddress || "",
          connectedAt: li.connectedAt || null,
        });
        setLinkedinResult({
          success: true,
          message: `Connected successfully as ${li.displayName || li.emailAddress || "LinkedIn account"}.`,
        });
      } else {
        setLinkedinResult({
          success: false,
          message: "LinkedIn account is not connected.",
        });
      }
    } catch {
      setLinkedinResult({
        success: false,
        message: "Failed to verify LinkedIn connection.",
      });
    } finally {
      setCheckingLinkedin(false);
    }
  };

  const loadGoogleStatus = async () => {
    try {
      const res = await fetch("/api/integrations/google/status");
      const data = await res.json();
      if (res.ok && data) {
        setGoogleIntegration(data);
      }
    } catch (e) {
      console.error("Failed to load Google status:", e);
    }
  };

  const handleGoogleReconnect = () => {
    signIn("google", { callbackUrl: "/my-profile" });
  };

  const handleGoogleDisconnect = async () => {
    setDisconnecting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/integrations/google/disconnect", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        setGoogleIntegration({
          connected: false,
          gmailAddress: "",
          connectedSince: "",
          status: "Disconnected",
        });
      } else {
        setError(data.error || "Failed to disconnect Google account.");
      }
    } catch (err) {
      setError("Failed to disconnect Google account.");
    } finally {
      setDisconnecting(false);
    }
  };

  const handleGoogleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/integrations/google/test-connection", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setTestResult({
          success: true,
          message: `Connected successfully as ${data.emailAddress}.`,
        });
      } else {
        setTestResult({
          success: false,
          message: data.error || "Failed to establish connection.",
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: "Failed to establish connection due to a network error.",
      });
    } finally {
      setTestingConnection(false);
    }
  };

  useEffect(() => {
    loadProfile();
    loadGoogleStatus();
    loadLinkedinStatus();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const connected = params.get("connected");
      const oauthErr = params.get("error");
      if (connected === "linkedin") {
        setLinkedinResult({
          success: true,
          message: "LinkedIn account connected successfully.",
        });
        window.history.replaceState({}, "", "/my-profile");
      } else if (oauthErr && params.get("provider") === "linkedin") {
        setLinkedinResult({
          success: false,
          message: decodeURIComponent(oauthErr),
        });
        window.history.replaceState({}, "", "/my-profile");
      }
    }
  }, []);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(""), 2500);
    return () => clearTimeout(timer);
  }, [success]);

  const validation = useMemo(() => {
    const next = {};
    const firstName = String(form.firstName || "").trim();
    const lastName = String(form.lastName || "").trim();
    const email = String(form.email || "").trim();
    const company = String(form.company || "").trim();
    const hasPasswordInput = !!form.newPassword || !!form.confirmPassword;

    if (!firstName) next.firstName = "First name is required.";
    if (!lastName) next.lastName = "Last name is required.";
    if (!email) next.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Please enter a valid email.";
    if (!company) next.company = "Company name is required.";

    if (hasPasswordInput) {
      if (form.newPassword.length < 8) next.newPassword = "Password must be at least 8 characters.";
      else if (!PASSWORD_REGEX.test(form.newPassword)) {
        next.newPassword = "Password must include uppercase, lowercase, number, and special character.";
      }
      if (form.confirmPassword !== form.newPassword) next.confirmPassword = "Passwords do not match.";
    }
    return next;
  }, [form]);

  const isDirty = useMemo(() => {
    return (
      form.firstName !== original.firstName ||
      form.lastName !== original.lastName ||
      form.email !== original.email ||
      form.company !== original.company ||
      avatarPreview !== originalAvatar ||
      !!form.newPassword ||
      !!form.confirmPassword
    );
  }, [form, original, avatarPreview, originalAvatar]);

  const canSubmit = isDirty && !submitting && Object.keys(validation).length === 0;

  const profileName = `${form.firstName} ${form.lastName}`.trim() || "User";
  const avatarInitials = `${(form.firstName || "U").charAt(0)}${(form.lastName || "").charAt(0)}`.toUpperCase();
  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const markTouched = (key) => setTouched((prev) => ({ ...prev, [key]: true }));
  const onAvatarFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarPreview(String(reader.result || ""));
      setError("");
    };
    reader.onerror = () => setError("Failed to read selected image.");
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const removeAvatar = () => {
    setAvatarPreview("");
    setError("");
  };

  const startEditingProfile = () => {
    setEditingInfo(true);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => firstNameInputRef.current?.focus(), 150);
  };

  const cancelEditingProfile = () => {
    setForm((prev) => ({
      ...prev,
      firstName: original.firstName,
      lastName: original.lastName,
      email: original.email,
      company: original.company,
      newPassword: "",
      confirmPassword: "",
    }));
    setAvatarPreview(originalAvatar);
    setEditingInfo(false);
    setShowPasswordSection(false);
    setShowAvatarMenu(false);
    setTouched({});
    setError("");
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setTouched({
      firstName: true,
      lastName: true,
      email: true,
      company: true,
      newPassword: true,
      confirmPassword: true,
    });
    if (Object.keys(validation).length > 0 || !isDirty) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, avatar: avatarPreview }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update profile.");
      setForm((prev) => {
        const next = { ...prev, newPassword: "", confirmPassword: "" };
        setOriginal({ ...next });
        return next;
      });
      setOriginalAvatar(avatarPreview);
      setSuccess("Profile updated successfully.");
      setShowPasswordSection(false);
      setEditingInfo(false);
      setTouched({});
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/auth");
    router.refresh();
  };

  if (loading) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-4">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4 text-xs text-[#706e6b] shadow-2xs">
          Loading profile...
        </div>
      </main>
    );
  }

  const isValidAvatar = avatarPreview && (avatarPreview.startsWith("data:image/") || avatarPreview.startsWith("http://") || avatarPreview.startsWith("https://"));

  return (
    <main className="min-h-full bg-[#f3f3f3] p-2.5 sm:p-3">
      {success ? (
        <div className="fixed right-6 top-5 z-50 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 shadow-sm">
          {success}
        </div>
      ) : null}

      <form ref={formRef} onSubmit={onSubmit} className="flex w-full flex-col gap-2.5">
        
        {/* TOP SECTION: Salesforce Profile Highlights Header */}
        <section className="relative rounded-lg border border-[#dddbda] bg-white px-3 py-2.5 shadow-2xs">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            
            {/* LEFT & CENTER: Avatar and Info */}
            <div className="flex items-center gap-3">
              
              {/* LEFT: Avatar with edit overlay */}
              <div 
                ref={avatarMenuRef}
                className="relative h-11 w-11 shrink-0"
              >
                <div className="group relative h-full w-full overflow-hidden rounded-full border border-[#dddbda] bg-[#f3f3f3]">
                  {isValidAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarPreview} alt="Profile avatar" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#eef4ff] text-base font-bold text-[#0176d3]">
                      {avatarInitials || "U"}
                    </div>
                  )}
                </div>

                {editingInfo && (
                  <button 
                    type="button"
                    onClick={() => setShowAvatarMenu(!showAvatarMenu)}
                    className="absolute -bottom-1 -right-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[#dddbda] bg-white text-[#706e6b] shadow-sm transition hover:text-[#0176d3]"
                  >
                    <Camera size={11} />
                  </button>
                )}

                {editingInfo && showAvatarMenu && (
                  <div className="absolute left-0 top-full z-[60] mt-2 flex w-44 flex-col rounded-lg border border-[#dddbda] bg-white py-1 shadow-lg">
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-medium text-[#181818] transition-colors hover:bg-[#f3f3f3]">
                      <Upload size={13} className="text-[#706e6b]" /> {isValidAvatar ? "Change Picture" : "Upload Picture"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => { onAvatarFile(e); setShowAvatarMenu(false); }} />
                    </label>
                    {isValidAvatar && (
                      <button 
                        type="button" 
                        onClick={() => { removeAvatar(); setShowAvatarMenu(false); }}
                        className="flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#c23934] transition-colors hover:bg-red-50"
                      >
                        <Trash2 size={13} className="text-[#c23934]" /> Remove Picture
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* CENTER: Info */}
              <div className="flex flex-col">
                <h1 className="text-sm font-bold text-[#032d60]">{profileName}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] text-[#706e6b]">
                  <span className="font-medium text-[#181818]">{form.company || "Enterprise Account"}</span>
                  <span className="flex items-center gap-1"><Mail size={11} /> {form.email || "No email set"}</span>
                  <span className="flex items-center gap-1"><MapPin size={11} /> Global Remote</span>
                </div>
              </div>
            </div>

            {/* RIGHT: Action Buttons */}
            <div className="flex shrink-0 gap-2">
               {!editingInfo ? (
                 <button
                   type="button"
                   onClick={startEditingProfile}
                   className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
                 >
                   <PencilLine size={14} />
                   Edit Profile
                 </button>
               ) : (
                 <>
                   <button
                     type="button"
                     onClick={cancelEditingProfile}
                     className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#dddbda] bg-white px-3.5 text-xs font-semibold text-[#706e6b] transition hover:bg-[#f3f3f3] hover:text-[#181818]"
                   >
                     Cancel
                   </button>
                   <button
                     type="submit"
                     disabled={!canSubmit}
                     className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-50"
                   >
                     {submitting ? "Saving..." : "Save Changes"}
                   </button>
                 </>
               )}
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        ) : null}

        {/* MAIN CONTENT GRID (Salesforce 8 / 4 Split) */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          
          {/* LEFT SIDE (Details) */}
          <div className="flex flex-col gap-3 lg:col-span-8">
            
            {/* 1. Personal Information Card */}
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2.5 border-b border-[#dddbda] pb-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                  <UserCircle2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#032d60]">Personal Information</h2>
                  <p className="text-[11px] text-[#706e6b]">Update your name and contact details.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">First Name</span>
                  <input
                    ref={firstNameInputRef}
                    required
                    disabled={!editingInfo}
                    value={form.firstName}
                    onChange={(e) => setField("firstName", e.target.value)}
                    onBlur={() => markTouched("firstName")}
                    className={`h-9 w-full rounded-md border px-3 text-xs font-medium outline-none transition ${
                      touched.firstName && validation.firstName
                        ? "border-red-300 bg-red-50 focus:border-red-500 focus:bg-white"
                        : "border-[#dddbda] bg-white focus:border-[#0176d3] disabled:bg-[#fafaf9] disabled:text-[#706e6b]"
                    }`}
                  />
                  {touched.firstName && validation.firstName ? <p className="mt-1 text-[11px] text-red-600">{validation.firstName}</p> : null}
                </label>
                
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Last Name</span>
                  <input
                    required
                    disabled={!editingInfo}
                    value={form.lastName}
                    onChange={(e) => setField("lastName", e.target.value)}
                    onBlur={() => markTouched("lastName")}
                    className={`h-9 w-full rounded-md border px-3 text-xs font-medium outline-none transition ${
                      touched.lastName && validation.lastName
                        ? "border-red-300 bg-red-50 focus:border-red-500 focus:bg-white"
                        : "border-[#dddbda] bg-white focus:border-[#0176d3] disabled:bg-[#fafaf9] disabled:text-[#706e6b]"
                    }`}
                  />
                  {touched.lastName && validation.lastName ? <p className="mt-1 text-[11px] text-red-600">{validation.lastName}</p> : null}
                </label>
                
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Email Address</span>
                  <input
                    type="email"
                    required
                    disabled={!editingInfo}
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    onBlur={() => markTouched("email")}
                    className={`h-9 w-full rounded-md border px-3 text-xs font-medium outline-none transition ${
                      touched.email && validation.email
                        ? "border-red-300 bg-red-50 focus:border-red-500 focus:bg-white"
                        : "border-[#dddbda] bg-white focus:border-[#0176d3] disabled:bg-[#fafaf9] disabled:text-[#706e6b]"
                    }`}
                  />
                  {touched.email && validation.email ? <p className="mt-1 text-[11px] text-red-600">{validation.email}</p> : null}
                </label>
              </div>
            </section>

            {/* 2. Company Information Card */}
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2.5 border-b border-[#dddbda] pb-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#032d60]">Organization</h2>
                  <p className="text-[11px] text-[#706e6b]">Your workspace and team details.</p>
                </div>
              </div>

              {!editingInfo ? (
                <div className="flex items-center justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] px-3.5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#dddbda] bg-white">
                      <span className="text-sm font-bold text-[#032d60]">
                        {form.company ? form.company.charAt(0).toUpperCase() : "C"}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#181818]">{form.company || "No company set"}</p>
                      <p className="text-[11px] text-[#706e6b]">Enterprise Account</p>
                    </div>
                  </div>
                  <button type="button" className="rounded-md border border-[#dddbda] bg-white px-3 py-1.5 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]">
                    Manage Org
                  </button>
                </div>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Company Name</span>
                  <input
                    required
                    value={form.company}
                    onChange={(e) => setField("company", e.target.value)}
                    onBlur={() => markTouched("company")}
                    className={`h-9 w-full rounded-md border px-3 text-xs font-medium outline-none transition ${
                      touched.company && validation.company
                        ? "border-red-300 bg-red-50 focus:border-red-500 focus:bg-white"
                        : "border-[#dddbda] bg-white focus:border-[#0176d3]"
                    }`}
                  />
                  {touched.company && validation.company ? <p className="mt-1 text-[11px] text-red-600">{validation.company}</p> : null}
                </label>
              )}
            </section>
          </div>

          {/* RIGHT SIDE (Miscellaneous: Security, Google Integration, Session Controls) */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            
            {/* 3. Security Card */}
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2.5 border-b border-[#dddbda] pb-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-red-50 text-[#c23934]">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#032d60]">Security</h2>
                  <p className="text-[11px] text-[#706e6b]">Keep your account safe.</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Key size={14} className="text-[#706e6b]" />
                      <p className="text-xs font-semibold text-[#181818]">Password</p>
                    </div>
                    {editingInfo && (
                      <button
                        type="button"
                        onClick={() => setShowPasswordSection(!showPasswordSection)}
                        className="text-xs font-semibold text-[#0176d3] hover:underline"
                      >
                        {showPasswordSection ? "Cancel" : "Change"}
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 pl-5 text-[11px] text-[#706e6b]">Last changed 3 months ago</p>

                  {editingInfo && showPasswordSection && (
                    <div className="mt-2.5 space-y-2.5 rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-[#706e6b]">New Password</span>
                        <input
                          type="password"
                          minLength={8}
                          value={form.newPassword}
                          onChange={(e) => setField("newPassword", e.target.value)}
                          onBlur={() => markTouched("newPassword")}
                          className={`h-8 w-full rounded border bg-white px-2.5 text-xs outline-none transition ${
                            touched.newPassword && validation.newPassword
                              ? "border-red-300 focus:border-red-500"
                              : "border-[#dddbda] focus:border-[#0176d3]"
                          }`}
                        />
                        {touched.newPassword && validation.newPassword ? (
                          <p className="mt-1 text-[10px] text-red-600">{validation.newPassword}</p>
                        ) : null}
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-[#706e6b]">Confirm Password</span>
                        <input
                          type="password"
                          minLength={8}
                          value={form.confirmPassword}
                          onChange={(e) => setField("confirmPassword", e.target.value)}
                          onBlur={() => markTouched("confirmPassword")}
                          className={`h-8 w-full rounded border bg-white px-2.5 text-xs outline-none transition ${
                            touched.confirmPassword && validation.confirmPassword
                              ? "border-red-300 focus:border-red-500"
                              : "border-[#dddbda] focus:border-[#0176d3]"
                          }`}
                        />
                        {touched.confirmPassword && validation.confirmPassword ? (
                          <p className="mt-1 text-[10px] text-red-600">{validation.confirmPassword}</p>
                        ) : null}
                      </label>
                    </div>
                  )}
                </div>

                <div className="border-t border-[#dddbda] pt-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Smartphone size={14} className="text-[#706e6b]" />
                      <p className="text-xs font-semibold text-[#181818]">Two-Factor Auth</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2e844a]">
                      <CheckCircle2 size={10} /> Active
                    </span>
                  </div>
                  <p className="mt-0.5 pl-5 text-[11px] text-[#706e6b]">Authenticator app configured</p>
                </div>
              </div>
            </section>

            {/* Google Integration Card */}
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2.5 border-b border-[#dddbda] pb-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-600">
                  <Mail size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#032d60]">Google Integration</h2>
                  <p className="text-[11px] text-[#706e6b]">Manage your connected Gmail account.</p>
                </div>
              </div>

              <div className="space-y-3">
                {googleIntegration.connected ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="col-span-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Connected Account</span>
                        <p className="mt-0.5 truncate font-semibold text-[#181818]">{googleIntegration.gmailAddress}</p>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Connected Since</span>
                        <p className="mt-0.5 font-medium text-[#181818]">
                          {googleIntegration.connectedSince 
                            ? new Date(googleIntegration.connectedSince).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric"
                              })
                            : "21 Jul 2026"}
                        </p>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Status</span>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {googleIntegration.status === "Connected" && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#e6f4ea] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2e844a]">
                              <CheckCircle2 size={10} /> Connected
                            </span>
                          )}
                          {googleIntegration.status === "Expired" && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                              Expired
                            </span>
                          )}
                          {googleIntegration.status === "Disconnected" && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#706e6b]">
                              Disconnected
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {testResult && (
                      <div className={`rounded-md border p-2.5 text-xs ${testResult.success ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
                        {testResult.message}
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={testingConnection}
                          onClick={handleGoogleTestConnection}
                          className="flex-1 cursor-pointer rounded-md border border-[#dddbda] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                        >
                          {testingConnection ? "Testing..." : "Test Connection"}
                        </button>
                        <button
                          type="button"
                          onClick={handleGoogleReconnect}
                          className="flex-1 cursor-pointer rounded-md border border-[#dddbda] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                        >
                          Reconnect
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={disconnecting}
                        onClick={handleGoogleDisconnect}
                        className="w-full cursor-pointer rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-[#c23934] transition hover:bg-red-100"
                      >
                        {disconnecting ? "Disconnecting..." : "Disconnect"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="py-2 text-center">
                    <p className="mb-2.5 text-xs text-[#706e6b]">No Google account connected.</p>
                    <button
                      type="button"
                      onClick={handleGoogleReconnect}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
                    >
                      Connect Gmail
                    </button>
                  </div>
                )}
              </div>
            </section>

            <a href="/platform-integration?provider=instagram" className="block rounded-lg border border-[#dddbda] bg-white p-4 text-sm font-bold text-[#0176d3] hover:underline dark:bg-slate-900">
              Manage Instagram and LinkedIn in Platform Integration →
            </a>
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2.5 border-b border-[#dddbda] pb-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#eef4ff] text-[#0A66C2]">
                  <Link2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#032d60]">LinkedIn Integration</h2>
                  <p className="text-[11px] text-[#706e6b]">Manage your connected LinkedIn account.</p>
                </div>
              </div>

              <div className="space-y-3">
                {linkedinIntegration.connected ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="col-span-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Connected Account</span>
                        <p className="mt-0.5 truncate font-semibold text-[#181818]">
                          {linkedinIntegration.displayName || linkedinIntegration.emailAddress || "LinkedIn Account"}
                        </p>
                        {linkedinIntegration.emailAddress && linkedinIntegration.displayName ? (
                          <p className="truncate text-[11px] text-[#706e6b]">{linkedinIntegration.emailAddress}</p>
                        ) : null}
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Connected Since</span>
                        <p className="mt-0.5 font-medium text-[#181818]">
                          {linkedinIntegration.connectedAt
                            ? new Date(linkedinIntegration.connectedAt).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Status</span>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded bg-[#e6f4ea] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2e844a]">
                            <CheckCircle2 size={10} /> Connected
                          </span>
                        </div>
                      </div>
                    </div>

                    {linkedinResult && (
                      <div className={`rounded-md border p-2.5 text-xs ${linkedinResult.success ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
                        {linkedinResult.message}
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={checkingLinkedin}
                          onClick={handleLinkedinCheckStatus}
                          className="flex-1 cursor-pointer rounded-md border border-[#dddbda] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                        >
                          {checkingLinkedin ? "Checking..." : "Test Connection"}
                        </button>
                        <button
                          type="button"
                          onClick={handleLinkedinConnect}
                          className="flex-1 cursor-pointer rounded-md border border-[#dddbda] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                        >
                          Reconnect
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={disconnectingLinkedin}
                        onClick={handleLinkedinDisconnect}
                        className="w-full cursor-pointer rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-[#c23934] transition hover:bg-red-100"
                      >
                        {disconnectingLinkedin ? "Disconnecting..." : "Disconnect"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5 py-2 text-center">
                    {linkedinResult && (
                      <div className={`rounded-md border p-2.5 text-left text-xs ${linkedinResult.success ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
                        {linkedinResult.message}
                      </div>
                    )}
                    <p className="text-xs text-[#706e6b]">No LinkedIn account connected.</p>
                    <button
                      type="button"
                      onClick={handleLinkedinConnect}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
                    >
                      Connect LinkedIn
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* 4. Session Control & Logout Card */}
            <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <h2 className="mb-2.5 border-b border-[#dddbda] pb-2 text-sm font-bold text-[#032d60]">Session Controls</h2>
              
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="w-full rounded-md border border-[#dddbda] bg-white px-3 py-1.5 text-xs font-semibold text-[#181818] transition hover:bg-[#f3f3f3]"
                >
                  Log out of all devices
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#c23934] transition hover:bg-red-100"
                >
                  <LogOut size={14} />
                  Log Out
                </button>
              </div>
            </section>

          </div>
        </div>
      </form>
    </main>
  );
}
