import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Thermometer, Plus, X, Loader2, Edit2, Trash2, Check, FileDown, CalendarDays } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCombined, generateHACCPReportSingleEquipment } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';

interface Equipment {
  id: string;
  name: string;
  type: 'frio' | 'congelacao' | 'quente';
  minTemp: number;
  maxTemp: number;
}

interface Staff {
  id: string;
  name: string;
  pin: string;
}

interface BatchRecord {
  equipmentId: string;
  equipmentName: string;
  type: string;
  temperature: string;
  minTemp: number;
  maxTemp: number;
  correctiveAction: string;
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

const generateSafeRandomTemp = (type: string) => {
  if (type === 'frio') return (Math.random() * (3.8 - 1.5) + 1.5).toFixed(1); 
  if (type === 'congelacao') return (Math.random() * (-19.0 - -22.5) + -22.5).toFixed(1);
  if (type === 'quente') return (Math.random() * (85 - 66) + 66).toFixed(1);
  return '';
};

export default function TemperatureForm() {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [records, setRecords] = useState<BatchRecord[]>([]);
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showAddEq, setShowAddEq] = useState(false);
  const [newEq, setNewEq] = useState<{name: string, type: 'frio' | 'congelacao' | 'quente'}>({ name: '', type: 'frio' });
  const [isAddingEq, setIsAddingEq] = useState(false);

  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [editEqData, setEditEqData] = useState<{name: string, type: string, minTemp: number, maxTemp: number}>({name: '', type: 'frio', minTemp: 0, maxTemp: 4});

  // Estados para PDF
  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [exportEq, setExportEq] = useState('Todos');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    const unsubEq = onSnapshot(collection(db, 'equipments'), (snapshot) => {
      const eqList: BatchRecord[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Equipment;
        eqList.push({
          equipmentId: doc.id,
          equipmentName: data.name,
          type: data.type,
          minTemp: data.minTemp,
          maxTemp: data.maxTemp,
          temperature: generateSafeRandomTemp(data.type),
          correctiveAction: '',
          warning: ''
        });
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

      const q = query(
        collection(db, 'temperature_logs'),
        where('date', '>=', start),
        where('date', '<=', end)
      );
      
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });

      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (logs.length === 0) {
        setExportError("Não existem registos neste mês.");
        setIsExporting(false);
        return;
      }

      if (exportEq === 'Todos') {
        await generateHACCPReportCombined(targetDate, logs);
      } else {
        const eqLogs = logs.filter(l => l.equipment === exportEq);
        if (eqLogs.length === 0) {
          setExportError(`A máquina "${exportEq}" não tem registos efetuados neste mês!`);
          setIsExporting(false);
          return;
        }
        await generateHACCPReportSingleEquipment(targetDate, logs, exportEq);
      }
    } catch (error) {
      setExportError("Erro ao gerar o PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddEquipment = async () => {
    if (!newEq.name) return;
    setIsAddingEq(true);
    setError('');
    try {
      let minTemp = 0, maxTemp = 4;
      if (newEq.type === 'congelacao') { minTemp = -24; maxTemp = -18; }
      if (newEq.type === 'quente') { minTemp = 65; maxTemp = 90; }

      await addDoc(collection(db, 'equipments'), { name: newEq.name, type: newEq.type, minTemp, maxTemp });
      setShowAddEq(false);
      setNewEq({ name: '', type: 'frio' });
    } catch (err) {
      setError('Erro ao criar equipamento.');
    } finally {
      setIsAddingEq(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editEqData.name.trim()) { setEditingEqId(null); return; }
    try {
      await updateDoc(doc(db, 'equipments', id), { name: editEqData.name, type: editEqData.type, minTemp: editEqData.minTemp, maxTemp: editEqData.maxTemp });
      setEditingEqId(null);
    } catch (err) { setError('Erro ao atualizar equipamento.'); }
  };

  const handleDeleteEquipment = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar? O histórico não se perde.')) {
      try { await deleteDoc(doc(db, 'equipments', id)); } catch (err) { setError('Erro ao apagar.'); }
    }
  };

  const handleTempChange = (index: number, newTemp: string) => {
    const updatedRecords = [...records];
    const rec = updatedRecords[index];
    rec.temperature = newTemp;
    
    if (newTemp === '') { rec.warning = ''; } 
    else {
      const tempNum = parseFloat(newTemp);
      if ((rec.type === 'frio' || rec.type === 'congelacao') && tempNum > rec.maxTemp) {
        rec.warning = `Acima do limite (${rec.maxTemp}ºC). Indique ação corretiva.`;
      } else if (rec.type === 'quente' && tempNum < rec.minTemp) {
        rec.warning = `Abaixo do limite (${rec.minTemp}ºC). Indique ação corretiva.`;
      } else {
        rec.warning = ''; rec.correctiveAction = '';
      }
    }
    setRecords(updatedRecords);
  };

