import React, { useState, useEffect, lazy, Suspense } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  Navigate,
} from "react-router-dom";

import Login from "./components/Login";
import { useUserRole } from "./hooks/useAuth";

const Sidebar = lazy(() => import("./components/Sidebar"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Register = lazy(() => import("./components/Register"));
const ProfileSection = lazy(() => import("./components/ProfileSection"));
const ForgotPassword = lazy(() => import("./components/ForgotPassword"));
const ResetPasswordConfirm = lazy(() => import("./components/ResetPasswordConfirm"));
const Accounts = lazy(() => import("./pages/Accounts"));
const Customer = lazy(() => import("./pages/Customer"));
const Lead = lazy(() => import("./pages/Lead"));
const Quotation = lazy(() => import("./pages/Quotation"));
const Project = lazy(() => import("./pages/Project"));
const AMC = lazy(() => import("./pages/AMC"));

const ProductList = lazy(() => import('./components/products/ProductList'));
const ProductForm = lazy(() => import('./components/products/ProductForm'));
const CategoryList = lazy(() => import('./components/products/CategoryList'));
const FollowUp = lazy(() => import("./components/lead/FollowUp"));
const TermsCategoriesList = lazy(() => import("./components/terms_conditions/TermsCategoriesList"));
const TermsCategoryForm = lazy(() => import("./components/terms_conditions/TermsCategoryForm"));
const TermsForm = lazy(() => import("./components/terms_conditions/TermsForm"));

const RolesPage = lazy(() => import("./pages/RolesPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const TemplatesPage = lazy(() => import("./pages/TemplatesPage"));
const TallyIntegrationPage = lazy(() => import("./pages/TallyIntegrationPage"));
const BillingDetailsList = lazy(() => import("./components/billing/BillingDetailsList"));
const BillingDetailsForm = lazy(() => import("./components/billing/BillingDetailsForm"));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage"));
const Feedback = lazy(() => import("./pages/Feedback"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[300px] w-full text-slate-500 font-sans text-sm">
      <div className="flex items-center gap-2.5">
        <span className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span>Loading...</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const token = localStorage.getItem("access");
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function ModuleProtectedRoute({ module, action = "view", children }) {
  const token = localStorage.getItem("access");
  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const baseApi = import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";
  const { isLoading, hasPermission } = useUserRole(baseApi);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-500 font-sans text-sm">
        Verifying permissions...
      </div>
    );
  }

  if (!hasPermission(module, action)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function AppRoutes() {
  const location = useLocation();
  const [, setAuthTick] = useState(0);

  useEffect(() => {
    const handleAuthChange = () => setAuthTick((t) => t + 1);
    window.addEventListener("authChange", handleAuthChange);
    return () => window.removeEventListener("authChange", handleAuthChange);
  }, []);

  const noNavPaths = ["/login", "/register", "/forgot-password"];
  const isLoggedIn = !!localStorage.getItem("access");

  const hideLayout =
    !isLoggedIn ||
    noNavPaths.includes(location.pathname) ||
    location.pathname.startsWith("/password-reset-confirm/");

  const renderRoutes = () => (
    <Routes>
      <Route
        path="/"
        element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Login />}
      />
      <Route path="/register" element={<Register />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfileSection />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/password-reset-confirm/:uid/:token" element={<ResetPasswordConfirm />} />

      {/* Dynamic Role-Protected Routes */}
      <Route
        path="/accounts"
        element={
          <ModuleProtectedRoute module="accounts">
            <Accounts />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/roles"
        element={
          <ModuleProtectedRoute module="roles">
            <RolesPage />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/audit-logs"
        element={
          <ModuleProtectedRoute module="audit_logs">
            <AuditLogsPage />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/customer"
        element={
          <ModuleProtectedRoute module="customers">
            <Customer />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/projects"
        element={
          <ModuleProtectedRoute module="projects">
            <Project />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/amc"
        element={
          <ModuleProtectedRoute module="amc">
            <AMC />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/leads"
        element={
          <ModuleProtectedRoute module="leads">
            <Lead />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/quotations"
        element={
          <ModuleProtectedRoute module="quotations">
            <Quotation />
          </ModuleProtectedRoute>
        }
      />
      <Route path="/quotation" element={<Navigate to="/quotations" replace />} />

      {/* Product Routes */}
      <Route
        path="/products"
        element={
          <ModuleProtectedRoute module="products">
            <ProductList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/products/add"
        element={
          <ModuleProtectedRoute module="products" action="create">
            <ProductForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/products/edit/:id"
        element={
          <ModuleProtectedRoute module="products" action="edit">
            <ProductForm />
          </ModuleProtectedRoute>
        }
      />

      {/* Category Routes */}
      <Route
        path="/categories"
        element={
          <ModuleProtectedRoute module="products">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/categories/add"
        element={
          <ModuleProtectedRoute module="products" action="create">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/categories/edit/:id"
        element={
          <ModuleProtectedRoute module="products" action="edit">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />

      {/* Follow-up Routes */}
      <Route
        path="/follow-up"
        element={
          <ModuleProtectedRoute module="followups">
            <FollowUp />
          </ModuleProtectedRoute>
        }
      />

      {/* Terms Routes */}
      <Route
        path="/terms"
        element={
          <ModuleProtectedRoute module="terms">
            <TermsCategoriesList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/add-category"
        element={
          <ModuleProtectedRoute module="terms" action="create">
            <TermsCategoryForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/edit-category/:id"
        element={
          <ModuleProtectedRoute module="terms" action="edit">
            <TermsCategoryForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/add-term"
        element={
          <ModuleProtectedRoute module="terms" action="create">
            <TermsForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/edit-term/:id"
        element={
          <ModuleProtectedRoute module="terms" action="edit">
            <TermsForm />
          </ModuleProtectedRoute>
        }
      />

      {/* Message Templates Routes */}
      <Route
        path="/message-templates"
        element={
          <ModuleProtectedRoute module="templates">
            <TemplatesPage />
          </ModuleProtectedRoute>
        }
      />
      <Route path="/templates" element={<Navigate to="/message-templates" replace />} />

      {/* Tally Integration Route */}
      <Route
        path="/tally-integration"
        element={
          <ModuleProtectedRoute module="tally">
            <TallyIntegrationPage />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/tally"
        element={<Navigate to="/tally-integration" replace />}
      />

      {/* Customer Feedback Routes */}
      <Route
        path="/feedback"
        element={
          <ModuleProtectedRoute module="feedback">
            <Feedback />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/feedback/add"
        element={
          <ModuleProtectedRoute module="feedback" action="create">
            <Feedback initialModalMode="add" />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/feedback/edit/:id"
        element={
          <ModuleProtectedRoute module="feedback" action="edit">
            <Feedback initialModalMode="edit" />
          </ModuleProtectedRoute>
        }
      />

      {/* Billing Details Master Routes */}
      <Route
        path="/billing-details"
        element={
          <ModuleProtectedRoute module="billing">
            <BillingDetailsList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/billing-details/add"
        element={
          <ModuleProtectedRoute module="billing" action="create">
            <BillingDetailsForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/billing-details/edit/:id"
        element={
          <ModuleProtectedRoute module="billing" action="edit">
            <BillingDetailsForm />
          </ModuleProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );

  if (hideLayout) {
    return (
      <div className="min-h-screen w-screen flex items-center justify-center bg-slate-50 font-sans antialiased">
        <Suspense fallback={<PageLoader />}>
          {renderRoutes()}
        </Suspense>
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <Sidebar>
        <Suspense fallback={<PageLoader />}>
          {renderRoutes()}
        </Suspense>
      </Sidebar>
    </Suspense>
  );
}

export default function App() {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}