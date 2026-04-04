import { Outlet, Link, useLocation } from 'react-router-dom';
import { Thermometer, Droplet, Package, ClipboardCheck, ShieldCheck, LayoutDashboard, Menu, Users, LogOut, FileSignature, CheckCircle2, Crown, Loader2, CreditCard, Settings } from 'lucide-react';
import { useState, useEffect } from 'react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function Layout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { logout, currentUser, companyId } = useAuth();
  
  const [companyStatus, setCompanyStatus] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  useEffect(() => {
    if (companyId === 'master_junior') {
      setLoadingStatus(false);
      return;
    }
    if (!companyId) return;

    const unsub = onSnapshot(doc(db, 'companies', companyId), (docSnap) => {
      if (docSnap.exists()) {
        setCompanyStatus(docSnap.data());
      } else {
        setCompanyStatus(null);
      }
      setLoadingStatus(false);
    });
    return () => unsub();
  }, [companyId]);

  const navigation = [
    { name: 'Dashboard', href: '/', icon: LayoutDashboard },
    { name: 'Temperaturas', href: '/temperaturas', icon: Thermometer },
    { name: 'Óleos', href: '/oleos', icon: Droplet },
    { name: 'Mercadorias', href: '/mercadorias', icon: Package },
    { name: 'Higienização', href: '/limpezas', icon: ClipboardCheck },
    { name: 'Docs Externos', href: '/pragas', icon: ShieldCheck },
    { name: 'Fichas Técnicas', href: '/fichas', icon: FileSignature },
    { name: 'Equipa (PINs)', href: '/equipa', icon: Users },
    { name: 'Configurações', href: '/configuracoes', icon: Settings },
  ];

  // Adiciona o Botão de Painel Admin no Menu APENAS se for o CEO (master_junior)
  const navItems = [...navigation];
  if (companyId === 'master_junior') {
    navItems.push({ name: 'Painel Admin', href: '/admin', icon: Crown });
  }

  let isLocked = false;
  if (companyId !== 'master_junior') {
    if (!companyStatus) {
      isLocked = true;
    } else {
      if (companyStatus.status === 'suspended') isLocked = true;
      else if (companyStatus.status === 'trial') {
        if (!companyStatus.trialEndsAt) isLocked = true;
        else isLocked = new Date(companyStatus.trialEndsAt) < new Date();
      }
    }
  }

  if (loadingStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={48} />
      </div>
    );
  }

  // ECRÃ DE BLOQUEIO (PAYWALL)
  if (isLocked) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 py-12 font-sans overflow-y-auto relative">
        <div className="absolute top-4 right-4 sm:top-8 sm:right-8 z-20">
           <button onClick={logout} className="flex items-center gap-2 text-white font-bold bg-white/10 hover:bg-white/20 px-4 py-2.5 rounded-xl border border-white/10 transition-colors shadow-lg">
             <LogOut size={18} /> Sair da Conta
           </button>
        </div>

        <div className="max-w-7xl w-full flex flex-col items-center mt-10">
          <div className="w-20 h-20 bg-amber-400 rounded-3xl flex items-center justify-center mb-6 shadow-2xl shadow-amber-400/20">
            <ShieldCheck size={40} className="text-slate-900" />
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-white mb-4 text-center tracking-tight">O seu acesso expirou</h1>
          <p className="text-slate-400 text-center max-w-xl mb-12 text-lg">Escolha o plano que melhor se adapta ao seu restaurante para continuar a automatizar o seu HACCP.</p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full mb-12">
            <div className="bg-slate-800/80 border border-slate-700 p-6 rounded-3xl flex flex-col shadow-xl">
              <h3 className="text-white font-bold text-lg mb-2">Mensal</h3>
              <div className="flex items-baseline gap-1 mb-6"><span className="text-4xl font-black text-white">19€</span><span className="text-slate-400">/mês</span></div>
              <ul className="space-y-3 mb-8 flex-1 text-slate-300 text-sm">
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-400 shrink-0"/> Registos Ilimitados</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-400 shrink-0"/> Exportação PDF ASAE</li>
              </ul>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 p-6 rounded-3xl flex flex-col shadow-xl">
              <h3 className="text-white font-bold text-lg mb-2">Trimestral</h3>
              <div className="flex items-baseline gap-1 mb-6"><span className="text-4xl font-black text-white">57€</span><span className="text-slate-400">/trim</span></div>
              <ul className="space-y-3 mb-8 flex-1 text-slate-300 text-sm">
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-400 shrink-0"/> Registos Ilimitados</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-400 shrink-0"/> Exportação PDF ASAE</li>
              </ul>
            </div>
            <div className="bg-white p-6 rounded-3xl flex flex-col relative ring-4 ring-blue-500 shadow-2xl transform lg:-translate-y-4">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-widest">O Mais Escolhido</div>
              <h3 className="text-slate-900 font-bold text-lg mb-2 mt-2">Anual</h3>
              <div className="flex items-baseline gap-1 mb-2"><span className="text-4xl font-black text-blue-600">190€</span><span className="text-slate-500">/ano</span></div>
              <div className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-1 rounded mb-4 w-max">Oferta de 2 Meses</div>
              <ul className="space-y-3 mb-8 flex-1 text-slate-700 text-sm">
                <li className="flex gap-3 font-bold text-slate-900"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Suporte Prioritário VIP</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Registos Ilimitados</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Exportação PDF ASAE</li>
              </ul>
            </div>
            <div className="bg-slate-900 border border-amber-400/30 p-6 rounded-3xl flex flex-col shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-bl-full"></div>
              <h3 className="text-amber-400 font-bold text-lg mb-2 flex items-center gap-2 relative z-10"><Crown size={18}/> Vitalício</h3>
              <div className="flex items-baseline gap-1 mb-6 relative z-10"><span className="text-4xl font-black text-white">699€</span><span className="text-slate-400">/único</span></div>
              <ul className="space-y-3 mb-8 flex-1 text-slate-300 text-sm relative z-10">
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Paga apenas uma vez</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Atualizações Futuras</li>
                <li className="flex gap-3"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Sem Mensalidades</li>
              </ul>
            </div>
          </div>

          <div className="w-full max-w-3xl bg-white/5 border border-white/10 p-8 sm:p-10 rounded-[2.5rem] text-white relative overflow-hidden">
            <div className="absolute top-0 left-0 w-2 bg-amber-400 h-full"></div>
            <h3 className="text-xl font-bold text-amber-400 mb-6 flex items-center gap-3"><CreditCard /> Como ativar a sua conta Premium:</h3>
            <ol className="space-y-4 text-slate-300 text-lg">
              <li className="flex gap-3"><span className="font-black text-slate-500">1.</span> <span>Efetue o pagamento por <strong>MBWay</strong> para o número: <strong className="bg-white/10 px-4 py-1.5 rounded-lg border border-white/10 ml-2 tracking-widest text-white">964 634 672</strong></span></li>
              <li className="flex gap-3"><span className="font-black text-slate-500">2.</span> <span>Envie o comprovativo pelo WhatsApp indicando o seu email: <strong className="bg-slate-800 border border-slate-700 px-2 py-1 rounded text-white">{currentUser?.email}</strong></span></li>
              <li className="flex gap-3"><span className="font-black text-slate-500">3.</span> <span>A sua conta será desbloqueada em poucos minutos!</span></li>
            </ol>
          </div>
          
          <p className="mt-12 text-slate-500 font-bold text-xs tracking-widest uppercase text-center pb-8">Sistema desenvolvido por JuniorDev - Todos os direitos reservados.</p>
        </div>
      </div>
    );
  }

  // APLICAÇÃO NORMAL
  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white">
        <div className="p-4 text-xl font-bold border-b border-slate-800 flex items-center gap-2">
          <ClipboardCheck className="text-blue-400" />
          HACCP Digital
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.pathname === item.href;
            return (
              <Link
                key={item.name}
                to={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md transition-colors",
                  isActive ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                )}
              >
                <item.icon size={20} />
                {item.name}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 text-sm text-slate-400 flex flex-col gap-3">
          <div>
            <p className="font-medium text-slate-300">Gerência</p>
            <p className="text-xs truncate">{currentUser?.email}</p>
          </div>
          <button 
            onClick={logout}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
          >
            <LogOut size={16} /> Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="md:hidden bg-slate-900 text-white p-4 flex justify-between items-center shrink-0">
          <div className="font-bold flex items-center gap-2">
            <ClipboardCheck className="text-blue-400" />
            HACCP Digital
          </div>
          <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
            <Menu size={24} />
          </button>
        </header>

        {isMobileMenuOpen && (
          <nav className="md:hidden bg-slate-800 text-white p-2 space-y-1 shrink-0">
            {navItems.map((item) => (
              <Link
                key={item.name}
                to={item.href}
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-3 rounded-md hover:bg-slate-700"
              >
                <item.icon size={20} />
                {item.name}
              </Link>
            ))}
            <button 
              onClick={logout}
              className="flex items-center gap-3 px-3 py-3 rounded-md hover:bg-slate-700 w-full text-left text-red-400"
            >
              <LogOut size={20} /> Sair
            </button>
          </nav>
        )}

        <main className="flex-1 p-4 md:p-8 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}