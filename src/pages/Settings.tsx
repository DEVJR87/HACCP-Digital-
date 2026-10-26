import React, { useState, useEffect } from 'react';
import { Save, Store, Mail, ShieldCheck, Clock, Loader2, AlertCircle, CheckCircle2, Crown, Settings as SettingsIcon, Database, Download, Upload, AlertTriangle, CreditCard, KeyRound, Lock } from 'lucide-react';
import { doc, getDoc, updateDoc, collection, query, where, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { logAudit } from '../lib/auditLogger';
import UpgradeModal from '../components/UpgradeModal';

const BACKUP_COLLECTIONS = [
  'temperature_logs',
  'oil_logs',
  'goods_logs',
  'cleaning_logs',
  'technical_sheets',
  'allergen_sheets',
  'equipments',
  'staff',
  'external_services',
  'cleaning_areas',
  'audit_logs'
] as const;

// Whitelist estrita para restauro (exclui audit_logs para garantir imutabilidade legal ASAE)
const ALLOWED_RESTORE_COLLECTIONS = new Set([
  'temperature_logs',
  'oil_logs',
  'goods_logs',
  'cleaning_logs',
  'technical_sheets',
  'allergen_sheets',
  'equipments',
  'staff',
  'external_services',
  'cleaning_areas'
]);

export default function Settings() {
  const { companyId, currentUser, trialDaysLeft, subscriptionPlan } = useAuth();
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [status, setStatus] = useState('');
  const [plan, setPlan] = useState<string>('');

  // Estados do PIN Mestre da Gerência (Proteção da Aba Equipa)
  const [storedManagerPin, setStoredManagerPin] = useState<string>('0000');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newManagerPin, setNewManagerPin] = useState('');
  const [isSavingPin, setIsSavingPin] = useState(false);

  useEffect(() => {
    const fetchCompanyData = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }
      try {
        const docRef = doc(db, 'companies', companyId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          setCompanyName(data.companyName || '');
          setStatus(data.status || 'trial');
          setPlan(data.plan || '');
          if (data.managerPin) {
            setStoredManagerPin(data.managerPin);
          }
        }
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
        if (companyId !== 'master_junior') {
          setError("Não foi possível carregar os dados da empresa.");
        }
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

  const handleSaveManagerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setError('');
    setSuccess('');

    if (currentPinInput !== storedManagerPin) {
      setError('O PIN Mestre atual está incorreto.');
      return;
    }

    if (newManagerPin.length !== 4 || !/^\d{4}$/.test(newManagerPin)) {
      setError('O novo PIN Mestre deve ter exatamente 4 números.');
      return;
    }

    setIsSavingPin(true);
    try {
      await setDoc(doc(db, 'companies', companyId), {
        managerPin: newManagerPin
      }, { merge: true });
      setStoredManagerPin(newManagerPin);
      setCurrentPinInput('');
      setNewManagerPin('');
      setSuccess('PIN Mestre da Gerência atualizado com sucesso!');
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError('Erro ao guardar o PIN Mestre.');
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleBackup = async () => {
    if (!companyId) return;
    setError(''); setSuccess(''); setIsBackingUp(true);
    
    try {
      const backupData: Record<string, any[]> = {};

      for (const col of BACKUP_COLLECTIONS) {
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
      
      setSuccess("Cópia de segurança completa gerada! Guarde o ficheiro JSON num local seguro.");
      setTimeout(() => setSuccess(''), 6000);
    } catch (e) {
      setError("Erro ao gerar o backup.");
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleSelectRestoreFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !companyId) return;
    setPendingRestoreFile(file);
    event.target.value = '';
  };

  const executeRestore = async () => {
    if (!pendingRestoreFile || !companyId) return;
    const fileToRead = pendingRestoreFile;
    setPendingRestoreFile(null);
    setError(''); setSuccess(''); setIsRestoring(true);
    
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = JSON.parse(e.target?.result as string);
          if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error("Formato inválido");
          }

          let restoredCount = 0;
          for (const col of Object.keys(data)) {
            if (!ALLOWED_RESTORE_COLLECTIONS.has(col)) continue;
            const docs = data[col];
            if (!Array.isArray(docs)) continue;

            for (const d of docs) {
              if (!d || typeof d !== 'object') continue;
              const { id, ...docData } = d;
              if (id && typeof id === 'string' && docData.companyId === companyId) {
                await setDoc(doc(db, col, id), docData);
                restoredCount++;
              }
            }
          }

          await logAudit(
            companyId,
            currentUser?.email || 'Admin',
            'Restauro de Backup',
            `Restaurados ${restoredCount} registos a partir do ficheiro ${fileToRead.name}`
          );

          setSuccess(`Dados restaurados com sucesso (${restoredCount} registos recuperados)!`);
          setTimeout(() => setSuccess(''), 6000);
        } catch (err) {
          setError("Ficheiro de backup inválido ou corrompido.");
        } finally {
          setIsRestoring(false);
        }
      };
      reader.readAsText(fileToRead);
    } catch (err) {
      setError("Erro ao ler o ficheiro.");
      setIsRestoring(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-4xl mx-auto pb-12 relative animate-in fade-in">
      {pendingRestoreFile && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 text-center border border-slate-100">
            <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-5">
              <AlertTriangle size={34} />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-2">Restaurar Cópia de Segurança?</h3>
            <p className="text-slate-500 text-sm mb-6 font-medium">
              Está prestes a restaurar o ficheiro <strong>{pendingRestoreFile.name}</strong>. Os registos existentes com o mesmo código serão atualizados (o Livro de Auditoria ASAE permanece intacto).
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setPendingRestoreFile(null)}
                className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executeRestore}
                className="flex-1 py-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition-colors shadow-lg shadow-amber-500/30"
              >
                Sim, Restaurar
              </button>
            </div>
          </div>
        </div>
      )}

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

      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        userEmail={currentUser?.email}
      />

      {/* CARTÃO DE SUBSCRIÇÃO (SÓ PARA CLIENTES) */}
      {companyId !== 'master_junior' && (() => {
        const effectivePlan = plan || subscriptionPlan || (trialDaysLeft && trialDaysLeft > 7 ? 'mensal' : 'trial');
        const isPaidTimePlan = effectivePlan === 'mensal' || effectivePlan === 'trimestral' || effectivePlan === 'anual';
        const planTitle =
          effectivePlan === 'anual'
            ? 'Plano Anual Ativo'
            : effectivePlan === 'trimestral'
            ? 'Plano Trimestral Ativo'
            : effectivePlan === 'mensal'
            ? 'Plano Mensal Ativo'
            : 'Período de Teste';

        return (
          <div className="mb-8 bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden border border-slate-700">
            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div>
                <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mb-2">Estado da Conta</p>
                {status === 'active' ? (
                  <div className="flex items-center gap-3">
                    <div className="bg-amber-400/20 p-2.5 rounded-xl text-amber-400"><Crown size={32} /></div>
                    <div>
                      <h2 className="text-2xl font-black text-white">Premium Vitalício Ativo</h2>
                      <p className="text-xs font-bold text-amber-400/90 mt-0.5">Licença vitalícia sem mensalidades</p>
                    </div>
                  </div>
                ) : isPaidTimePlan ? (
                  <div className="flex items-center gap-3">
                    <div className="bg-emerald-500/20 p-2.5 rounded-xl text-emerald-400"><Crown size={32} /></div>
                    <div>
                      <h2 className="text-2xl font-black text-white">{planTitle}</h2>
                      <p className="text-xs font-bold text-emerald-400 mt-0.5">
                        Subscrição válida por mais {trialDaysLeft} {trialDaysLeft === 1 ? 'dia' : 'dias'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-500/20 p-2.5 rounded-xl text-blue-400"><Clock size={32} /></div>
                    <div>
                      <h2 className="text-2xl font-black text-white">Período de Teste ({trialDaysLeft} dias)</h2>
                      <p className="text-xs font-bold text-blue-300/80 mt-0.5">Acesso de avaliação gratuito</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                <div className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
                  <p className="text-slate-400 text-xs font-bold mb-1">Email</p>
                  <p className="text-white font-medium flex items-center gap-2 truncate"><Mail size={16}/> {currentUser?.email}</p>
                </div>
                {status !== 'active' && (
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(true)}
                    className="bg-amber-400 hover:bg-amber-300 text-slate-900 font-black px-5 py-4 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-400/20 whitespace-nowrap"
                  >
                    <CreditCard size={18} /> Ver Planos
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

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

      {/* PIN MESTRE DA GERÊNCIA (PROTEÇÃO DA ABA EQUIPA) */}
      <form onSubmit={handleSaveManagerPin} className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Lock className="text-indigo-600" /> PIN Mestre da Gerência (Acesso à Equipa)
          </h2>
          {storedManagerPin === '0000' && (
            <span className="text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-800 px-3 py-1 rounded-full">
              Padrão Inicial: 0000
            </span>
          )}
        </div>
        <p className="text-slate-500 text-sm font-medium mb-6">
          Este código de 4 dígitos tranca o acesso à aba <strong>Equipa</strong> para que apenas o administrador/gerente possa adicionar funcionários, remover colaboradores ou consultar PINs de assinatura.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5">
              <KeyRound size={16} className="text-slate-400" /> PIN Mestre Atual *
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              placeholder={storedManagerPin === '0000' ? '0000 (Padrão)' : '••••'}
              className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-center tracking-widest text-lg text-slate-800 shadow-inner"
              value={currentPinInput}
              onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5">
              <KeyRound size={16} className="text-indigo-500" /> Novo PIN Mestre (4 dígitos) *
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              placeholder="••••"
              className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-center tracking-widest text-lg text-slate-800 shadow-inner"
              value={newManagerPin}
              onChange={(e) => setNewManagerPin(e.target.value.replace(/\D/g, ''))}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingPin || currentPinInput.length !== 4 || newManagerPin.length !== 4}
            className="px-8 py-3.5 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors flex items-center gap-2 disabled:opacity-50 shadow-lg shadow-indigo-600/20"
          >
            {isSavingPin ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Atualizar PIN Mestre
          </button>
        </div>
      </form>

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
              <input type="file" accept=".json" className="hidden" onChange={handleSelectRestoreFile} disabled={isRestoring || isBackingUp} />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}