import React, { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, Thermometer, CheckCircle2, XCircle, Sun, Moon, UserCircle, KeyRound, Loader2, FileDown, CalendarDays, Settings, Plus, Trash2, X, Clock, Edit2, ClipboardList, Minus, ShieldCheck } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, deleteDoc, doc, orderBy, limit, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { logAudit } from '../lib/auditLogger';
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

interface TemperatureLog {
  id: string;
  equipment: string;
  equipmentId: string;
  temperature: number;
  date: string;
  staffName: string;
  status: string;
  correctiveAction?: string;
  isClosedDay?: boolean;
}

const CORRECTIVE_ACTION_OPTIONS = [
  'Avisar Gerência / Verificar Frio',
  'Porta aberta / Reposição de stock (Aguardar estabilização)',
  'Equipamento em ciclo de descongelação (Defrost)',
  'Regulação do termóstato',
  'Transferência de alimentos / Chamar Técnico'
];

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function TemperatureForm() {
  const { companyId, currentUser } = useAuth(); 

  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [temperatures, setTemperatures] = useState<Record<string, string>>({});
  const [correctiveActions, setCorrectiveActions] = useState<Record<string, string>>({});
  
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
  const [eqIdToDelete, setEqIdToDelete] = useState<string | null>(null);

  // ESTADOS DO HISTÓRICO E EDIÇÃO/ELIMINAÇÃO COM SEGURANÇA
  const [recentLogs, setRecentLogs] = useState<TemperatureLog[]>([]);
  
  const [editingLog, setEditingLog] = useState<TemperatureLog | null>(null);
  const [editTempValue, setEditTempValue] = useState('');
  const [editCorrectiveAction, setEditCorrectiveAction] = useState(CORRECTIVE_ACTION_OPTIONS[0]);
  const [editReason, setEditReason] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editPin, setEditPin] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  
  const [logToDelete, setLogToDelete] = useState<TemperatureLog | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteStaffId, setDeleteStaffId] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [modalError, setModalError] = useState('');

  // --- REFERÊNCIAS PARA OS BOTÕES TURBO (PRESS AND HOLD) ---
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const editIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const editTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Limpar temporizadores quando o componente é desmontado
  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (editTimeoutRef.current) clearTimeout(editTimeoutRef.current);
      if (editIntervalRef.current) clearInterval(editIntervalRef.current);
    };
  }, []);

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const todayStr = new Date().toLocaleDateString('pt-PT');
      
      const fetchStart = new Date();
      fetchStart.setDate(fetchStart.getDate() - 2); 
      
      const q = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStart.toISOString()));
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

    // Puxa o Histórico Recente
    const qLogs = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(20));
    const unsubLogs = onSnapshot(qLogs, (snapshot) => {
      const logsArr: TemperatureLog[] = [];
      snapshot.forEach(doc => logsArr.push({ id: doc.id, ...doc.data() } as TemperatureLog));
      setRecentLogs(logsArr.filter(l => !l.equipment.toLowerCase().includes('fritadeira')));
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => { unsubEq(); unsubStaff(); unsubLogs(); };
  }, [companyId]);

  const handleTempChange = (id: string, value: string) => {
    setTemperatures(prev => ({ ...prev, [id]: value }));
  };

  // --- LÓGICA TURBO INTELIGENTE PARA GRELHA PRINCIPAL ---
  const getDefaultStartTemp = (type?: string) => {
    if (type === 'congelacao') return -18.0;
    if (type === 'quente') return 65.0;
    return 3.0;
  };

  const isValueCritical = (type: string, rawVal?: string) => {
    if (!rawVal || rawVal.trim() === '') return false;
    const num = parseFloat(rawVal.replace(',', '.'));
    if (isNaN(num)) return false;
    if (type === 'congelacao') return num > -15;
    if (type === 'quente') return num < 60;
    return num > 8;
  };

  const startChanging = (id: string, action: 'inc' | 'dec', eqType?: string) => {
    setTemperatures(prev => {
      const raw = prev[id];
      if (!raw || raw.trim() === '' || isNaN(parseFloat(raw))) {
        return { ...prev, [id]: getDefaultStartTemp(eqType).toFixed(1) };
      }
      const currentVal = parseFloat(raw);
      const newVal = action === 'inc' ? currentVal + 0.1 : currentVal - 0.1;
      return { ...prev, [id]: newVal.toFixed(1) };
    });

    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        setTemperatures(prev => {
          const raw = prev[id];
          const currentVal = (!raw || isNaN(parseFloat(raw))) ? getDefaultStartTemp(eqType) : parseFloat(raw);
          const newVal = action === 'inc' ? currentVal + 0.1 : currentVal - 0.1;
          return { ...prev, [id]: newVal.toFixed(1) };
        });
      }, 100);
    }, 400);
  };

  const stopChanging = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  // --- LÓGICA TURBO PARA JANELA DE EDIÇÃO ---
  const startEditChanging = (action: 'inc' | 'dec') => {
    setEditTempValue(prev => {
      const val = parseFloat(prev || '0');
      return isNaN(val) ? (action === 'inc' ? '0.1' : '-0.1') : (action === 'inc' ? (val + 0.1).toFixed(1) : (val - 0.1).toFixed(1));
    });
    
    editTimeoutRef.current = setTimeout(() => {
      editIntervalRef.current = setInterval(() => {
        setEditTempValue(prev => {
          const val = parseFloat(prev || '0');
          return isNaN(val) ? (action === 'inc' ? '0.1' : '-0.1') : (action === 'inc' ? (val + 0.1).toFixed(1) : (val - 0.1).toFixed(1));
        });
      }, 100);
    }, 400);
  };

  const stopEditChanging = () => {
    if (editTimeoutRef.current) clearTimeout(editTimeoutRef.current);
    if (editIntervalRef.current) clearInterval(editIntervalRef.current);
  };

  const getLimits = (type: string) => {
    switch (type) {
      case 'congelacao': return '-18º a -22º';
      case 'quente': return '> 65º';
      default: return '0º a 5º';
    }
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault(); setEqError('');
    const trimmedName = newEqName.trim();
    if (!trimmedName) { setEqError('O nome do equipamento é obrigatório.'); return; }
    setIsManagingEq(true);
    try {
      const docRef = await addDoc(collection(db, 'equipments'), { companyId: companyId, name: trimmedName, type: newEqType });
      setNewEqName('');

      // Se hoje já for um Dia de Descanso (ENCERRADO), criar automaticamente os registos de encerramento para esta nova máquina
      const todayIsoPrefix = new Date().toISOString().split('T')[0];
      const closedSample = recentLogs.find(l =>
        typeof l.date === 'string' &&
        l.date.startsWith(todayIsoPrefix) &&
        (l.isClosedDay || (typeof l.correctiveAction === 'string' && l.correctiveAction.startsWith('ENCERRADO')))
      );

      if (closedSample && newEqType !== 'fritadeira') {
        const msg = closedSample.correctiveAction || 'ENCERRADO (Encerramento Semanal)';
        await Promise.all([
          addDoc(collection(db, 'temperature_logs'), {
            companyId,
            equipment: trimmedName,
            equipmentId: docRef.id,
            temperature: 0,
            isClosedDay: true,
            correctiveAction: msg,
            date: `${todayIsoPrefix}T10:00:00.000Z`,
            staffId: '',
            staffName: closedSample.staffName,
            status: 'ok'
          }),
          addDoc(collection(db, 'temperature_logs'), {
            companyId,
            equipment: trimmedName,
            equipmentId: docRef.id,
            temperature: 0,
            isClosedDay: true,
            correctiveAction: msg,
            date: `${todayIsoPrefix}T20:00:00.000Z`,
            staffId: '',
            staffName: closedSample.staffName,
            status: 'ok'
          })
        ]);
        await fetchTodayStatus();
      }
    } catch (err) { setEqError('Erro ao adicionar o equipamento.'); } finally { setIsManagingEq(false); }
  };

  const handleDeleteEquipment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'equipments', id));
      setEqIdToDelete(null);
    } catch (err) {
      console.error('Erro ao apagar:', err);
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); 
      const end = endOfMonth(targetDate).toISOString();
      
      const q = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), where('date', '>=', start), where('date', '<=', end));
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => { logs.push({ id: doc.id, ...doc.data() }); });
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      if (logs.length === 0) { setExportError(`Não existem registos de temperaturas neste mês.`); setIsExporting(false); return; }

      if (exportGroup === 'Todos (Combinado)') {
        await generateHACCPReportCombined(targetDate, logs);
      } else {
        const eqLogs = logs.filter(l => l.equipment === exportGroup);
        if (eqLogs.length === 0) { setExportError(`O equipamento "${exportGroup}" não tem registos neste mês!`); setIsExporting(false); return; }
        await generateHACCPReportSingleEquipment(targetDate, logs, exportGroup);
      }
    } catch (err: any) { setExportError('Erro a gerar PDF. Veja a consola (F12) se precisar criar o Índice Composto!'); } finally { setIsExporting(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');

    if (Object.keys(temperatures).length === 0) { setError('Preencha pelo menos uma temperatura.'); return; }
    if (!datetime || !staffId || !pin) { setError('Por favor, selecione a data/hora, o seu nome e insira o PIN.'); return; }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff) { setError('Selecione um funcionário.'); return; }

    let isPinCorrect = false;
    if (selectedStaff.pin) { isPinCorrect = (selectedStaff.pin === pin); } 
    else {
      const authDoc = await getDoc(doc(db, 'staff', staffId, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === pin) { isPinCorrect = true; }
    }

    if (!isPinCorrect) { setError('PIN incorreto para o funcionário selecionado.'); return; }

    setIsSubmitting(true);
    try {
      const dateIso = new Date(datetime).toISOString();
      const promises = Object.entries(temperatures).map(([eqId, tempStr]) => {
        const eq = equipments.find(e => e.id === eqId);
        if (!eq || (tempStr as string).trim() === '') return Promise.resolve();

        const temp = parseFloat((tempStr as string).replace(',', '.'));
        let status = 'ok';
        
        if (eq.type === 'congelacao' && temp > -15) status = 'critical';
        else if (eq.type === 'refrigeracao' && temp > 8) status = 'critical';
        else if (eq.type === 'quente' && temp < 60) status = 'critical';

        const chosenAction = correctiveActions[eq.id] || 'Avisar Gerência / Verificar Frio';

        return addDoc(collection(db, 'temperature_logs'), {
          companyId: companyId,
          equipment: eq.name,
          equipmentId: eq.id,
          temperature: temp,
          correctiveAction: status === 'critical' ? chosenAction : '',
          date: dateIso,
          staffId: selectedStaff.id,
          staffName: selectedStaff.name,
          status
        });
      });

      await Promise.all(promises);
      setSuccess('Temperaturas registadas com sucesso!');
      setTemperatures({}); setCorrectiveActions({}); setPin(''); setDatetime(getCurrentDateTimeLocal());
      
      await fetchTodayStatus();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError('Erro ao guardar temperaturas.'); } finally { setIsSubmitting(false); }
  };

  // --- FUNÇÕES DE SEGURANÇA PARA HISTÓRICO ---
  const resetModals = () => {
    setLogToDelete(null); setDeleteReason(''); setDeleteStaffId(''); setDeletePin('');
    setEditingLog(null); setEditReason(''); setEditStaffId(''); setEditPin('');
    setEditCorrectiveAction(CORRECTIVE_ACTION_OPTIONS[0]);
    setModalError('');
  };

  const isEditingValueCritical = () => {
    if (!editingLog || !editTempValue || editTempValue.trim() === '') return false;
    const tempNum = parseFloat(editTempValue.replace(',', '.'));
    if (isNaN(tempNum)) return false;
    const eq = equipments.find(e => e.id === editingLog.equipmentId);
    if (eq) {
      if (eq.type === 'congelacao') return tempNum > -15;
      if (eq.type === 'refrigeracao') return tempNum > 8;
      if (eq.type === 'quente') return tempNum < 60;
    } else {
      if (editingLog.equipment.toLowerCase().includes('arca')) return tempNum > -15;
      if (tempNum > 8 && tempNum < 60) return true;
    }
    return false;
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

  const confirmDelete = async () => {
    if (!logToDelete) return;
    setModalError(''); setIsDeleting(true);
    
    try {
      if (!deleteReason.trim()) throw new Error('O motivo da eliminação é obrigatório pela ASAE.');
      const staff = await verifyPinForAction(deleteStaffId, deletePin);
      
      await deleteDoc(doc(db, 'temperature_logs', logToDelete.id)); 
      
      await logAudit(
        companyId!,
        staff.name,
        'Temperaturas',
        'APAGOU',
        `Registo de ${logToDelete.equipment} (${logToDelete.temperature}ºC). Motivo: ${deleteReason}`,
        logToDelete,
        null
      );
      await fetchTodayStatus();
      resetModals();
    } catch (err: any) { setModalError(err.message || 'Erro ao apagar registo'); } finally { setIsDeleting(false); }
  };

  const handleSaveEdit = async () => {
    if (!editingLog) return;
    setModalError(''); setIsEditing(true);
    
    try {
      if (!editReason.trim()) throw new Error('O motivo da alteração é obrigatório pela ASAE.');
      const staff = await verifyPinForAction(editStaffId, editPin);

      const eq = equipments.find(e => e.id === editingLog.equipmentId);
      const tempNum = parseFloat(editTempValue.replace(',', '.'));
      let status = 'ok';
      
      if (eq) {
        if (eq.type === 'congelacao' && tempNum > -15) status = 'critical';
        else if (eq.type === 'refrigeracao' && tempNum > 8) status = 'critical';
        else if (eq.type === 'quente' && tempNum < 60) status = 'critical';
      } else {
        if (editingLog.equipment.toLowerCase().includes('arca') && tempNum > -15) status = 'critical';
        else if (tempNum > 8 && tempNum < 60) status = 'critical'; 
      }

      const newData = {
        temperature: tempNum,
        status: status,
        correctiveAction: status === 'critical' ? (editCorrectiveAction || CORRECTIVE_ACTION_OPTIONS[0]) : ''
      };

      await updateDoc(doc(db, 'temperature_logs', editingLog.id), newData);
      
      await logAudit(
        companyId!,
        staff.name, 
        'Temperaturas',
        'EDITOU',
        `Alterou de ${editingLog.temperature}ºC para ${tempNum}ºC. Motivo: ${editReason}`,
        editingLog,
        newData
      );

      resetModals();
      await fetchTodayStatus();
    } catch (err: any) { setModalError(err.message || 'Erro ao editar registo.'); } finally { setIsEditing(false); }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">
      
      {/* MODAL DE GERIR EQUIPAMENTOS */}
      {showEqModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 max-h-[90vh] flex flex-col border border-slate-100">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-3"><Settings className="text-blue-600"/> Máquinas e Equipamentos</h3>
              <button onClick={() => {setShowEqModal(false); setEqError('');}} className="text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 p-2 rounded-full transition-colors"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleAddEquipment} className="mb-6 flex flex-col gap-4">
              <input type="text" placeholder="Nome da Máquina (Ex: Arca 2)" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium bg-slate-50" value={newEqName} onChange={(e) => setNewEqName(e.target.value)} />
              <div className="flex gap-3">
                <select className="flex-1 p-4 border border-slate-200 rounded-xl outline-none text-sm bg-white font-bold text-slate-700 shadow-sm" value={newEqType} onChange={(e) => setNewEqType(e.target.value)}>
                  <option value="refrigeracao">Frigorífico (0º a 5º)</option>
                  <option value="congelacao">Congelação (-18º a -22º)</option>
                  <option value="quente">Estufa Quente (&gt; 65º)</option>
                </select>
                <button type="submit" disabled={isManagingEq} className="px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center justify-center disabled:opacity-50 transition-colors shadow-md">
                  {isManagingEq ? <Loader2 size={20} className="animate-spin" /> : <Plus size={24} />}
                </button>
              </div>
              {eqError && <p className="text-xs text-red-600 font-bold flex items-center gap-1.5 bg-red-50 p-2 rounded-lg"><AlertCircle size={14}/> {eqError}</p>}
            </form>

            <div className="flex-1 overflow-y-auto pr-2 space-y-3 min-h-[200px] custom-scrollbar">
              <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Máquinas Atuais ({equipments.length})</h4>
              {equipments.map(eq => (
                <div key={eq.id} className="flex justify-between items-center p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-300 transition-colors shadow-sm">
                  <div>
                    <p className="font-bold text-sm text-slate-800">{eq.name}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-bold mt-0.5">{eq.type}</p>
                  </div>
                  {eqIdToDelete === eq.id ? (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setEqIdToDelete(null)} className="px-2.5 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg">Não</button>
                      <button type="button" onClick={() => handleDeleteEquipment(eq.id)} className="px-2.5 py-1.5 text-xs font-bold bg-red-600 hover:bg-red-700 text-white rounded-lg">Apagar</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setEqIdToDelete(eq.id)} className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"><Trash2 size={18}/></button>
                  )}
                </div>
              ))}
              {equipments.length === 0 && <p className="text-sm text-slate-400 text-center py-6 font-medium">Nenhuma máquina registada. Adicione a sua primeira máquina acima.</p>}
            </div>
          </div>
        </div>
      )}

      {/* MODAL APAGAR REGISTO COM SEGURANÇA */}
      {logToDelete && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Trash2 className="text-red-600"/> Apagar Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-xl mb-6 border border-slate-200">
              <p className="text-sm text-slate-500 font-medium">Máquina: <strong className="text-slate-800">{logToDelete.equipment}</strong></p>
              <p className="text-sm text-slate-500 font-medium mt-1">Registado por: <strong className="text-slate-800">{logToDelete.staffName}</strong></p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Eliminação (ASAE) *</label>
                <input type="text" placeholder="Ex: Engano no registo, máquina errada..." className="w-full p-3 border-2 border-red-100 rounded-xl focus:ring-4 focus:ring-red-50 outline-none font-medium bg-white" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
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

            <button onClick={confirmDelete} disabled={isDeleting} className="w-full py-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
              {isDeleting ? <Loader2 size={20} className="animate-spin" /> : <Trash2 size={20} />} Confirmar Eliminação
            </button>
          </div>
        </div>
      )}

      {/* MODAL EDITAR REGISTO COM SEGURANÇA */}
      {editingLog && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Edit2 className="text-blue-600"/> Corrigir Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>

            <p className="text-sm text-slate-500 mb-4 font-medium">Máquina: <strong className="text-slate-800">{editingLog.equipment}</strong></p>
            
            <div className="flex items-center justify-center gap-3 mb-6">
              <button 
                type="button" 
                onPointerDown={(e) => { e.preventDefault(); startEditChanging('dec'); }} 
                onPointerUp={stopEditChanging}
                onPointerLeave={stopEditChanging}
                className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center hover:bg-blue-100 active:scale-95 transition-colors shrink-0 touch-none select-none"
              >
                <Minus size={28} />
              </button>
              <div className="relative w-32">
                <input 
                  type="number" 
                  step="0.1" 
                  className="w-full p-4 pr-8 border-2 border-blue-200 rounded-2xl focus:ring-4 focus:ring-blue-100 focus:border-blue-500 outline-none font-black text-slate-800 bg-slate-50 text-center text-3xl shadow-inner transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                  value={editTempValue} 
                  onChange={(e) => setEditTempValue(e.target.value)} 
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-lg pointer-events-none">ºC</span>
              </div>
              <button 
                type="button" 
                onPointerDown={(e) => { e.preventDefault(); startEditChanging('inc'); }} 
                onPointerUp={stopEditChanging}
                onPointerLeave={stopEditChanging}
                className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center hover:bg-blue-100 active:scale-95 transition-colors shrink-0 touch-none select-none"
              >
                <Plus size={28} />
              </button>
            </div>

            {isEditingValueCritical() && (
              <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-xl animate-in fade-in">
                <label className="block text-xs font-black text-red-700 uppercase tracking-wider mb-1.5">
                  Temperatura Fora do Limite — Ação Corretiva (ASAE):
                </label>
                <select
                  className="w-full p-2.5 text-xs font-bold text-slate-800 bg-white border border-red-200 rounded-lg outline-none focus:ring-2 focus:ring-red-400"
                  value={editCorrectiveAction}
                  onChange={(e) => setEditCorrectiveAction(e.target.value)}
                >
                  {CORRECTIVE_ACTION_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-4 mb-6 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Correção (ASAE) *</label>
                <input type="text" placeholder="Ex: Termómetro mal lido..." className="w-full p-3 border-2 border-blue-100 rounded-xl focus:ring-4 focus:ring-blue-50 outline-none font-medium bg-white" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Quem corrige? *</label>
                  <select className="w-full p-3 border-2 border-slate-200 rounded-xl outline-none font-medium text-sm" value={editStaffId} onChange={(e) => setEditStaffId(e.target.value)}>
                    <option value="">Nome...</option>
                    {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">PIN *</label>
                  <input type="password" maxLength={4} className="w-full p-3 border-2 border-slate-200 rounded-xl outline-none text-center font-mono tracking-widest" placeholder="••••" value={editPin} onChange={(e) => setEditPin(e.target.value)} />
                </div>
              </div>
            </div>

            {modalError && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg flex items-center gap-2 mb-6 font-bold"><AlertCircle size={16}/> {modalError}</p>}

            <button onClick={handleSaveEdit} disabled={isEditing || !editTempValue} className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-blue-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
              {isEditing ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Atualizar e Assinar
            </button>
          </div>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><Thermometer className="text-blue-600" size={36}/> Registo de Temperaturas</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Controlo diário das vitrines, arcas e estufas do seu estabelecimento.</p>
        </div>
      </div>

      {/* EXPORTAÇÃO PDF PREMIUM */}
      <div className="bg-slate-900 p-6 md:p-8 rounded-[2rem] mb-8 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 opacity-10 text-white"><FileDown size={150}/></div>
        <h3 className="text-white font-bold mb-5 flex items-center gap-2 text-lg relative z-10"><FileDown size={22} className="text-blue-400"/> Exportar Relatório Oficial (PDF)</h3>
        <div className="flex flex-col md:flex-row items-center gap-4 relative z-10">
          <div className="flex-1 w-full relative">
            <select className="w-full p-4 pl-4 pr-10 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-slate-800/80 font-medium text-white shadow-inner appearance-none transition-colors hover:bg-slate-800" value={exportGroup} onChange={(e) => setExportGroup(e.target.value)}>
              <option value="Todos (Combinado)">Grelha Combinada (Todas as Máquinas)</option>
              {equipments.map(eq => <option key={eq.id} value={eq.name}>Imprimir folha só de: {eq.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-3 bg-slate-800/80 px-5 py-3.5 rounded-xl border border-slate-700 w-full md:w-auto shadow-inner">
            <CalendarDays size={20} className="text-blue-400 shrink-0" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-white bg-transparent font-medium w-full color-scheme-dark cursor-pointer"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full md:w-auto flex items-center justify-center gap-2 bg-blue-600 text-white px-8 py-4 rounded-xl hover:bg-blue-500 transition-colors disabled:opacity-50 font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]">
            {isExporting ? <Loader2 size={20} className="animate-spin" /> : <FileDown size={20} />} Descarregar
          </button>
        </div>
        {exportError && <p className="mt-4 text-sm text-red-400 font-bold flex items-center gap-1.5 relative z-10 bg-red-900/30 p-3 rounded-lg border border-red-900/50"><AlertCircle size={18} /> {exportError}</p>}
      </div>

      {/* RONDAS INTELIGENTES PREMIUM */}
      <div className="mb-10 bg-white border border-slate-100 rounded-[2rem] p-6 sm:p-8 shadow-sm hover:shadow-md transition-shadow">
        <h3 className="text-base font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
          <Clock size={18} /> Estado dos Registos de Hoje
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className={`p-5 rounded-2xl border-2 flex items-center gap-5 transition-all ${morningRound.done ? 'bg-emerald-50/30 border-emerald-100' : 'bg-white border-red-200 shadow-[0_0_15px_rgba(220,38,38,0.1)]'}`}>
            <div className={`p-4 rounded-xl shadow-sm ${morningRound.done ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              <Sun size={28} />
            </div>
            <div className="flex-1">
              <p className="text-base font-black text-slate-800">Ronda da Manhã</p>
              {morningRound.done ? (
                <p className="text-sm text-slate-500 mt-1 font-medium">✅ Feita por <strong className="text-slate-700">{morningRound.staffName}</strong> às {morningRound.time}</p>
              ) : (
                <p className="text-sm text-red-600 font-bold mt-1 flex items-center gap-1.5"><XCircle size={14}/> Pendente (Fazer até às 15:00)</p>
              )}
            </div>
          </div>

          <div className={`p-5 rounded-2xl border-2 flex items-center gap-5 transition-all ${eveningRound.done ? 'bg-emerald-50/30 border-emerald-100' : 'bg-white border-red-200 shadow-[0_0_15px_rgba(220,38,38,0.1)]'}`}>
            <div className={`p-4 rounded-xl shadow-sm ${eveningRound.done ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              <Moon size={28} />
            </div>
            <div className="flex-1">
              <p className="text-base font-black text-slate-800">Ronda da Tarde/Noite</p>
              {eveningRound.done ? (
                <p className="text-sm text-slate-500 mt-1 font-medium">✅ Feita por <strong className="text-slate-700">{eveningRound.staffName}</strong> às {eveningRound.time}</p>
              ) : (
                <p className="text-sm text-red-600 font-bold mt-1 flex items-center gap-1.5"><XCircle size={14}/> Pendente (Fazer após as 15:00)</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FORMULÁRIO PRINCIPAL */}
      <form onSubmit={handleSubmit} className="space-y-6 mb-12">
        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden">
          
          <div className="p-6 sm:p-8 bg-gradient-to-r from-slate-900 to-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-3"><Thermometer className="text-blue-400" size={24} /> Grelha de Equipamentos</h2>
              <p className="text-blue-100 text-sm mt-2 font-medium flex items-center gap-1.5"><ShieldCheck size={14}/> Manutenção da Cadeia de Frio validada pelo Reg. (CE) 852/2004.</p>
            </div>
            <button type="button" onClick={() => setShowEqModal(true)} className="text-sm font-bold text-white flex items-center gap-2 bg-white/10 hover:bg-white/20 px-5 py-2.5 rounded-xl border border-white/10 transition-all shadow-sm">
              <Settings size={18}/> Gerir Máquinas
            </button>
          </div>
          
          <div className="p-6 sm:p-8 bg-slate-50">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {equipments.map(eq => {
                const isCrit = isValueCritical(eq.type, temperatures[eq.id]);
                const placeholderVal = eq.type === 'congelacao' ? 'Ex: -18.5' : eq.type === 'quente' ? 'Ex: 68.0' : 'Ex: 3.5';
                return (
                  <div key={eq.id} className={`bg-white p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between hover:shadow-md transition-all group ${isCrit ? 'border-red-300 ring-2 ring-red-100' : 'border-slate-200 hover:border-blue-300'}`}>
                    <div className="mb-4 flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm sm:text-base leading-tight line-clamp-2 group-hover:text-blue-700 transition-colors" title={eq.name}>{eq.name}</h3>
                        <p className="text-[10px] sm:text-xs font-bold text-slate-500 mt-1.5 bg-slate-100 inline-block px-2 py-1 rounded-md">{getLimits(eq.type)}</p>
                      </div>
                      {isCrit && (
                        <span className="text-[10px] font-black uppercase tracking-wider bg-red-100 text-red-700 px-2 py-1 rounded-md shrink-0">
                          Fora do Limite
                        </span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-2 mt-auto">
                      <button 
                        type="button" 
                        onPointerDown={(e) => { e.preventDefault(); startChanging(eq.id, 'dec', eq.type); }} 
                        onPointerUp={stopChanging}
                        onPointerLeave={stopChanging}
                        className="w-12 h-12 sm:w-14 sm:h-14 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center hover:bg-blue-100 transition-colors active:scale-95 shrink-0 touch-none select-none"
                      >
                        <Minus size={24} />
                      </button>
                      
                      <div className="relative flex-1">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          placeholder={placeholderVal}
                          className={`w-full h-12 sm:h-14 pr-8 border rounded-xl focus:ring-2 outline-none font-black text-center text-lg sm:text-xl shadow-inner transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${isCrit ? 'border-red-300 bg-red-50/40 text-red-700 focus:ring-red-400' : 'border-slate-200 bg-slate-50 text-slate-800 focus:ring-blue-500'}`}
                          value={temperatures[eq.id] || ''}
                          onChange={(e) => handleTempChange(eq.id, e.target.value)}
                        />
                        <span className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm sm:text-base pointer-events-none">ºC</span>
                      </div>

                      <button 
                        type="button" 
                        onPointerDown={(e) => { e.preventDefault(); startChanging(eq.id, 'inc', eq.type); }} 
                        onPointerUp={stopChanging}
                        onPointerLeave={stopChanging}
                        className="w-12 h-12 sm:w-14 sm:h-14 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center hover:bg-blue-100 transition-colors active:scale-95 shrink-0 touch-none select-none"
                      >
                        <Plus size={24} />
                      </button>
                    </div>

                    {isCrit && (
                      <div className="mt-3 pt-3 border-t border-red-100 animate-in fade-in">
                        <label className="block text-[11px] font-black text-red-700 uppercase tracking-wider mb-1">
                          Ação Corretiva (ASAE):
                        </label>
                        <select
                          className="w-full p-2 text-xs font-bold text-slate-800 bg-red-50/60 border border-red-200 rounded-lg outline-none focus:ring-2 focus:ring-red-400"
                          value={correctiveActions[eq.id] || CORRECTIVE_ACTION_OPTIONS[0]}
                          onChange={(e) => setCorrectiveActions(prev => ({ ...prev, [eq.id]: e.target.value }))}
                        >
                          {CORRECTIVE_ACTION_OPTIONS.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
              {equipments.length === 0 && (
                <div className="col-span-full p-12 text-center text-slate-500 bg-white rounded-2xl border-2 border-dashed border-slate-200">
                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4"><Thermometer size={40} className="text-slate-300" /></div>
                  <p className="font-bold text-lg text-slate-700 mb-1">A sua lista está vazia.</p>
                  <p className="text-sm">Clique no botão "Gerir Máquinas" acima para configurar os seus frigoríficos e arcas.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24}/>{error}</div>}
        {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24}/>{success}</div>}

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 p-6 sm:p-8">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-3 border-b border-slate-100 pb-4"><UserCircle className="text-blue-600" size={28}/> Detalhes e Assinatura</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5"><Clock size={16} className="text-slate-400"/> Data e Hora *</label>
              <input type="datetime-local" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Quem fez a verificação? *</label>
              <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none bg-white shadow-sm font-medium" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5"><KeyRound size={16} className="text-slate-400"/> PIN de Segurança *</label>
              <input 
                type="password" 
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4} 
                className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono tracking-widest text-center text-lg shadow-inner bg-slate-50" 
                placeholder="••••" 
                value={pin} 
                onChange={(e) => setPin(e.target.value)} 
              />
            </div>
          </div>
          
          <div className="pt-8 mt-8 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-10 py-4 w-full sm:w-auto bg-blue-600 text-white font-black rounded-xl hover:bg-blue-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(37,99,235,0.3)] transform hover:-translate-y-1">
              {isSubmitting ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />} {isSubmitting ? 'A Guardar...' : 'Assinar e Guardar Temperaturas'}
            </button>
          </div>
        </div>
      </form>

      {/* HISTÓRICO RECENTE COM EDIÇÃO SEGURA */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-3"><ClipboardList className="text-slate-400" size={24}/> Últimos Registos (Histórico)</h2>
          <p className="text-sm font-medium text-slate-500">Pode corrigir ou apagar caso se tenha enganado.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white text-slate-400 text-xs uppercase tracking-widest border-b border-slate-100">
                <th className="p-5 font-bold">Data / Hora</th>
                <th className="p-5 font-bold">Máquina</th>
                <th className="p-5 font-bold">Temp.</th>
                <th className="p-5 font-bold">Funcionário</th>
                <th className="p-5 font-bold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {recentLogs.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-slate-500 font-medium">Sem registos recentes.</td></tr>
              ) : (
                recentLogs.map(log => {
                  const isClosed = log.isClosedDay || (typeof log.correctiveAction === 'string' && log.correctiveAction.startsWith('ENCERRADO'));
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="p-5 text-sm font-medium text-slate-600">{new Date(log.date).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="p-5 text-sm font-bold text-slate-800">{log.equipment}</td>
                      <td className="p-5">
                        {isClosed ? (
                          <span className="text-xs font-black px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                            Encerrado
                          </span>
                        ) : (
                          <span className={`text-sm font-black px-2.5 py-1 rounded-md ${log.status === 'critical' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>
                            {log.temperature} ºC
                          </span>
                        )}
                      </td>
                      <td className="p-5 text-sm text-slate-500 font-medium">{log.staffName}</td>
                      <td className="p-5 text-center">
                        <div className="flex items-center justify-center gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => {
                            setEditingLog(log);
                            setEditTempValue(log.temperature.toString());
                            setEditCorrectiveAction(
                              log.correctiveAction && !log.correctiveAction.startsWith('ENCERRADO')
                                ? log.correctiveAction
                                : CORRECTIVE_ACTION_OPTIONS[0]
                            );
                          }} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Corrigir Temperatura"><Edit2 size={16}/></button>
                          <button onClick={() => setLogToDelete(log)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Apagar Registo"><Trash2 size={16}/></button>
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