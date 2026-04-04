import { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Shield, Crown, Ban, Clock, Search, X, Loader2, AlertTriangle, Building, Mail, Calendar, Star, Users, CalendarPlus, MoreVertical, CalendarDays } from 'lucide-react';

interface CompanyData {
  id: string;
  companyName?: string;
  email?: string;
  status: 'trial' | 'active' | 'suspended';
  trialEndsAt?: string;
  createdAt?: string;
}

export default function AdminDashboard() {
  const { companyId } = useAuth();
  const [companies, setCompanies] = useState<CompanyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCompany, setSelectedCompany] = useState<CompanyData | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'companies'));
      const data: CompanyData[] = [];
      snap.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() } as CompanyData);
      });
      setCompanies(data.filter(c => c.email !== 'geral@restauranteojunior.pt'));
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (companyId === 'master_junior') {
      fetchCompanies();
    }
  }, [companyId]);

  if (companyId !== 'master_junior') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <div className="bg-red-500/10 border border-red-500 text-red-500 p-8 rounded-3xl flex flex-col items-center text-center shadow-[0_0_50px_rgba(239,68,68,0.2)]">
          <Shield size={80} className="mb-4 animate-pulse" />
          <h1 className="text-3xl font-extrabold mb-2">Acesso Negado</h1>
          <p className="text-lg">Esta área é um cofre restrito à Administração (CEO).</p>
        </div>
      </div>
    );
  }

  const handleUpdateStatus = async (id: string, newStatus: 'trial' | 'active' | 'suspended', newDate?: string) => {
    setActionLoading(true);
    try {
      const payload: any = { status: newStatus };
      if (newDate) payload.trialEndsAt = newDate;
      
      await updateDoc(doc(db, 'companies', id), payload);
      
      setCompanies(prev => prev.map(c => c.id === id ? { ...c, ...payload } : c));
      setSelectedCompany(null);
    } catch (err) {
      alert("Erro ao atualizar o cliente na base de dados.");
    } finally {
      setActionLoading(false);
    }
  };

  const addDaysToTrial = (days: number) => {
    if (!selectedCompany) return;
    
    let baseDate = new Date();
    if (selectedCompany.status === 'trial' && selectedCompany.trialEndsAt) {
      const currentEnd = new Date(selectedCompany.trialEndsAt);
      if (currentEnd > baseDate) {
        baseDate = currentEnd;
      }
    }
    
    baseDate.setDate(baseDate.getDate() + days);
    handleUpdateStatus(selectedCompany.id, 'trial', baseDate.toISOString());
  };

  const filteredCompanies = companies.filter(c => 
    (c.companyName?.toLowerCase() || '').includes(searchTerm.toLowerCase()) || 
    (c.email?.toLowerCase() || '').includes(searchTerm.toLowerCase())
  );

  const activeCount = companies.filter(c => c.status === 'active').length;
  const trialCount = companies.filter(c => c.status === 'trial').length;
  const blockedCount = companies.filter(c => c.status === 'suspended').length;

  return (
    <div className="min-h-screen bg-slate-950 p-4 sm:p-8 font-sans text-slate-200">
      
      {selectedCompany && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in zoom-in-95">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl shadow-[0_0_60px_rgba(0,0,0,0.5)] max-w-xl w-full p-8 relative overflow-hidden">
            <button onClick={() => setSelectedCompany(null)} className="absolute top-6 right-6 text-slate-400 hover:text-white transition-colors bg-slate-800 p-2 rounded-full"><X size={20} /></button>
            
            <div className="flex items-center gap-4 mb-6 border-b border-slate-800 pb-6">
              <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700 text-amber-400">
                <Building size={32} />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{selectedCompany.companyName || 'Restaurante Sem Nome'}</h2>
                <p className="text-slate-400 flex items-center gap-2 mt-1"><Mail size={14}/> {selectedCompany.email}</p>
              </div>
            </div>

            <div className="mb-8 bg-slate-950 p-5 rounded-2xl border border-slate-800">
              <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">Estado Atual da Conta</h3>
              <div className="flex items-center gap-3">
                {selectedCompany.status === 'active' && <span className="bg-emerald-500/20 text-emerald-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-emerald-500/30"><Star size={18}/> Premium Vitalício</span>}
                {selectedCompany.status === 'trial' && <span className="bg-blue-500/20 text-blue-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-blue-500/30"><Clock size={18}/> Em Prazo</span>}
                {selectedCompany.status === 'suspended' && <span className="bg-red-500/20 text-red-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-red-500/30"><Ban size={18}/> Bloqueado</span>}
                
                {selectedCompany.status === 'trial' && selectedCompany.trialEndsAt && (
                  <span className="text-slate-300 font-medium text-sm flex items-center gap-2">
                    <Calendar size={16} className="text-slate-500"/>
                    Válido até: <strong className="text-white">{new Date(selectedCompany.trialEndsAt).toLocaleDateString('pt-PT')}</strong>
                  </span>
                )}
              </div>
            </div>

            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Adicionar Tempo (Pagamentos)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
              <button onClick={() => addDaysToTrial(30)} disabled={actionLoading} className="bg-slate-800 hover:bg-blue-600 text-white p-4 rounded-xl transition-all border border-slate-700 hover:border-blue-500 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50">
                <CalendarPlus size={20} className="text-blue-400 group-hover:text-white mb-1" />
                <span className="font-bold text-sm">+1 Mês</span>
                <span className="text-xs text-slate-400 group-hover:text-blue-200">(19€)</span>
              </button>
              
              <button onClick={() => addDaysToTrial(90)} disabled={actionLoading} className="bg-slate-800 hover:bg-purple-600 text-white p-4 rounded-xl transition-all border border-slate-700 hover:border-purple-500 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50">
                <CalendarDays size={20} className="text-purple-400 group-hover:text-white mb-1" />
                <span className="font-bold text-sm">+3 Meses</span>
                <span className="text-xs text-slate-400 group-hover:text-purple-200">(57€)</span>
              </button>

              <button onClick={() => addDaysToTrial(365)} disabled={actionLoading} className="bg-slate-800 hover:bg-indigo-600 text-white p-4 rounded-xl transition-all border border-slate-700 hover:border-indigo-500 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50">
                <Crown size={20} className="text-indigo-400 group-hover:text-white mb-1" />
                <span className="font-bold text-sm">+1 Ano</span>
                <span className="text-xs text-slate-400 group-hover:text-indigo-200">(190€)</span>
              </button>
            </div>

            <div className="flex gap-3 border-t border-slate-800 pt-6">
              <button onClick={() => handleUpdateStatus(selectedCompany.id, 'active')} disabled={actionLoading} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl font-bold flex flex-col justify-center items-center gap-1 transition-colors disabled:opacity-50 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                <span className="flex items-center gap-2"><Star size={16} /> Dar Vitalício</span>
                <span className="text-xs font-normal opacity-80">(699€)</span>
              </button>
              <button onClick={() => handleUpdateStatus(selectedCompany.id, 'suspended')} disabled={actionLoading} className="flex-1 bg-red-900/50 hover:bg-red-600 text-red-400 hover:text-white py-3 rounded-xl font-bold flex flex-col justify-center items-center gap-1 transition-colors border border-red-900 hover:border-red-600 disabled:opacity-50">
                <span className="flex items-center gap-2"><Ban size={16} /> Bloquear</span>
                <span className="text-xs font-normal opacity-80">(Falta Pagamento)</span>
              </button>
            </div>
            {actionLoading && <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center rounded-3xl"><Loader2 className="animate-spin text-amber-400" size={40}/></div>}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 mb-10">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white flex items-center gap-4 tracking-tight">
              <Crown className="text-amber-400 drop-shadow-[0_0_15px_rgba(251,191,36,0.5)]" size={40} /> 
              Centro de Comando
            </h1>
            <p className="text-slate-400 mt-2 text-lg">Gestão global de subscrições, pagamentos e clientes SaaS.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-lg relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-5 group-hover:opacity-10 transition-opacity"><Users size={100}/></div>
            <p className="text-slate-400 font-bold uppercase tracking-wider text-sm mb-1">Total Clientes</p>
            <p className="text-4xl font-black text-white">{companies.length}</p>
          </div>
          <div className="bg-gradient-to-br from-emerald-900/40 to-slate-900 p-6 rounded-2xl border border-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.05)] relative overflow-hidden">
            <p className="text-emerald-400 font-bold uppercase tracking-wider text-sm mb-1 flex items-center gap-2"><Star size={16}/> Premium Vitalício</p>
            <p className="text-4xl font-black text-white">{activeCount}</p>
          </div>
          <div className="bg-gradient-to-br from-blue-900/40 to-slate-900 p-6 rounded-2xl border border-blue-500/20 shadow-[0_0_20px_rgba(59,130,246,0.05)] relative overflow-hidden">
            <p className="text-blue-400 font-bold uppercase tracking-wider text-sm mb-1 flex items-center gap-2"><Clock size={16}/> Em Teste / Prazos</p>
            <p className="text-4xl font-black text-white">{trialCount}</p>
          </div>
          <div className="bg-gradient-to-br from-red-900/40 to-slate-900 p-6 rounded-2xl border border-red-500/20 shadow-[0_0_20px_rgba(239,68,68,0.05)] relative overflow-hidden">
            <p className="text-red-400 font-bold uppercase tracking-wider text-sm mb-1 flex items-center gap-2"><Ban size={16}/> Bloqueados</p>
            <p className="text-4xl font-black text-white">{blockedCount}</p>
          </div>
        </div>

        <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-900/50">
            <h2 className="text-xl font-bold text-white">Carteira de Clientes</h2>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input type="text" placeholder="Procurar restaurante ou email..." className="w-full bg-slate-950 border border-slate-700 text-white rounded-xl py-2.5 pl-10 pr-4 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950 text-slate-400 text-sm uppercase tracking-widest">
                  <th className="p-5 font-bold">Restaurante / Empresa</th>
                  <th className="p-5 font-bold">Email de Registo</th>
                  <th className="p-5 font-bold">Estado da Conta</th>
                  <th className="p-5 font-bold">Validade</th>
                  <th className="p-5 font-bold text-center">Gestão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {loading ? (
                  <tr><td colSpan={5} className="p-10 text-center text-slate-500"><Loader2 className="animate-spin mx-auto mb-2" size={32}/> A carregar base de dados...</td></tr>
                ) : filteredCompanies.length === 0 ? (
                  <tr><td colSpan={5} className="p-10 text-center text-slate-500"><AlertTriangle className="mx-auto mb-2 opacity-50" size={32}/> Nenhum cliente encontrado.</td></tr>
                ) : (
                  filteredCompanies.map(client => {
                    const isExpired = client.status === 'trial' && client.trialEndsAt && new Date(client.trialEndsAt) < new Date();
                    
                    return (
                      <tr key={client.id} className="hover:bg-slate-800/50 transition-colors group">
                        <td className="p-5">
                          <p className="font-bold text-white text-lg group-hover:text-amber-400 transition-colors">{client.companyName || 'Sem Nome Definido'}</p>
                          <p className="text-xs text-slate-500 font-mono mt-1">ID: {client.id.substring(0, 8)}...</p>
                        </td>
                        <td className="p-5 text-slate-300">{client.email}</td>
                        <td className="p-5">
                          {client.status === 'active' && <span className="bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-lg text-xs font-bold border border-emerald-500/20 flex items-center gap-1.5 w-max"><Star size={14}/> PREMIUM</span>}
                          {client.status === 'trial' && !isExpired && <span className="bg-blue-500/10 text-blue-400 px-3 py-1 rounded-lg text-xs font-bold border border-blue-500/20 flex items-center gap-1.5 w-max"><Clock size={14}/> ATIVO (PRAZO)</span>}
                          {client.status === 'trial' && isExpired && <span className="bg-orange-500/10 text-orange-400 px-3 py-1 rounded-lg text-xs font-bold border border-orange-500/20 flex items-center gap-1.5 w-max"><AlertTriangle size={14}/> PAGAMENTO EM ATRASO</span>}
                          {client.status === 'suspended' && <span className="bg-red-500/10 text-red-400 px-3 py-1 rounded-lg text-xs font-bold border border-red-500/20 flex items-center gap-1.5 w-max"><Ban size={14}/> BLOQUEADO</span>}
                        </td>
                        <td className="p-5 text-slate-400 text-sm font-medium">
                          {client.status === 'trial' && client.trialEndsAt ? new Date(client.trialEndsAt).toLocaleDateString('pt-PT') : '---'}
                        </td>
                        <td className="p-5 text-center">
                          <button onClick={() => setSelectedCompany(client)} className="bg-slate-800 hover:bg-amber-500 hover:text-slate-900 text-slate-300 p-2.5 rounded-xl transition-all shadow-sm">
                            <MoreVertical size={20} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}