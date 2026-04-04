import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, ClipboardCheck, Loader2, CalendarDays, FileDown, Plus, XCircle, Edit2, Trash2, X } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCleaning } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

interface Staff { id: string; name: string; pin: string; }

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function CleaningForm() {
  const { companyId } = useAuth();

  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [area, setArea] = useState('WC Homens');
  const [tasks, setTasks] = useState<string[]>([]);
  const [customTask, setCustomTask] = useState('');
  
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [exportGroup, setExportGroup] = useState('WC Homens'); 
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const [todayCleanings, setTodayCleanings] = useState<Record<string, any[]>>({});

  const areaTasks: Record<string, string[]> = {
    'WC Homens': ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'],
    'WC Senhoras': ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'],
    'Cozinha': ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)', 'Utensílios de Limpeza (Diário)', 'Caixotes do Lixo (Diário)', 'Equipamentos de Frio (Semanal)', 'Paredes e Tetos (Mensal)', 'Exaustor (Quinzenal)', 'Câmara de Congelação (Mensal)'],
    'Sala de Refeições': ['Pavimentos', 'Mesas e Cadeiras', 'Vidros e Janelas']
  };

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayIso = today.toISOString();
      
      // TRUQUE ANTI-ERRO: Filtramos só a empresa no Firebase
      const q = query(collection(db, 'cleaning_logs'), where('companyId', '==', companyId));
      const snap = await getDocs(q);
      
      const logsByArea: Record<string, any[]> = {};
      snap.forEach(doc => {
        const data = doc.data();
        
        // E filtramos a data SÓ hoje aqui no código
        if (data.date >= todayIso) {
          const logDate = new Date(data.date);
          const timeStr = logDate.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
          
          if (!logsByArea[data.area]) logsByArea[data.area] = [];
          logsByArea[data.area].push({
            id: doc.id,
            time: timeStr,
            staffName: data.staffName,
            tasks: data.tasks || [], 
            timestamp: logDate.getTime(),
            originalDate: data.date
          });
        }
      });

      Object.keys(logsByArea).forEach(areaKey => {
        logsByArea[areaKey].sort((a, b) => a.timestamp - b.timestamp);
      });

      setTodayCleanings(logsByArea);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!companyId) return;

    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = []; 
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => unsubStaff();
  }, [companyId]);

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); 
      const end = endOfMonth(targetDate).toISOString();
      
      // TRUQUE ANTI-ERRO NO PDF: Filtramos na DB por empresa, e na App por datas
      const q = query(collection(db, 'cleaning_logs'), where('companyId', '==', companyId));
      
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Filtro de Data Local
        if (data.date >= start && data.date <= end) {
          if (exportGroup === 'Todas as Áreas (Completo)') {
            logs.push({ id: doc.id, ...data });
          } else if (data.area === exportGroup) {
            logs.push({ id: doc.id, ...data });
          }
        }
      });

      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      if (logs.length === 0) {
        setExportError(`Não existem limpezas registadas para "${exportGroup}" neste mês.`); setIsExporting(false); return;
      }
      await generateHACCPReportCleaning(targetDate, logs, exportGroup);
    } catch (err) { 
      console.error(err);
      setExportError('Erro ao gerar o PDF. Verifique a ligação.'); 
    } finally { 
      setIsExporting(false); 
    }
  };

  const handleEdit = (log: any, areaName: string) => {
    setEditingId(log.id);
    setArea(areaName);
    
    const d = new Date(log.originalDate);
    const offset = d.getTimezoneOffset() * 60000;
    setDatetime(new Date(d.getTime() - offset).toISOString().slice(0, 16));

    const standardTasks = areaTasks[areaName] || [];
    const logTasks = log.tasks || [];
    const matchedTasks = logTasks.filter((t: string) => standardTasks.includes(t));
    const customTasksArr = logTasks.filter((t: string) => !standardTasks.includes(t));

    setTasks(matchedTasks);
    setCustomTask(customTasksArr.join(', '));
    setPin(''); 
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = (id: string) => {
    setDeleteId(id);
    setDeleteModalOpen(true);
  };

  const executeDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteDoc(doc(db, 'cleaning_logs', deleteId));
      setSuccess('Registo apagado com sucesso!');
      await fetchTodayStatus();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao apagar o registo.');
    } finally {
      setDeleteModalOpen(false);
      setDeleteId(null);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setDatetime(getCurrentDateTimeLocal());
    setTasks([]);
    setCustomTask('');
    setPin('');
  };

  const handleTaskToggle = (task: string) => {
    setTasks(prev => prev.includes(task) ? prev.filter(t => t !== task) : [...prev, task]);
  };

  const handleAreaChange = (newArea: string) => { 
    setArea(newArea); setTasks([]); setCustomTask(''); 
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');
    
    const hasAnyTask = tasks.length > 0 || customTask.trim().length > 0;
    
    if (!datetime || !hasAnyTask || !staffId || !pin) { setError('Por favor, selecione ou escreva pelo menos uma tarefa, escolha o seu nome e insira o PIN.'); return; }
    
    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) { setError('PIN incorreto.'); return; }

    setIsSubmitting(true);
    try {
      const finalTasks = [...tasks];
      if (customTask.trim()) finalTasks.push(customTask.trim());

      const payload = {
        companyId: companyId, 
        date: new Date(datetime).toISOString(), 
        area, 
        tasks: finalTasks, 
        staffId: selectedStaff.id, 
        staffName: selectedStaff.name 
      };

      if (editingId) {
        await updateDoc(doc(db, 'cleaning_logs', editingId), payload);
        setSuccess(`Registo atualizado com sucesso!`);
      } else {
        await addDoc(collection(db, 'cleaning_logs'), payload);
        setSuccess(`Registo de limpeza guardado com sucesso!`);
      }
      
      resetForm();
      await fetchTodayStatus();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError('Erro ao guardar o registo.'); } finally { setIsSubmitting(false); }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-4xl mx-auto pb-12 relative">
      
      {deleteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 size={32} />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Apagar Registo?</h3>
            <p className="text-sm text-slate-600 mb-6">Tem a certeza que quer apagar permanentemente este registo de limpeza? Esta ação não pode ser desfeita.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteModalOpen(false)} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors">
                Cancelar
              </button>
              <button onClick={executeDelete} className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-md">
                Apagar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div><h1 className="text-2xl font-bold text-slate-900">Plano de Higienização</h1><p className="text-slate-500">Registe as limpezas diárias, semanais e mensais.</p></div>
      </div>

      <div className="bg-purple-50 border-2 border-purple-200 p-4 rounded-xl mb-6 shadow-sm">
        <h3 className="text-purple-900 font-bold mb-3 flex items-center gap-2"><FileDown size={18} /> Exportar Relatório em PDF</h3>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full">
            <select className="w-full p-3 border border-purple-200 rounded-lg outline-none text-sm focus:ring-2 focus:ring-purple-500 bg-white font-bold text-slate-700 shadow-sm" value={exportGroup} onChange={(e) => setExportGroup(e.target.value)}>
              <option value="WC Homens">Apenas WC Homens</option>
              <option value="WC Senhoras">Apenas WC Senhoras</option>
              <option value="Cozinha">Apenas Cozinha</option>
              <option value="Sala de Refeições">Apenas Sala de Refeições</option>
              <option value="Todas as Áreas (Completo)">Todas as Áreas (Completo)</option>
            </select>
          </div>
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-lg border border-purple-200 w-full sm:w-auto shadow-sm">
            <CalendarDays size={20} className="text-purple-600" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-purple-600 text-white px-6 py-3 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-md">
            {isExporting ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />} Descarregar PDF
          </button>
        </div>
        {exportError && <p className="mt-3 text-sm text-red-600 font-medium flex items-center gap-1"><AlertCircle size={16} /> {exportError}</p>}
      </div>

      <div className="mb-8 bg-purple-50/50 border border-purple-100 rounded-xl p-4 shadow-sm">
        <h3 className="text-sm font-bold text-purple-900 mb-3 flex items-center gap-2">
          <AlertCircle size={16} /> Estado das Limpezas Hoje
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Object.keys(areaTasks).map(areaName => {
            const logs = todayCleanings[areaName] || [];
            const isDone = logs.length > 0;
            return (
              <div key={areaName} className={`p-3 rounded-lg border ${isDone ? 'bg-white border-emerald-200' : 'bg-white border-red-200 shadow-[0_0_8px_rgba(220,38,38,0.15)]'}`}>
                <div className="font-bold text-slate-800 text-sm mb-2">{areaName}</div>
                {isDone ? (
                  <div className="space-y-2">
                    {logs.map((l, idx) => (
                      <div key={idx} className="bg-slate-50 p-2 rounded-md border border-slate-200 shadow-sm relative group">
                        <div className="flex justify-between items-start">
                          <p className="text-xs font-bold text-slate-700 flex items-center gap-1">
                            <CheckCircle2 size={14} className="text-emerald-500" /> {l.time} - {l.staffName}
                          </p>
                          <div className="flex items-center gap-1">
                            <button onClick={() => handleEdit(l, areaName)} className="p-1 text-slate-400 hover:text-purple-600 hover:bg-purple-100 rounded transition-colors" title="Editar"><Edit2 size={14}/></button>
                            <button onClick={() => confirmDelete(l.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded transition-colors" title="Apagar"><Trash2 size={14}/></button>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 ml-4 mt-1 line-clamp-2" title={l.tasks.join(', ')}>
                          {l.tasks.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-red-600 font-bold flex items-center gap-1 mt-2"><XCircle size={12}/> Nenhuma limpeza registada</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className={`space-y-6 transition-colors duration-300 ${editingId ? 'ring-4 ring-purple-500/20 rounded-xl' : ''}`}>
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <div className="flex justify-between items-center mb-4 border-b pb-2">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <ClipboardCheck className="text-purple-500" /> 
              {editingId ? 'A Editar Registo Existente' : 'Detalhes do Registo'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-sm font-bold text-slate-500 hover:text-red-600 flex items-center gap-1 bg-slate-100 px-3 py-1 rounded-lg">
                <X size={16} /> Cancelar Edição
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div><label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2"><Clock size={16} className="text-purple-500" /> Data e Hora do Registo *</label><input type="datetime-local" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} /></div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Área a Limpar *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-bold text-slate-700 bg-slate-50" value={area} onChange={(e) => handleAreaChange(e.target.value)}>
                {Object.keys(areaTasks).map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 border-b pb-2 flex items-center gap-2"><ClipboardCheck className="text-purple-500" /> O que foi limpo/verificado? *</h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            {areaTasks[area].map(task => (
              <label key={task} className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${tasks.includes(task) ? 'bg-purple-50 border-purple-300 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
                <div className="flex items-center h-5 mt-0.5"><input type="checkbox" className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500" checked={tasks.includes(task)} onChange={() => handleTaskToggle(task)} /></div>
                <span className={`text-sm ${tasks.includes(task) ? 'text-purple-900 font-bold' : 'text-slate-700'}`}>{task}</span>
              </label>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
              <Plus size={16} className="text-purple-500" /> Outras tarefas realizadas (Opcional)
            </label>
            <input 
              type="text" 
              placeholder="Ex: Limpeza profunda dos espelhos, desentupimento de lavatório..." 
              className="w-full p-3 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-500 text-sm" 
              value={customTask} 
              onChange={(e) => setCustomTask(e.target.value)} 
            />
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm"><AlertCircle size={20} className="shrink-0 mt-0.5" /><p className="font-bold">{error}</p></div>}
        {success && <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-start gap-3 text-sm"><CheckCircle2 size={20} className="shrink-0 mt-0.5" /><p className="font-bold">{success}</p></div>}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><UserCircle className="text-purple-600" /> Assinatura do Funcionário</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem limpou? *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><KeyRound size={14} /> PIN *</label>
              <input type="password" maxLength={4} className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-mono tracking-widest text-center" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end gap-3">
            {editingId && (
              <button type="button" onClick={resetForm} className="px-6 py-3 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300 transition-colors">
                Cancelar
              </button>
            )}
            <button type="submit" disabled={isSubmitting || (tasks.length === 0 && customTask.trim().length === 0)} className="px-8 py-3 w-full sm:w-auto bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} 
              {editingId ? 'Guardar Alterações' : 'Assinar e Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}