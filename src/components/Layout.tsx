import { Outlet, Link, useLocation } from 'react-router-dom';
import { Thermometer, Droplet, Package, ClipboardCheck, ShieldCheck, LayoutDashboard, Menu, Users, LogOut, FileSignature } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';

export default function Layout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { logout, currentUser } = useAuth();

  const navigation = [
    { name: 'Dashboard', href: '/', icon: LayoutDashboard },
    { name: 'Temperaturas', href: '/temperaturas', icon: Thermometer },
    { name: 'Óleos', href: '/oleos', icon: Droplet },
    { name: 'Mercadorias', href: '/mercadorias', icon: Package },
    { name: 'Higienização', href: '/limpezas', icon: ClipboardCheck },
    { name: 'Docs Externos', href: '/pragas', icon: ShieldCheck },
    { name: 'Fichas Técnicas', href: '/fichas', icon: FileSignature }, // <-- NOVO BOTÃO NO MENU
    { name: 'Equipa (PINs)', href: '/equipa', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white">
        <div className="p-4 text-xl font-bold border-b border-slate-800 flex items-center gap-2">
          <ClipboardCheck className="text-blue-400" />
          HACCP Digital
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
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
            {navigation.map((item) => (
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