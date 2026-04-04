import React, { useState, useEffect } from 'react';
import { Save, Store, Mail, ShieldCheck, Clock, Loader2, AlertCircle, CheckCircle2, Crown, Settings as SettingsIcon } from 'lucide-react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

export default function Settings() {
  const { companyId, currentUser, trialDaysLeft } = useAuth();
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const fetchCompanyData = async () => {
      if (!companyId || companyId === 'master_junior') {
        setIsLoading(false);
        return;
      }
      try {
        const docRef = doc(db, 'companies', companyId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setCompanyName(docSnap.data().companyName || '');
          setStatus(docSnap.data().status || 'trial');
        }
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
        setError("Não foi possível carregar os dados da empresa.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchCompanyData();
  }, [companyId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || companyId === 'master_junior') return;
    
    setError('');
    setSuccess('');
    setIsSaving(true);

    try {
      await updateDoc(doc(db, 'companies', companyId), {
        companyName: companyName.trim()
      });
      setSuccess("Nome do restaurante atualizado com sucesso! Este nome aparecerá nos próximos relatórios em PDF.");
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError("Erro ao guardar as alterações. Verifique a sua ligação.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  if (companyId === 'master_junior') {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 mt-20">
        <ShieldCheck size={64} className="text-slate-300 mb-4" />
        <h2 className="text-xl font-bold text-slate-700">Conta de Administração Master</h2>
        <p>Não necessita de configurações de restaurante.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto pb-12 relative animate-in fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3">
          <SettingsIcon className="text-blue-600" size={32} /> Configurações
        </h1>
        <p className="text-slate-500 mt-1 text-lg">Gira os detalhes do seu restaurante e a sua subscrição.</p>
      </div>

      {/* CARTÃO DE SUBSCRIÇÃO PREMIUM */}
      <div className="mb-8 bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden border border-slate-700">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4"></div>
        
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mb-2">Estado da Conta</p>
            {status === 'active' ? (
              <div className="flex items-center gap-3">
                <div className="bg-amber-400/20 p-2 rounded-xl text-amber-400">
                  <Crown size={32} />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white">Premium Ativo</h2>
                  <p className="text-emerald-400 text-sm font-medium flex items-center gap-1 mt-1"><CheckCircle2 size={14} /> Faturação regularizada</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="bg-blue-500/20 p-2 rounded-xl text-blue-400">
                  <Clock size={32} />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white">Período de Teste</h2>
                  <p className="text-blue-300 text-sm font-medium flex items-center gap-1 mt-1">
                    Faltam {trialDaysLeft} dias para o fim do acesso grátis.
                  </p>
                </div>
              </div>
            )}
          </div>
          
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:w-64 backdrop-blur-sm">
            <p className="text-slate-400 text-xs font-bold mb-1">Email de Registo</p>
            <p className="text-white font-medium flex items-center gap-2 truncate" title={currentUser?.email || ''}>
              <Mail size={16} className="text-slate-400 shrink-0"/> {currentUser?.email}
            </p>
          </div>
        </div>
      </div>

      {/* FORMULÁRIO DA EMPRESA */}
      <form onSubmit={handleSave} className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8">
        <h2 className="text-xl font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4 flex items-center gap-2">
          <Store className="text-blue-500" /> Perfil do Restaurante
        </h2>

        <div className="mb-6">
          <label className="block text-sm font-bold text-slate-700 mb-2">Nome Oficial do Estabelecimento</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
              <Store size={20} />
            </div>
            <input 
              type="text" 
              required
              className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium text-slate-800 text-lg shadow-inner"
              placeholder="Ex: Restaurante O Júnior"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
          <p className="text-sm text-slate-500 mt-3 flex items-start gap-1.5">
            <ShieldCheck size={16} className="text-emerald-500 shrink-0 mt-0.5"/> 
            Este é o nome que será impresso nos cabeçalhos de todos os relatórios PDF gerados para a ASAE. Garanta que está correto.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-3 text-sm font-bold">
            <AlertCircle size={20} className="shrink-0" /> {error}
          </div>
        )}
        
        {success && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl flex items-center gap-3 text-sm font-bold">
            <CheckCircle2 size={20} className="shrink-0" /> {success}
          </div>
        )}

        <div className="pt-4 flex justify-end">
          <button 
            type="submit" 
            disabled={isSaving || !companyName.trim()} 
            className="px-8 py-3.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-blue-600/20"
          >
            {isSaving ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} 
            {isSaving ? 'A Guardar...' : 'Guardar Alterações'}
          </button>
        </div>
      </form>
    </div>
  );
}