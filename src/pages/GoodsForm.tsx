import React, { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Truck, PackageCheck, AlertTriangle, FileDown, Loader2, CalendarDays, Edit2, Trash2, ClipboardList, X, Camera, Sparkles, Plus } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs, orderBy, limit, deleteDoc, doc, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { logAudit } from '../lib/auditLogger';
import { generateHACCPReportGoods } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext'; 

interface Staff { id: string; name: string; pin: string; }

interface GoodsLog {
  id: string;
  date: string;
  supplier: string;
  product: string;
  batch: string;
  temperature: number | null;
  status: 'Aceite' | 'Rejeitado';
  correctiveAction: string;
  staffName: string;
  logType: string;
}

interface InvoiceItem {
  id: string;
  product: string;
  batch: string;
  temperature: string;
  status: 'Aceite' | 'Rejeitado';
  correctiveAction: string;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function GoodsForm() {
  const { companyId, currentUser } = useAuth(); 

  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [uniqueSuppliers, setUniqueSuppliers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [supplier, setSupplier] = useState('');
  
  // A LISTA INTELIGENTE DE PRODUTOS DA FATURA
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([
    { id: Date.now().toString(), product: '', batch: '', temperature: '', status: 'Aceite', correctiveAction: '' }
  ]);
  
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const [exportMonth, setExportMonth] = useState(new Date().toISOString().slice(0, 7)); 
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  // ESTADOS DO HISTÓRICO E EDIÇÃO COM SEGURANÇA
  const [recentLogs, setRecentLogs] = useState<GoodsLog[]>([]);
  
  const [editingLog, setEditingLog] = useState<GoodsLog | null>(null);
  const [editBatch, setEditBatch] = useState('');
  const [editTemp, setEditTemp] = useState('');
  const [editStatus, setEditStatus] = useState<'Aceite'|'Rejeitado'>('Aceite');
  const [editAction, setEditAction] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editPin, setEditPin] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  
  const [logToDelete, setLogToDelete] = useState<GoodsLog | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteStaffId, setDeleteStaffId] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (!companyId) return; 

    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    const qGoods = query(collection(db, 'goods_logs'), where('companyId', '==', companyId));
    const unsubGoods = onSnapshot(qGoods, (snapshot) => {
      const suppliers = new Set<string>();
      snapshot.forEach((doc) => {
        const sup = doc.data().supplier;
        if (sup) suppliers.add(sup);
      });
      setUniqueSuppliers(Array.from(suppliers).sort());
      setIsLoading(false);
    });

    const qLogs = query(collection(db, 'goods_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(20));
    const unsubLogs = onSnapshot(qLogs, (snapshot) => {
      const logsArr: GoodsLog[] = [];
      snapshot.forEach(doc => logsArr.push({ id: doc.id, ...doc.data() } as GoodsLog));
      setRecentLogs(logsArr);
    });

    return () => { unsubStaff(); unsubGoods(); unsubLogs(); };
  }, [companyId]); 

