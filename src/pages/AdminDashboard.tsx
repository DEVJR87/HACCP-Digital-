import { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Shield, Crown, Ban, Clock, Search, X, Loader2, AlertTriangle, Building, Mail, Calendar, Star, Users, CalendarPlus, MoreVertical, CalendarDays, Save, CalendarClock, Trash2 } from 'lucide-react';

interface CompanyData {
  id: string;
  companyName?: string;
  email?: string;
  status: 'trial' | 'active' | 'suspended';
  plan?: 'trial' | 'mensal' | 'trimestral' | 'anual' | 'vitalicio';
  trialEndsAt?: string;
  createdAt?: string;
  lastActiveAt?: string;
}

export default function AdminDashboard() {
  const { companyId } = useAuth();
  const [companies, setCompanies] = useState<CompanyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCompany, setSelectedCompany] = useState<CompanyData | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteClient, setConfirmDeleteClient] = useState(false);
  const [modalError, setModalError] = useState('');
  
  // Estado para a Data Personalizada
  const [customDate, setCustomDate] = useState('');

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

  const handleUpdateStatus = async (
    id: string,
    newStatus: 'trial' | 'active' | 'suspended',
    newDate?: string,
    newPlan?: CompanyData['plan']
  ) => {
    setActionLoading(true);
    setModalError('');
    try {
      const payload: any = { status: newStatus };
      if (newDate) payload.trialEndsAt = newDate;
      if (newPlan) payload.plan = newPlan;
      
      await updateDoc(doc(db, 'companies', id), payload);
      
      setCompanies(prev => prev.map(c => c.id === id ? { ...c, ...payload } : c));
      setSelectedCompany(null);
      setConfirmDeleteClient(false);
    } catch (err) {
      setModalError("Erro ao atualizar o cliente na base de dados.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteCompany = async (id: string) => {
    setActionLoading(true);
    setModalError('');
    try {
      await deleteDoc(doc(db, 'companies', id));
      setCompanies(prev => prev.filter(c => c.id !== id));
      setSelectedCompany(null);
      setConfirmDeleteClient(false);
    } catch (err) {
      setModalError("Erro ao apagar o cliente da base de dados.");
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const addDaysToSubscription = (days: number, planType: 'mensal' | 'trimestral' | 'anual') => {
    if (!selectedCompany) return;
    
    let baseDate = new Date();
    if (selectedCompany.status === 'trial' && selectedCompany.trialEndsAt) {
      const currentEnd = new Date(selectedCompany.trialEndsAt);
      if (currentEnd > baseDate) {
        baseDate = currentEnd;
      }
    }
    
    baseDate.setDate(baseDate.getDate() + days);
    handleUpdateStatus(selectedCompany.id, 'trial', baseDate.toISOString(), planType);
  };

  // Função para gravar a Data Personalizada (escolhida no calendário)
  const handleCustomDateSubmit = () => {
    if (!selectedCompany || !customDate) return;
    const fullDate = new Date(customDate);
    fullDate.setHours(23, 59, 59, 999);
    const diffDays = Math.ceil((fullDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const inferredPlan = selectedCompany.plan && selectedCompany.plan !== 'trial'
      ? selectedCompany.plan
      : (diffDays > 7 ? 'mensal' : 'trial');
    handleUpdateStatus(selectedCompany.id, 'trial', fullDate.toISOString(), inferredPlan);
  };

  // Abre o modal e coloca a data do cliente no campo do calendário
  const openCompanyModal = (client: CompanyData) => {
    setSelectedCompany(client);
    setConfirmDeleteClient(false);
    setModalError('');
    if (client.trialEndsAt) {
      setCustomDate(client.trialEndsAt.split('T')[0]);
    } else {
      setCustomDate(new Date().toISOString().split('T')[0]);
    }
  };

  const getOnlineStatus = (lastActiveAt?: string) => {
    if (!lastActiveAt) return { online: false, text: 'Offline' };
    
    const diffMs = new Date().getTime() - new Date(lastActiveAt).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 10) return { online: true, text: 'Online agora' };
    if (diffMins < 60) return { online: false, text: `Há ${diffMins} min` };
    if (diffMins < 1440) return { online: false, text: `Há ${Math.floor(diffMins / 60)}h` };
    return { online: false, text: `Há ${Math.floor(diffMins / 1440)} dias` };
  };

  const getPlanLabel = (client: CompanyData) => {
    if (client.status === 'active' || client.plan === 'vitalicio') return 'VITALÍCIO';
    if (client.plan === 'anual') return 'PLANO ANUAL';
    if (client.plan === 'trimestral') return 'PLANO TRIMESTRAL';
    if (client.plan === 'mensal') return 'PLANO MENSAL';
    return 'TESTE GRÁTIS';
  };

  const filteredCompanies = companies.filter(c => 
    (c.companyName?.toLowerCase() || '').includes(searchTerm.toLowerCase()) || 
    (c.email?.toLowerCase() || '').includes(searchTerm.toLowerCase())
  );

  const activeCount = companies.filter(c => c.status === 'active').length;
  const trialCount = companies.filter(c => c.status === 'trial').length;
  const blockedCount = companies.filter(c => c.status === 'suspended').length;

  return (
    <div className="min-h-screen bg-[#020617] p-4 sm:p-8 font-sans text-slate-200 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.1),rgba(255,255,255,0))]">
      
      {selectedCompany && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="bg-[#0f172a] border border-slate-700 rounded-3xl shadow-[0_0_80px_rgba(0,0,0,0.6)] max-w-xl w-full p-8 relative overflow-hidden ring-1 ring-white/10 max-h-[95vh] overflow-y-auto">
            <button onClick={() => setSelectedCompany(null)} className="absolute top-6 right-6 text-slate-400 hover:text-red-400 transition-colors bg-slate-800/50 hover:bg-slate-800 p-2 rounded-full z-10"><X size={20} /></button>
            
            <div className="flex items-center gap-4 mb-6 border-b border-slate-800/80 pb-6 mt-4 sm:mt-0">
              <div className="bg-amber-500/10 p-4 rounded-2xl border border-amber-500/20 text-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.15)]">
                <Building size={32} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white tracking-tight">{selectedCompany.companyName || 'Restaurante Sem Nome'}</h2>
                <p className="text-slate-400 flex items-center gap-2 mt-1 text-sm font-medium"><Mail size={14}/> {selectedCompany.email}</p>
              </div>
            </div>

            {modalError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs font-bold text-center">
                {modalError}
              </div>
            )}

            <div className="mb-6 bg-slate-950/50 p-5 rounded-2xl border border-slate-800/50 shadow-inner">
              <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Estado Atual da Conta</h3>
              <div className="flex items-center gap-3 flex-wrap">
                {selectedCompany.status === 'active' && <span className="bg-emerald-500/20 text-emerald-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.2)]"><Star size={18}/> Premium Vitalício</span>}
                {selectedCompany.status === 'trial' && <span className="bg-blue-500/20 text-blue-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-blue-500/30 shadow-[0_0_10px_rgba(59,130,246,0.2)]"><Clock size={18}/> {getPlanLabel(selectedCompany)}</span>}
                {selectedCompany.status === 'suspended' && <span className="bg-red-500/20 text-red-400 px-4 py-2 rounded-xl font-bold flex items-center gap-2 border border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]"><Ban size={18}/> Bloqueado</span>}
                
                {selectedCompany.status === 'trial' && selectedCompany.trialEndsAt && (
                  <span className="text-slate-300 font-medium text-sm flex items-center gap-2 ml-auto bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700">
                    <Calendar size={16} className="text-slate-400"/>
                    Até: <strong className="text-white">{new Date(selectedCompany.trialEndsAt).toLocaleDateString('pt-PT')}</strong>
                  </span>
                )}
              </div>
            </div>

            <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4">Ativar / Adicionar Planos</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
              <button onClick={() => addDaysToSubscription(30, 'mensal')} disabled={actionLoading} className="bg-slate-800 hover:bg-blue-600/20 text-slate-300 hover:text-blue-400 p-4 rounded-xl transition-all border border-slate-700 hover:border-blue-500/50 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50">
                <CalendarPlus size={24} className="mb-1 transition-transform group-hover:scale-110" />
                <span className="font-bold text-sm text-white">+1 Mês</span>
                <span className="text-xs opacity-70">(29,90€)</span>
              </button>
              
              <button onClick={() => addDaysToSubscription(90, 'trimestral')} disabled={actionLoading} className="bg-slate-800 hover:bg-purple-600/20 text-slate-300 hover:text-purple-400 p-4 rounded-xl transition-all border border-slate-700 hover:border-purple-500/50 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50">
                <CalendarDays size={24} className="mb-1 transition-transform group-hover:scale-110" />
                <span className="font-bold text-sm text-white">+3 Meses</span>
                <span className="text-xs opacity-70">(79,90€)</span>
              </button>

              <button onClick={() => addDaysToSubscription(365, 'anual')} disabled={actionLoading} className="bg-slate-800 hover:bg-amber-500/20 text-slate-300 hover:text-amber-400 p-4 rounded-xl transition-all border border-slate-700 hover:border-amber-500/50 flex flex-col items-center justify-center gap-1 text-center group disabled:opacity-50 relative overflow-hidden">
                <Crown size={24} className="mb-1 transition-transform group-hover:scale-110" />
                <span className="font-bold text-sm text-white">+1 Ano</span>
                <span className="text-xs opacity-70">(329,90€)</span>
              </button>
            </div>

            <div className="mb-8 p-4 bg-slate-900/50 rounded-xl border border-slate-700/50">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest block mb-3 flex items-center gap-2">
                <CalendarClock size={16} /> Ou defina uma data de corte exata:
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input 
                  type="date" 
                  className="flex-1 bg-slate-950 border border-slate-700 text-white rounded-xl px-4 py-2.5 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 font-mono transition-all shadow-inner"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                />
                <button 
                  onClick={handleCustomDateSubmit} 
                  disabled={actionLoading || !customDate}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-black px-6 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-[0_0_15px_rgba(251,191,36,0.3)] hover:shadow-[0_0_25px_rgba(251,191,36,0.5)]"
                >
                  <Save size={18} /> Aplicar Data
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 border-t border-slate-800 pt-6">
              <button onClick={() => handleUpdateStatus(selectedCompany.id, 'active', undefined, 'vitalicio')} disabled={actionLoading} className="flex-1 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white py-3.5 rounded-xl font-bold flex flex-col justify-center items-center gap-0.5 transition-all disabled:opacity-50 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] border border-emerald-400/50">
                <span className="flex items-center gap-2 text-sm"><Star size={18} /> Dar Vitalício</span>
                <span className="text-[10px] font-bold text-emerald-100 uppercase tracking-widest">(1490€ Único)</span>
              </button>
              <button onClick={() => handleUpdateStatus(selectedCompany.id, 'suspended')} disabled={actionLoading} className="flex-1 bg-red-950/50 hover:bg-red-900 text-red-400 hover:text-white py-3.5 rounded-xl font-bold flex flex-col justify-center items-center gap-0.5 transition-all border border-red-900/50 hover:border-red-500 disabled:opacity-50">
                <span className="flex items-center gap-2 text-sm"><Ban size={18} /> Bloquear Conta</span>
                <span className="text-[10px] font-bold opacity-70 uppercase tracking-widest">(Falta Pagamento)</span>
              </button>
            </div>
            
            <div className="mt-4 pt-4 border-t border-slate-800/50 flex justify-center">
              {!confirmDeleteClient ? (
                <button 
                  onClick={() => setConfirmDeleteClient(true)} 
                  disabled={actionLoading} 
                  className="text-slate-500 hover:text-red-500 flex items-center gap-2 text-xs font-bold uppercase tracking-widest transition-colors"
                >
                  <Trash2 size={14} /> Apagar Cliente do Painel
                </button>
              ) : (
                <div className="flex items-center gap-3 bg-red-950/60 border border-red-800/80 px-4 py-2.5 rounded-xl w-full justify-between">
                  <span className="text-xs font-bold text-red-300">Confirmar eliminação do cliente?</span>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDeleteClient(false)} className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold hover:bg-slate-700">Não</button>
                    <button onClick={() => handleDeleteCompany(selectedCompany.id)} disabled={actionLoading} className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-500">Sim, Apagar</button>
                  </div>
                </div>
              )}
            </div>
            {actionLoading && <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center rounded-3xl z-10"><Loader2 className="animate-spin text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.5)]" size={48}/></div>}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 mb-10">
          <div>
            <h1 className="text-3xl sm:text-5xl font-black text-white flex items-center gap-4 tracking-tight drop-shadow-md">
              <Crown className="text-amber-400 drop-shadow-[0_0_20px_rgba(251,191,36,0.6)]" size={48} /> 
              Centro de Comando
            </h1>
            <p className="text-slate-400 mt-3 text-lg font-medium">Gestão global de subscrições, pagamentos e clientes SaaS.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-12">
          <div className="bg-slate-900/80 p-6 rounded-3xl border border-slate-800 shadow-xl relative overflow-hidden group hover:border-slate-600 transition-colors backdrop-blur-md">
            <div className="absolute -right-6 -top-6 opacity-5 group-hover:opacity-10 transition-opacity text-white"><Users size={120}/></div>
            <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mb-2">Total Clientes</p>
            <p className="text-5xl font-black text-white drop-shadow-lg">{companies.length}</p>
          </div>
          <div className="bg-gradient-to-br from-emerald-950/80 to-slate-900/80 p-6 rounded-3xl border border-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.05)] relative overflow-hidden backdrop-blur-md">
            <p className="text-emerald-400 font-bold uppercase tracking-widest text-xs mb-2 flex items-center gap-2"><Star size={16}/> Vitalícios (Premium)</p>
            <p className="text-5xl font-black text-white drop-shadow-lg">{activeCount}</p>
          </div>
          <div className="bg-gradient-to-br from-blue-950/80 to-slate-900/80 p-6 rounded-3xl border border-blue-500/20 shadow-[0_0_30px_rgba(59,130,246,0.05)] relative overflow-hidden backdrop-blur-md">
            <p className="text-blue-400 font-bold uppercase tracking-widest text-xs mb-2 flex items-center gap-2"><Clock size={16}/> Em Teste / A Decorrer</p>
            <p className="text-5xl font-black text-white drop-shadow-lg">{trialCount}</p>
          </div>
          <div className="bg-gradient-to-br from-red-950/80 to-slate-900/80 p-6 rounded-3xl border border-red-500/20 shadow-[0_0_30px_rgba(239,68,68,0.05)] relative overflow-hidden backdrop-blur-md">
            <p className="text-red-400 font-bold uppercase tracking-widest text-xs mb-2 flex items-center gap-2"><Ban size={16}/> Contas Bloqueadas</p>
            <p className="text-5xl font-black text-white drop-shadow-lg">{blockedCount}</p>
          </div>
        </div>

        <div className="bg-slate-900/80 rounded-[2rem] border border-slate-800/80 shadow-2xl overflow-hidden backdrop-blur-md">
          <div className="p-6 sm:p-8 border-b border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-950/50">
            <h2 className="text-xl font-bold text-white flex items-center gap-3"><Building className="text-slate-500"/> Carteira de Clientes</h2>
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input type="text" placeholder="Procurar restaurante ou email..." className="w-full bg-slate-950 border border-slate-700 text-white rounded-2xl py-3 pl-12 pr-4 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all font-medium shadow-inner" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
          </div>

          {/* ADICIONADO min-w-[1000px] PARA FORÇAR O SCROLL HORIZONTAL NO TELEMÓVEL E NÃO ESMAGAR A TABELA */}
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[1000px]">
              <thead>
                <tr className="bg-slate-950/80 text-slate-400 text-xs uppercase tracking-widest border-b border-slate-800">
                  <th className="p-6 font-black w-1/3">Restaurante / Empresa</th>
                  <th className="p-6 font-black">Email de Registo</th>
                  <th className="p-6 font-black">Estado da Conta</th>
                  <th className="p-6 font-black">Data Limite</th>
                  <th className="p-6 font-black text-center">Gestão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {loading ? (
                  <tr><td colSpan={5} className="p-16 text-center text-slate-500"><Loader2 className="animate-spin mx-auto mb-4 text-amber-500" size={40}/> <span className="font-bold tracking-widest uppercase text-sm">A carregar base de dados...</span></td></tr>
                ) : filteredCompanies.length === 0 ? (
                  <tr><td colSpan={5} className="p-16 text-center text-slate-500"><AlertTriangle className="mx-auto mb-4 opacity-30 text-slate-400" size={48}/> <span className="font-bold tracking-widest uppercase text-sm">Nenhum cliente encontrado.</span></td></tr>
                ) : (
                  filteredCompanies.map(client => {
                    const isExpired = client.status === 'trial' && client.trialEndsAt && new Date(client.trialEndsAt) < new Date();
                    const onlineStatus = getOnlineStatus(client.lastActiveAt);
                    
                    return (
                      <tr key={client.id} className="hover:bg-slate-800/40 transition-colors group">
                        <td className="p-6">
                          <p className="font-black text-white text-lg group-hover:text-amber-400 transition-colors">{client.companyName || 'Sem Nome Definido'}</p>
                          
                          {/* INDICADOR ONLINE / OFFLINE (HEARTBEAT) */}
                          <div className="flex items-center gap-3 mt-2">
                            <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">ID: {client.id.substring(0,8)}...</span>
                            <span className="text-slate-700">|</span>
                            <div className="flex items-center gap-1.5" title="Última atividade na App">
                              <div className={`w-2 h-2 rounded-full ${onlineStatus.online ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-slate-600'}`} />
                              <span className={`text-[10px] font-bold uppercase tracking-widest ${onlineStatus.online ? 'text-emerald-400' : 'text-slate-500'}`}>
                                {onlineStatus.text}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="p-6 text-slate-300 font-medium">{client.email}</td>
                        <td className="p-6">
                          {client.status === 'active' && <span className="bg-emerald-500/10 text-emerald-400 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-500/20 flex items-center gap-1.5 w-max shadow-sm"><Star size={14}/> VITALÍCIO</span>}
                          {client.status === 'trial' && !isExpired && <span className="bg-blue-500/10 text-blue-400 px-3 py-1.5 rounded-lg text-xs font-bold border border-blue-500/20 flex items-center gap-1.5 w-max shadow-sm"><Clock size={14}/> {getPlanLabel(client)}</span>}
                          {client.status === 'trial' && isExpired && <span className="bg-orange-500/10 text-orange-400 px-3 py-1.5 rounded-lg text-xs font-bold border border-orange-500/20 flex items-center gap-1.5 w-max shadow-sm"><AlertTriangle size={14}/> EM ATRASO ({getPlanLabel(client)})</span>}
                          {client.status === 'suspended' && <span className="bg-red-500/10 text-red-400 px-3 py-1.5 rounded-lg text-xs font-bold border border-red-500/20 flex items-center gap-1.5 w-max shadow-sm"><Ban size={14}/> BLOQUEADO</span>}
                        </td>
                        <td className="p-6 text-slate-400 font-mono text-sm">
                          {client.status === 'trial' && client.trialEndsAt ? new Date(client.trialEndsAt).toLocaleDateString('pt-PT') : '---'}
                        </td>
                        <td className="p-6 text-center">
                          <button onClick={() => openCompanyModal(client)} className="bg-slate-800 hover:bg-amber-500 hover:text-slate-900 text-slate-300 p-3 rounded-xl transition-all shadow-md hover:shadow-[0_0_15px_rgba(251,191,36,0.4)]">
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