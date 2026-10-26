import { Outlet, Link, useLocation } from 'react-router-dom';
import { Thermometer, Droplet, Package, ClipboardCheck, ShieldCheck, LayoutDashboard, Menu, Users, LogOut, FileSignature, Crown, Loader2, CreditCard, Settings, Wifi, WifiOff, X, ShieldAlert } from 'lucide-react';
import { useState, useEffect } from 'react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore'; 
import { db } from '../lib/firebase';
import UpgradeModal from './UpgradeModal';

export default function Layout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false); // NOVO: Estado para abrir os planos

  const location = useLocation();
  const { logout, currentUser, companyId } = useAuth();
  
  const [companyStatus, setCompanyStatus] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Estado para monitorizar a ligação (Nativo do Navegador)
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // 1. SENSOR DE INTERNET E ESTADO DA CONTA
  useEffect(() => {
    // SENSOR DE LIGAÇÃO NATIVO (Não gasta leituras do Firebase)
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (companyId === 'master_junior') {
      setLoadingStatus(false);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
    
    if (!companyId) {
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const unsubStatus = onSnapshot(doc(db, 'companies', companyId), (docSnap) => {
      if (docSnap.exists()) {
        const newData = docSnap.data();
        setCompanyStatus((prev: any) => {
          if (
            prev &&
            prev.status === newData.status &&
            prev.trialEndsAt === newData.trialEndsAt &&
            prev.companyName === newData.companyName &&
            prev.plan === newData.plan
          ) {
            return prev;
          }
          return newData;
        });
      } else {
        setCompanyStatus(null);
      }
      setLoadingStatus(false);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubStatus();
    };
  }, [companyId]);

  // 2. MOTOR INVISÍVEL DE BATIMENTO CARDÍACO OTIMIZADO (ONLINE / VISÍVEL)
  useEffect(() => {
    if (!companyId || companyId === 'master_junior') return;

    let lastSent = 0;
    const HEARTBEAT_MS = 300000; // 5 minutos

    const sendHeartbeat = async () => {
      if (!navigator.onLine || document.visibilityState !== 'visible') return;
      const nowMs = Date.now();
      if (nowMs - lastSent < 60000) return; // Evita pulsos duplicados em menos de 1 min
      lastSent = nowMs;
      try {
        await updateDoc(doc(db, 'companies', companyId), {
          lastActiveAt: new Date().toISOString()
        });
      } catch (error) {
        console.error("Erro a enviar batimento cardíaco:", error);
      }
    };

    sendHeartbeat();

    const heartbeatInterval = setInterval(sendHeartbeat, HEARTBEAT_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSent >= HEARTBEAT_MS) {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(heartbeatInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [companyId]);

  const navigation = [
    { name: 'Dashboard', href: '/', icon: LayoutDashboard },
    { name: 'Temperaturas', href: '/temperaturas', icon: Thermometer },
    { name: 'Óleos de Fritura', href: '/oleos', icon: Droplet },
    { name: 'Mercadorias', href: '/mercadorias', icon: Package },
    { name: 'Limpezas', href: '/limpezas', icon: ClipboardCheck },
    { name: 'Serviços Externos', href: '/pragas', icon: ShieldCheck },
    { name: 'Fichas Técnicas', href: '/fichas', icon: FileSignature },
    { name: 'Equipa', href: '/equipa', icon: Users },
    { name: 'Definições', href: '/configuracoes', icon: Settings },
    { name: 'Auditoria ASAE', href: '/auditoria', icon: ShieldAlert },
  ];

  // Adiciona o Painel Admin apenas se for o Boss
  const navItems = companyId === 'master_junior' 
    ? [...navigation, { name: 'Painel CEO', href: '/admin', icon: Crown }]
    : navigation;

  const isExpired = companyStatus?.status === 'suspended' || 
    (companyStatus?.status === 'trial' && companyStatus?.trialEndsAt && new Date(companyStatus.trialEndsAt) < new Date());

  if (loadingStatus) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="animate-spin text-blue-500 mx-auto" size={48} />
          <p className="text-slate-400 font-bold tracking-widest animate-pulse">A LIGAR AO SISTEMA...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        userEmail={currentUser?.email}
      />

      {/* SIDEBAR DESKTOP */}
      <aside className="hidden md:flex md:w-72 md:flex-col fixed inset-y-0 z-50">
        <div className="flex flex-col flex-grow bg-slate-900 overflow-y-auto border-r border-slate-800">
          <div className="flex items-center gap-3 px-6 py-8">
            <div className="bg-blue-600 p-2 rounded-xl shadow-lg shadow-blue-600/20">
              <ClipboardCheck className="text-white" size={28} />
            </div>
            <span className="text-xl font-black text-white tracking-tight">HACCP <span className="text-blue-500">Digital</span></span>
          </div>

          {/* INDICADOR DE STATUS PREMIUM NA SIDEBAR */}
          <div className="px-6 mb-6">
            <div className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-2xl border transition-all duration-500",
              isOnline 
                ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.05)]" 
                : "bg-orange-500/10 border-orange-500/30 text-orange-400 animate-pulse"
            )}>
              <div className="relative flex h-2 w-2">
                <span className={cn(
                  "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
                  isOnline ? "bg-emerald-400" : "bg-orange-400"
                )}></span>
                <span className={cn(
                  "relative inline-flex rounded-full h-2 w-2",
                  isOnline ? "bg-emerald-500" : "bg-orange-500"
                )}></span>
              </div>
              <span className="text-[11px] font-black uppercase tracking-widest">
                {isOnline ? 'Sincronizado' : 'Modo Offline'}
              </span>
              {isOnline ? <Wifi size={14} className="ml-auto opacity-50" /> : <WifiOff size={14} className="ml-auto" />}
            </div>
          </div>

          <nav className="flex-1 px-4 space-y-1.5">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 text-sm font-bold rounded-xl transition-all group",
                    isActive
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20 translate-x-1"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  )}
                >
                  <item.icon size={20} className={cn(isActive ? "text-white" : "group-hover:text-blue-400 transition-colors")} />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          <div className="p-4 mt-auto border-t border-slate-800 bg-slate-950/50">
            <div className="flex items-center gap-3 px-2 py-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-white font-bold">
                {currentUser?.email?.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-white truncate">{currentUser?.email}</p>
                <p className="text-[10px] text-slate-500 font-bold truncate">Empresa: {companyId}</p>
              </div>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-3 w-full px-4 py-3 text-sm font-bold text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
            >
              <LogOut size={20} /> Terminar Sessão
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE HEADER */}
      <div className="flex-1 flex flex-col md:pl-72 min-h-screen">
        <header className="md:hidden bg-slate-900 text-white p-4 flex justify-between items-center sticky top-0 z-[60] border-b border-slate-800 shadow-xl">
          <div className="font-black flex items-center gap-2">
            <ClipboardCheck className="text-blue-500" size={24} />
            HACCP <span className="text-blue-500">Digital</span>
          </div>
          
          <div className="flex items-center gap-4">
            {/* INDICADOR STATUS MOBILE */}
            <div className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-tighter",
              isOnline ? "border-emerald-500/30 text-emerald-400" : "border-orange-500/50 text-orange-400 animate-pulse"
            )}>
              <span className={cn("h-1.5 w-1.5 rounded-full", isOnline ? "bg-emerald-500" : "bg-orange-500")}></span>
              {isOnline ? 'Online' : 'Offline'}
            </div>

            <button 
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Menu size={28} />
            </button>
          </div>
        </header>

        {/* MOBILE NAV */}
        {isMobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-[100] bg-slate-950 animate-in fade-in duration-300">
            <div className="flex flex-col h-full">
              <div className="flex justify-between items-center p-6 border-b border-slate-800">
                <span className="text-xl font-black text-white">Menu Principal</span>
                <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 text-slate-400 hover:text-white"><X size={32}/></button>
              </div>
              <nav className="flex-1 overflow-y-auto p-4 space-y-2">
                {navItems.map((item) => (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-4 px-6 py-5 rounded-2xl text-lg font-bold transition-all",
                      location.pathname === item.href ? "bg-blue-600 text-white shadow-xl shadow-blue-600/20" : "text-slate-400 hover:bg-slate-900"
                    )}
                  >
                    <item.icon size={24} />
                    {item.name}
                  </Link>
                ))}
              </nav>
              <div className="p-6 border-t border-slate-800">
                <button onClick={logout} className="flex items-center gap-4 w-full px-6 py-5 rounded-2xl text-lg font-bold text-red-400 bg-red-500/5 transition-all"><LogOut size={24}/> Sair da Conta</button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 overflow-y-auto bg-[#f8fafc]">
          {isExpired && companyId !== 'master_junior' && (
            <div className="max-w-5xl mx-auto mb-8 animate-in slide-in-from-top-4 duration-500 relative z-10">
              <div className="bg-gradient-to-r from-red-600 to-red-700 p-6 rounded-[2rem] shadow-2xl shadow-red-600/20 flex flex-col md:flex-row items-center justify-between gap-6 border border-red-500/30">
                <div className="flex items-center gap-5">
                  <div className="bg-white/20 p-4 rounded-2xl text-white shadow-inner">
                    <CreditCard size={32} />
                  </div>
                  <div className="text-center md:text-left">
                    <h2 className="text-white text-2xl font-black tracking-tight uppercase">Pagamento em Atraso</h2>
                    <p className="text-red-100 font-medium opacity-90 mt-1">A sua subscrição expirou. O acesso às funções de registo e PDFs foi bloqueado.</p>
                  </div>
                </div>
                {/* AQUI ESTÁ A MAGIA: O BOTÃO AGORA CHAMA O MODAL EM VEZ DE IR PARA AS DEFINIÇÕES */}
                <button onClick={() => setShowUpgradeModal(true)} className="bg-white text-red-600 hover:bg-red-50 px-8 py-4 rounded-2xl font-black shadow-lg transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2 whitespace-nowrap">
                  REATIVAR CONTA <ShieldCheck size={20}/>
                </button>
              </div>
            </div>
          )}

          <div className={cn("transition-all duration-500", isExpired && companyId !== 'master_junior' ? "opacity-50 grayscale" : "opacity-100")}>
            {isExpired && companyId !== 'master_junior' ? (
              <div className="h-[60vh] flex flex-col items-center justify-center bg-slate-200/50 rounded-[2rem] border-2 border-dashed border-slate-300 p-8 text-center animate-in fade-in duration-700 pointer-events-none">
                <ShieldAlert size={80} className="text-slate-400 mb-6" />
                <h3 className="text-3xl font-black text-slate-700 mb-3 tracking-tight">Sistema Bloqueado</h3>
                <p className="text-slate-500 font-medium max-w-lg text-lg">
                  A sua subscrição encontra-se inativa. Utilize o botão acima para verificar os planos e voltar a ter acesso a todos os registos e funcionalidades HACCP.
                </p>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}