import { useState, useEffect, useCallback } from 'react';

const SYSTEM_MODULE_KEYS = [
  "dashboard",
  "leads",
  "followups",
  "quotations",
  "products",
  "customers",
  "projects",
  "amc",
  "terms",
  "accounts",
  "roles",
  "templates",
  "tally",
  "feedback",
  "billing",
  "audit_logs",
];

// Shared in-flight promise + short TTL cache so concurrent callers don't duplicate /auth/me/
const AUTH_CACHE_TTL_MS = 15000;
let cachedAuthKey = null;
let cachedUserData = null;
let cachedAt = 0;
let inFlightPromise = null;
let inFlightKey = null;

export function clearAuthCache() {
  cachedAuthKey = null;
  cachedUserData = null;
  cachedAt = 0;
  inFlightPromise = null;
  inFlightKey = null;
}

if (typeof window !== "undefined") {
  window.addEventListener("authChange", clearAuthCache);
}

export function fetchCurrentUser(baseApi, { force = false } = {}) {
  const token = localStorage.getItem("access") || localStorage.getItem("token");
  if (!token) {
    clearAuthCache();
    return Promise.resolve(null);
  }

  const key = `${baseApi}::${token}`;
  const now = Date.now();

  if (!force && cachedAuthKey === key && cachedUserData && now - cachedAt < AUTH_CACHE_TTL_MS) {
    return Promise.resolve(cachedUserData);
  }

  if (!force && inFlightPromise && inFlightKey === key) {
    return inFlightPromise;
  }

  inFlightKey = key;
  inFlightPromise = fetch(`${baseApi}/auth/me/`, {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((res) => {
      if (!res.ok) throw new Error("Unauthorized");
      return res.json();
    })
    .then((data) => {
      cachedAuthKey = key;
      cachedUserData = data;
      cachedAt = Date.now();
      return data;
    })
    .catch((err) => {
      if (cachedAuthKey === key) {
        clearAuthCache();
      }
      throw err;
    })
    .finally(() => {
      if (inFlightKey === key) {
        inFlightPromise = null;
        inFlightKey = null;
      }
    });

  return inFlightPromise;
}

function getDefaultPermissionsForRole(roleName) {
  const norm = (roleName || "").toLowerCase();
  const matrix = {};

  SYSTEM_MODULE_KEYS.forEach((key) => {
    if (norm === "admin" || norm === "superuser") {
      matrix[key] = { view: true, create: true, edit: true, delete: true };
    } else {
      const isSystemAdminMod = key === "accounts" || key === "roles" || key === "audit_logs";
      matrix[key] = { view: !isSystemAdminMod, create: false, edit: false, delete: false };
    }
  });

  return matrix;
}

export function useUserRole(baseApi) {
  const token = typeof window !== "undefined" ? (localStorage.getItem("access") || localStorage.getItem("token")) : null;
  const cacheKey = token ? `${baseApi}::${token}` : null;
  const hasFreshCache = Boolean(
    cacheKey &&
    cachedAuthKey === cacheKey &&
    cachedUserData &&
    Date.now() - cachedAt < AUTH_CACHE_TTL_MS
  );

  const [userInfo, setUserInfo] = useState(() => (hasFreshCache ? cachedUserData : null));
  const [isLoading, setIsLoading] = useState(() => Boolean(token && !hasFreshCache));
  const [trigger, setTrigger] = useState(0);

  useEffect(() => {
    const handleAuthChange = () => {
      clearAuthCache();
      setTrigger((prev) => prev + 1);
    };
    window.addEventListener("authChange", handleAuthChange);
    return () => {
      window.removeEventListener("authChange", handleAuthChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const currentToken = localStorage.getItem("access") || localStorage.getItem("token");
    if (!currentToken) {
      setUserInfo(null);
      setIsLoading(false);
      return;
    }

    setIsLoading((prev) => (cachedAuthKey === `${baseApi}::${currentToken}` && cachedUserData && Date.now() - cachedAt < AUTH_CACHE_TTL_MS ? false : prev || true));
    fetchCurrentUser(baseApi)
      .then((data) => {
        if (active) setUserInfo(data);
      })
      .catch((err) => {
        console.error("Failed to fetch user profile:", err);
        if (active) setUserInfo(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [baseApi, trigger]);

  const userRole = userInfo?.role || (userInfo?.is_superuser ? { id: 1, name: "admin" } : null);

  const hasPermission = useCallback((moduleKey, action = "view") => {
    if (!userInfo) return false;

    const roleName = userRole?.name?.toLowerCase() || "";

    // Superuser or Admin role gets full access to all features and modules
    if (userInfo.is_superuser || roleName === "admin" || roleName === "superuser") {
      return true;
    }

    // 1. DYNAMIC CHECK FROM DB ROLE PERMISSIONS OBJECT
    if (userRole?.permissions && typeof userRole.permissions === 'object' && Object.keys(userRole.permissions).length > 0) {
      const modPerms = userRole.permissions[moduleKey];
      if (modPerms !== undefined && modPerms !== null) {
        return Boolean(modPerms[action]);
      }
    }

    // 2. DYNAMIC CHECK FROM LOCAL STORAGE CACHE (KEYED BY ROLE NAME)
    if (roleName) {
      const savedStr = localStorage.getItem(`crm_role_permissions_${roleName}`);
      if (savedStr) {
        try {
          const matrix = JSON.parse(savedStr);
          if (matrix && matrix[moduleKey] !== undefined) {
            return Boolean(matrix[moduleKey][action]);
          }
        } catch (e) {
          console.error("Error parsing role matrix cache:", e);
        }
      }
    }

    // 3. Fallback defaults if not yet configured in DB or LocalStorage
    const defaultMatrix = getDefaultPermissionsForRole(roleName);
    if (defaultMatrix && defaultMatrix[moduleKey] !== undefined) {
      return Boolean(defaultMatrix[moduleKey][action]);
    }

    return false;
  }, [userInfo, userRole]);

  return { userRole, userInfo, isLoading, hasPermission };
}
