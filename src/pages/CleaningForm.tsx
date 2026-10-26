import React, { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, ClipboardCheck, Loader2, CalendarDays, FileDown, Plus, XCircle, Edit2, Trash2, X, Settings, ShieldCheck } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, doc, updateDoc, deleteDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { logAudit } from '../lib/auditLogger';
import { generateHACCPReportCleaning } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

interface Staff { id: string; name: string; pin: string; }

interface CleaningArea {
  id: string;
  name: string;
  tasks: string[];
}

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const DEFAULT_AREAS: CleaningArea[] = [
  { id: 'default1', name: 'WC Homens', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
  { id: 'default2', name: 'WC Senhoras', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
  { id: 'default3', name: 'Cozinha', tasks: ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)', 'Utensílios de Limpeza (Diário)', 'Caixotes do Lixo (Diário)', 'Equipamentos de Frio (Semanal)', 'Paredes e Tetos (Mensal)', 'Exaustor (Quinzenal)', 'Câmara de Congelação (Mensal)'] },
  { id: 'default4', name: 'Sala de Refeições', tasks: ['Pavimentos', 'Mesas e Cadeiras', 'Vidros e Janelas'] }
];

export default function CleaningForm() {
  const { companyId, currentUser } = useAuth();

  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // ESTADOS DE ÁREAS DINÂMICAS
  const [cleaningAreas, setCleaningAreas] = useState<CleaningArea[]>([]);
  const [isUsingDefaults, setIsUsingDefaults] = useState(false);
  const [isManageAreasOpen, setIsManageAreasOpen] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaTasks, setNewAreaTasks] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editReason, setEditReason] = useState(''); 
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [logToDelete, setLogToDelete] = useState<any | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteStaffId, setDeleteStaffId] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [modalError, setModalError] = useState('');
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [area, setArea] = useState('');
  const [tasks, setTasks] = useState<string[]>([]);
  const [customTask, setCustomTask] = useState('');
  
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [exportGroup, setExportGroup] = useState('Todas as Áreas (Completo)'); 
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const [todayCleanings, setTodayCleanings] = useState<Record<string, any[]>>({});

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const todayStr = new Date().toLocaleDateString('pt-PT');
      const fetchStart = new Date();
      fetchStart.setDate(fetchStart.getDate() - 2);
      const fetchStartIso = fetchStart.toISOString();
      
      const q = query(
        collection(db, 'cleaning_logs'),
        where('companyId', '==', companyId),
        where('date', '>=', fetchStartIso)
      );
      const snap = await getDocs(q);
      
      const logsByArea: Record<string, any[]> = {};
      const dupDeletePromises: Promise<any>[] = [];

      snap.forEach(docSnap => {
        const data = docSnap.data();
        const logDate = new Date(data.date);
        const logDateStr = logDate.toLocaleDateString('pt-PT');
        
        if (logDateStr === todayStr) {
          const timeStr = logDate.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
          const isClosedEntry = data.isClosedDay || (Array.isArray(data.tasks) && data.tasks.some((t: string) => t.startsWith('ENCERRADO')));
          
          if (!logsByArea[data.area]) logsByArea[data.area] = [];

          // Evitar e limpar registos de ENCERRADO duplicados na mesma área no mesmo dia
          const alreadyHasClosed = logsByArea[data.area].some(existing => existing.isClosedDay);
          if (isClosedEntry && alreadyHasClosed) {
            dupDeletePromises.push(deleteDoc(doc(db, 'cleaning_logs', docSnap.id)));
            return;
          }

          logsByArea[data.area].push({
            id: docSnap.id,
            time: timeStr,
            staffId: data.staffId || '',
            staffName: data.staffName,
            tasks: data.tasks || [], 
            isClosedDay: isClosedEntry,
            timestamp: logDate.getTime(),
            originalDate: data.date
          });
        }
      });

      if (dupDeletePromises.length > 0) {
        await Promise.all(dupDeletePromises);
      }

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

    // SUBSCREVER ÁREAS DINÂMICAS
    const qAreas = query(collection(db, 'cleaning_areas'), where('companyId', '==', companyId));
    const unsubAreas = onSnapshot(qAreas, (snapshot) => {
      if (snapshot.empty) {
        setCleaningAreas(DEFAULT_AREAS);
        setIsUsingDefaults(true);
      } else {
        const arr: CleaningArea[] = [];
        snapshot.forEach(doc => arr.push({ id: doc.id, ...doc.data() } as CleaningArea));
        setCleaningAreas(arr.sort((a, b) => a.name.localeCompare(b.name)));
        setIsUsingDefaults(false);
      }
    });

    // SUBSCREVER STAFF
    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = []; 
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => { unsubAreas(); unsubStaff(); };
  }, [companyId]);

  // Se hoje já for um Dia de Descanso (ENCERRADO) e existir uma área nova sem registo (ex: Armazém), sincronizar automaticamente
  useEffect(() => {
    if (!companyId || cleaningAreas.length === 0) return;
    const allTodayLogs = (Object.values(todayCleanings) as any[][]).flat();
    const closedReference = allTodayLogs.find((l: any) => l && (l.isClosedDay || (Array.isArray(l.tasks) && l.tasks.some((t: string) => t.startsWith('ENCERRADO')))));
    if (!closedReference) return;

    const missingAreas = cleaningAreas.filter(a => !todayCleanings[a.name] || todayCleanings[a.name].length === 0);
    if (missingAreas.length === 0) return;

    let isMounted = true;
    const syncMissingClosedAreas = async () => {
      try {
        await Promise.all(
          missingAreas.map(a =>
            addDoc(collection(db, 'cleaning_logs'), {
              companyId,
              date: closedReference.originalDate,
              area: a.name,
              tasks: closedReference.tasks,
              isClosedDay: true,
              staffId: closedReference.staffId || '',
              staffName: closedReference.staffName
            })
          )
        );
        if (isMounted) await fetchTodayStatus();
      } catch (e) {
        console.error('Erro ao sincronizar dia encerrado para nova área:', e);
      }
    };
    syncMissingClosedAreas();
    return () => { isMounted = false; };
  }, [companyId, cleaningAreas, todayCleanings]);

  // Garantir que a select box não fica em branco se uma área for apagada
  useEffect(() => {
    if (cleaningAreas.length > 0 && !cleaningAreas.find(a => a.name === area)) {
      setArea(cleaningAreas[0].name);
    }
    if (cleaningAreas.length > 0 && exportGroup !== 'Todas as Áreas (Completo)' && !cleaningAreas.find(a => a.name === exportGroup)) {
      setExportGroup('Todas as Áreas (Completo)');
    }
  }, [cleaningAreas]);

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); 
      const end = endOfMonth(targetDate).toISOString();
      
      const q = query(
        collection(db, 'cleaning_logs'), 
        where('companyId', '==', companyId),
        where('date', '>=', start),
        where('date', '<=', end)
      );
      
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (exportGroup === 'Todas as Áreas (Completo)' || data.area === exportGroup) {
          logs.push({ id: doc.id, ...data });
        }
      });

      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      if (logs.length === 0) {
        setExportError(`Não existem limpezas registadas para "${exportGroup}" neste mês.`); setIsExporting(false); return;
      }
      await generateHACCPReportCleaning(targetDate, logs, exportGroup);
    } catch (err) { 
      console.error(err);
      setExportError('Erro a gerar PDF. Veja a consola (F12) se precisar criar o Índice Composto!'); 
    } finally { 
      setIsExporting(false); 
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setEditReason('');
    setDatetime(getCurrentDateTimeLocal());
    setTasks([]);
    setCustomTask('');
    setPin('');
    setError('');
  };

  const handleEdit = (log: any, areaName: string) => {
    setEditingId(log.id);
    setArea(areaName);
    
    const d = new Date(log.originalDate);
    const offset = d.getTimezoneOffset() * 60000;
    setDatetime(new Date(d.getTime() - offset).toISOString().slice(0, 16));

    const standardTasks = cleaningAreas.find(a => a.name === areaName)?.tasks || [];
    const logTasks = log.tasks || [];
    const matchedTasks = logTasks.filter((t: string) => standardTasks.includes(t));
    const customTasksArr = logTasks.filter((t: string) => !standardTasks.includes(t));

    setTasks(matchedTasks);
    setCustomTask(customTasksArr.join(', '));
    setPin(''); 
    setEditReason('');
    setError('');
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = (log: any) => {
    setLogToDelete(log);
    setDeleteReason('');
    setDeleteStaffId('');
    setDeletePin('');
    setModalError('');
    setDeleteModalOpen(true);
  };

  const verifyPinForAction = async (formStaffId: string, formPin: string) => {
    if (!formStaffId || !formPin) throw new Error('Selecione o seu nome e insira o PIN.');
    const staff = staffList.find(s => s.id === formStaffId);
    if (!staff) throw new Error('Funcionário não encontrado.');
    
    let isCorrect = false;
    if (staff.pin && staff.pin === formPin) { isCorrect = true; }
    else {
      const authDoc = await getDoc(doc(db, 'staff', staff.id, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === formPin) { isCorrect = true; }
    }
    if (!isCorrect) throw new Error('PIN incorreto.');
    return staff;
  };

  const executeDelete = async () => {
    if (!logToDelete) return;
    setModalError('');
    setIsDeleting(true);

    try {
      if (!deleteReason.trim()) throw new Error('O motivo da eliminação é obrigatório pela ASAE.');
      const staff = await verifyPinForAction(deleteStaffId, deletePin);

      await deleteDoc(doc(db, 'cleaning_logs', logToDelete.id));
      await logAudit(
        companyId!,
        staff.name, 
        'Limpezas',
        'APAGOU',
        `Registo de limpeza em ${logToDelete.area}. Motivo: ${deleteReason}`,
        logToDelete,
        null
      );
      setSuccess('Registo apagado com sucesso!');
      await fetchTodayStatus();
      setDeleteModalOpen(false);
      setLogToDelete(null);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setModalError(err.message || 'Erro ao apagar o registo.');
    } finally {
      setIsDeleting(false);
    }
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
    if (editingId && !editReason.trim()) { setError('O motivo da alteração é obrigatório pela ASAE.'); return; }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff) { setError('Selecione um funcionário.'); return; }

    let isPinCorrect = false;
    if (selectedStaff.pin) {
      isPinCorrect = (selectedStaff.pin === pin);
    } else {
      const authDoc = await getDoc(doc(db, 'staff', staffId, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === pin) {
        isPinCorrect = true;
      }
    }

    if (!isPinCorrect) { setError('PIN incorreto.'); return; }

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
        await logAudit(
          companyId!,
          selectedStaff.name, 
          'Limpezas',
          'EDITOU',
          `Alterou registo de limpeza em ${area}. Motivo: ${editReason}`,
          { id: editingId, area, tasks: finalTasks, staffName: selectedStaff.name },
          payload
        );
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

  // FUNÇÕES DE GESTÃO DE ÁREAS (MODAL)
  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    const tasksArr = newAreaTasks.split(',').map(t => t.trim()).filter(t => t);

    try {
      // Se for a primeira vez que altera, gravar os Defaults primeiro para não sumirem
      if (isUsingDefaults) {
        for (const a of DEFAULT_AREAS) {
          await addDoc(collection(db, 'cleaning_areas'), { companyId, name: a.name, tasks: a.tasks });
        }
        setIsUsingDefaults(false);
      }
      await addDoc(collection(db, 'cleaning_areas'), { companyId, name: newAreaName.trim(), tasks: tasksArr });
      setNewAreaName('');
      setNewAreaTasks('');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteArea = async (id: string, name: string) => {
    if (!window.confirm(`Tem a certeza que quer apagar a área "${name}"? Os registos antigos continuarão guardados no histórico.`)) return;
    try {
      if (isUsingDefaults) {
        const areasToSave = DEFAULT_AREAS.filter(a => a.id !== id);
        for (const a of areasToSave) {
          await addDoc(collection(db, 'cleaning_areas'), { companyId, name: a.name, tasks: a.tasks });
        }
        setIsUsingDefaults(false);
      } else {
        await deleteDoc(doc(db, 'cleaning_areas', id));
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">
      
      {/* MODAL GERIR ÁREAS */}
      {isManageAreasOpen && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-[110] p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Settings className="text-purple-600"/> Gerir Áreas de Limpeza</h3>
              <button onClick={() => setIsManageAreasOpen(false)} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <p className="text-sm text-slate-500 mb-6 font-medium">Adapte o sistema à realidade do seu restaurante. Crie novas áreas (ex: Esplanada, Armazém) e defina as tarefas para cada uma.</p>

            <form onSubmit={handleAddArea} className="bg-slate-50 p-6 rounded-2xl border border-slate-200 mb-8">
              <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><Plus size={18}/> Adicionar Nova Área</h4>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-1">Nome da Área *</label>
                  <input type="text" placeholder="Ex: Esplanada VIP" required className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500" value={newAreaName} onChange={(e) => setNewAreaName(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-1">Tarefas Sugeridas (Separadas por vírgula)</label>
                  <input type="text" placeholder="Ex: Varrer chão, Limpar mesas, Despejar lixo..." className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500 text-sm" value={newAreaTasks} onChange={(e) => setNewAreaTasks(e.target.value)} />
                </div>
                <button type="submit" className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold transition-all shadow-md">Criar Área</button>
              </div>
            </form>

            <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
              <h4 className="font-bold text-slate-700 mb-2">Áreas Existentes</h4>
              {cleaningAreas.map(a => (
                <div key={a.id} className="flex justify-between items-start p-4 bg-white border border-slate-200 rounded-xl hover:border-purple-300 transition-colors">
                  <div>
                    <h5 className="font-black text-slate-800">{a.name}</h5>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2" title={a.tasks.join(', ')}>{a.tasks.length > 0 ? a.tasks.join(', ') : 'Sem tarefas sugeridas.'}</p>
                  </div>
                  <button onClick={() => handleDeleteArea(a.id, a.name)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Apagar Área"><Trash2 size={18}/></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL APAGAR PREMIUM COM SEGURANÇA */}
      {deleteModalOpen && logToDelete && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Trash2 className="text-red-600"/> Apagar Registo</h3>
              <button onClick={() => setDeleteModalOpen(false)} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-xl mb-6 border border-slate-200">
              <p className="text-sm text-slate-500 font-medium">Área: <strong className="text-slate-800">{logToDelete.area}</strong></p>
              <p className="text-sm text-slate-500 font-medium mt-1">Registado por: <strong className="text-slate-800">{logToDelete.staffName}</strong></p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Eliminação (ASAE) *</label>
                <input type="text" placeholder="Ex: Registo inserido na área errada..." className="w-full p-3 border-2 border-red-100 rounded-xl focus:ring-4 focus:ring-red-50 outline-none font-medium bg-white" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Quem apaga? *</label>
                  <select className="w-full p-3 border-2 border-slate-200 rounded-xl outline-none font-medium text-sm" value={deleteStaffId} onChange={(e) => setDeleteStaffId(e.target.value)}>
                    <option value="">Nome...</option>
                    {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">PIN *</label>
                  <input type="password" maxLength={4} className="w-full p-3 border-2 border-slate-200 rounded-xl outline-none text-center font-mono tracking-widest" placeholder="••••" value={deletePin} onChange={(e) => setDeletePin(e.target.value)} />
                </div>
              </div>
            </div>

            {modalError && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg flex items-center gap-2 mb-6 font-bold"><AlertCircle size={16}/> {modalError}</p>}

            <button onClick={executeDelete} disabled={isDeleting} className="w-full py-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
              {isDeleting ? <Loader2 size={20} className="animate-spin" /> : <Trash2 size={20} />} Confirmar Eliminação
            </button>
          </div>
        </div>
      )}

      {/* CABEÇALHO COM ESCUDO LEGAL E GERIR ÁREAS */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><ClipboardCheck className="text-purple-500" size={36}/> Plano de Higienização</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Registe e comprove as limpezas diárias, semanais e mensais.</p>
          
          <div className="mt-4 flex items-center gap-3 bg-white px-4 py-2.5 rounded-xl border border-slate-200 w-fit shadow-sm">
            <ShieldCheck size={18} className="text-purple-600 shrink-0"/>
            <p className="text-xs font-black text-slate-600 uppercase tracking-widest">
              Validado ao abrigo do <span className="text-purple-600">Anexo II do Reg. (CE) 852/2004</span>.
            </p>
          </div>
        </div>

        <button onClick={() => setIsManageAreasOpen(true)} className="px-5 py-3 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-purple-700 rounded-xl font-bold flex items-center gap-2 transition-all shadow-sm">
          <Settings size={18} className="text-purple-500"/> Gerir Áreas
        </button>
      </div>

      {/* EXPORTAÇÃO PDF PREMIUM (DARK MODE) */}
      <div className="bg-slate-900 p-6 md:p-8 rounded-[2rem] mb-10 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 opacity-10 text-purple-500"><FileDown size={150}/></div>
        <h3 className="text-white font-bold mb-5 flex items-center gap-2 text-lg relative z-10"><FileDown size={22} className="text-purple-400"/> Exportar Relatório Oficial (PDF)</h3>
        <div className="flex flex-col md:flex-row items-center gap-4 relative z-10">
          <div className="flex-1 w-full relative">
            <select className="w-full p-4 pl-4 pr-10 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-purple-500 bg-slate-800/80 font-medium text-white shadow-inner appearance-none transition-colors hover:bg-slate-800" value={exportGroup} onChange={(e) => setExportGroup(e.target.value)}>
              <option value="Todas as Áreas (Completo)">Todas as Áreas (Grelha Completa)</option>
              {cleaningAreas.map(a => (
                <option key={a.id} value={a.name}>Apenas {a.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3 bg-slate-800/80 px-5 py-3.5 rounded-xl border border-slate-700 w-full md:w-auto shadow-inner">
            <CalendarDays size={20} className="text-purple-400 shrink-0" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-white bg-transparent font-medium w-full color-scheme-dark cursor-pointer"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full md:w-auto flex items-center justify-center gap-2 bg-purple-600 text-white px-8 py-4 rounded-xl hover:bg-purple-500 transition-colors disabled:opacity-50 font-bold shadow-[0_0_15px_rgba(168,85,247,0.4)]">
            {isExporting ? <Loader2 size={20} className="animate-spin" /> : <FileDown size={20} />} Descarregar
          </button>
        </div>
        {exportError && <p className="mt-4 text-sm text-red-400 font-bold flex items-center gap-1.5 relative z-10 bg-red-900/30 p-3 rounded-lg border border-red-900/50"><AlertCircle size={18} /> {exportError}</p>}
      </div>

      {/* ESTADO DAS LIMPEZAS DE HOJE */}
      <div className="mb-10 bg-white border border-slate-100 rounded-[2rem] p-6 sm:p-8 shadow-sm hover:shadow-md transition-shadow">
        <h3 className="text-base font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
          <AlertCircle size={18} /> Resumo Diário (Limpezas de Hoje)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {cleaningAreas.map(areaObj => {
            const logs = todayCleanings[areaObj.name] || [];
            const isDone = logs.length > 0;
            return (
              <div key={areaObj.id} className={`p-5 rounded-2xl border-2 transition-all ${isDone ? 'bg-emerald-50/30 border-emerald-100' : 'bg-white border-red-200 shadow-[0_0_15px_rgba(220,38,38,0.1)]'}`}>
                <div className="font-bold text-slate-800 text-base mb-3">{areaObj.name}</div>
                {isDone ? (
                  <div className="space-y-3">
                    {logs.map((l, idx) => (
                      <div key={idx} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm relative group hover:border-purple-300 transition-colors">
                        <div className="flex justify-between items-start">
                          <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                            <CheckCircle2 size={16} className="text-emerald-500" /> {l.time} - {l.staffName}
                          </p>
                          <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleEdit(l, areaObj.name)} className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-100 rounded-lg transition-colors" title="Corrigir"><Edit2 size={14}/></button>
                            <button onClick={() => confirmDelete({ ...l, area: areaObj.name })} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition-colors" title="Apagar"><Trash2 size={14}/></button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-500 font-medium ml-5 mt-1.5 line-clamp-2" title={l.tasks.join(', ')}>
                          {l.tasks.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-red-600 font-bold flex items-center gap-1.5 mt-2"><XCircle size={14}/> Nenhuma limpeza registada</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* FORMULÁRIO PRINCIPAL DE REGISTO / EDIÇÃO */}
      <form onSubmit={handleSubmit} className={`space-y-6 mb-12 transition-colors duration-300 ${editingId ? 'ring-4 ring-purple-500/20 rounded-[2rem]' : ''}`}>
        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden">
          
          <div className="p-6 sm:p-8 bg-gradient-to-r from-purple-600 to-fuchsia-500 flex justify-between items-center">
            <h2 className="text-xl font-bold text-white flex items-center gap-3">
              <ClipboardCheck size={24} /> 
              {editingId ? 'A Corrigir Registo Existente' : 'Detalhes do Registo'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-sm font-bold text-purple-900 hover:text-red-700 flex items-center gap-1 bg-white/90 hover:bg-white px-3 py-1.5 rounded-lg shadow-sm transition-colors">
                <X size={16} /> Cancelar Correção
              </button>
            )}
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><Clock size={16} className="text-slate-400" /> Data e Hora do Registo *</label>
              <input type="datetime-local" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Área a Limpar *</label>
              <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-bold text-slate-800 bg-white shadow-sm" value={area} onChange={(e) => handleAreaChange(e.target.value)}>
                {cleaningAreas.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-3 border-b border-slate-100 pb-4"><ClipboardCheck className="text-purple-500" size={28} /> O que foi limpo/verificado? *</h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {(cleaningAreas.find(a => a.name === area)?.tasks || []).map(task => (
              <label key={task} className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all transform hover:-translate-y-0.5 ${tasks.includes(task) ? 'bg-purple-50 border-purple-400 shadow-sm' : 'bg-white border-slate-100 hover:bg-slate-50 hover:border-slate-200'}`}>
                <div className="flex items-center"><input type="checkbox" className="w-5 h-5 text-purple-600 rounded border-slate-300 focus:ring-purple-500" checked={tasks.includes(task)} onChange={() => handleTaskToggle(task)} /></div>
                <span className={`text-base ${tasks.includes(task) ? 'text-purple-900 font-bold' : 'text-slate-700 font-medium'}`}>{task}</span>
              </label>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-100">
            <label className="block text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
              <Plus size={18} className="text-purple-500" /> Outras tarefas realizadas (Opcional)
            </label>
            <input 
              type="text" 
              placeholder="Ex: Limpeza profunda dos espelhos, desentupimento de lavatório..." 
              className="w-full p-4 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-purple-500 text-sm font-medium bg-slate-50 shadow-inner" 
              value={customTask} 
              onChange={(e) => setCustomTask(e.target.value)} 
            />
          </div>
        </div>

        {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24} className="shrink-0"/><p>{error}</p></div>}
        {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24} className="shrink-0"/><p>{success}</p></div>}

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 p-6 sm:p-8">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-3 border-b border-slate-100 pb-4"><UserCircle className="text-purple-500" size={28} /> {editingId ? 'Assinar a Correção' : 'Assinatura do Funcionário'}</h3>
          
          {editingId && (
            <div className="mb-6 p-5 bg-purple-50 border-2 border-purple-200 rounded-xl">
              <label className="block text-sm font-bold text-purple-900 mb-2">Motivo da Correção (ASAE) *</label>
              <input 
                type="text" 
                placeholder="Ex: Esqueceu-se de marcar o exaustor..." 
                className="w-full p-3 border border-purple-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-600 font-medium" 
                value={editReason} 
                onChange={(e) => setEditReason(e.target.value)} 
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">{editingId ? 'Quem corrige? *' : 'Quem limpou? *'}</label>
              <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none bg-white shadow-sm font-medium" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5"><KeyRound size={16} className="text-slate-400"/> PIN *</label>
              <input 
                type="password" 
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4} 
                className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-mono tracking-widest text-center text-lg shadow-inner bg-slate-50" 
                placeholder="••••" 
                value={pin} 
                onChange={(e) => setPin(e.target.value)} 
              />
            </div>
          </div>
          
          <div className="pt-8 mt-8 border-t border-slate-100 flex justify-end gap-3">
            {editingId && (
              <button type="button" onClick={resetForm} className="px-8 py-4 bg-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-300 transition-colors">
                Cancelar
              </button>
            )}
            <button type="submit" disabled={isSubmitting || (tasks.length === 0 && customTask.trim().length === 0)} className="px-10 py-4 w-full sm:w-auto bg-purple-600 text-white font-black rounded-xl hover:bg-purple-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(147,51,234,0.4)] transform hover:-translate-y-1">
              {isSubmitting ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />} 
              {editingId ? 'Atualizar e Assinar' : 'Assinar e Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}