  // --- A MÁGICA DO SCANNER ---
  const handleSimulateScan = () => {
    if (!supplier) {
      setError('Por favor, escreva o nome do Fornecedor antes de digitalizar a fatura.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    
    setError('');
    setIsScanning(true);
    
    setTimeout(() => {
      const scannedData: InvoiceItem[] = [
        { id: Date.now().toString() + '1', product: 'Carne Picada Bovino', batch: 'L-8849', temperature: '', status: 'Aceite', correctiveAction: '' },
        { id: Date.now().toString() + '2', product: 'Batata Pré-Frita 9mm', batch: 'L-2100', temperature: '', status: 'Aceite', correctiveAction: '' },
        { id: Date.now().toString() + '3', product: 'Leite Meio Gordo', batch: 'V-12/2026', temperature: '', status: 'Aceite', correctiveAction: '' },
      ];
      
      const existingValidItems = invoiceItems.filter(i => i.product.trim() !== '');
      setInvoiceItems([...existingValidItems, ...scannedData]);
      setIsScanning(false);
      setSuccess('Leitura Concluída! 3 produtos encontrados na fatura. Verifique e adicione as temperaturas necessárias.');
      setTimeout(() => setSuccess(''), 5000);
    }, 2500);
  };

  const updateItem = (id: string, field: keyof InvoiceItem, value: any) => {
    setInvoiceItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const removeItem = (id: string) => {
    const newItems = invoiceItems.filter(item => item.id !== id);
    if (newItems.length === 0) {
      setInvoiceItems([{ id: Date.now().toString(), product: '', batch: '', temperature: '', status: 'Aceite', correctiveAction: '' }]);
    } else {
      setInvoiceItems(newItems);
    }
  };

  const addItem = () => {
    setInvoiceItems(prev => [...prev, { id: Date.now().toString(), product: '', batch: '', temperature: '', status: 'Aceite', correctiveAction: '' }]);
  };

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); const end = endOfMonth(targetDate).toISOString();

      const q = query(collection(db, 'goods_logs'), where('companyId', '==', companyId), where('date', '>=', start), where('date', '<=', end));
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      querySnapshot.forEach((doc) => { logs.push({ id: doc.id, ...doc.data() }); });
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (logs.length === 0) { setExportError('Não existem receções registadas no mês selecionado.'); setIsExporting(false); return; }
      await generateHACCPReportGoods(targetDate, logs);
    } catch (err) { setExportError('Erro a gerar PDF. Veja a consola (F12) se precisar criar o Índice Composto!'); } finally { setIsExporting(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');
    
    const validItems = invoiceItems.filter(i => i.product.trim() !== '');
    
    if (!datetime || !supplier || !staffId || !pin) {
      setError('Preencha os Dados da Guia e a Assinatura do Funcionário (marcados com *).');
      return;
    }
    if (validItems.length === 0) {
      setError('A fatura tem de ter pelo menos um produto preenchido na lista.');
      return;
    }
    for (const item of validItems) {
      if (item.status === 'Rejeitado' && !item.correctiveAction) {
        setError(`Ação corretiva obrigatória para o produto rejeitado: ${item.product}`);
        return;
      }
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff) { setError('Selecione um funcionário.'); return; }

    let isPinCorrect = false;
    if (selectedStaff.pin) {
      isPinCorrect = (selectedStaff.pin === pin);
    } else {
      const authDoc = await getDoc(doc(db, 'staff', staffId, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === pin) isPinCorrect = true;
    }

    if (!isPinCorrect) { setError('PIN incorreto para o funcionário selecionado.'); return; }

    setIsSubmitting(true);
    try {
      const promises = validItems.map(item => {
        return addDoc(collection(db, 'goods_logs'), {
          companyId: companyId, 
          date: new Date(datetime).toISOString(),
          supplier,
          product: item.product,
          batch: item.batch || 'N/A',
          temperature: item.temperature ? parseFloat(item.temperature.replace(',', '.')) : null,
          status: item.status,
          correctiveAction: item.status === 'Rejeitado' ? item.correctiveAction : '',
          staffId: selectedStaff.id,
          staffName: selectedStaff.name,
          logType: item.status === 'Rejeitado' ? 'critical' : 'ok'
        });
      });

      await Promise.all(promises);

      setSuccess(`Fatura guardada! ${validItems.length} produto(s) registado(s) com sucesso.`);
      setSupplier('');
      setInvoiceItems([{ id: Date.now().toString(), product: '', batch: '', temperature: '', status: 'Aceite', correctiveAction: '' }]);
      setPin('');
      
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError('Erro ao guardar o registo. Verifique a sua internet.');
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
      
      await deleteDoc(doc(db, 'goods_logs', logToDelete.id)); 
      
      await logAudit(
        companyId!,
        staff.name, // Fica o nome do funcionário em vez do Master
        'Mercadorias',
        'APAGOU',
        `Registo de ${logToDelete.product} (${logToDelete.supplier}). Motivo: ${deleteReason}`,
        logToDelete,
        null
      );
      resetModals();
    } catch (err: any) { setModalError(err.message || 'Erro ao apagar registo'); } finally { setIsDeleting(false); }
  };

  const openEditModal = (log: GoodsLog) => {
    setEditingLog(log); 
    setEditBatch(log.batch !== 'N/A' ? log.batch : ''); 
    setEditTemp(log.temperature !== null ? log.temperature.toString() : '');
    setEditStatus(log.status); 
    setEditAction(log.correctiveAction);
  };

  const handleSaveEdit = async () => {
    if (!editingLog) return;
    setModalError(''); setIsEditing(true);
    
    try {
      if (!editReason.trim()) throw new Error('O motivo da alteração é obrigatório pela ASAE.');
      const staff = await verifyPinForAction(editStaffId, editPin);

      const finalTemp = editTemp ? parseFloat(editTemp.replace(',', '.')) : null;
      const logType = editStatus === 'Rejeitado' ? 'critical' : 'ok';
      
      const newData = { 
        batch: editBatch || 'N/A', 
        temperature: finalTemp, 
        status: editStatus, 
        correctiveAction: editStatus === 'Rejeitado' ? editAction : '', 
        logType: logType 
      };

      await updateDoc(doc(db, 'goods_logs', editingLog.id), newData);
      
      await logAudit(
        companyId!,
        staff.name, // Nome do funcionário que alterou
        'Mercadorias',
        'EDITOU',
        `Alterou registo de ${editingLog.product} (Estado: ${editStatus}). Motivo: ${editReason}`,
        editingLog,
        newData
      );

      resetModals();
    } catch (err: any) { setModalError(err.message || 'Erro ao editar registo.'); } finally { setIsEditing(false); }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto"/></div>;

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">

      {/* MODAL APAGAR REGISTO COM SEGURANÇA */}
      {logToDelete && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-8 border border-slate-100 my-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Trash2 className="text-red-600"/> Apagar Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-xl mb-6 border border-slate-200">
              <p className="text-sm text-slate-500 font-medium">Produto: <strong className="text-slate-800">{logToDelete.product}</strong> ({logToDelete.supplier})</p>
              <p className="text-sm text-slate-500 font-medium mt-1">Registado por: <strong className="text-slate-800">{logToDelete.staffName}</strong></p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Eliminação (ASAE) *</label>
                <input type="text" placeholder="Ex: Engano no registo, produto duplicado..." className="w-full p-3 border-2 border-red-100 rounded-xl focus:ring-4 focus:ring-red-50 outline-none font-medium bg-white" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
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
              <h3 className="text-2xl font-black text-slate-900 flex items-center gap-2"><Edit2 className="text-emerald-600"/> Corrigir Registo</h3>
              <button onClick={resetModals} className="p-2 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"><X size={20}/></button>
            </div>
            
            <div className="bg-slate-50 p-4 rounded-xl mb-6 border border-slate-200">
              <p className="text-sm text-slate-500 font-medium">Produto: <strong className="text-slate-800">{editingLog.product}</strong> ({editingLog.supplier})</p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Lote ou Validade</label>
                <input type="text" className="w-full p-3 border-2 border-emerald-100 rounded-xl focus:ring-4 focus:ring-emerald-50 outline-none font-bold bg-white" value={editBatch} onChange={(e) => setEditBatch(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Temp. (ºC)</label>
                  <input type="number" step="0.1" className="w-full p-3 border-2 border-emerald-100 rounded-xl focus:ring-4 focus:ring-emerald-50 outline-none font-bold bg-white text-center" value={editTemp} onChange={(e) => setEditTemp(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Estado</label>
                  <select className={`w-full p-3 border-2 rounded-xl focus:ring-4 outline-none font-bold transition-colors ${editStatus === 'Rejeitado' ? 'bg-red-50 border-red-200 text-red-700 focus:ring-red-50' : 'bg-emerald-50 border-emerald-200 text-emerald-700 focus:ring-emerald-50'}`} value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'Aceite'|'Rejeitado')}>
                    <option value="Aceite">Aceite</option>
                    <option value="Rejeitado">Rejeitado</option>
                  </select>
                </div>
              </div>
              {editStatus === 'Rejeitado' && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Ação Corretiva</label>
                  <input type="text" className="w-full p-3 border-2 border-red-200 rounded-xl focus:ring-4 focus:ring-red-50 outline-none font-bold bg-white text-red-700" value={editAction} onChange={(e) => setEditAction(e.target.value)} />
                </div>
              )}
            </div>

            <div className="space-y-4 mb-6 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Correção (ASAE) *</label>
                <input type="text" placeholder="Ex: Lote incorreto na guia..." className="w-full p-3 border-2 border-emerald-100 rounded-xl focus:ring-4 focus:ring-emerald-50 outline-none font-medium bg-white" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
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

            <button onClick={handleSaveEdit} disabled={isEditing || (editStatus === 'Rejeitado' && !editAction)} className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-emerald-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
              {isEditing ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Atualizar e Assinar
            </button>
          </div>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><Truck className="text-emerald-500" size={36}/> Receção de Mercadorias</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Digitalize faturas e controle lotes/temperaturas rapidamente.</p>
        </div>
      </div>
      
      {/* EXPORTAÇÃO PDF PREMIUM */}
      <div className="bg-slate-900 p-6 md:p-8 rounded-[2rem] mb-10 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 opacity-10 text-emerald-500"><FileDown size={150}/></div>
        <h3 className="text-white font-bold mb-5 flex items-center gap-2 text-lg relative z-10"><FileDown size={22} className="text-emerald-400"/> Exportar Relatório Oficial (PDF)</h3>
        <div className="flex flex-col md:flex-row items-center gap-4 relative z-10">
          <div className="flex items-center gap-3 bg-slate-800/80 px-5 py-4 rounded-xl border border-slate-700 w-full shadow-inner flex-1">
            <CalendarDays size={20} className="text-emerald-400 shrink-0" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-white bg-transparent font-medium w-full color-scheme-dark cursor-pointer"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full md:w-auto flex items-center justify-center gap-2 bg-emerald-500 text-white px-8 py-4 rounded-xl hover:bg-emerald-400 transition-colors disabled:opacity-50 font-bold shadow-[0_0_15px_rgba(16,185,129,0.4)] text-slate-900">
            {isExporting ? <Loader2 size={20} className="animate-spin" /> : <FileDown size={20} />} Descarregar
          </button>
        </div>
        {exportError && <p className="mt-4 text-sm text-red-400 font-bold flex items-center gap-1.5 relative z-10 bg-red-900/30 p-3 rounded-lg border border-red-900/50"><AlertCircle size={18} /> {exportError}</p>}
      </div>

      {/* FORMULÁRIO PRINCIPAL LISTA */}
      <form onSubmit={handleSubmit} className="space-y-6 mb-12">
        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden">
          <div className="p-6 sm:p-8 bg-gradient-to-r from-emerald-500 to-teal-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-3"><Truck size={24} /> Dados da Guia e Fornecedor</h2>
            
            {/* BOTÃO MÁGICO DO SCANNER AI */}
            <button 
              type="button" 
              onClick={handleSimulateScan}
              disabled={isScanning}
              className="bg-slate-900 text-emerald-400 hover:text-emerald-300 px-5 py-3 rounded-xl font-black text-sm flex items-center gap-2 shadow-xl border border-emerald-400/20 transform hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100"
            >
              {isScanning ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              {isScanning ? 'A Ler Documento...' : 'Scanner IA (Fatura)'}
              {!isScanning && <Sparkles size={16} className="text-amber-400 animate-pulse ml-1" />}
            </button>
          </div>
          
          <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><Clock size={16} className="text-slate-400" /> Data e Hora *</label>
              <input type="datetime-local" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Fornecedor *</label>
              <input type="text" list="suppliers-list" placeholder="Ex: Makro, Recheio..." className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 bg-white shadow-sm" value={supplier} onChange={(e) => setSupplier(e.target.value)} autoComplete="off" />
              <datalist id="suppliers-list">
                {uniqueSuppliers.map(sup => <option key={sup} value={sup} />)}
              </datalist>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-3">
              <PackageCheck className="text-emerald-500" size={28} /> Produtos da Fatura
            </h2>
            <button type="button" onClick={addItem} className="text-sm font-bold text-emerald-600 hover:text-emerald-800 bg-emerald-50 px-4 py-2 rounded-lg flex items-center gap-2 transition-colors">
              <Plus size={16} /> Adicionar Linha Vazia
            </button>
          </div>

          <div className="space-y-4">
            {invoiceItems.map((item, index) => (
              <div key={item.id} className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 relative group transition-all hover:border-emerald-300 hover:shadow-sm">
                <button type="button" onClick={() => removeItem(item.id)} className="absolute top-4 right-4 text-slate-300 hover:text-red-500 transition-colors bg-white p-1.5 rounded-lg border border-slate-100 shadow-sm opacity-100 sm:opacity-0 group-hover:opacity-100" title="Remover Produto">
                  <Trash2 size={16} />
                </button>
                
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pr-0 sm:pr-10">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Produto *</label>
                    <input type="text" placeholder="Ex: Carne Picada" className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 bg-white" value={item.product} onChange={(e) => updateItem(item.id, 'product', e.target.value)} />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Lote</label>
                    <input type="text" placeholder="Ex: L-12345" className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 bg-white" value={item.batch} onChange={(e) => updateItem(item.id, 'batch', e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Temp (ºC)</label>
                    <input type="number" step="0.1" placeholder="Ex: 3.5" className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-black bg-white text-center" value={item.temperature} onChange={(e) => updateItem(item.id, 'temperature', e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Estado *</label>
                    <select className={`w-full p-3 border-2 rounded-xl outline-none font-bold transition-colors ${item.status === 'Rejeitado' ? 'bg-red-50 border-red-300 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`} value={item.status} onChange={(e) => updateItem(item.id, 'status', e.target.value as 'Aceite' | 'Rejeitado')}>
                      <option value="Aceite">Aceite</option>
                      <option value="Rejeitado">Rejeitado</option>
                    </select>
                  </div>
                </div>

                {item.status === 'Rejeitado' && (
                  <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl animate-in zoom-in-95">
                    <label className="block text-xs font-black text-red-800 mb-2 uppercase tracking-widest flex items-center gap-1.5"><AlertTriangle size={14} /> Ação Corretiva</label>
                    <input type="text" placeholder="Ex: Embalagem rasgada. Devolvido." className="w-full p-3 border border-red-300 rounded-lg focus:ring-2 focus:ring-red-500 outline-none bg-white font-bold text-red-900" value={item.correctiveAction} onChange={(e) => updateItem(item.id, 'correctiveAction', e.target.value)} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24} className="shrink-0"/><p>{error}</p></div>}
        {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24} className="shrink-0"/><div><p className="font-bold">Sucesso!</p><p className="font-medium">{success}</p></div></div>}

        <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 p-6 sm:p-8">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-3 border-b border-slate-100 pb-4"><UserCircle className="text-emerald-500" size={28} /> Assinar e Guardar Fatura</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Funcionário *</label>
              <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none bg-white shadow-sm font-medium" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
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
                className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-mono tracking-widest text-center text-lg shadow-inner bg-slate-50" 
                placeholder="••••" 
                value={pin} 
                onChange={(e) => setPin(e.target.value)} 
              />
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-10 py-4 w-full sm:w-auto bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(16,185,129,0.4)] transform hover:-translate-y-1">
              {isSubmitting ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />} {isSubmitting ? 'A Guardar Fatura...' : 'Guardar Todos os Produtos'}
            </button>
          </div>
        </div>
      </form>

      {/* SECÇÃO HISTÓRICO EDITÁVEL COM SEGURANÇA */}
      <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-3"><ClipboardList className="text-slate-400" size={24}/> Últimas Receções (Histórico)</h2>
          <p className="text-sm font-medium text-slate-500">Pode corrigir ou apagar caso se tenha enganado.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white text-slate-400 text-xs uppercase tracking-widest border-b border-slate-100">
                <th className="p-5 font-bold">Data / Hora</th>
                <th className="p-5 font-bold">Produto e Lote</th>
                <th className="p-5 font-bold">Fornecedor</th>
                <th className="p-5 font-bold">Temp.</th>
                <th className="p-5 font-bold">Estado</th>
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
                    <td className="p-5 text-sm">
                      <p className="font-bold text-slate-800">{log.product}</p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">LOTE: {log.batch}</p>
                    </td>
                    <td className="p-5 text-sm text-slate-600 font-medium">{log.supplier}</td>
                    <td className="p-5">
                      <span className="text-sm font-black text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                        {log.temperature !== null ? `${log.temperature} ºC` : '---'}
                      </span>
                    </td>
                    <td className="p-5">
                       <span className={`text-xs font-bold px-2.5 py-1.5 rounded-md flex w-max items-center gap-1 ${log.status === 'Rejeitado' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                         {log.status === 'Rejeitado' ? <AlertTriangle size={12}/> : <CheckCircle2 size={12}/>} {log.status}
                       </span>
                    </td>
                    <td className="p-5 text-center">
                      <div className="flex items-center justify-center gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditModal(log)} className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="Corrigir Registo"><Edit2 size={16}/></button>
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
