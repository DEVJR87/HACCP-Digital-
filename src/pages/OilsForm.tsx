import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Droplet, Plus, X, Loader2, Edit2, Trash2, Check, FileDown, CalendarDays } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportOils } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';

interface Equipment {
  id: string;
  name: string;
  type: string;
}

interface Staff {
  id: string;
  name: string;
  pin: string;
}

interface OilRecord {
  equipmentId: string;
  equipmentName: string;
  evaluation: 'Bom' | 'Aceitável' | 'Substituir';
  polarCompounds: string;
  action: 'Nenhuma' | 'Filtragem' | 'Mudança de Óleo';
  warning: string;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const getCurrentMonthYYYYMM = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function OilsForm() {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [records, setRecords] = useState<OilRecord[]>([]);
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showAddEq, setShowAddEq] = useState(false);
  const [newEqName, setNewEqName] = useState('');
  const [isAddingEq, setIsAddingEq] = useState(false);

  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [editEqName, setEditEqName] = useState('');

  // Estados PDF
  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    const unsubEq = onSnapshot(collection(db, 'equipments'), (snapshot) => {
      const eqList: OilRecord[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Equipment;
        if (data.type === 'fritadeira') {
          eqList.push({
            equipmentId: doc.id,
            equipmentName: data.name,
            evaluation: 'Bom',
            polarCompounds: '',
            action: 'Nenhuma',
            warning: ''
          });
        }
      });
      eqList.sort((a, b) => a.equipmentName.localeCompare(b.equipmentName));
      setRecords(eqList);
      setIsLoading(false);
    });

    const unsubStaff = onSnapshot(collection(db, 'staff'), (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    return () => { unsubEq(); unsubStaff(); };
  }, []);

  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString();
      const end = endOfMonth(targetDate).toISOString();

      const q = query(collection(db, 'oil_logs'), where('date', '>=', start), where('date', '<=', end));
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => logs.push({ id: doc.id, ...doc.data() }));
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (logs.length === 0) {
        setExportError("Não existem registos de óleos neste mês.");
        setIsExporting(false); return;
      }
      await generateHACCPReportOils(targetDate, logs);
    } catch (err) {
      setExportError('Erro ao gerar o PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddEquipment = async () => {
    if (!newEqName) return;
    setIsAddingEq(true); setError('');
    try {
      await addDoc(collection(db, 'equipments'), { name: newEqName, type: 'fritadeira', minTemp: 0, maxTemp: 0 });
      setShowAddEq(false); setNewEqName('');
    } catch (err) { setError('Erro ao criar fritadeira.'); } finally { setIsAddingEq(false); }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editEqName.trim()) { setEditingEqId(null); return; }
    try {
      await updateDoc(doc(db, 'equipments', id), { name: editEqName });
      setEditingEqId(null);
    } catch (err) { setError('Erro ao atualizar a fritadeira.'); }
  };

  const handleDeleteEquipment = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar esta fritadeira?')) {
      try { await deleteDoc(doc(db, 'equipments', id)); } catch (err) { setError('Erro ao apagar.'); }
    }
  };

  const handleRecordChange = (index: number, field: keyof OilRecord, value: string) => {
    const updatedRecords = [...records];
    const rec = updatedRecords[index];
    // @ts-ignore
    rec[field] = value;

    if (field === 'polarCompounds' || field === 'evaluation') {
      const polar = parseFloat(rec.polarCompounds);
      if (polar >= 25) {
        rec.warning = 'Compostos no limite ou acima (25%). Obrigatório mudar o óleo!'; rec.action = 'Mudança de Óleo';
      } else if (rec.evaluation === 'Substituir') {
        rec.warning = 'Avaliação visual negativa. Obrigatório mudar o óleo!'; rec.action = 'Mudança de Óleo';
      } else { rec.warning = ''; }
    }
    setRecords(updatedRecords);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');
    
    if (records.length === 0) { setError('Não existem fritadeiras criadas.'); return; }
    if (!datetime || !staffId || !pin) { setError('Preencha o PIN.'); return; }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) { setError('PIN incorreto.'); return; }

    setIsSubmitting(true);
    try {
      const dateISO = new Date(datetime).toISOString();
      const promises = records.map(rec => {
        return addDoc(collection(db, 'oil_logs'), { equipment: rec.equipmentName, equipmentId: rec.equipmentId, evaluation: rec.evaluation, polarCompounds: rec.polarCompounds ? parseFloat(rec.polarCompounds) : null, action: rec.action, date: dateISO, staffId: selectedStaff.id, staffName: selectedStaff.name, status: rec.warning ? 'critical' : 'ok' });
      });
      await Promise.all(promises);
      setSuccess(`Registo de óleos guardado com sucesso!`);
      setTimeout(() => { navigate('/'); }, 2000);
    } catch (err) { setError('Erro ao guardar os registos.'); } finally { setIsSubmitting(false); }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500">A carregar...</div>;

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6 flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Registo de Óleos</h1>
          <p className="text-slate-500">Avaliação visual e controlo de compostos polares.</p>
        </div>

        <div className="bg-amber-50 border-2 border-amber-200 p-4 rounded-xl shadow-sm w-full md:w-auto">
          <h3 className="text-amber-900 font-bold mb-3 flex items-center gap-2"><FileDown size={18} /> Exportar Relatório</h3>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-amber-200 w-full">
              <CalendarDays size={18} className="text-amber-600" />
              <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full" />
            </div>
            <button onClick={handleExportPDF} disabled={isExporting} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-amber-500 text-white px-5 py-2 rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50 text-sm font-bold shadow-md">
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} PDF
            </button>
          </div>
          {exportError && <p className="mt-2 text-sm text-red-600 font-medium flex items-center gap-1"><AlertCircle size={14} /> {exportError}</p>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2"><Clock size={18} className="text-amber-500" /> Data e Hora do Registo</label>
          <input type="datetime-local" className="w-full sm:w-1/2 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <h2 className="font-bold text-slate-700 flex items-center gap-2"><Droplet size={18} className="text-amber-500" /> Fritadeiras ({records.length})</h2>
            <button type="button" onClick={() => setShowAddEq(!showAddEq)} className="text-sm bg-white border border-slate-200 text-amber-600 px-3 py-1.5 rounded-lg hover:bg-slate-50 font-medium flex items-center gap-1"><Plus size={16} /> Adicionar</button>
          </div>

          {showAddEq && (
            <div className="p-4 bg-amber-50/50 border-b border-slate-100">
              <div className="flex justify-between items-center mb-3"><h3 className="text-sm font-bold text-slate-700">Nova Fritadeira</h3><button type="button" onClick={() => setShowAddEq(false)}><X size={18} className="text-slate-400" /></button></div>
              <input type="text" placeholder="Nome" className="w-full mb-3 p-2 border border-slate-300 rounded-md text-sm outline-none focus:border-amber-500" value={newEqName} onChange={e => setNewEqName(e.target.value)} />
              <button type="button" onClick={handleAddEquipment} disabled={isAddingEq || !newEqName} className="w-full py-2 bg-amber-600 text-white text-sm font-medium rounded-md hover:bg-amber-700 flex justify-center items-center gap-2">{isAddingEq ? <Loader2 size={16} className="animate-spin" /> : 'Guardar'}</button>
            </div>
          )}
          
          <div className="divide-y divide-slate-100">
            {records.map((rec, index) => (
              <div key={rec.equipmentId} className="p-4 flex flex-col lg:flex-row lg:items-center gap-4 hover:bg-slate-50 transition-colors group/item">
                <div className="w-full lg:w-48 shrink-0">
                  {editingEqId === rec.equipmentId ? (
                    <div className="flex items-center gap-2 mb-1">
                      <input type="text" value={editEqName} onChange={(e) => setEditEqName(e.target.value)} className="p-1.5 border border-amber-400 rounded outline-none text-sm font-semibold focus:ring-2 focus:ring-amber-500 w-full" autoFocus />
                      <button type="button" onClick={() => handleSaveEdit(rec.equipmentId)} className="p-1.5 bg-emerald-100 text-emerald-700 rounded"><Check size={16} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-800">{rec.equipmentName}</p>
                      <div className="flex items-center gap-1 opacity-0 group-hover/item:opacity-100 transition-opacity">
                        <button type="button" onClick={() => { setEditingEqId(rec.equipmentId); setEditEqName(rec.equipmentName); }} className="p-1 text-slate-400 hover:text-amber-600 rounded"><Edit2 size={14} /></button>
                        <button type="button" onClick={() => handleDeleteEquipment(rec.equipmentId)} className="p-1 text-slate-400 hover:text-red-600 rounded"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Avaliação</label>
                    <select className={`w-full p-2 border rounded-md text-sm outline-none ${rec.warning ? 'border-red-300 bg-red-50' : 'border-slate-200'}`} value={rec.evaluation} onChange={(e) => handleRecordChange(index, 'evaluation', e.target.value)}>
                      <option value="Bom">Bom (Claro)</option><option value="Aceitável">Aceitável</option><option value="Substituir">Mau (Fumo)</option>
                    </select>
                  </div>
                  <div className="relative">
                    <label className="block text-xs text-slate-500 mb-1">% Polares</label>
                    <input type="number" placeholder="15" className={`w-full p-2 pr-6 border rounded-md text-sm outline-none ${rec.warning && parseFloat(rec.polarCompounds)>=25 ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`} value={rec.polarCompounds} onChange={(e) => handleRecordChange(index, 'polarCompounds', e.target.value)} />
                    <span className="absolute right-2 top-7 text-slate-400 text-xs font-medium">%</span>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Ação</label>
                    <select className="w-full p-2 border border-slate-200 rounded-md text-sm outline-none" value={rec.action} onChange={(e) => handleRecordChange(index, 'action', e.target.value)}>
                      <option value="Nenhuma">Nenhuma</option><option value="Filtragem">Filtragem</option><option value="Mudança de Óleo">Mudança</option>
                    </select>
                  </div>
                </div>
                {rec.warning && <div className="w-full text-xs text-red-600 flex items-center gap-1 mt-2 lg:mt-0"><AlertCircle size={14} /> {rec.warning}</div>}
              </div>
            ))}
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm"><AlertCircle size={20} className="shrink-0" /><p className="font-bold">{error}</p></div>}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><UserCircle className="text-amber-600" /> Assinatura</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem verificou? *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg outline-none" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><KeyRound size={14} /> PIN *</label>
              <input type="password" maxLength={4} className="w-full p-3 border border-slate-200 rounded-lg outline-none font-mono tracking-widest" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting || records.length === 0} className="px-8 py-3 bg-amber-500 text-white font-bold rounded-lg hover:bg-amber-600 flex items-center gap-2 disabled:opacity-50"><Save size={20} /> Guardar</button>
          </div>
        </div>
      </form>
    </div>
  );
}