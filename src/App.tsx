import { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import TemperatureForm from './pages/TemperatureForm';
import OilsForm from './pages/OilsForm';
import GoodsForm from './pages/GoodsForm';
import CleaningForm from './pages/CleaningForm';
import ExternalServicesForm from './pages/ExternalServicesForm';
import TechnicalSheets from './pages/TechnicalSheets'; // <-- NOVA PÁGINA AQUI
import Login from './pages/Login';
import Staff from './pages/Staff';
import { AuthProvider, useAuth } from './contexts/AuthContext';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { currentUser } = useAuth();
  if (!currentUser) return <Navigate to="/login" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="temperaturas" element={<TemperatureForm />} />
            <Route path="oleos" element={<OilsForm />} />
            <Route path="mercadorias" element={<GoodsForm />} />
            <Route path="limpezas" element={<CleaningForm />} />
            <Route path="pragas" element={<ExternalServicesForm />} />
            <Route path="fichas" element={<TechnicalSheets />} /> {/* <-- NOVA ROTA AQUI */}
            <Route path="equipa" element={<Staff />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}