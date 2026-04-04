import { useState, useEffect, FormEvent } from 'react';
import { collection, addDoc, onSnapshot, deleteDoc, doc, query, where, setDoc, getDoc, updateDoc, deleteField } from 'firebase/firestore'; 
import { db } from '../lib/firebase';
import { Users, Plus, Trash2, KeyRound, AlertCircle, CheckCircle2, UserCircle, Loader2 } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/firebaseErrors';
import { useAuth } from '../contexts/AuthContext'; 

interface Staff { 
  id: string; 
  name: string; 
  pin: string; 
}

export default function StaffManagement() {
  const { companyId } = useAuth(); 

  const [staff, setStaff] = useState<Staff[]>([]);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // ESTADO DO NOVO MODAL PREMIUM DE ELIMINAÇÃO
  const [staffToDelete, setStaffToDelete] = useState<Staff | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!companyId) return; 

    const q = query(collection(db, 'staff'), where('companyId', '==', companyId));

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const staffData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Staff));
      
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
  }, [companyId]); 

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
      const staffRef = await addDoc(collection(db, 'staff'), { 
        companyId: companyId, 
        name 
      });
      await setDoc(doc(db, 'staff', staffRef.id, 'private', 'auth'), {
        pin
      });
      setSuccess(`Funcionário(a) ${name} adicionado(a) com sucesso!`);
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

  const confirmDelete = async () => {
    if (!staffToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'staff', staffToDelete.id));
      setStaffToDelete(null);
    } catch (err) {
      setError('Erro ao remover funcionário.');
      handleFirestoreError(err, OperationType.DELETE, 'staff');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 relative">
      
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
          <p className="text-slate-500 mt-2 text-lg font-medium">Adicione a sua equipa e defina o PIN para assinarem os registos HACCP.</p>
        </div>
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
              type="text" 
              maxLength={4} 
              pattern="\d{4}" 
              required 
              placeholder="••••"
              className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono text-center tracking-widest text-lg bg-white shadow-sm" 
              value={pin} 
              onChange={e => setPin(e.target.value)} 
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
        <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100">
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-3"><Users className="text-slate-400" size={24}/> Equipa Ativa</h2>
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
                staff.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors group">
                    <td className="p-6 text-base font-bold text-slate-800">{s.name}</td>
                    <td className="p-6">
                      <span className="bg-slate-100 text-slate-600 font-mono font-bold px-4 py-2 rounded-lg tracking-widest border border-slate-200 shadow-inner">
                        {s.pin}
                      </span>
                    </td>
                    <td className="p-6 text-center">
                      <button 
                        onClick={() => setStaffToDelete(s)} 
                        className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors opacity-100 sm:opacity-0 group-hover:opacity-100"
                        title="Remover funcionário"
                      >
                        <Trash2 size={20}/>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}