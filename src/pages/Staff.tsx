import { useState, useEffect, FormEvent } from 'react';
import { collection, onSnapshot, deleteDoc, doc, query, where, setDoc, getDoc, updateDoc, deleteField } from 'firebase/firestore'; 
import { db } from '../lib/firebase';
import { Users, Plus, Trash2, KeyRound, AlertCircle, CheckCircle2, UserCircle, Loader2, Eye, EyeOff, Pencil, X, Lock, ShieldCheck } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/firebaseErrors';
import { useAuth } from '../contexts/AuthContext'; 

interface Staff { 
  id: string; 
  name: string; 
  pin: string; 
}

export default function StaffManagement() {
  const { companyId } = useAuth(); 

  // BLOQUEIO DE GERÊNCIA (PIN MESTRE)
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [managerPin, setManagerPin] = useState('0000');
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [checkingConfig, setCheckingConfig] = useState(true);

  const [staff, setStaff] = useState<Staff[]>([]);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // CONTROLO DE VISIBILIDADE E EDIÇÃO DE PIN
  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [staffToEditPin, setStaffToEditPin] = useState<Staff | null>(null);
  const [newPinValue, setNewPinValue] = useState('');
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);

  // ESTADO DO MODAL PREMIUM DE ELIMINAÇÃO
  const [staffToDelete, setStaffToDelete] = useState<Staff | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Carregar o PIN Mestre configurado na empresa
  useEffect(() => {
    const fetchManagerPin = async () => {
      if (!companyId) {
        setCheckingConfig(false);
        return;
      }
      try {
        const companySnap = await getDoc(doc(db, 'companies', companyId));
        if (companySnap.exists() && companySnap.data().managerPin) {
          setManagerPin(companySnap.data().managerPin);
        } else {
          setManagerPin('0000');
        }
      } catch (err) {
        console.error('Erro ao verificar PIN Mestre:', err);
      } finally {
        setCheckingConfig(false);
      }
    };
    fetchManagerPin();
  }, [companyId]);

  // Só carrega a lista e os PINs da subcoleção privada DEPOIS de desbloquear com o PIN Mestre
  useEffect(() => {
    if (!companyId || !isUnlocked) return; 

    const q = query(collection(db, 'staff'), where('companyId', '==', companyId));

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const staffData = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Staff));
      
      const staffWithPins = await Promise.all(staffData.map(async (s) => {
        if (s.pin) {
          try {
            await setDoc(doc(db, 'staff', s.id, 'private', 'auth'), { pin: s.pin });
            await updateDoc(doc(db, 'staff', s.id), { pin: deleteField() });
          } catch (e) {
            console.error("Migration error", e);
          }
          return s;
        } else {
          const authDoc = await getDoc(doc(db, 'staff', s.id, 'private', 'auth'));
          return { ...s, pin: authDoc.exists() ? authDoc.data().pin : '----' };
        }
      }));
      
      setStaff(staffWithPins);
    });
    return () => unsubscribe();
  }, [companyId, isUnlocked]); 

  const handleUnlockSubmit = (e: FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    if (unlockPinInput === managerPin) {
      setIsUnlocked(true);
      setUnlockPinInput('');
    } else {
      setUnlockError('PIN Mestre incorreto. Acesso reservado à gerência.');
      setUnlockPinInput('');
    }
  };

  const togglePinVisibility = (staffId: string) => {
    setVisiblePins(prev => {
      const nextState = !prev[staffId];
      if (nextState) {
        setTimeout(() => {
          setVisiblePins(current => ({ ...current, [staffId]: false }));
        }, 5000);
      }
      return { ...prev, [staffId]: nextState };
    });
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (pin.length !== 4 || !/^\d+$/.test(pin)) {
      setError('O PIN deve conter exatamente 4 números.');
      return;
    }
    
    setLoading(true);
    try {
      const staffRef = doc(collection(db, 'staff'));
      // Gravar primeiro o PIN na subcoleção privada para que quando o onSnapshot disparar o PIN já exista
      await setDoc(doc(db, 'staff', staffRef.id, 'private', 'auth'), {
        pin
      });
      await setDoc(staffRef, { 
        companyId: companyId, 
        name: name.trim()
      });
      setSuccess(`Funcionário(a) ${name.trim()} adicionado(a) com sucesso!`);
      setName(''); 
      setPin('');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao adicionar funcionário.');
      handleFirestoreError(err, OperationType.CREATE, 'staff');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!staffToEditPin) return;
    setError('');
    setSuccess('');

    if (newPinValue.length !== 4 || !/^\d+$/.test(newPinValue)) {
      setError('O novo PIN deve conter exatamente 4 números.');
      return;
    }

    setIsUpdatingPin(true);
    try {
      await setDoc(doc(db, 'staff', staffToEditPin.id, 'private', 'auth'), {
        pin: newPinValue
      });
      setStaff(prev => prev.map(s => s.id === staffToEditPin.id ? { ...s, pin: newPinValue } : s));
      setSuccess(`PIN de ${staffToEditPin.name} atualizado com sucesso!`);
      setStaffToEditPin(null);
      setNewPinValue('');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao atualizar o PIN.');
      handleFirestoreError(err, OperationType.UPDATE, 'staff');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const confirmDelete = async () => {
    if (!staffToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'staff', staffToDelete.id, 'private', 'auth')).catch(() => {});
      await deleteDoc(doc(db, 'staff', staffToDelete.id));
      setStaffToDelete(null);
    } catch (err) {
      setError('Erro ao remover funcionário.');
      handleFirestoreError(err, OperationType.DELETE, 'staff');
    } finally {
      setIsDeleting(false);
    }
  };

  if (checkingConfig) {
    return (
      <div className="p-12 text-center text-slate-500">
        <Loader2 className="animate-spin mx-auto" size={32} />
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto mt-8 sm:mt-16 pb-12 animate-in fade-in">
        <div className="bg-white rounded-[2rem] shadow-xl border border-slate-200 overflow-hidden">
          <div className="p-8 bg-gradient-to-br from-slate-900 to-slate-800 text-center text-white relative overflow-hidden">
            <div className="w-16 h-16 bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner">
              <Lock size={32} />
            </div>
            <h1 className="text-2xl font-black tracking-tight">Área Restrita à Gerência</h1>
            <p className="text-slate-300 text-sm mt-1.5 font-medium">
              Introduza o PIN Mestre para gerir a equipa e consultar códigos de assinatura.
            </p>
          </div>

          <form onSubmit={handleUnlockSubmit} className="p-8 space-y-6">
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-wider text-center mb-3">
                PIN Mestre de Administrador (4 Dígitos)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                required
                autoFocus
                placeholder="••••"
                className="w-full p-4 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-600 outline-none font-mono text-center tracking-[0.6em] text-2xl font-black text-slate-800 bg-slate-50 shadow-inner transition-all"
                value={unlockPinInput}
                onChange={(e) => setUnlockPinInput(e.target.value.replace(/\D/g, ''))}
              />
              {managerPin === '0000' && (
                <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mt-3 text-center">
                  💡 PIN Mestre padrão: <strong>0000</strong> (Pode personalizá-lo na aba Definições).
                </p>
              )}
            </div>

            {unlockError && (
              <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertCircle size={18} className="shrink-0" />
                <span>{unlockError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={unlockPinInput.length !== 4}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black transition-all shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ShieldCheck size={20} /> Desbloquear Gestão de Equipa
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 relative">
      
      {/* MODAL ALTERAR PIN */}
      {staffToEditPin && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <form onSubmit={handleUpdatePin} className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 border border-slate-100 relative">
            <button type="button" onClick={() => { setStaffToEditPin(null); setNewPinValue(''); }} className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100">
              <X size={20} />
            </button>
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-inner">
              <KeyRound size={32} />
            </div>
            <h3 className="text-xl font-black text-slate-900 text-center mb-1">Alterar PIN</h3>
            <p className="text-slate-500 text-sm text-center mb-6 font-medium">Defina um novo PIN de 4 dígitos para <strong>{staffToEditPin.name}</strong>.</p>
            
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              autoFocus
              placeholder="••••"
              className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono text-center tracking-widest text-2xl bg-slate-50 mb-6"
              value={newPinValue}
              onChange={e => setNewPinValue(e.target.value.replace(/\D/g, ''))}
            />

            <div className="flex gap-3">
              <button type="button" onClick={() => { setStaffToEditPin(null); setNewPinValue(''); }} disabled={isUpdatingPin} className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50">
                Cancelar
              </button>
              <button type="submit" disabled={isUpdatingPin || newPinValue.length !== 4} className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-blue-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
                {isUpdatingPin ? <Loader2 size={18} className="animate-spin" /> : 'Guardar PIN'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL APAGAR PREMIUM */}
      {staffToDelete && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 text-center border border-slate-100 relative overflow-hidden">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner relative z-10"><Trash2 size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 mb-3 relative z-10">Remover Funcionário?</h3>
            <p className="text-slate-500 mb-8 font-medium relative z-10">Tem a certeza que quer remover <strong>{staffToDelete.name}</strong> da equipa? Deixará de poder assinar novos registos.</p>
            <div className="flex gap-3 relative z-10">
              <button onClick={() => setStaffToDelete(null)} disabled={isDeleting} className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50">Cancelar</button>
              <button onClick={confirmDelete} disabled={isDeleting} className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
                {isDeleting ? <Loader2 size={18} className="animate-spin"/> : 'Sim, Remover'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><Users className="text-blue-600" size={36}/> Gestão de Equipa</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Adicione a sua equipa e defina o PIN pessoal e intransmissível para assinarem os registos HACCP.</p>
        </div>
        <button
          type="button"
          onClick={() => { setIsUnlocked(false); setVisiblePins({}); }}
          className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-md transition-all shrink-0"
        >
          <Lock size={16} /> Trancar Ecrã
        </button>
      </div>
      
      {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24} className="shrink-0"/><p>{error}</p></div>}
      {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24} className="shrink-0"/><p>{success}</p></div>}

      {/* FORMULÁRIO DE ADIÇÃO PREMIUM */}
      <form onSubmit={handleAdd} className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden mb-10">
        <div className="p-6 sm:p-8 bg-gradient-to-r from-blue-600 to-indigo-600">
          <h2 className="text-xl font-bold text-white flex items-center gap-3"><UserCircle size={24} /> Novo Funcionário</h2>
        </div>
        
        <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-end">
          <div className="flex-1 w-full">
            <label className="block text-sm font-bold text-slate-700 mb-2">Nome Completo *</label>
            <input 
              type="text" 
              required 
              placeholder="Ex: Ana Costa"
              className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 bg-slate-50 shadow-inner" 
              value={name} 
              onChange={e => setName(e.target.value)} 
            />
          </div>
          <div className="w-full sm:w-48">
            <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5">
              <KeyRound size={16} className="text-slate-400" /> PIN (4 dígitos) *
            </label>
            <input 
              type="password"
              inputMode="numeric"
              maxLength={4} 
              pattern="\d{4}" 
              required 
              placeholder="••••"
              className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono text-center tracking-widest text-lg bg-white shadow-sm" 
              value={pin} 
              onChange={e => setPin(e.target.value.replace(/\D/g, ''))} 
            />
          </div>
          <button 
            type="submit" 
            disabled={loading}
            className="w-full sm:w-auto bg-blue-600 text-white px-8 py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-700 font-bold disabled:opacity-50 shadow-[0_0_15px_rgba(37,99,235,0.4)] transform hover:-translate-y-0.5 transition-all"
          >
            {loading ? <Loader2 size={20} className="animate-spin" /> : <Plus size={20}/>} Adicionar
          </button>
        </div>
      </form>

      {/* LISTA DE EQUIPA PREMIUM */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-3"><Users className="text-slate-400" size={24}/> Equipa Ativa</h2>
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">PINs ocultos por segurança (ocultam automaticamente após 5s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white text-slate-400 text-xs uppercase tracking-widest border-b border-slate-100">
                <th className="p-6 font-bold">Nome</th>
                <th className="p-6 font-bold">PIN de Assinatura</th>
                <th className="p-6 font-bold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-10 text-center text-slate-500 font-medium">
                    Ainda não adicionou nenhum funcionário.
                  </td>
                </tr>
              ) : (
                staff.map(s => {
                  const isPinShown = !!visiblePins[s.id];
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="p-6 text-base font-bold text-slate-800">{s.name}</td>
                      <td className="p-6">
                        <div className="inline-flex items-center gap-2">
                          <span className="bg-slate-100 text-slate-700 font-mono font-bold px-4 py-2 rounded-lg tracking-widest border border-slate-200 shadow-inner min-w-[5rem] text-center select-none">
                            {isPinShown ? s.pin : '••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePinVisibility(s.id)}
                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title={isPinShown ? 'Ocultar PIN' : 'Mostrar PIN temporariamente (5s)'}
                          >
                            {isPinShown ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </td>
                      <td className="p-6 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => { setStaffToEditPin(s); setNewPinValue(''); }}
                            className="p-2.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                            title="Alterar PIN"
                          >
                            <Pencil size={18} />
                          </button>
                          <button 
                            type="button"
                            onClick={() => setStaffToDelete(s)} 
                            className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                            title="Remover funcionário"
                          >
                            <Trash2 size={20}/>
                          </button>
                        </div>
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
  );
}