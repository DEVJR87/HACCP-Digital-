import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, ClipboardCheck, Loader2, CalendarDays, FileDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCleaning } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';

interface Staff {
  id: string;
  name: string;
  pin: string;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

// Obter o mês atual (Ex: 2026-04) em vez de falhar no fuso horário
const getCurrentMonthYYYYMM = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function CleaningForm() {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [area, setArea] = useState('WC Homens');
  
  const [tasks, setTasks] = useState<string[]>([]);
  
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [exportMonth, setExportMonth] = useState(getCurrentMonthYYYYMM());
  const [exportGroup, setExportGroup] = useState('WC Homens'); 
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  // Áreas e tarefas disponíveis para registar
  const areaTasks: Record<string, string[]> = {
    'WC Homens': ['Limpeza da Tarde', 'Limpeza da Noite', 'Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'],
    'WC Senhoras': ['Limpeza da Tarde', 'Limpeza da Noite', 'Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'],
    'Cozinha': ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)', 'Utensílios de Limpeza (Diário)', 'Caixotes do Lixo (Diário)', 'Equipamentos de Frio (Semanal)', 'Paredes e Tetos (Mensal)', 'Exaustor (Quinzenal)', 'Câmara de Congelação (Mensal)'],
    'Sala de Refeições': ['Pavimentos', 'Mesas e Cadeiras', 'Vidros e Janelas']
  };

  useEffect(() => {
    const unsubStaff = onSnapshot(collection(db, 'staff'), (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
      setIsLoading(false);
    });
    return () => unsubStaff();
  }, []);

  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString();
      const end = endOfMonth(targetDate).toISOString();

      const q = query(
        collection(db, 'cleaning_logs'),
        where('date', '>=', start),
        where('date', '<=', end)
      );
      
      const querySnapshot = await getDocs(q);
      const logs: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        
        // Filtra para o PDF de acordo com o que escolher
        if (exportGroup === 'Todas as Áreas (Completo)') {
          logs.push({ id: doc.id, ...data });
        } else if (exportGroup === 'WC Homens' && data.area === 'WC Homens') {
          logs.push({ id: doc.id, ...data });
        } else if (exportGroup === 'WC Senhoras' && data.area === 'WC Senhoras') {
          logs.push({ id: doc.id, ...data });
        } else if (exportGroup === 'Cozinha e Sala' && (data.area === 'Cozinha' || data.area === 'Sala de Refeições')) {
          logs.push({ id: doc.id, ...data });
        }
      });
      
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (logs.length === 0) {
        setExportError(`Atenção: Não existem limpezas registadas para "${exportGroup}" no mês de ${targetDate.toLocaleDateString('pt-PT', {month: 'long', year: 'numeric'})}.`);
        setIsExporting(false);
        return;
      }

      await generateHACCPReportCleaning(targetDate, logs, exportGroup);
    } catch (err) {
      setExportError('Erro ao gerar o PDF. Verifique a ligação.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleTaskToggle = (task: string) => {
    setTasks(prev => 
      prev.includes(task) ? prev.filter(t => t !== task) : [...prev, task]
    );
  };

  const handleAreaChange = (newArea: string) => {
    setArea(newArea);
    setTasks([]); 
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!datetime || tasks.length === 0 || !staffId || !pin) {
      setError('Por favor, selecione pelo menos uma tarefa, escolha o seu nome e insira o PIN.');
      return;
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) {
      setError('PIN incorreto para o funcionário selecionado.');
      return;
    }

    setIsSubmitting(true);

    try {
      await addDoc(collection(db, 'cleaning_logs'), {
        date: new Date(datetime).toISOString(),
        area,
        tasks,
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
      });

      setSuccess(`Registo de limpeza de ${area} guardado com sucesso!`);
      setTasks([]);
      setPin('');
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar o registo. Verifique a internet.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500">A carregar...</div>;

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6 flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Plano de Higienização</h1>
          <p className="text-slate-500">Registe as limpezas diárias, semanais e mensais e tire relatórios.</p>
        </div>
      </div>

      {/* Caixa de Exportação de PDF MAIS EVIDENTE */}
      <div className="bg-purple-100 border-2 border-purple-300 p-4 rounded-xl mb-6 shadow-sm">
        <h3 className="text-purple-900 font-bold mb-3 flex items-center gap-2">
          <FileDown size={18} /> Exportar Relatório em PDF
        </h3>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full">
            <select
              className="w-full p-3 border border-purple-200 rounded-lg outline-none text-sm focus:ring-2 focus:ring-purple-500 bg-white font-bold text-slate-700 shadow-sm"
              value={exportGroup}
              onChange={(e) => setExportGroup(e.target.value)}
            >
              <option value="WC Homens">Apenas WC Homens</option>
              <option value="WC Senhoras">Apenas WC Senhoras</option>
              <option value="Cozinha e Sala">Zonas de Serviço (Cozinha e Sala)</option>
              <option value="Todas as Áreas (Completo)">Todas as Áreas (Completo)</option>
            </select>
          </div>
          
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-lg border border-purple-200 w-full sm:w-auto shadow-sm">
            <CalendarDays size={20} className="text-purple-600" />
            <input 
              type="month" 
              value={exportMonth}
              onChange={(e) => setExportMonth(e.target.value)}
              className="outline-none text-sm text-slate-700 bg-transparent font-bold w-full"
            />
          </div>
          
          <button 
            onClick={handleExportPDF}
            disabled={isExporting}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-purple-600 text-white px-6 py-3 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-md"
          >
            {isExporting ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
            Descarregar PDF
          </button>
        </div>
        {exportError && (
          <p className="mt-3 text-sm text-red-600 font-medium flex items-center gap-1">
            <AlertCircle size={16} /> {exportError}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <Clock size={16} className="text-purple-500" /> Data e Hora do Registo *
              </label>
              <input
                type="datetime-local"
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                value={datetime}
                onChange={(e) => setDatetime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Área a Limpar *</label>
              <select
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-bold text-slate-700 bg-slate-50"
                value={area}
                onChange={(e) => handleAreaChange(e.target.value)}
              >
                {Object.keys(areaTasks).map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 border-b pb-2 flex items-center gap-2">
            <ClipboardCheck className="text-purple-500" /> O que foi limpo/verificado? *
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {areaTasks[area].map(task => (
              <label 
                key={task} 
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${tasks.includes(task) ? 'bg-purple-50 border-purple-300 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
              >
                <div className="flex items-center h-5 mt-0.5">
                  <input
                    type="checkbox"
                    className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                    checked={tasks.includes(task)}
                    onChange={() => handleTaskToggle(task)}
                  />
                </div>
                <span className={`text-sm ${tasks.includes(task) ? 'text-purple-900 font-bold' : 'text-slate-700'}`}>
                  {task}
                </span>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm">
            <AlertCircle size={20} className="shrink-0 mt-0.5" />
            <p className="font-bold">{error}</p>
          </div>
        )}
        {success && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-start gap-3 text-sm">
            <CheckCircle2 size={20} className="shrink-0 mt-0.5" />
            <p className="font-bold">{success}</p>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <UserCircle className="text-purple-600" /> Assinatura do Funcionário
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quem limpou? *</label>
              <select
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
              >
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
                <KeyRound size={14} /> PIN *
              </label>
              <input
                type="password"
                maxLength={4}
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-mono tracking-widest"
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end gap-3">
            <button
              type="submit"
              disabled={isSubmitting || tasks.length === 0}
              className="px-8 py-3 w-full sm:w-auto bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md"
            >
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
              {isSubmitting ? 'A Guardar...' : 'Assinar e Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}