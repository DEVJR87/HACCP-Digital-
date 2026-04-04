import { useState, useEffect } from 'react';
import { Save, AlertCircle, Thermometer, CheckCircle2, XCircle, Sun, Moon, UserCircle, KeyRound, Loader2, FileDown, CalendarDays, Settings, Plus, Trash2, X, Clock } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCombined, generateHACCPReportSingleEquipment } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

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

interface RoundStatus {
  done: boolean;
  time?: string;
  staffName?: string;
}

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function TemperatureForm() {
  const { companyId } = useAuth(); 

  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [temperatures, setTemperatures] = useState<Record<string, string>>({});
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Estados para a Exportação de PDF
  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [exportGroup, setExportGroup] = useState('Todos (Combinado)');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  // Estado Inteligente das Rondas de Hoje
  const [morningRound, setMorningRound] = useState<RoundStatus>({ done: false });
  const [eveningRound, setEveningRound] = useState<RoundStatus>({ done: false });

  // ESTADOS PARA GERIR EQUIPAMENTOS
  const [showEqModal, setShowEqModal] = useState(false);
  const [newEqName, setNewEqName] = useState('');
  const [newEqType, setNewEqType] = useState('refrigeracao');
  const [isManagingEq, setIsManagingEq] = useState(false);
  const [eqError, setEqError] = useState('');

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const todayStr = new Date().toLocaleDateString('pt-PT');
      
      const q = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId));
      const snap = await getDocs(q);
      
      let mRound: RoundStatus = { done: false };
      let eRound: RoundStatus = { done: false };

      snap.forEach(doc => {
        const data = doc.data();
        const logDate = new Date(data.date);
        const logDateStr = logDate.toLocaleDateString('pt-PT');
        
        if (logDateStr === todayStr) {
          const timeStr = logDate.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
          
          if (logDate.getHours() < 15) {
            mRound = { done: true, time: timeStr, staffName: data.staffName };
          } else {
            eRound = { done: true, time: timeStr, staffName: data.staffName };
          }
        }
      });

      setMorningRound(mRound);
      setEveningRound(eRound);
    } catch (err) {
      console.error("Erro ao procurar rondas de hoje:", err);
    }
  };

  useEffect(() => {
    if (!companyId) return;

    const qEq = query(collection(db, 'equipments'), where('companyId', '==', companyId));
    const unsubEq = onSnapshot(qEq, (snapshot) => {
      const eqList: Equipment[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Equipment;
        if (data.type !== 'fritadeira') eqList.push({ id: doc.id, ...data });
      });
      setEquipments(eqList.sort((a, b) => a.name.localeCompare(b.name)));
    });

    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => { unsubEq(); unsubStaff(); };
  }, [companyId]);

  const handleTempChange = (id: string, value: string) => {
    setTemperatures(prev => ({ ...prev, [id]: value }));
  };

  const getLimits = (type: string) => {
    switch (type) {
      case 'congelacao': return '-18º a -22º';
      case 'quente': return '> 65º';
      default: return '0º a 5º';
    }
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setEqError('');
    if (!newEqName.trim()) {
      setEqError('O nome do equipamento é obrigatório.');
      return;
    }
    setIsManagingEq(true);
    try {
      await addDoc(collection(db, 'equipments'), {
        companyId: companyId,
        name: newEqName.trim(),
        type: newEqType
      });
      setNewEqName('');
    } catch (err) {
      setEqError('Erro ao adicionar o equipamento.');
    } finally {
      setIsManagingEq(false);
    }
  };

  const handleDeleteEquipment = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar este equipamento?')) {
      try {
        await deleteDoc(doc(db, 'equipments', id));
      } catch (err) {
        console.error('Erro ao apagar:', err);
      }
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); 
      const end = endOfMonth(targetDate).toISOString();
      
      // OTIMIZAÇÃO: Filtro por Empresa E Datas diretamente na BD
      const q = query(
        collection(db, 'temperature_logs'), 
        where('companyId', '==', companyId),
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
        setExportError(`Não existem registos de temperaturas neste mês.`); setIsExporting(false); return;
      }

      if (exportGroup === 'Todos (Combinado)') {
        await generateHACCPReportCombined(targetDate, logs);
      } else {
        const eqLogs = logs.filter(l => l.equipment === exportGroup);
        if (eqLogs.length === 0) {
          setExportError(`O equipamento "${exportGroup}" não tem registos neste mês!`); setIsExporting(false); return;
        }
        await generateHACCPReportSingleEquipment(targetDate, logs, exportGroup);
      }
    } catch (err: any) { 
      console.error(err);
      setExportError('Erro a gerar PDF. Veja a consola (F12) se precisar criar o Índice Composto!'); 
    } finally { 
      setIsExporting(false); 
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');

    if (Object.keys(temperatures).length === 0) {
      setError('Preencha pelo menos uma temperatura.'); return;
    }
    if (!datetime || !staffId || !pin) {
      setError('Por favor, selecione a data/hora, o seu nome e insira o PIN.'); return;
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) {
      setError('PIN incorreto para o funcionário selecionado.'); return;
    }

    setIsSubmitting(true);
    try {
      const dateIso = new Date(datetime).toISOString();
      const promises = Object.entries(temperatures).map(([eqId, tempStr]) => {
        const eq = equipments.find(e => e.id === eqId);
        if (!eq || tempStr.trim() === '') return Promise.resolve();

        const temp = parseFloat(tempStr.replace(',', '.'));
        let status = 'ok';
        
        if (eq.type === 'congelacao' && temp > -15) status = 'critical';
        else if (eq.type === 'refrigeracao' && temp > 8) status = 'critical';
        else if (eq.type === 'quente' && temp < 60) status = 'critical';

        return addDoc(collection(db, 'temperature_logs'), {
          companyId: companyId,
          equipment: eq.name,
          equipmentId: eq.id,
          temperature: temp,
          correctiveAction: status === 'critical' ? 'Avisar Gerência / Verificar Frio' : '',
          date: dateIso,
          staffId: selectedStaff.id,
          staffName: selectedStaff.name,
          status
        });
      });

      await Promise.all(promises);
      setSuccess('Temperaturas registadas com sucesso!');
      setTemperatures({}); 
      setPin('');
      setDatetime(getCurrentDateTimeLocal());
      
      await fetchTodayStatus();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar temperaturas.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-4xl mx-auto pb-12 relative">
      
      {showEqModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2"><Settings className="text-blue-600"/> Gerir Equipamentos</h3>
              <button onClick={() => {setShowEqModal(false); setEqError('');}} className="text-slate-400 hover:bg-slate-100 p-1 rounded-full"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleAddEquipment} className="mb-6 flex flex-col gap-3">
              <input type="text" placeholder="Nome da Máquina (Ex: Arca 2)" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" value={newEqName} onChange={(e) => setNewEqName(e.target.value)} />
              <div className="flex gap-2">
                <select className="flex-1 p-3 border rounded-lg outline-none text-sm bg-slate-50 font-bold" value={newEqType} onChange={(e) => setNewEqType(e.target.value)}>
                  <option value="refrigeracao">Refrigeração (0º a 5º)</option>
                  <option value="congelacao">Congelação (-18º a -22º)</option>
                  <option value="quente">Estufa Quente (&gt; 65º)</option>
                </select>
                <button type="submit" disabled={isManagingEq} className="px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center justify-center disabled:opacity-50">
                  {isManagingEq ? <Loader2 size={18} className="animate-spin" /> : <Plus size={20} />}
                </button>
              </div>
              {eqError && <p className="text-xs text-red-600 font-bold flex items-center gap-1"><AlertCircle size={14}/> {eqError}</p>}
            </form>

            <div className="flex-1 overflow-y-auto pr-2 space-y-2 min-h-[200px]">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Máquinas Atuais ({equipments.length})</h4>
              {equipments.map(eq => (
                <div key={eq.id} className="flex justify-between items-center p-3 bg-slate-50 border rounded-lg hover:border-blue-200 transition-colors">
                  <div>
                    <p className="font-bold text-sm text-slate-800">{eq.name}</p>
                    <p className="text-[10px] text-slate-500 uppercase">{eq.type}</p>
                  </div>
                  <button onClick={() => handleDeleteEquipment(eq.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16}/></button>
                </div>
              ))}
              {equipments.length === 0 && <p className="text-sm text-slate-400 text-center py-4">Nenhuma máquina registada.</p>}
            </div>
          </div>
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Registo de Temperaturas</h1>
        <p className="text-slate-500">Controlo diário de equipamentos de frio e quente.</p>
      </div>

      <div className="bg-blue-50 border-2 border-blue-200 p-4 rounded-xl mb-6 shadow-sm">
        <h3 className="text-blue-900 font-bold mb-3 flex items-center gap-2"><FileDown size={18} /> Exportar Relatório em PDF</h3>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full">
            <select className="w-full p-3 border border-blue-200 rounded-lg outline-none text-sm focus:ring-2 focus:ring-blue-500 bg-white font-bold text-slate-700 shadow-sm" value={exportGroup} onChange={(e) => setExportGroup(e.target.value)}>
              <option value="Todos (Combinado)">Todos os Equipamentos (Grelha Combinada)</option>
              {equipments.map(eq => <option key={eq.id} value={eq.name}>{eq.name} (Folha Individual)</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-lg border border-blue-200 w-full sm:w-auto shadow-sm">
            <CalendarDays size={20} className="text-blue-600" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-md">
            {isExporting ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />} Descarregar PDF
          </button>
        </div>
        {exportError && <p className="mt-3 text-sm text-red-600 font-medium flex items-center gap-1"><AlertCircle size={16} /> {exportError}</p>}
      </div>

      <div className="mb-8 bg-blue-50/50 border border-blue-100 rounded-xl p-4 shadow-sm">
        <h3 className="text-sm font-bold text-blue-900 mb-3 flex items-center gap-2">
          <AlertCircle size={16} /> Estado dos Registos de Hoje
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`p-4 rounded-lg border flex items-center gap-4 ${morningRound.done ? 'bg-white border-emerald-200' : 'bg-white border-red-200 shadow-[0_0_8px_rgba(220,38,38,0.15)]'}`}>
            <div className={`p-2 rounded-full ${morningRound.done ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              <Sun size={24} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-slate-800">Ronda da Manhã</p>
              {morningRound.done ? (
                <p className="text-xs text-slate-500 mt-0.5">✅ Feita por <strong>{morningRound.staffName}</strong> às {morningRound.time}</p>
              ) : (
                <p className="text-xs text-red-600 font-bold mt-0.5 flex items-center gap-1"><XCircle size={12}/> Pendente (Até às 15:00)</p>
              )}
            </div>
          </div>

          <div className={`p-4 rounded-lg border flex items-center gap-4 ${eveningRound.done ? 'bg-white border-emerald-200' : 'bg-white border-red-200 shadow-[0_0_8px_rgba(220,38,38,0.15)]'}`}>
            <div className={`p-2 rounded-full ${eveningRound.done ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              <Moon size={24} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-slate-800">Ronda da Tarde/Noite</p>
              {eveningRound.done ? (
                <p className="text-xs text-slate-500 mt-0.5">✅ Feita por <strong>{eveningRound.staffName}</strong> às {eveningRound.time}</p>
              ) : (
                <p className="text-xs text-red-600 font-bold mt-0.5 flex items-center gap-1"><XCircle size={12}/> Pendente (Após as 15:00)</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
          
          <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Thermometer className="text-blue-500" size={20} />
              <h2 className="font-bold text-slate-800">Equipamentos</h2>
            </div>
            <button type="button" onClick={() => setShowEqModal(true)} className="text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 bg-blue-100/50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-200 transition-colors">
              <Settings size={16}/> Gerir Máquinas
            </button>
          </div>
          
          <div className="p-4 bg-slate-50/50">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {equipments.map(eq => (
                <div key={eq.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between hover:border-blue-300 transition-colors">
                  <div className="mb-3">
                    <h3 className="font-bold text-slate-800 text-sm leading-tight line-clamp-2" title={eq.name}>{eq.name}</h3>
                    <p className="text-[10px] font-medium text-slate-500 mt-1 bg-slate-100 inline-block px-1.5 py-0.5 rounded">{getLimits(eq.type)}</p>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="3.5"
                      className="w-full p-2.5 pr-7 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 bg-slate-50 text-center text-lg shadow-inner"
                      value={temperatures[eq.id] || ''}
                      onChange={(e) => handleTempChange(eq.id, e.target.value)}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">ºC</span>
                  </div>
                </div>
              ))}
              {equipments.length === 0 && (
                <div className="col-span-full p-8 text-center text-slate-500">
                  <Thermometer size={48} className="mx-auto text-slate-300 mb-3" />
                  <p>Não há equipamentos registados.</p>
                  <p className="text-sm">Clique em "Gerir Máquinas" lá em cima para adicionar o primeiro!</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 text-red-700 rounded-lg text-sm font-bold flex items-center gap-2"><AlertCircle size={20}/>{error}</div>}
        {success && <div className="p-4 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold flex items-center gap-2"><CheckCircle2 size={20}/>{success}</div>}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><UserCircle className="text-blue-600" /> Detalhes e Assinatura</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><Clock size={14} className="text-blue-600"/> Data e Hora *</label>
              <input type="datetime-local" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-700 bg-slate-50" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem fez a verificação? *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><KeyRound size={14} /> PIN de Segurança *</label>
              <input type="password" maxLength={4} className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono tracking-widest text-center" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
          </div>
          
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-8 py-3 w-full sm:w-auto bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} {isSubmitting ? 'A Guardar...' : 'Assinar e Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}