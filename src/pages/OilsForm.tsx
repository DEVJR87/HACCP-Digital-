import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Droplet, Loader2, CalendarDays, FileDown, XCircle } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportOils } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext'; // <-- 1. IMPORTAMOS O CÉREBRO AQUI

interface Equipment { id: string; name: string; type: string; }
interface Staff { id: string; name: string; pin: string; }

const getCurrentDateTimeLocal = () => {
  const now = new Date(); const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const getCurrentMonthYYYYMM = () => {
  const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function OilsForm() {
  const { companyId } = useAuth(); // <-- 2. PUXAMOS O CARIMBO DE SEGURANÇA DA EMPRESA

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

  const fetchTodayStatus = async () => {
    if (!companyId) return;
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayIso = today.toISOString();

      // TRUQUE ANTI-ERRO: Pedimos ao Firebase SÓ a nossa empresa
      const q = query(collection(db, 'oil_logs'), where('companyId', '==', companyId));
      const snap = await getDocs(q);
      
      const logs: Record<string, any> = {};
      snap.forEach(doc => {
        const data = doc.data();
        
        // E filtramos a data SÓ de hoje na aplicação
        if (data.date >= todayIso) {
          const logDate = new Date(data.date);
          
          if (!logs[data.equipmentId] || logs[data.equipmentId].timestamp < logDate.getTime()) {
              logs[data.equipmentId] = {
                time: logDate.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
                staffName: data.staffName,
                evaluation: data.evaluation,
                polar: data.polarCompounds,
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
    if (!companyId) return; // Aguarda até saber a empresa

    // 3. FILTRO: Traz SÓ as fritadeiras da sua empresa
    const qEq = query(collection(db, 'equipments'), where('companyId', '==', companyId));
    const unsubEq = onSnapshot(qEq, (snapshot) => {
      const eqList: Equipment[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Equipment;
        if (data.type === 'fritadeira') eqList.push({ id: doc.id, ...data });
      });
      setEquipments(eqList.sort((a, b) => a.name.localeCompare(b.name)));
    });

    // 4. FILTRO: Traz SÓ os funcionários da sua empresa
    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    fetchTodayStatus().then(() => setIsLoading(false));

    return () => { unsubEq(); unsubStaff(); };
  }, [companyId]);

  const handleExportPDF = async () => {
    setIsExporting(true); setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString(); const end = endOfMonth(targetDate).toISOString();
      
      // FILTRO SEGURO PARA O PDF
      const q = query(collection(db, 'oil_logs'), where('companyId', '==', companyId));
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.date >= start && data.date <= end) {
          logs.push({ id: doc.id, ...data });
        }
      });
      
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      if (logs.length === 0) {
        setExportError(`Não existem registos de óleos neste mês.`); setIsExporting(false); return;
      }
      await generateHACCPReportOils(targetDate, logs);
    } catch (err) { setExportError('Erro ao gerar o PDF.'); } finally { setIsExporting(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');

    if (!selectedEq || !polarCompounds) {
      setError('Por favor, selecione o equipamento e insira o valor dos compostos polares.'); return;
    }
    if (!staffId || !pin) {
      setError('Por favor, selecione o seu nome e insira o PIN.'); return;
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) {
      setError('PIN incorreto para o funcionário selecionado.'); return;
    }

    const eq = equipments.find(e => e.id === selectedEq);
    if (!eq) return;

    setIsSubmitting(true);
    try {
      const polarValue = parseFloat(polarCompounds.replace(',', '.'));
      let status = 'ok';
      if (polarValue > 24 || evaluation === 'Mau') status = 'critical';

      // 5. CARIMBO: Associa o registo à empresa do utilizador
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

  if (isLoading) return <div className="p-8 text-center text-slate-500"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Avaliação de Óleos</h1>
        <p className="text-slate-500">Registe a qualidade dos óleos de fritura.</p>
      </div>

      <div className="bg-amber-50 border-2 border-amber-200 p-4 rounded-xl mb-6 shadow-sm">
        <h3 className="text-amber-900 font-bold mb-3 flex items-center gap-2"><FileDown size={18} /> Exportar Relatório em PDF</h3>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-lg border border-amber-200 w-full sm:w-auto shadow-sm flex-1">
            <CalendarDays size={20} className="text-amber-600" />
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full"/>
          </div>
          <button onClick={handleExportPDF} disabled={isExporting} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-amber-600 text-white px-6 py-3 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-md">
            {isExporting ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />} Descarregar PDF
          </button>
        </div>
        {exportError && <p className="mt-3 text-sm text-red-600 font-medium flex items-center gap-1"><AlertCircle size={16} /> {exportError}</p>}
      </div>

      <div className="mb-8 bg-amber-50/50 border border-amber-100 rounded-xl p-4 shadow-sm">
        <h3 className="text-sm font-bold text-amber-900 mb-3 flex items-center gap-2">
          <AlertCircle size={16} /> Fritadeiras Avaliadas Hoje
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {equipments.map(eq => {
            const log = todayOils[eq.id];
            const isDone = !!log;
            return (
              <div key={eq.id} className={`p-3 rounded-lg border ${isDone ? 'bg-white border-emerald-200' : 'bg-white border-red-200 shadow-[0_0_8px_rgba(220,38,38,0.15)]'}`}>
                <div className="font-bold text-slate-800 text-sm mb-1">{eq.name}</div>
                {isDone ? (
                  <p className="text-xs text-slate-600 flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-emerald-500" /> 
                    {log.time} - {log.staffName} ({log.polar}%)
                  </p>
                ) : (
                  <p className="text-xs text-red-600 font-bold flex items-center gap-1"><XCircle size={12}/> Pendente</p>
                )}
              </div>
            );
          })}
          {equipments.length === 0 && <p className="text-sm text-slate-500">Nenhuma fritadeira configurada.</p>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 border-b pb-2 flex items-center gap-2"><Droplet className="text-amber-500" /> Detalhes da Avaliação</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2"><Clock size={16} className="text-amber-500" /> Data e Hora *</label>
              <input type="datetime-local" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Equipamento *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-bold text-slate-700 bg-slate-50" value={selectedEq} onChange={(e) => setSelectedEq(e.target.value)}>
                <option value="">Selecione a Fritadeira...</option>
                {equipments.map(eq => <option key={eq.id} value={eq.id}>{eq.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Aspeto Visual *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none" value={evaluation} onChange={(e) => setEvaluation(e.target.value)}>
                <option value="Bom">Bom (Claro / Limpo)</option>
                <option value="Aceitável">Aceitável (Ligeiramente Escuro)</option>
                <option value="Mau">Mau (Escuro / Fumos / Cheiro)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Compostos Polares (%) *</label>
              <input type="number" step="0.1" placeholder="Ex: 14.5" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-bold" value={polarCompounds} onChange={(e) => setPolarCompounds(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Ação Corretiva *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none" value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="Nenhuma">Nenhuma Ação (Tudo OK)</option>
                <option value="Filtrar">Filtragem do Óleo</option>
                <option value="Mudança de Óleo">Substituição Completa</option>
              </select>
            </div>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm"><AlertCircle size={20} className="shrink-0 mt-0.5" /><p className="font-bold">{error}</p></div>}
        {success && <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-start gap-3 text-sm"><CheckCircle2 size={20} className="shrink-0 mt-0.5" /><p className="font-bold">{success}</p></div>}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><UserCircle className="text-amber-600" /> Assinatura Eletrónica</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem fez a medição? *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><KeyRound size={14} /> PIN *</label>
              <input type="password" maxLength={4} className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-mono tracking-widest text-center" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-8 py-3 w-full sm:w-auto bg-amber-500 text-white font-bold rounded-lg hover:bg-amber-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} {isSubmitting ? 'A Guardar...' : 'Assinar e Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}