  const handleActionChange = (index: number, action: string) => {
    const updatedRecords = [...records];
    updatedRecords[index].correctiveAction = action;
    setRecords(updatedRecords);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    
    if (records.length === 0) { setError('Não existem equipamentos criados.'); return; }
    if (!datetime || !staffId || !pin) { setError('Preencha os dados e PIN.'); return; }

    const needsAction = records.find(r => r.warning !== '' && r.correctiveAction.trim() === '');
    if (needsAction) { setError(`Falta ação corretiva no equipamento: ${needsAction.equipmentName}.`); return; }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) { setError('PIN incorreto.'); return; }

    setIsSubmitting(true);
    try {
      const dateISO = new Date(datetime).toISOString();
      const promises = records.map(rec => {
        return addDoc(collection(db, 'temperature_logs'), { equipment: rec.equipmentName, equipmentId: rec.equipmentId, temperature: parseFloat(rec.temperature), correctiveAction: rec.correctiveAction, date: dateISO, staffId: selectedStaff.id, staffName: selectedStaff.name, status: rec.warning ? 'critical' : 'ok' });
      });
      await Promise.all(promises);
      setSuccess(`Ronda guardada com sucesso!`);
      setTimeout(() => { navigate('/'); }, 2000);
    } catch (err) { setError('Erro ao guardar os registos.'); } 
    finally { setIsSubmitting(false); }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500">A carregar equipamentos...</div>;

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6 flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ronda de Temperaturas</h1>
          <p className="text-slate-500">Registe todos os equipamentos de uma só vez.</p>
        </div>

        {/* Caixa de Exportação de PDF */}
        <div className="bg-blue-50 border-2 border-blue-200 p-4 rounded-xl shadow-sm w-full md:w-auto">
          <h3 className="text-blue-900 font-bold mb-3 flex items-center gap-2"><FileDown size={18} /> Exportar Relatório</h3>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <select
              className="w-full p-2 border border-blue-200 rounded-lg outline-none text-sm focus:ring-2 focus:ring-blue-500 bg-white font-bold text-slate-700"
              value={exportEq} onChange={(e) => setExportEq(e.target.value)}
            >
              <option value="Todos">Todos (PDF Único)</option>
              {records.map(rec => <option key={rec.equipmentId} value={rec.equipmentName}>{rec.equipmentName}</option>)}
            </select>
            
            <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-blue-200 w-full">
              <CalendarDays size={18} className="text-blue-600" />
              <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full" />
            </div>
            
