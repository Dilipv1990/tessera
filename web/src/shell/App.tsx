import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { FormView } from '../metadata-ui/FormView.tsx';
import { ListView } from '../metadata-ui/ListView.tsx';
import { AuthProvider, useAuth } from './auth.tsx';
import { Layout } from './Layout.tsx';
import { Login } from './Login.tsx';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="muted pad">Loading…</p>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <>{children}</>;
}

function Home() {
  return (
    <section className="page">
      <h1>Welcome to Tessera</h1>
      <p className="muted">Pick an entity in the sidebar. Every screen here is generated from metadata.</p>
    </section>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/app"
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Home />} />
          <Route path=":entity" element={<ListView />} />
          <Route path=":entity/new" element={<FormView key="new" />} />
          {/* Distinct keys: going from /new to the saved record must remount the form. */}
          <Route path=":entity/:id" element={<FormView key="edit" />} />
        </Route>
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </AuthProvider>
  );
}
