import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import TemperatureForm from './pages/TemperatureForm';
import OilsForm from './pages/OilsForm';
import GoodsForm from './pages/GoodsForm';
import CleaningForm from './pages/CleaningForm';
import ExternalServicesForm from './pages/ExternalServicesForm';
import TechnicalSheets from './pages/TechnicalSheets';
import Staff from './pages/Staff';
import AdminDashboard from './pages/AdminDashboard'; // <-- NOVO: O seu Painel de Comando
import Settings from './pages/Settings'; // <-- NOVO: A sua Página de Configurações Premium
import AuditLogs from './pages/AuditLogs'; // <-- NOVO: Cofre de Auditoria

// Componente de Segurança: Garante que ninguém acede à App sem Login
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return null;
  if (!currentUser) return <Navigate to="/login" />;
  return <>{children}</>;
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Rota Pública */}
          <Route path="/login" element={<Login />} />
          
          {/* Rotas Privadas (Protegidas pelo Layout e Autenticação) */}
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="temperaturas" element={<TemperatureForm />} />
            <Route path="oleos" element={<OilsForm />} />
            <Route path="mercadorias" element={<GoodsForm />} />
            <Route path="limpezas" element={<CleaningForm />} />
            <Route path="pragas" element={<ExternalServicesForm />} />
            <Route path="fichas" element={<TechnicalSheets />} />
            <Route path="equipa" element={<Staff />} />
            <Route path="configuracoes" element={<Settings />} />
            <Route path="auditoria" element={<AuditLogs />} />
            
            {/* NOVO: A Rota Secreta do CEO */}
            <Route path="admin" element={<AdminDashboard />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}