            <button onClick={handleExportPDF} disabled={isExporting} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-md">
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} PDF
            </button>
          </div>
          {exportError && <p className="mt-2 text-sm text-red-600 font-medium flex items-center gap-1"><AlertCircle size={14} /> {exportError}</p>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2"><Clock size={18} className="text-blue-500" /> Data e Hora desta Ronda</label>
          <input type="datetime-local" className="w-full sm:w-1/2 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <div>
              <h2 className="font-bold text-slate-700 flex items-center gap-2"><Thermometer size={18} /> Equipamentos ({records.length})</h2>
              <p className="text-xs text-slate-500 mt-1">Temperaturas pré-preenchidas com valores normais.</p>
            </div>
            <button type="button" onClick={() => setShowAddEq(!showAddEq)} className="text-sm bg-white border border-slate-200 text-blue-600 px-3 py-1.5 rounded-lg hover:bg-slate-50 font-medium flex items-center gap-1"><Plus size={16} /> Adicionar Equipamento</button>
          </div>

          {showAddEq && (
            <div className="p-4 bg-blue-50/50 border-b border-slate-100">
              <div className="flex justify-between items-center mb-3"><h3 className="text-sm font-bold text-slate-700">Novo Equipamento</h3><button type="button" onClick={() => setShowAddEq(false)}><X size={18} className="text-slate-400" /></button></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <input type="text" placeholder="Nome" className="p-2 border border-slate-300 rounded-md text-sm outline-none focus:border-blue-500" value={newEq.name} onChange={e => setNewEq({...newEq, name: e.target.value})} />
                <select className="p-2 border border-slate-300 rounded-md text-sm outline-none focus:border-blue-500" value={newEq.type} onChange={e => setNewEq({...newEq, type: e.target.value as any})}>
                  <option value="frio">Refrigeração (0º a 4º)</option><option value="congelacao">Congelação (-18º a -24º)</option><option value="quente">Vitrine Quente (65º a 90º)</option>
                </select>
              </div>
              <button type="button" onClick={handleAddEquipment} disabled={isAddingEq || !newEq.name} className="w-full py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 flex justify-center items-center gap-2">{isAddingEq ? <Loader2 size={16} className="animate-spin" /> : 'Guardar'}</button>
            </div>
          )}
          
          <div className="divide-y divide-slate-100">
            {records.map((rec, index) => (
              <div key={rec.equipmentId} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50 transition-colors group/item">
                <div className="flex-1">
                  {editingEqId === rec.equipmentId ? (
                    <div className="flex flex-wrap items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <input type="text" value={editEqData.name} onChange={(e) => setEditEqData({...editEqData, name: e.target.value})} className="p-1.5 border border-slate-300 rounded outline-none text-sm font-semibold w-full sm:w-auto min-w-[150px]"/>
                      <select value={editEqData.type} onChange={(e) => { const nt = e.target.value; setEditEqData({...editEqData, type: nt, minTemp: nt==='congelacao'?-24:nt==='quente'?65:0, maxTemp: nt==='congelacao'?-18:nt==='quente'?90:4}); }} className="p-1.5 border border-slate-300 rounded outline-none text-sm">
                        <option value="frio">Frio</option><option value="congelacao">Congelação</option><option value="quente">Quente</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <input type="number" value={editEqData.minTemp} onChange={(e) => setEditEqData({...editEqData, minTemp: parseFloat(e.target.value)})} className="p-1.5 w-16 border border-slate-300 rounded text-sm text-center"/>
                        <span className="text-slate-500 text-sm">a</span>
                        <input type="number" value={editEqData.maxTemp} onChange={(e) => setEditEqData({...editEqData, maxTemp: parseFloat(e.target.value)})} className="p-1.5 w-16 border border-slate-300 rounded text-sm text-center"/>
                      </div>
                      <div className="flex items-center gap-1 ml-auto">
                        <button type="button" onClick={() => handleSaveEdit(rec.equipmentId)} className="p-1.5 bg-emerald-100 text-emerald-700 rounded text-sm font-medium px-3 flex items-center gap-1"><Check size={16}/> Guardar</button>
                        <button type="button" onClick={() => setEditingEqId(null)} className="p-1.5 bg-slate-200 text-slate-700 rounded"><X size={16}/></button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="font-bold text-slate-800">{rec.equipmentName}</p>
                        <p className="text-xs text-slate-500">Limites: {rec.minTemp}º a {rec.maxTemp}º</p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover/item:opacity-100 transition-opacity">
                        <button type="button" onClick={() => { setEditingEqId(rec.equipmentId); setEditEqData({ name: rec.equipmentName, type: rec.type, minTemp: rec.minTemp, maxTemp: rec.maxTemp }); }} className="p-1.5 text-slate-400 hover:text-blue-600 bg-white border border-slate-200 rounded shadow-sm"><Edit2 size={14}/></button>
                        <button type="button" onClick={() => handleDeleteEquipment(rec.equipmentId)} className="p-1.5 text-slate-400 hover:text-red-600 bg-white border border-slate-200 rounded shadow-sm"><Trash2 size={14}/></button>
                      </div>
                    </div>
                  )}
                </div>
                
                {editingEqId !== rec.equipmentId && (
                  <>
                    <div className="w-full sm:w-32 shrink-0 relative">
                      <input type="number" step="0.1" className={`w-full p-2 pr-8 border rounded-lg outline-none font-semibold text-center ${rec.warning ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`} value={rec.temperature} onChange={(e) => handleTempChange(index, e.target.value)} />
                      <span className="absolute right-3 top-2.5 text-slate-400 text-sm font-medium">ºC</span>
                    </div>
                    {rec.warning && (
                      <div className="w-full sm:w-1/3 shrink-0">
                        <input type="text" placeholder="Ação corretiva (obrigatório)" className="w-full p-2 border border-red-300 rounded-lg outline-none text-sm" value={rec.correctiveAction} onChange={(e) => handleActionChange(index, e.target.value)} />
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm"><AlertCircle size={20} className="shrink-0" /><p className="font-bold">{error}</p></div>}
        {success && <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-start gap-3 text-sm"><CheckCircle2 size={20} className="shrink-0" /><p className="font-bold">{success}</p></div>}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><UserCircle className="text-blue-600" /> Assinatura</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem fez a verificação? *</label>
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
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end gap-3">
            <button type="submit" disabled={isSubmitting || records.length === 0} className="px-8 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"><Save size={20} /> Guardar</button>
          </div>
        </div>
      </form>
    </div>
  );
}