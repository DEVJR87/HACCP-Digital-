import React, { useState, useEffect } from 'react';
import { Save, Store, Mail, ShieldCheck, Clock, Loader2, AlertCircle, CheckCircle2, Crown, Settings as SettingsIcon, Database, Download, Upload } from 'lucide-react';
import { doc, getDoc, updateDoc, collection, query, where, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

export default function Settings() {
  const { companyId, currentUser, trialDaysLeft } = useAuth();
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  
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
      setSuccess("Nome do restaurante atualizado com sucesso!");
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError("Erro ao guardar as alterações.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackup = async () => {
    if (!companyId) return;
    setError(''); setSuccess(''); setIsBackingUp(true);
    
    try {
      const collectionsToBackup = [
        'temperature_logs', 'oil_logs', 'goods_logs', 'cleaning_logs', 
        'technical_sheets', 'allergen_sheets', 'equipments', 'staff', 'audit_logs'
      ];
      const backupData: any = {};

      for (const col of collectionsToBackup) {
        // O Filtro 'where' garante que apenas os dados DESTE utilizador são exportados
        const q = query(collection(db, col), where('companyId', '==', companyId));
        const snap = await getDocs(q);
        backupData[col] = [];
        snap.forEach(d => {
          backupData[col].push({ id: d.id, ...d.data() });
        });
      }

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData));
      const downloadAnchorNode = document.createElement('a');
      downloadAnchorNode.setAttribute("href", dataStr);
      downloadAnchorNode.setAttribute("download", `Backup_HACCP_${companyId}_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();
      
      setSuccess("Cópia de segurança gerada! Guarde o ficheiro JSON num local seguro.");
      setTimeout(() => setSuccess(''), 6000);
    } catch (e) {
      setError("Erro ao gerar o backup.");
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleRestore = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !companyId) return;

    if (!window.confirm("Deseja restaurar os dados deste ficheiro? Esta ação pode substituir informações atuais.")) {
      event.target.value = '';
      return;
    }

    setError(''); setSuccess(''); setIsRestoring(true);
    
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = JSON.parse(e.target?.result as string);
          for (const col of Object.keys(data)) {
            const docs = data[col];
            for (const d of docs) {
              const { id, ...docData } = d;
              // Garante que o restauro respeita o ID da empresa para segurança
              if (docData.companyId === companyId) {
                await setDoc(doc(db, col, id), docData);
              }
            }
          }
          setSuccess("Dados restaurados com sucesso!");
          setTimeout(() => setSuccess(''), 6000);
        } catch (err) {
          setError("Ficheiro de backup inválido.");
        } finally {
          setIsRestoring(false);
        }
      };
      reader.readAsText(file);
    } catch (err) {
      setError("Erro ao ler o ficheiro.");
      setIsRestoring(false);
    }
    event.target.value = '';
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-4xl mx-auto pb-12 relative animate-in fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3">
          <SettingsIcon className="text-blue-600" size={32} /> Configurações
        </h1>
        <p className="text-slate-500 mt-1 text-lg">Gira a segurança e os detalhes da sua conta.</p>
      </div>

      {/* CABEÇALHO DE CONTA MASTER (SÓ PARA SI) */}
      {companyId === 'master_junior' && (
        <div className="mb-8 bg-blue-600 rounded-3xl p-6 text-white flex items-center gap-4 shadow-lg border border-blue-400">
           <ShieldCheck size={40} />
           <div>
             <h2 className="text-xl font-black">Modo Administrador Master</h2>
             <p className="text-blue-100 text-sm font-medium">Acesso total às ferramentas de segurança e backup de sistema.</p>
           </div>
        </div>
      )}

      {/* CARTÃO DE SUBSCRIÇÃO (SÓ PARA CLIENTES) */}
      {companyId !== 'master_junior' && (
        <div className="mb-8 bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden border border-slate-700">
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mb-2">Estado da Conta</p>
              {status === 'active' ? (
                <div className="flex items-center gap-3">
                  <div className="bg-amber-400/20 p-2 rounded-xl text-amber-400"><Crown size={32} /></div>
                  <h2 className="text-2xl font-black text-white">Premium Ativo</h2>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="bg-blue-500/20 p-2 rounded-xl text-blue-400"><Clock size={32} /></div>
                  <h2 className="text-2xl font-black text-white">Período de Teste ({trialDaysLeft} dias)</h2>
                </div>
              )}
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
              <p className="text-slate-400 text-xs font-bold mb-1">Email</p>
              <p className="text-white font-medium flex items-center gap-2 truncate"><Mail size={16}/> {currentUser?.email}</p>
            </div>
          </div>
        </div>
      )}

      {error && <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-3 text-sm font-bold shadow-sm"><AlertCircle size={24} className="shrink-0" /> {error}</div>}
      {success && <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl flex items-center gap-3 text-sm font-bold shadow-sm"><CheckCircle2 size={24} className="shrink-0" /> {success}</div>}

      {/* PERFIL DO RESTAURANTE (SÓ PARA CLIENTES) */}
      {companyId !== 'master_junior' && (
        <form onSubmit={handleSave} className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 mb-8">
          <h2 className="text-xl font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4 flex items-center gap-2"><Store className="text-blue-500" /> Perfil do Restaurante</h2>
          <div className="mb-6">
            <label className="block text-sm font-bold text-slate-700 mb-2">Nome Oficial</label>
            <input type="text" required className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium text-slate-800 text-lg shadow-inner" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={isSaving || !companyName.trim()} className="px-8 py-3.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 shadow-lg shadow-blue-600/20">
              {isSaving ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Guardar Nome
            </button>
          </div>
        </form>
      )}

      {/* BACKUP E SEGURANÇA (DISPONÍVEL PARA TODOS: MASTER E CLIENTES) */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8">
        <h2 className="text-xl font-bold text-slate-800 mb-2 border-b border-slate-100 pb-4 flex items-center gap-2">
          <Database className="text-emerald-500" /> Backup e Segurança de Dados (ASAE)
        </h2>
        <p className="text-emerald-800 text-sm font-bold flex items-center gap-2 mb-8 bg-emerald-50 p-4 rounded-xl border border-emerald-100">
          <ShieldCheck size={20} className="shrink-0 text-emerald-600"/>
          Preservação e Recuperação de Dados ao abrigo do Art. 5º do Reg. (CE) 852/2004 e Reg. (CE) 178/2002.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center text-center">
            <div className="bg-blue-100 text-blue-600 p-4 rounded-full mb-4"><Download size={32} /></div>
            <h3 className="font-bold text-slate-800 mb-2">Exportar Meus Dados</h3>
            <p className="text-xs text-slate-500 mb-6 font-medium">Descarregue o seu histórico exclusivo para um ficheiro JSON.</p>
            <button onClick={handleBackup} disabled={isBackingUp || isRestoring} className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 disabled:opacity-50">
              {isBackingUp ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />} {isBackingUp ? 'A Gerar...' : 'Gerar Backup'}
            </button>
          </div>

          <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center text-center">
            <div className="bg-amber-100 text-amber-600 p-4 rounded-full mb-4"><Upload size={32} /></div>
            <h3 className="font-bold text-slate-800 mb-2">Restaurar Meus Dados</h3>
            <p className="text-xs text-slate-500 mb-6 font-medium">Importe um ficheiro de backup para recuperar o seu histórico.</p>
            <label className={`w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer ${isRestoring || isBackingUp ? 'opacity-50 pointer-events-none' : ''}`}>
              {isRestoring ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />} Restaurar Backup
              <input type="file" accept=".json" className="hidden" onChange={handleRestore} disabled={isRestoring || isBackingUp} />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
