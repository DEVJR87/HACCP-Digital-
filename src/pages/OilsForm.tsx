import React, { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Droplet, Loader2, CalendarDays, FileDown, XCircle, Edit2, Trash2, ClipboardList, X, Settings, Plus } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, deleteDoc, doc, orderBy, limit, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { logAudit } from '../lib/auditLogger';
import { generateHACCPReportOils } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

interface Equipment { id: string; name: string; type: string; }
interface Staff { id: string; name: string; pin: string; }

interface OilLog {
  id: string;
  equipment: string;
  equipmentId: string;
  evaluation: string;
  polarCompounds: number | null;
  action: string;
  date: string;
  staffName: string;
  status: string;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function OilsForm() {
  const { companyId, currentUser } = useAuth(); 

  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [selectedEq, setSelectedEq] = useState('');
  const [evaluation, setEvaluation] = useState('Bom');
  const [polarCompounds, setPolarCompounds] = useState('');
  const [action, setAction] = useState('Nenhuma');
  
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const [todayOils, setTodayOils] = useState<Record<string, any>>({});

  // ESTADOS PARA GERIR EQUIPAMENTOS (FRITADEIRAS)
  const [showEqModal, setShowEqModal] = useState(false);
  const [newEqName, setNewEqName] = useState('');
  const [isManagingEq, setIsManagingEq] = useState(false);
  const [eqError, setEqError] = useState('');

  // ESTADOS DO HISTÓRICO EDITÁVEL E SEGURANÇA
  const [recentLogs, setRecentLogs] = useState<OilLog[]>([]);
  
  const [editingLog, setEditingLog] = useState<OilLog | null>(null);
  const [editPolar, setEditPolar] = useState('');
  const [editEval, setEditEval] = useState('');
  const [editAction, setEditAction] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editPin, setEditPin] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // MODAL APAGAR COM SEGURANÇA
  const [logToDelete, setLogToDelete] = useState<OilLog | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteStaffId, setDeleteStaffId] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const [modalError, setModalError] = useState('');

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const todayStr = new Date().toLocaleDateString('pt-PT');
      const fetchStart = new Date();
      fetchStart.setDate(fetchStart.getDate() - 2);
      const fetchStartIso = fetchStart.toISOString();

      const q = query(
        collection(db, 'oil_logs'),
        where('companyId', '==', companyId),
        where('date', '>=', fetchStartIso)
      );
      const snap = await getDocs(q);
      
      const logs: Record<string, any> = {};
      snap.forEach(docSnap => {
        const data = docSnap.data();
        const logDate = new Date(data.date);
        const logDateStr = logDate.toLocaleDateString('pt-PT');
        
        if (logDateStr === todayStr) {
          const isClosedEntry = data.isClosedDay || data.evaluation === 'Encerrado' || (typeof data.action === 'string' && data.action.startsWith('ENCERRADO'));
          if (!logs[data.equipmentId] || logs[data.equipmentId].timestamp < logDate.getTime()) {
              logs[data.equipmentId] = {
                time: logDate.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
                staffId: data.staffId || '',
                staffName: data.staffName,
                evaluation: data.evaluation,
                action: data.action || '',
                polar: data.polarCompounds,
                isClosedDay: isClosedEntry,
                originalDate: data.date,
                timestamp: logDate.getTime()
              };
          }
        }
      });
      setTodayOils(logs);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!companyId) return; 

    const qEq = query(collection(db, 'equipments'), where('companyId', '==', companyId));
    const unsubEq = onSnapshot(qEq, (snapshot) => {
      const eqList: Equipment[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Equipment;
        if (data.type === 'fritadeira') eqList.push({ id: doc.id, ...data });
      });
      setEquipments(eqList.sort((a, b) => a.name.localeCompare(b.name)));
    });

    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    // PUXAR HISTÓRICO
    const qLogs = query(collection(db, 'oil_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(20));
    const unsubLogs = onSnapshot(qLogs, (snapshot) => {
      const logsArr: OilLog[] = [];
      snapshot.forEach(doc => logsArr.push({ id: doc.id, ...doc.data() } as OilLog));
      setRecentLogs(logsArr);
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => { unsubEq(); unsubStaff(); unsubLogs(); };
  }, [companyId]);

  // Se hoje já for um Dia de Descanso (ENCERRADO) e existir uma fritadeira sem registo, sincronizar automaticamente
  useEffect(() => {
    if (!companyId || equipments.length === 0) return;
    const missingFryers = equipments.filter(eq => !todayOils[eq.id]);
    if (missingFryers.length === 0) return;

    let isMounted = true;
    const syncMissingClosedFryers = async () => {
      try {
        const todayStr = new Date().toLocaleDateString('pt-PT');
        const fetchStart = new Date();
        fetchStart.setDate(fetchStart.getDate() - 2);
        const fetchStartIso = fetchStart.toISOString();

        let closedRef: any = Object.values(todayOils).find((l: any) => l.isClosedDay);

        if (!closedRef) {
          const qClean = query(collection(db, 'cleaning_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStartIso));
          const snapClean = await getDocs(qClean);
          snapClean.forEach(d => {
            const data = d.data();
            if (new Date(data.date).toLocaleDateString('pt-PT') === todayStr) {
              const closedTask = Array.isArray(data.tasks) ? data.tasks.find((t: string) => t.startsWith('ENCERRADO')) : null;
              if (data.isClosedDay || closedTask) {
                closedRef = {
                  originalDate: data.date,
                  staffId: data.staffId || '',
                  staffName: data.staffName,
                  action: closedTask || 'ENCERRADO (Encerramento Semanal)'
                };
              }
            }
          });
        }

        if (!closedRef) return;

        await Promise.all(
          missingFryers.map(fry =>
            addDoc(collection(db, 'oil_logs'), {
              companyId,
              equipment: fry.name,
              equipmentId: fry.id,
              evaluation: 'Encerrado',
              polarCompounds: null,
              action: closedRef.action || 'ENCERRADO (Encerramento Semanal)',
              isClosedDay: true,
              date: closedRef.originalDate,
              staffId: closedRef.staffId || '',
              staffName: closedRef.staffName,
              status: 'ok'
            })
          )
        );
        if (isMounted) await fetchTodayStatus();
      } catch (e) {
        console.error('Erro ao sincronizar dia encerrado nas fritadeiras:', e);
      }
    };
    syncMissingClosedFryers();
    return () => { isMounted = false; };
  }, [companyId, equipments, todayOils]);

  // --- FUNÇÕES DE GESTÃO DE FRITADEIRAS ---
  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault(); setEqError('');
    if (!newEqName.trim()) { setEqError('O nome da fritadeira é obrigatório.'); return; }
    setIsManagingEq(true);
    try {
      await addDoc(collection(db, 'equipments'), { companyId: companyId, name: newEqName.trim(), type: 'fritadeira' });
      setNewEqName('');
    } catch (err) { setEqError('Erro ao adicionar a fritadeira.'); } finally { setIsManagingEq(false); }
  };

  const handleDeleteEquipment = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar esta fritadeira?')) {
      try { await deleteDoc(doc(db, 'equipments', id)); } catch (err) { console.error('Erro ao apagar:', err); }
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); const end = endOfMonth(targetDate).toISOString();
      
      const q = query(
        collection(db, 'oil_logs'), 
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
        setExportError(`Não existem registos de óleos neste mês.`); setIsExporting(false); return;
      }
      await generateHACCPReportOils(targetDate, logs);
    } catch (err) { 
      console.error(err);
      setExportError('Erro a gerar PDF. Veja a consola (F12) se precisar criar o Índice Composto!'); 
    } finally { 
      setIsExporting(false); 
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');

    if (!selectedEq) {
      setError('Por favor, selecione o equipamento (Fritadeira).'); return;
    }
    if (!staffId || !pin) {
      setError('Por favor, selecione o seu nome e insira o PIN.'); return;
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff) {
      setError('Selecione um funcionário.'); return;
    }

    let isPinCorrect = false;
    if (selectedStaff.pin) {
      isPinCorrect = (selectedStaff.pin === pin);
    } else {
      const authDoc = await getDoc(doc(db, 'staff', staffId, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === pin) {
        isPinCorrect = true;
      }
    }

    if (!isPinCorrect) {
      setError('PIN incorreto para o funcionário selecionado.'); return;
    }

    const eq = equipments.find(e => e.id === selectedEq);
    if (!eq) return;

    setIsSubmitting(true);
    try {
      const polarValue = polarCompounds ? parseFloat(polarCompounds.replace(',', '.')) : null;
      let status = 'ok';
      if ((polarValue !== null && polarValue > 24) || evaluation === 'Mau') status = 'critical';

      await addDoc(collection(db, 'oil_logs'), {
        companyId: companyId,
        equipment: eq.name,
        equipmentId: eq.id,
        evaluation,
        polarCompounds: polarValue,
        action,
        date: new Date(datetime).toISOString(),
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        status
      });

      setSuccess('Avaliação de óleo registada com sucesso!');
      setSelectedEq(''); setPolarCompounds(''); setPin(''); setEvaluation('Bom'); setAction('Nenhuma');
      
      await fetchTodayStatus(); 
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar registo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- FUNÇÕES DE SEGURANÇA PARA HISTÓRICO ---
  const resetModals = () => {
    setLogToDelete(null); setDeleteReason(''); setDeleteStaffId(''); setDeletePin('');
    setEditingLog(null); setEditReason(''); setEditStaffId(''); setEditPin('');
    setModalError('');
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

      await deleteDoc(doc(db, 'oil_logs', logToDelete.id));
      
      await logAudit(
        companyId!,
        staff.name, // Nome do funcionário em vez do Master
        'Óleos de Fritura',
        'APAGOU',
        `Registo de ${logToDelete.equipment} (${logToDelete.polarCompounds !== null ? logToDelete.polarCompounds + '%' : 'Sem Medição'}). Motivo: ${deleteReason}`,
        logToDelete,
        null
      );
      
      await fetchTodayStatus();
      resetModals();
    } catch (err: any) {
      setModalError(err.message || 'Erro ao apagar registo');
    } finally {
      setIsDeleting(false);
    }
  };

  const openEditModal = (log: OilLog) => {
    setEditingLog(log);
    setEditPolar(log.polarCompounds !== null ? log.polarCompounds.toString() : '');
    setEditEval(log.evaluation);
    setEditAction(log.action);
  };

  const handleSaveEdit = async () => {
    if (!editingLog) return;
    setModalError(''); setIsEditing(true);

    try {
      if (!editReason.trim()) throw new Error('O motivo da alteração é obrigatório pela ASAE.');
      const staff = await verifyPinForAction(editStaffId, editPin);

      const polarValue = editPolar ? parseFloat(editPolar.replace(',', '.')) : null;
      let status = 'ok';
      if ((polarValue !== null && polarValue > 24) || editEval === 'Mau') status = 'critical';

      const newData = {
        polarCompounds: polarValue,
        evaluation: editEval,
        action: editAction,
        status: status
      };

      await updateDoc(doc(db, 'oil_logs', editingLog.id), newData);

      await logAudit(
        companyId!,
        staff.name, // Nome do funcionário em vez do Master
        'Óleos de Fritura',
        'EDITOU',
        `Alterou registo de ${editingLog.equipment} (${polarValue !== null ? polarValue + '%' : 'Visual'}). Motivo: ${editReason}`,
        editingLog,
        newData
      );

      resetModals();
      await fetchTodayStatus();
    } catch (err: any) {
      setModalError(err.message || 'Erro ao editar registo.');
    } finally {
      setIsEditing(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">

      {/* MODAL DE GERIR EQUIPAMENTOS (FRITADEIRAS) */}
      {showEqModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 max-h-[90vh] flex flex-col border border-slate-100">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-3"><Settings className="text-amber-500"/> Gerir Fritadeiras</h3>
              <button onClick={() => {setShowEqModal(false); setEqError('');}} className="text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 p-2 rounded-full transition-colors"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleAddEquipment} className="mb-6 flex flex-col gap-4">
              <div className="flex gap-3">
                <input type="text" placeholder="Nome da Fritadeira (Ex: Fritadeira 1)" className="flex-1 p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none text-sm font-medium bg-slate-50 shadow-inner" value={newEqName} onChange={(e) => setNewEqName(e.target.value)} />
                <button type="submit" disabled={isManagingEq} className="px-5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold flex items-center justify-center disabled:opacity-50 transition-colors shadow-md">
                  {isManagingEq ? <Loader2 size={20} className="animate-spin" /> : <Plus size={24} />}
                </button>
              </div>
              {eqError && <p className="text-xs text-red-600 font-bold flex items-center gap-1.5 bg-red-50 p-2 rounded-lg"><AlertCircle size={14}/> {eqError}</p>}
            </form>

            <div className="flex-1 overflow-y-auto pr-2 space-y-3 min-h-[200px] custom-scrollbar">
              <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Fritadeiras Atuais ({equipments.length})</h4>
              {equipments.map(eq => (
                <div key={eq.id} className="flex justify-between items-center p-4 bg-white border border-slate-200 rounded-xl hover:border-amber-300 transition-colors shadow-sm">
                  <div>
                    <p className="font-bold text-sm text-slate-800">{eq.name}</p>
                  </div>
                  <button onClick={() => handleDeleteEquipment(eq.id)} className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"><Trash2 size={18}/></button>
                </div>
              ))}
              {equipments.length === 0 && <p className="text-sm text-slate-400 text-center py-6 font-medium">Nenhuma fritadeira registada. Adicione a sua primeira acima.</p>}
            </div>
          </div>
        </div>
      )}
      
      {/* MODAL APAGAR COM SEGURANÇA */}
      {logToDelete && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Trash2 className="text-red-600"/> Apagar Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-xl mb-6 border border-slate-200">
              <p className="text-sm text-slate-500 font-medium">Equipamento: <strong className="text-slate-800">{logToDelete.equipment}</strong></p>
              <p className="text-sm text-slate-500 font-medium mt-1">Registado por: <strong className="text-slate-800">{logToDelete.staffName}</strong></p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Eliminação (ASAE) *</label>
                <input type="text" placeholder="Ex: Avaliação duplicada..." className="w-full p-3 border-2 border-red-100 rounded-xl focus:ring-4 focus:ring-red-50 outline-none font-medium bg-white" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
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

      {/* MODAL EDITAR COM SEGURANÇA */}
      {editingLog && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Edit2 className="text-amber-500" /> Corrigir Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <p className="text-sm text-slate-500 mb-4 font-medium">Equipamento: <strong className="text-slate-800">{editingLog.equipment}</strong></p>
            
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Aspeto Visual *</label>
                <select className="w-full p-3 border-2 border-amber-100 rounded-xl focus:ring-4 focus:ring-amber-50 outline-none font-bold" value={editEval} onChange={(e) => setEditEval(e.target.value)}>
                  <option value="Bom">Bom (Claro / Limpo)</option>
                  <option value="Aceitável">Aceitável (Ligeiramente Escuro)</option>
                  <option value="Mau">Mau (Escuro / Fumos / Cheiro)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Compostos Polares (%) (Opcional)</label>
                <input type="number" step="0.1" className="w-full p-3 border-2 border-amber-100 rounded-xl focus:ring-4 focus:ring-amber-50 outline-none font-bold bg-white text-center" value={editPolar} onChange={(e) => setEditPolar(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Ação Corretiva *</label>
                <select className="w-full p-3 border-2 border-amber-100 rounded-xl focus:ring-4 focus:ring-amber-50 outline-none font-bold" value={editAction} onChange={(e) => setEditAction(e.target.value)}>
                  <option value="Nenhuma">Nenhuma Ação (Tudo OK)</option>
                  <option value="Filtrar">Filtragem do Óleo</option>
                  <option value="Mudança de Óleo">Substituição Completa</option>
                </select>
              </div>
            </div>

            <div className="space-y-4 mb-6 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Correção (ASAE) *</label>
                <input type="text" placeholder="Ex: Leitura incorreta da máquina..." className="w-full p-3 border-2 border-amber-100 rounded-xl focus:ring-4 focus:ring-amber-50 outline-none font-medium bg-white" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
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

            <button onClick={handleSaveEdit} disabled={isEditing} className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition-colors shadow-lg shadow-amber-500/30 flex justify-center items-center gap-2 disabled:opacity-50">
              {isEditing ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Atualizar e Assinar
            </button>
          </div>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><Droplet className="text-amber-500" size={36}/> Avaliação de Óleos</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Controlo da qualidade das fritadeiras e compostos polares.</p>
        </div>
      </div>

      {/* EXPORTAÇÃO PDF PREMIUM */}
      <div className="bg-slate-900 p-6 md:p-8 rounded-[2rem] mb-8 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 opacity-10 text-amber-500"><FileDown size={150}/></div>
        <h3 className="text-white font-bold mb-5 flex items-center gap-2 text-lg relative z-10"><FileDown size={22} className="text-amber-400"/> Exportar Relatório Oficial (PDF)</h3>
        <div className="flex flex-col md:flex-row items-center gap-4 relative z-10">
          <div className="flex items-center gap-3 bg-slate-800/80 px-5 py-4 rounded-xl border border-slate-700 w-full shadow-inner flex-1">
            <CalendarDays size={20} className="text-amber-400 shrink-0" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-white bg-transparent font-medium w-full color-scheme-dark cursor-pointer"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full md:w-auto flex items-center justify-center gap-2 bg-amber-500 text-white px-8 py-4 rounded-xl hover:bg-amber-400 transition-colors disabled:opacity-50 font-bold shadow-[0_0_15px_rgba(245,158,11,0.4)] text-slate-900">
            {isExporting ? <Loader2 size={20} className="animate-spin" /> : <FileDown size={20} />} Descarregar
          </button>
        </div>
        {exportError && <p className="mt-4 text-sm text-red-400 font-bold flex items-center gap-1.5 relative z-10 bg-red-900/30 p-3 rounded-lg border border-red-900/50"><AlertCircle size={18} /> {exportError}</p>}
      </div>

      {/* FRITADEIRAS DE HOJE */}
      <div className="mb-10 bg-white border border-slate-100 rounded-[2rem] p-6 sm:p-8 shadow-sm hover:shadow-md transition-shadow">
        <h3 className="text-base font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
          <AlertCircle size={18} /> Fritadeiras Avaliadas Hoje
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
          {equipments.map(eq => {
            const log = todayOils[eq.id];
            const isDone = !!log;
            return (
              <div key={eq.id} className={`p-5 rounded-2xl border-2 transition-all ${isDone ? 'bg-emerald-50/30 border-emerald-100' : 'bg-white border-red-200 shadow-[0_0_15px_rgba(220,38,38,0.1)]'}`}>
                <div className="font-bold text-slate-800 text-base mb-2">{eq.name}</div>
                {isDone ? (
                  <div>
                    <p className="text-sm text-slate-600 font-medium flex items-center gap-1.5">
                      <CheckCircle2 size={16} className="text-emerald-500" /> 
                      {log.time} - {log.staffName} {!log.isClosedDay && log.polar !== null ? `(${log.polar}%)` : ''}
                    </p>
                    {log.isClosedDay && (
                      <p className="text-xs text-slate-500 mt-1 font-medium">
                        {log.action || 'ENCERRADO (Encerramento Semanal)'}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-red-600 font-bold flex items-center gap-1.5"><XCircle size={14}/> Avaliação Pendente</p>
                )}
              </div>
            );
          })}
          {equipments.length === 0 && <p className="text-sm text-slate-500 font-medium col-span-full">Nenhuma fritadeira configurada nas definições de equipamento.</p>}
        </div>
      </div>

      {/* FORMULÁRIO PRINCIPAL */}
      <form onSubmit={handleSubmit} className="space-y-6 mb-12">
        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden">
          <div className="p-6 sm:p-8 bg-gradient-to-r from-amber-500 to-orange-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-3"><Droplet size={24} /> Detalhes da Avaliação</h2>
              <p className="text-amber-100 text-sm mt-2 font-medium flex items-center gap-1"><CheckCircle2 size={14}/> Avaliação Sensorial validada pelas Portarias n.º 154/95 e 1135/95.</p>
            </div>
            <button type="button" onClick={() => setShowEqModal(true)} className="text-sm font-bold text-white flex items-center gap-2 bg-white/20 hover:bg-white/30 px-5 py-2.5 rounded-xl border border-white/20 transition-all shadow-sm backdrop-blur-sm">
              <Settings size={18}/> Gerir Fritadeiras
            </button>
          </div>
          
          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><Clock size={16} className="text-slate-400" /> Data e Hora *</label>
                <input type="datetime-local" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Equipamento *</label>
                <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-bold text-slate-800 bg-white shadow-sm" value={selectedEq} onChange={(e) => setSelectedEq(e.target.value)}>
                  <option value="">Selecione a Fritadeira...</option>
                  {equipments.map(eq => <option key={eq.id} value={eq.id}>{eq.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Aspeto Visual *</label>
                <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none bg-white font-medium" value={evaluation} onChange={(e) => setEvaluation(e.target.value)}>
                  <option value="Bom">Bom (Claro / Limpo)</option>
                  <option value="Aceitável">Aceitável (Ligeiramente Escuro)</option>
                  <option value="Mau">Mau (Escuro / Fumos / Cheiro)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Compostos Polares (%) (Opcional)</label>
                <input type="number" step="0.1" placeholder="Ex: 14.5" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-black text-lg bg-slate-50 shadow-inner text-center" value={polarCompounds} onChange={(e) => setPolarCompounds(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Ação Corretiva *</label>
                <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none bg-white font-medium" value={action} onChange={(e) => setAction(e.target.value)}>
                  <option value="Nenhuma">Nenhuma Ação (Tudo OK)</option>
                  <option value="Filtrar">Filtragem do Óleo</option>
                  <option value="Mudança de Óleo">Substituição Completa</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24}/><p>{error}</p></div>}
        {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24}/><p>{success}</p></div>}

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 p-6 sm:p-8">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-3 border-b border-slate-100 pb-4"><UserCircle className="text-amber-500" size={28} /> Assinatura Eletrónica</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Quem fez a medição? *</label>
              <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none bg-white shadow-sm font-medium" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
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
                className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-mono tracking-widest text-center text-lg shadow-inner bg-slate-50" 
                placeholder="••••" 
                value={pin} 
                onChange={(e) => setPin(e.target.value)} 
              />
            </div>
          </div>
          <div className="pt-8 mt-8 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-10 py-4 w-full sm:w-auto bg-amber-500 text-white font-black rounded-xl hover:bg-amber-600 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(245,158,11,0.4)] transform hover:-translate-y-1">
              {isSubmitting ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />} {isSubmitting ? 'A Guardar...' : 'Assinar e Guardar Registo'}
            </button>
          </div>
        </div>
      </form>

      {/* SECÇÃO HISTÓRICO EDITÁVEL COM SEGURANÇA */}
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
                <th className="p-5 font-bold">Compostos (%)</th>
                <th className="p-5 font-bold">Avaliação</th>
                <th className="p-5 font-bold">Funcionário</th>
                <th className="p-5 font-bold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {recentLogs.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500 font-medium">Sem registos recentes.</td></tr>
              ) : (
                recentLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors group">
                    <td className="p-5 text-sm font-medium text-slate-600">{new Date(log.date).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td className="p-5 text-sm font-bold text-slate-800">{log.equipment}</td>
                    <td className="p-5">
                      <span className={`text-sm font-black px-2.5 py-1 rounded-md ${log.status === 'critical' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>
                        {log.polarCompounds !== null ? `${log.polarCompounds} %` : '---'}
                      </span>
                    </td>
                    <td className="p-5 text-sm text-slate-600 font-medium">{log.evaluation}</td>
                    <td className="p-5 text-sm text-slate-500 font-medium">{log.staffName}</td>
                    <td className="p-5 text-center">
                      <div className="flex items-center justify-center gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditModal(log)} className="p-2 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors" title="Corrigir Registo"><Edit2 size={16}/></button>
                        <button onClick={() => setLogToDelete(log)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Apagar Registo"><Trash2 size={16}/></button>
                      </div>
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