import { useState, useEffect, FormEvent } from 'react';
import { collection, addDoc, onSnapshot, deleteDoc, doc, query, where } from 'firebase/firestore'; // <-- Adicionamos query e where
import { db } from '../lib/firebase';
import { Users, Plus, Trash2, KeyRound, AlertCircle } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/firebaseErrors';
import { useAuth } from '../contexts/AuthContext'; // <-- 1. IMPORTAMOS O CÉREBRO AQUI

interface Staff { 
  id: string; 
  name: string; 
  pin: string; 
}

export default function StaffManagement() {
  const { companyId } = useAuth(); // <-- 2. PUXAMOS O CARIMBO DE SEGURANÇA

  const [staff, setStaff] = useState<Staff[]>([]);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return; // Se não tem carimbo, aguarda

    // 3. FILTRO: Traz SÓ os funcionários que pertencem a esta empresa
    const q = query(collection(db, 'staff'), where('companyId', '==', companyId));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setStaff(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Staff)));
    });
    return () => unsubscribe();
  }, [companyId]); // Atualiza se a empresa mudar

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (pin.length !== 4 || !/^\d+$/.test(pin)) {
      setError('O PIN deve conter exatamente 4 números.');
      return;
    }
    
    setLoading(true);
    try {
      // 4. CARIMBO: Associa o novo funcionário à sua empresa
      await addDoc(collection(db, 'staff'), { 
        companyId: companyId, 
        name, 
        pin 
      });
      setName(''); 
      setPin('');
    } catch (err) {
      setError('Erro ao adicionar funcionário.');
      handleFirestoreError(err, OperationType.CREATE, 'staff');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
  };

  const confirmDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'staff', id));
    } catch (err) {
      setError('Erro ao remover funcionário.');
      handleFirestoreError(err, OperationType.DELETE, 'staff');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Users className="text-blue-600" /> Gestão de Equipa
        </h1>
        <p className="text-slate-500 mt-1">Adicione os funcionários e defina o PIN de 4 dígitos para assinarem os registos HACCP.</p>
      </div>
      
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm">
          <AlertCircle size={20} className="shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col sm:flex-row gap-4 items-end">
        <div className="flex-1 w-full">
          <label className="block text-sm font-medium text-slate-700 mb-1">Nome do Funcionário</label>
          <input 
            type="text" 
            required 
            placeholder="Ex: Ana Costa"
            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" 
            value={name} 
            onChange={e => setName(e.target.value)} 
          />
        </div>
        <div className="w-full sm:w-40">
          <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
            <KeyRound size={14} /> PIN (4 dígitos)
          </label>
          <input 
            type="text" 
            maxLength={4} 
            pattern="\d{4}" 
            required 
            placeholder="Ex: 1234"
            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-center tracking-widest" 
            value={pin} 
            onChange={e => setPin(e.target.value)} 
          />
        </div>
        <button 
          type="submit" 
          disabled={loading}
          className="w-full sm:w-auto bg-blue-600 text-white px-6 py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-blue-700 font-medium disabled:opacity-50"
        >
          <Plus size={20}/> Adicionar
        </button>
      </form>

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              <th className="p-4 font-medium text-slate-600">Nome</th>
              <th className="p-4 font-medium text-slate-600">PIN de Assinatura</th>
              <th className="p-4 text-right font-medium text-slate-600">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={3} className="p-8 text-center text-slate-500">
                  Ainda não adicionou nenhum funcionário.
                </td>
              </tr>
            ) : (
              staff.map(s => (
                <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4 font-medium text-slate-900">{s.name}</td>
                  <td className="p-4">
                    <span className="bg-slate-100 text-slate-700 font-mono px-3 py-1 rounded-md tracking-widest">
                      {s.pin}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {deletingId === s.id ? (
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-sm text-slate-500">Remover?</span>
                        <button onClick={() => confirmDelete(s.id)} className="text-sm bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600">Sim</button>
                        <button onClick={() => setDeletingId(null)} className="text-sm bg-slate-200 text-slate-700 px-3 py-1 rounded hover:bg-slate-300">Não</button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => handleDelete(s.id)} 
                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remover funcionário"
                      >
                        <Trash2 size={20}/>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}