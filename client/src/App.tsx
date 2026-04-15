import { Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "./store/auth";
import Layout from "./components/Layout";
import DevTools from "./components/DevTools";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Cameras from "./pages/Cameras";
import Captures from "./pages/Captures";
import Finder from "./pages/Finder";
import Records from "./pages/Records";
import Users from "./pages/Users";
import Settings from "./pages/Settings";

function App() {
  const { token } = useAuthStore();
  const isDev = import.meta.env.DEV;

  if (!token) {
    return (
      <>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        {isDev && <DevTools />}
      </>
    );
  }

  return (
    <>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/finder" element={<Finder />} />
          <Route path="/cameras" element={<Cameras />} />
          <Route path="/captures" element={<Captures />} />
          <Route path="/records" element={<Records />} />
          <Route path="/users" element={<Users />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      {isDev && <DevTools />}
    </>
  );
}

export default App;
